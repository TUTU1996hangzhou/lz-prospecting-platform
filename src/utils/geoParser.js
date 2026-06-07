/**
 * geoParser.js — 地理文件解析工具
 *
 * 支持的格式：GeoJSON、KML、KMZ、Shapefile(.shp)
 * 提供格式检测、元数据提取、坐标范围计算等通用能力
 */

import { GeoJSON, KML } from 'ol/format.js'
import JSZip from 'jszip'
import * as shp from 'shapefile'
import proj4 from 'proj4'

// ==================== 中国常用投影坐标系定义 ====================

// 注册常见的中国测绘投影坐标系（Proj4 格式）
// 这些坐标系常用于 SHP 格式的红线/用地数据
const CHINESE_PROJECTIONS = [
  {
    name: 'CGCS2000 3度带 GK 中央经线120°E（杭州/良渚地区常用）',
    code: 'EPSG:4549',
    proj: '+proj=tmerc +lat_0=0 +lon_0=120 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs'
  },
  {
    name: 'CGCS2000 3度带 GK 中央经线117°E',
    code: 'EPSG:4547',
    proj: '+proj=tmerc +lat_0=0 +lon_0=117 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs'
  },
  {
    name: 'CGCS2000 3度带 GK 中央经线114°E',
    code: 'EPSG:4545',
    proj: '+proj=tmerc +lat_0=0 +lon_0=114 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs'
  },
  {
    name: 'CGCS2000 3度带 GK 中央经线123°E',
    code: 'EPSG:4551',
    proj: '+proj=tmerc +lat_0=0 +lon_0=123 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs'
  },
  {
    name: 'CGCS2000 3度带 GK 中央经线111°E',
    code: 'EPSG:4543',
    proj: '+proj=tmerc +lat_0=0 +lon_0=111 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs'
  }
]

// 注册所有投影定义
CHINESE_PROJECTIONS.forEach(def => {
  proj4.defs(def.code, def.proj)
})

// ==================== 格式检测 ====================

/** 支持的文件扩展名 */
export const SUPPORTED_EXTENSIONS = ['.geojson', '.json', '.kml', '.kmz', '.shp']

/** 支持的文件 MIME 类型（作为补充判断） */
const MIME_MAP = {
  'application/geo+json': 'geojson',
  'application/json': 'geojson',
  'application/vnd.google-earth.kml+xml': 'kml',
  'application/vnd.google-earth.kmz': 'kmz'
}

/**
 * 根据文件名检测格式
 * @param {string} fileName
 * @returns {string|null} — 'geojson' | 'kml' | 'kmz' | 'shp' | null
 */
export function detectFormat(fileName) {
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) return 'geojson'
  if (lower.endsWith('.kml')) return 'kml'
  if (lower.endsWith('.kmz')) return 'kmz'
  if (lower.endsWith('.shp')) return 'shp'
  return null
}

/**
 * 从 MIME 类型推测格式（文件扩展名不可靠时的备选）
 */
export function detectFormatFromMime(mimeType) {
  return MIME_MAP[mimeType] || null
}

// ==================== 坐标提取 ====================

/**
 * 递归遍历坐标数组，回调每个坐标点
 */
function walkCoords(coords, fn) {
  if (!coords || !Array.isArray(coords)) return
  if (typeof coords[0] === 'number') {
    fn(coords)
  } else {
    coords.forEach(c => walkCoords(c, fn))
  }
}

/**
 * 从 GeoJSON 中提取元数据：中心点、范围、要素数量、几何类型
 * @param {object} geojson — 标准 GeoJSON FeatureCollection
 * @returns {{ centroid: number[], extent: number[], featureCount: number, geometryTypes: string[] }}
 */
export function extractMetadata(geojson) {
  let minLng = Infinity, minLat = Infinity
  let maxLng = -Infinity, maxLat = -Infinity
  let pointCount = 0
  const geomTypes = new Set()

  const features = geojson?.features || []

  features.forEach(f => {
    const g = f?.geometry
    if (!g || !g.type) return
    geomTypes.add(g.type)

    const coords = g.type === 'GeometryCollection' && g.geometries
      ? g.geometries.flatMap(sub => sub.coordinates || [])
      : (g.coordinates || [])

    walkCoords(coords, ([lng, lat]) => {
      if (!isFinite(lng) || !isFinite(lat)) return
      pointCount++
      if (lng < minLng) minLng = lng
      if (lng > maxLng) maxLng = lng
      if (lat < minLat) minLat = lat
      if (lat > maxLat) maxLat = lat
    })
  })

  const hasExtent = isFinite(minLng) && isFinite(maxLng)

  return {
    featureCount: Array.from(geomTypes).length === 0 ? 0 : features.length,
    geometryTypes: Array.from(geomTypes),
    pointCount,
    centroid: hasExtent
      ? [(minLng + maxLng) / 2, (minLat + maxLat) / 2]
      : null,
    extent: hasExtent
      ? [minLng, minLat, maxLng, maxLat]
      : null
  }
}

// ==================== 解析入口 ====================

/**
 * 解析 KML 文本为 GeoJSON
 * 优先使用 OpenLayers 原生解析，失败时降级为手动 DOM 解析
 */
export function parseKMLText(kmlText) {
  if (!kmlText || !kmlText.trim()) {
    throw new Error('KML 内容为空')
  }

  // 方式1：OpenLayers 原生 KML 解析
  try {
    const kmlFormat = new KML()
    const features = kmlFormat.readFeatures(kmlText)
    if (features && features.length > 0) {
      const geoJSONFormat = new GeoJSON()
      const geojson = geoJSONFormat.writeFeaturesObject(features, {
        featureProjection: 'EPSG:4326',
        dataProjection: 'EPSG:4326'
      })
      return typeof geojson === 'string' ? JSON.parse(geojson) : geojson
    }
  } catch (e) {
    console.warn('[geoParser] OpenLayers KML 解析失败，尝试手动解析:', e.message)
  }

  // 方式2：手动 DOM 解析（处理非标准 KML）
  try {
    return manualKMLParse(kmlText)
  } catch (e) {
    throw new Error('KML 中未解析到任何要素，请检查文件是否包含地标(Placemark)或区域边界')
  }
}

/** 手动解析 KML：用 DOMParser 提取 Placemark 坐标，转换为 GeoJSON */
function manualKMLParse(kmlText) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(kmlText, 'text/xml')

  // 检查 XML 解析错误
  const parseError = doc.querySelector('parsererror')
  if (parseError) {
    throw new Error('KML XML 格式错误: ' + parseError.textContent)
  }

  const features = []
  const placemarks = doc.querySelectorAll('Placemark')

  placemarks.forEach(pm => {
    const name = pm.querySelector('name')?.textContent || ''
    const coords = extractKMLCoordinates(pm)

    if (coords.length >= 3) {
      // 判断是点还是面（≥4个点且首尾闭合=面）
      const isPolygon = coords.length >= 4 &&
        coords[0][0] === coords[coords.length - 1][0] &&
        coords[0][1] === coords[coords.length - 1][1]

      if (isPolygon) {
        features.push({
          type: 'Feature',
          properties: { name },
          geometry: { type: 'Polygon', coordinates: [coords] }
        })
      } else {
        features.push({
          type: 'Feature',
          properties: { name },
          geometry: { type: 'LineString', coordinates: coords }
        })
      }
    } else if (coords.length === 1) {
      features.push({
        type: 'Feature',
        properties: { name },
        geometry: { type: 'Point', coordinates: coords[0] }
      })
    }
  })

  if (features.length === 0) {
    throw new Error('未找到有效坐标')
  }

  return { type: 'FeatureCollection', features }
}

/** 从 Placemark 元素中提取坐标数组 [[lng, lat, alt], ...] */
function extractKMLCoordinates(placemark) {
  const coordEls = placemark.querySelectorAll('coordinates')
  const allCoords = []

  coordEls.forEach(el => {
    const text = el.textContent.trim()
    text.split(/\s+/).forEach(tuple => {
      const parts = tuple.split(',')
      if (parts.length >= 2) {
        const lng = parseFloat(parts[0])
        const lat = parseFloat(parts[1])
        const alt = parts[2] ? parseFloat(parts[2]) : 0
        if (!isNaN(lng) && !isNaN(lat)) {
          allCoords.push([lng, lat, alt])
        }
      }
    })
  })

  return allCoords
}

/**
 * 从 KMZ (zip) 的 ArrayBuffer 中提取并解析 KML
 */
export async function parseKMZ(buffer) {
  const zip = await JSZip.loadAsync(buffer)

  const kmlEntries = []
  zip.forEach((relativePath, zipEntry) => {
    if (!zipEntry.dir && /\.kml$/i.test(relativePath)) {
      kmlEntries.push({ path: relativePath, entry: zipEntry })
    }
  })

  if (kmlEntries.length === 0) {
    const files = []
    zip.forEach((path) => files.push(path))
    throw new Error(`KMZ 中未找到 KML 文件。ZIP 内容: ${files.join(', ')}`)
  }

  const kmlText = await kmlEntries[0].entry.async('string')
  return parseKMLText(kmlText)
}

/**
 * 解析 Shapefile ArrayBuffer 为 GeoJSON
 * 注意：Shapefile 是多文件格式（.shp/.dbf/.shx），单 .shp 可能不含属性
 */
export async function parseShapefile(buffer) {
  return shp.read(buffer)
}

/**
 * 清除 GeoJSON 中无效的要素（缺少 geometry 或 coordinates）
 * 返回清理后的新对象，不修改原对象
 */
export function cleanGeoJSON(geojson) {
  if (!geojson || !geojson.features) return geojson

  const validFeatures = geojson.features.filter(f =>
    f.geometry &&
    typeof f.geometry === 'object' &&
    f.geometry.coordinates
  )

  return {
    ...geojson,
    features: validFeatures
  }
}

// ==================== 统一解析入口 ====================

// ---- 坐标系统检测 ----

/**
 * 从递归坐标数组中提取第一个坐标点（用于坐标系检测）
 */
function getFirstCoord(coords) {
  if (!coords || !Array.isArray(coords)) return null
  if (typeof coords[0] === 'number') {
    return coords.length >= 2 ? [coords[0], coords[1]] : null
  }
  for (const sub of coords) {
    const found = getFirstCoord(sub)
    if (found) return found
  }
  return null
}

/**
 * 判断 GeoJSON 坐标是否处于投影坐标系（米制）而非地理坐标系（经纬度）
 * 经纬度范围：经度 ±180，纬度 ±90
 * 中国投影坐标典型值：X 250000~550000（6度带）或 300000~700000（3度带），Y 1000000~6000000
 */
function looksProjected(geojson) {
  const features = geojson?.features || []
  let checked = 0
  for (const f of features) {
    const coords = f?.geometry?.coordinates
    if (!coords) continue
    const pt = getFirstCoord(coords)
    if (!pt) continue
    // 如果经度方向超过 ±180 或纬度方向超过 ±90，则是投影坐标系
    if (Math.abs(pt[0]) > 180 || Math.abs(pt[1]) > 90) {
      return true
    }
    checked++
    if (checked >= 3) break
  }
  return false
}

/**
 * 递归重投影 GeoJSON 中所有坐标
 */
function reprojectCoords(coords, transformFn) {
  if (!coords || !Array.isArray(coords)) return coords
  if (typeof coords[0] === 'number') {
    // 叶子节点：[x, y] 或 [x, y, z]
    const [x, y] = transformFn([coords[0], coords[1]])
    const result = [x, y]
    if (coords.length > 2) result.push(coords[2])
    return result
  }
  return coords.map(sub => reprojectCoords(sub, transformFn))
}

/**
 * 将整个 GeoJSON 从源投影坐标系转换到 WGS84（EPSG:4326）
 * 尝试所有已注册的中国投影，验证转换结果是否在中国范围内
 *
 * @returns {{ geojson: object, matchedCRS: string|null }}
 */
function detectAndReproject(geojson) {
  if (!looksProjected(geojson)) {
    return { geojson, matchedCRS: null }
  }

  // 尝试每个已注册的中国投影坐标系
  for (const def of CHINESE_PROJECTIONS) {
    const clone = JSON.parse(JSON.stringify(geojson))

    try {
      const transformFn = (coord) => proj4(def.code, 'EPSG:4326', coord)

      clone.features.forEach(f => {
        if (f.geometry && f.geometry.coordinates) {
          f.geometry.coordinates = reprojectCoords(f.geometry.coordinates, transformFn)
        }
      })

      // 验证转换结果：中国陆地范围 lon 73~135, lat 17~54
      const metadata = extractMetadata(clone)
      if (metadata.centroid && metadata.extent) {
        const [lon, lat] = metadata.centroid
        const [minLng, minLat, maxLng, maxLat] = metadata.extent
        if (lon >= 70 && lon <= 140 && lat >= 15 && lat <= 55 &&
            minLng >= 65 && maxLng <= 145 && minLat >= 10 && maxLat <= 60) {
          console.log(`[geoParser] 自动检测并转换投影坐标系: ${def.name} → WGS84`)
          return { geojson: clone, matchedCRS: def.code }
        }
      }
    } catch (e) {
      console.warn(`[geoParser] 尝试 ${def.name} 转换失败:`, e.message)
    }
  }

  // 所有坐标系都失败，返回原始数据并警告
  console.warn('[geoParser] 未能自动识别投影坐标系，坐标可能无法在地图上正确显示')
  return { geojson, matchedCRS: null }
}

// ---- 统一解析入口 ----

/**
 * 统一解析：根据文件名和 ArrayBuffer 返回 GeoJSON + 元数据
 *
 * @param {File|{name: string, arrayBuffer: () => Promise<ArrayBuffer>}} file
 * @returns {Promise<{geojson: object, metadata: object, format: string}>}
 */
export async function parseGeoFile(file) {
  const fileName = file.name || ''
  const format = detectFormat(fileName)

  if (!format) {
    throw new Error(`不支持的文件格式（${fileName.split('.').pop() || '未知'}），请上传 .shp、.kml、.kmz、.geojson 文件`)
  }

  const buffer = await file.arrayBuffer()

  /** @type {object} */
  let geojson

  switch (format) {
    case 'geojson': {
      const text = new TextDecoder().decode(buffer)
      geojson = JSON.parse(text)
      // 兼容单个 Feature → 包装为 FeatureCollection
      if (geojson.type === 'Feature') {
        geojson = { type: 'FeatureCollection', features: [geojson] }
      }
      break
    }
    case 'kml': {
      const text = new TextDecoder().decode(buffer)
      geojson = parseKMLText(text)
      break
    }
    case 'kmz':
      geojson = await parseKMZ(buffer)
      break
    case 'shp':
      geojson = await parseShapefile(buffer)
      break
    default:
      throw new Error(`未知格式: ${format}`)
  }

  // 清理无效要素
  geojson = cleanGeoJSON(geojson)

  if (!geojson || !geojson.features || geojson.features.length === 0) {
    throw new Error('文件中未解析到有效的几何要素')
  }

  // 检测并转换投影坐标系（如 CGCS2000 高斯-克吕格）→ WGS84
  const { geojson: reprojected, matchedCRS } = detectAndReproject(geojson)

  const metadata = extractMetadata(reprojected)

  return { geojson: reprojected, metadata, format, sourceCRS: matchedCRS }
}
