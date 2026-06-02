<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElButton, ElDialog, ElUpload, ElCard, ElSelect, ElOption, ElInput, ElIcon } from 'element-plus'
import { Map, View } from 'ol'
import TileLayer from 'ol/layer/Tile.js'
import XYZ from 'ol/source/XYZ.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import GeoJSON from 'ol/format/GeoJSON.js'
import KML from 'ol/format/KML.js'
import { Style, Stroke, Fill } from 'ol/style.js'
import { fromLonLat } from 'ol/proj.js'
import * as shp from 'shapefile'
import JSZip from 'jszip'
import 'ol/ol.css'

const TIANDITU_KEY = import.meta.env.VITE_TIANDITU_KEY || '35f4d7c361b0a5f7bfbbb509b2417386'
const TIANDITU_URL = 'https://t0.tianditu.gov.cn'
const DEFAULT_CENTER = fromLonLat([120.2, 30.3]) // 浙江区域
const DEFAULT_ZOOM = 8

const ESRI_SATELLITE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const ESRI_STREET_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'

const mapContainer = ref(null)
const map = ref(null)
const vectorSource = new VectorSource()

// 红线样式设置（从 localStorage 读取保存的偏好）
const lineColor = ref(localStorage.getItem('map_lineColor') || '#3388ff')
const lineWidth = ref(parseInt(localStorage.getItem('map_lineWidth')) || 3)
const fillOpacity = ref(parseFloat(localStorage.getItem('map_fillOpacity')) || 0.15)
const showStylePanel = ref(false)

const saveStyleSettings = () => {
  localStorage.setItem('map_lineColor', lineColor.value)
  localStorage.setItem('map_lineWidth', String(lineWidth.value))
  localStorage.setItem('map_fillOpacity', String(fillOpacity.value))
}

const applyVectorStyle = () => {
  const color = lineColor.value
  const width = lineWidth.value
  const opacity = fillOpacity.value
  const r = parseInt(color.slice(1, 3), 16)
  const g = parseInt(color.slice(3, 5), 16)
  const b = parseInt(color.slice(5, 7), 16)

  vectorLayer.setStyle((feature) => {
    const isHighlighted = feature.get('highlighted')
    const c = isHighlighted ? '#ff4444' : color
    const w = isHighlighted ? width + 1 : width
    return new Style({
      stroke: new Stroke({ color: c, width: w }),
      fill: new Fill({ color: isHighlighted ? `rgba(255,68,68,${opacity + 0.1})` : `rgba(${r},${g},${b},${opacity})` })
    })
  })
}

const onStyleChange = () => {
  saveStyleSettings()
  applyVectorStyle()
}

const vectorLayer = new VectorLayer({
  source: vectorSource,
  style: new Style({
    stroke: new Stroke({ color: '#3388ff', width: 3 }),
    fill: new Fill({ color: 'rgba(51,136,255,0.15)' })
  })
})

const boundaries = ref([])
const allProjects = ref([]) // 上传对话框用的全项目列表
const selectedBoundary = ref(null)
const activeProjectId = ref(null)
const dialogVisible = ref(false)
const uploadProjectId = ref('')
const uploadLoading = ref(false)
const selectedFile = ref(null)
const searchKeyword = ref('')
const baseLayerType = ref('tianditu') // tianditu | esri-satellite | esri-street

// 底图选项
const baseLayerOptions = [
  { key: 'tianditu', label: '天地图卫星', icon: '🗺️' },
  { key: 'esri-satellite', label: 'Esri 卫星', icon: '🛰️' },
  { key: 'esri-street', label: 'Esri 街道', icon: '🏙️' }
]

// 底图图层引用（初始化后赋值）
const baseLayers = {
  tianditu: { layers: [] },
  'esri-satellite': { layers: [] },
  'esri-street': { layers: [] }
}

// 过滤后的项目列表
const filteredBoundaries = computed(() => {
  if (!searchKeyword.value) return boundaries.value
  const kw = searchKeyword.value.toLowerCase()
  return boundaries.value.filter(b =>
    (b.projectName || '').toLowerCase().includes(kw) ||
    (b.projectId || '').toLowerCase().includes(kw)
  )
})

// 切换底图
const switchBaseLayer = (type) => {
  if (type === baseLayerType.value) return
  baseLayerType.value = type

  Object.keys(baseLayers).forEach(key => {
    const group = baseLayers[key]
    group.layers.forEach(l => l.setVisible(key === type))
  })
}

// 获取所有项目边界
const fetchBoundaries = async () => {
  try {
    const token = localStorage.getItem('accessToken')
    const res = await fetch('/api/project-boundaries', {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
    const data = await res.json()
    if (data.code === 200 && data.data) {
      boundaries.value = data.data
      updateMapLayers()
    }
  } catch (error) {
    console.error('获取边界失败:', error)
  }
}

// 获取所有项目（供上传对话框选择）
const fetchAllProjects = async () => {
  try {
    const token = localStorage.getItem('accessToken')
    const res = await fetch('/api/projects?pageSize=9999', {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
    const data = await res.json()
    if (data.code === 200 && data.data) {
      allProjects.value = data.data.records || []
    }
  } catch (error) {
    console.error('获取项目列表失败:', error)
  }
}

// 更新地图图层
const updateMapLayers = () => {
  if (!map.value) { console.warn('updateMapLayers: map not ready'); return }

  const before = vectorSource.getFeatures().length
  vectorSource.clear()
  console.log('updateMapLayers: cleared', before, 'old features, processing', boundaries.value.length, 'boundaries')

  boundaries.value.forEach(b => {
    if (b.geometryJson) {
      try {
        const geojson = typeof b.geometryJson === 'string'
          ? JSON.parse(b.geometryJson)
          : b.geometryJson
        // 存储的是 EPSG:4326 坐标（WGS84 经纬度），需要转换到地图投影 EPSG:3857
        const features = new GeoJSON().readFeatures(geojson, {
          dataProjection: 'EPSG:4326',
          featureProjection: 'EPSG:3857'
        })
        features.forEach(f => {
          f.set('highlighted', false)
          f.set('projectId', b.projectId)
          f.set('projectName', b.projectName || b.fileName)
        })
        vectorSource.addFeatures(features)
      } catch (e) {
        console.error('解析GeoJSON失败:', e)
      }
    }
  })
  console.log('updateMapLayers: done, total features:', vectorSource.getFeatures().length)
  // 应用样式并强制刷新地图
  applyVectorStyle()
  if (map.value) map.value.render()
}

// 高亮项目边界
const highlightProject = (projectId) => {
  activeProjectId.value = projectId
  vectorSource.getFeatures().forEach(f => {
    f.set('highlighted', f.get('projectId') === projectId)
  })
  vectorSource.changed()
}

// 初始化地图
const initMap = () => {
  if (!mapContainer.value) {
    console.error('地图容器未找到')
    ElMessage.error('地图容器初始化失败')
    return
  }

  try {
    // 天地图：影像 + 注记
    const tdtImg = new TileLayer({
      source: new XYZ({
        url: `${TIANDITU_URL}/DataServer?T=img_w&x={x}&y={y}&l={z}&tk=${TIANDITU_KEY}`,
        crossOrigin: 'anonymous'
      })
    })
    const tdtCva = new TileLayer({
      source: new XYZ({
        url: `${TIANDITU_URL}/DataServer?T=cva_w&x={x}&y={y}&l={z}&tk=${TIANDITU_KEY}`,
        crossOrigin: 'anonymous'
      }),
      opacity: 0.8
    })
    baseLayers.tianditu.layers = [tdtImg, tdtCva]

    // Esri 卫星
    const esriSat = new TileLayer({
      source: new XYZ({
        url: ESRI_SATELLITE_URL,
        crossOrigin: 'anonymous'
      }),
      visible: false
    })
    baseLayers['esri-satellite'].layers = [esriSat]

    // Esri 街道
    const esriStr = new TileLayer({
      source: new XYZ({
        url: ESRI_STREET_URL,
        crossOrigin: 'anonymous'
      }),
      visible: false
    })
    baseLayers['esri-street'].layers = [esriStr]

    map.value = new Map({
      target: mapContainer.value,
      layers: [tdtImg, tdtCva, esriSat, esriStr, vectorLayer],
      view: new View({
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        maxZoom: 18,
        minZoom: 4,
        projection: 'EPSG:3857'
      })
    })

    map.value.on('click', (evt) => {
      const feature = map.value.forEachFeatureAtPixel(evt.pixel, (f) => f)
      if (feature) {
        const pid = feature.get('projectId')
        selectedBoundary.value = {
          projectId: pid,
          projectName: feature.get('projectName')
        }
        highlightProject(pid)
      } else {
        selectedBoundary.value = null
        activeProjectId.value = null
        resetProjectColors()
      }
    })
  } catch (err) {
    console.error('地图初始化失败:', err)
    ElMessage.error('地图初始化失败: ' + err.message)
  }
}

// 重置所有项目颜色
const resetProjectColors = () => {
  vectorSource.getFeatures().forEach(f => {
    f.set('highlighted', false)
  })
  vectorSource.changed()
}

// 从列表选择项目
const selectProject = (boundary) => {
  selectedBoundary.value = {
    projectId: boundary.projectId,
    projectName: boundary.projectName
  }
  highlightProject(boundary.projectId)
  goToProject(boundary)
}

// 选择文件后保存
const onFileChange = (uploadFile) => {
  // Element Plus 的 uploadFile.raw 才是原始 File 对象
  selectedFile.value = uploadFile.raw || uploadFile
}

// 将 GeoJSON 转为统一格式 + 计算范围（支持所有几何类型）
const processGeoJSON = (geojson) => {
  let extent = null

  // 提取所有坐标点并更新范围
  const updateExtent = (coords) => {
    if (!coords || !Array.isArray(coords)) return
    if (typeof coords[0] === 'number') {
      // 这是一个坐标点 [lng, lat, ?alt]
      const lng = coords[0]
      const lat = coords[1]
      if (isFinite(lng) && isFinite(lat)) {
        if (!extent) extent = [lng, lat, lng, lat]
        else {
          extent[0] = Math.min(extent[0], lng)
          extent[1] = Math.min(extent[1], lat)
          extent[2] = Math.max(extent[2], lng)
          extent[3] = Math.max(extent[3], lat)
        }
      }
    } else {
      coords.forEach(c => updateExtent(c))
    }
  }

  // 遍历所有要素的几何
  ;(geojson.features || []).forEach(f => {
    if (!f || !f.geometry || !f.geometry.type) return
    const g = f.geometry
    // 处理 GeometryCollection
    if (g.type === 'GeometryCollection' && g.geometries) {
      g.geometries.forEach(sub => updateExtent(sub.coordinates))
    } else {
      updateExtent(g.coordinates)
    }
  })

  // 无有效范围时使用默认中心（浙江）
  if (!extent) {
    return { extent: null, centroid: [120.2, 30.3] }
  }

  const centroid = [
    (extent[0] + extent[2]) / 2,
    (extent[1] + extent[3]) / 2
  ]

  return { extent, centroid }
}

// 从 KMZ 提取 KML 文本
const parseKMZ = async (buffer) => {
  const zip = await JSZip.loadAsync(buffer)
  // 查找所有 .kml 文件（不区分大小写，含子目录）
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
  return await kmlEntries[0].entry.async('string')
}

// 解析 KML 文本为 GeoJSON
const parseKMLText = (kmlText) => {
  // 检查是否为空
  if (!kmlText || !kmlText.trim()) {
    throw new Error('KML 内容为空')
  }

  const kmlFormat = new KML()
  const features = kmlFormat.readFeatures(kmlText)

  if (!features || features.length === 0) {
    throw new Error('KML 中未解析到任何要素，请检查文件是否包含地标(Placemark)或区域边界')
  }

  // 转换为 GeoJSON（KML 坐标默认是 EPSG:4326）
  const geoJSONFormat = new GeoJSON()
  const geojson = geoJSONFormat.writeFeaturesObject(features, {
    featureProjection: 'EPSG:4326',  // KML 输入是 WGS84
    dataProjection: 'EPSG:4326'      // 输出也保持 WGS84
  })

  // writeFeaturesObject 正常返回对象，但做个容错
  return typeof geojson === 'string' ? JSON.parse(geojson) : geojson
}

// 确认上传
const confirmUpload = async () => {
  if (!uploadProjectId.value) {
    ElMessage.warning('请先选择项目')
    return
  }
  if (!selectedFile.value) {
    ElMessage.warning('请先选择文件')
    return
  }

  uploadLoading.value = true
  try {
    const file = selectedFile.value
    const buffer = await file.arrayBuffer()
    const fileName = file.name.toLowerCase()
    let geojson = null
    let fileTypeDesc = ''

    // 根据文件类型解析
    if (fileName.endsWith('.shp')) {
      geojson = await shp.read(buffer)
      fileTypeDesc = 'Shapefile'
    } else if (fileName.endsWith('.kml')) {
      const kmlText = new TextDecoder().decode(buffer)
      geojson = parseKMLText(kmlText)
      fileTypeDesc = 'KML'
    } else if (fileName.endsWith('.kmz')) {
      const kmlText = await parseKMZ(buffer)
      geojson = parseKMLText(kmlText)
      fileTypeDesc = 'KMZ'
    } else {
      ElMessage.warning('不支持的文件格式，请上传 .shp、.kml 或 .kmz 文件')
      uploadLoading.value = false
      return
    }

    // 检查有效要素
    if (!geojson || !geojson.features || geojson.features.length === 0) {
      ElMessage.warning('未解析到任何几何要素')
      uploadLoading.value = false
      return
    }

    // 过滤无几何的要素
    geojson.features = geojson.features.filter(f => f.geometry && typeof f.geometry === 'object' && f.geometry.coordinates)

    if (geojson.features.length === 0) {
      ElMessage.warning('所有要素均缺少几何信息')
      uploadLoading.value = false
      return
    }

    const { centroid } = processGeoJSON(geojson)

    const token = localStorage.getItem('accessToken')
    const res = await fetch('/api/project-boundaries', {
      method: 'POST',
      body: JSON.stringify({
        projectId: uploadProjectId.value,
        geometryJson: JSON.stringify(geojson),
        fileName: file.name,
        centroidLat: centroid[1],
        centroidLon: centroid[0],
        bounds: ''
      }),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    })

    const data = await res.json()
    if (data.code === 200) {
      ElMessage.success(`${fileTypeDesc} 红线上传成功`)
      dialogVisible.value = false
      selectedFile.value = null
      uploadProjectId.value = ''
      fetchBoundaries()
      if (map.value) {
        map.value.getView().animate({
          center: fromLonLat(centroid),
          zoom: 14,
          duration: 500
        })
      }
    } else {
      ElMessage.error(data.message || '上传失败')
    }
  } catch (error) {
    console.error('解析文件失败:', error)
    ElMessage.error('解析文件失败: ' + (error.message || '未知错误'))
  } finally {
    uploadLoading.value = false
  }
}

// 删除边界
const deleteBoundary = async (projectId) => {
  try {
    const token = localStorage.getItem('accessToken')
    const res = await fetch(`/api/project-boundaries/${projectId}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
    const data = await res.json()
    if (data.code === 200) {
      ElMessage.success('删除成功')
      if (activeProjectId.value === projectId) {
        activeProjectId.value = null
        selectedBoundary.value = null
      }
      fetchBoundaries()
    }
  } catch (error) {
    ElMessage.error('删除失败')
  }
}

// 定位到项目
const goToProject = (boundary) => {
  if (boundary.centroidLon && boundary.centroidLat && map.value) {
    map.value.getView().animate({
      center: fromLonLat([boundary.centroidLon, boundary.centroidLat]),
      zoom: 14,
      duration: 500
    })
  }
}

onMounted(() => {
  initMap()
  // 应用用户保存的样式设置
  applyVectorStyle()
  fetchBoundaries()
  fetchAllProjects()
})

onUnmounted(() => {
  if (map.value) {
    map.value.setTarget(null)
  }
})
</script>

<template>
  <div class="map-page">
    <!-- 项目列表侧栏 -->
    <div class="project-sidebar">
      <div class="sidebar-header">
        <div class="sidebar-title">项目列表</div>
        <div class="sidebar-count">{{ boundaries.length }} 个项目</div>
      </div>

      <div class="sidebar-search">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索项目名称..."
          clearable
          size="small"
          prefix-icon="Search"
        />
      </div>

      <div class="sidebar-list">
        <div
          v-for="b in filteredBoundaries"
          :key="b.projectId"
          class="list-item"
          :class="{ active: activeProjectId === b.projectId }"
          @click="selectProject(b)"
        >
          <span class="item-dot" :style="{ background: activeProjectId === b.projectId ? '#ff4444' : '#3388ff' }" />
          <div class="item-info">
            <div class="item-name">{{ b.projectName || b.projectId }}</div>
            <div class="item-meta">{{ b.fileName || '未上传文件名' }}</div>
          </div>
        </div>

        <!-- 空状态 -->
        <div v-if="filteredBoundaries.length === 0" class="empty-state">
          <div class="empty-icon">📍</div>
          <div class="empty-text">{{ searchKeyword ? '没有匹配的项目' : '暂无项目红线数据' }}</div>
          <div v-if="!searchKeyword" class="empty-hint">点击右上角「上传红线」添加项目位置</div>
        </div>
      </div>
    </div>

    <!-- 地图区域 -->
    <div class="map-area">
      <div class="map-toolbar">
        <el-button type="primary" @click="dialogVisible = true">
          上传红线
        </el-button>

        <span class="toolbar-divider" />

        <!-- 底图切换 -->
        <span class="layer-switcher">
          <span class="switcher-label">底图：</span>
          <el-button
            v-for="opt in baseLayerOptions"
            :key="opt.key"
            :type="baseLayerType === opt.key ? 'primary' : 'default'"
            size="small"
            @click="switchBaseLayer(opt.key)"
          >
            {{ opt.icon }} {{ opt.label }}
          </el-button>
        </span>

        <span class="toolbar-divider" />

        <span class="legend">
          <span class="legend-item">
            <span class="legend-color" :style="{ background: lineColor }" />
            项目红线
          </span>
        </span>

        <span class="toolbar-divider" />

        <el-button size="small" @click="showStylePanel = !showStylePanel">
          🎨 样式
        </el-button>
      </div>

      <!-- 样式设置面板 -->
      <div v-if="showStylePanel" class="style-panel">
        <div class="style-row">
          <label>线条颜色</label>
          <div class="color-picker-row">
            <input type="color" v-model="lineColor" @input="onStyleChange" class="color-input" />
            <span class="color-value">{{ lineColor }}</span>
          </div>
        </div>
        <div class="style-row">
          <label>线条粗细：{{ lineWidth }}px</label>
          <input type="range" min="1" max="10" step="1" v-model.number="lineWidth" @input="onStyleChange" class="range-input" />
        </div>
        <div class="style-row">
          <label>填充透明度：{{ Math.round(fillOpacity * 100) }}%</label>
          <input type="range" min="0" max="0.8" step="0.05" v-model.number="fillOpacity" @input="onStyleChange" class="range-input" />
        </div>
      </div>

      <div ref="mapContainer" class="map-container" />

      <!-- 项目信息气泡 -->
      <div v-if="selectedBoundary" class="info-popup">
        <div class="popup-title">{{ selectedBoundary.projectName }}</div>
        <el-button type="primary" size="small" @click="goToProject(selectedBoundary)">
          定位
        </el-button>
        <el-button type="danger" size="small" @click="deleteBoundary(selectedBoundary.projectId)">
          删除
        </el-button>
      </div>
    </div>

    <!-- 上传对话框 -->
    <el-dialog v-model="dialogVisible" title="上传项目红线" width="500px">
      <el-card>
        <div class="upload-form">
          <div class="form-item">
            <label>选择项目：</label>
            <el-select v-model="uploadProjectId" placeholder="请选择项目" filterable style="width: 100%">
              <el-option
                v-for="p in allProjects"
                :key="p.projectId"
                :label="p.name || p.projectId"
                :value="p.projectId"
              />
            </el-select>
          </div>
          <div class="form-item" style="margin-top: 16px">
            <label>上传文件：</label>
            <el-upload
              action=""
              :auto-upload="false"
              :on-change="onFileChange"
              accept=".shp,.kml,.kmz"
              :limit="1"
              :file-list="[]"
            >
              <el-button type="primary">选择文件</el-button>
              <template #tip>
                <div class="upload-tip">支持 .shp、.kml、.kmz 格式</div>
              </template>
            </el-upload>
            <div v-if="selectedFile" class="file-info">
              <el-icon><Document /></el-icon>
              <span>{{ selectedFile.name }}</span>
            </div>
          </div>
          <div class="form-item" style="margin-top: 16px">
            <el-button type="success" :loading="uploadLoading" @click="confirmUpload" style="width: 100%">
              {{ uploadLoading ? '上传中...' : '确认上传' }}
            </el-button>
          </div>
        </div>
      </el-card>
    </el-dialog>
  </div>
</template>

<style scoped>
.map-page {
  height: 100%;
  display: flex;
  position: relative;
}

/* ========== 左侧项目列表 ========== */
.project-sidebar {
  width: 280px;
  min-width: 280px;
  background: #fff;
  border-right: 1px solid #e5e7eb;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.sidebar-header {
  padding: 16px 16px 8px;
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.sidebar-title {
  font-size: 16px;
  font-weight: 600;
  color: #111827;
}

.sidebar-count {
  font-size: 12px;
  color: #9ca3af;
}

.sidebar-search {
  padding: 8px 16px;
  flex-shrink: 0;
}

.sidebar-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 8px;
}

.list-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s ease;
  margin-bottom: 2px;
}

.list-item:hover {
  background: #f3f4f6;
}

.list-item.active {
  background: #eff6ff;
  box-shadow: inset 3px 0 0 #2563eb;
}

.item-dot {
  width: 10px;
  min-width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.item-info {
  min-width: 0;
  flex: 1;
}

.item-name {
  font-size: 14px;
  font-weight: 500;
  color: #1f2937;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-meta {
  font-size: 11px;
  color: #9ca3af;
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.empty-state {
  padding: 40px 20px;
  text-align: center;
}

.empty-icon {
  font-size: 32px;
  margin-bottom: 8px;
}

.empty-text {
  font-size: 14px;
  color: #6b7280;
  font-weight: 500;
}

.empty-hint {
  font-size: 12px;
  color: #9ca3af;
  margin-top: 4px;
}

/* ========== 右侧地图区域 ========== */
.map-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  position: relative;
  min-width: 0;
}

.map-toolbar {
  display: flex;
  align-items: center;
  gap: 16px;
  background: white;
  padding: 10px;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.15);
  margin: 10px;
  z-index: 1000;
  flex-shrink: 0;
}

.legend {
  font-size: 12px;
  color: #666;
  flex-shrink: 0;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.legend-color {
  width: 16px;
  height: 4px;
  border-radius: 2px;
}

.toolbar-divider {
  width: 1px;
  height: 24px;
  background: #e5e7eb;
  flex-shrink: 0;
}

.layer-switcher {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.switcher-label {
  font-size: 12px;
  color: #6b7280;
  white-space: nowrap;
}

.map-container {
  flex: 1;
  min-height: 400px;
  background: #e8f0f8;
}

.info-popup {
  position: absolute;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: white;
  padding: 12px 16px;
  border-radius: 8px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.2);
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 12px;
}

.popup-title {
  font-weight: 600;
  color: #333;
}

.upload-form {
  padding: 8px 0;
}

.form-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-item label {
  font-weight: 500;
  color: #666;
  font-size: 14px;
}

.upload-tip {
  font-size: 12px;
  color: #9ca3af;
  margin-top: 4px;
}

.file-info {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  background: #f3f4f6;
  border-radius: 6px;
  margin-top: 8px;
  font-size: 13px;
  color: #374151;
}

.file-info .el-icon {
  font-size: 16px;
  color: #6b7280;
}

/* ========== 样式设置面板 ========== */
.style-panel {
  position: absolute;
  top: 52px;
  right: 10px;
  z-index: 1000;
  background: white;
  padding: 14px 16px;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0,0,0,0.15);
  min-width: 220px;
}

.style-row {
  margin-bottom: 12px;
}

.style-row:last-child {
  margin-bottom: 0;
}

.style-row label {
  display: block;
  font-size: 12px;
  color: #6b7280;
  margin-bottom: 4px;
  font-weight: 500;
}

.color-picker-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.color-input {
  width: 36px;
  height: 36px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  padding: 2px;
  cursor: pointer;
  background: none;
}

.color-value {
  font-size: 13px;
  color: #374151;
  font-family: monospace;
}

.range-input {
  width: 100%;
  height: 6px;
  -webkit-appearance: none;
  appearance: none;
  background: #e5e7eb;
  border-radius: 3px;
  outline: none;
  cursor: pointer;
}

.range-input::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #2563eb;
  border: 2px solid white;
  box-shadow: 0 1px 3px rgba(0,0,0,0.2);
  cursor: pointer;
}

</style>

