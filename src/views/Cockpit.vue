<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useProjectStore } from '../stores/project'
import { getProjectStatistics } from '../api/project'
import { PROJECT_PHASES } from '../constants/project'
import { Map, View, Overlay } from 'ol'
import TileLayer from 'ol/layer/Tile.js'
import XYZ from 'ol/source/XYZ.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import GeoJSON from 'ol/format/GeoJSON.js'
import { Style, Stroke, Fill, Text } from 'ol/style.js'
import { fromLonLat } from 'ol/proj.js'
import Feature from 'ol/Feature.js'
import Point from 'ol/geom/Point.js'
import 'ol/ol.css'
import * as echarts from 'echarts'
import dayjs from 'dayjs'

const TIANDITU_KEY = import.meta.env.VITE_TIANDITU_KEY || '35f4d7c361b0a5f7bfbbb509b2417386'
const TIANDITU_URL = 'https://t0.tianditu.gov.cn'
const ZHEJIANG_CENTER = fromLonLat([120.5, 29.5])

// 浙江省各地级市行政代码（用于加载区县级边界）
const ZHEJIANG_CITY_CODES = [
  330100, 330200, 330300, 330400, 330500, 330600,
  330700, 330800, 330900, 331000, 331100
]
const ADMIN_BOUNDARY_URL = 'https://geo.datav.aliyun.com/areas_v3/bound/330000_full.json'

const router = useRouter()
const projectStore = useProjectStore()
const loading = ref(false)
const currentTime = ref(dayjs().format('HH:mm:ss'))
let timeTimer = null

const mapContainer = ref(null)
const map = ref(null)
const chartDonut = ref(null)
const chartBar = ref(null)
let chartDonutInstance = null
let chartBarInstance = null

// 行政区划图层 - 省界粗红、市界中红、区县界细红
const boundarySource = new VectorSource()
const boundaryLayer = new VectorLayer({
  source: boundarySource,
  style: (feature) => {
    const level = feature.get('level')
    let width = 0.5
    if (level === 'city') width = 1.5
    if (level === 'province') width = 3
    return new Style({
      stroke: new Stroke({ color: '#FF3B30', width }),
      fill: new Fill({ color: 'rgba(255,59,48,0.02)' })
    })
  }
})

// 非标准行政区划名称到标准名称的映射
const DISTRICT_NAME_MAP = {
  '经济开发区': '婺城区'
}

// 按城市和区县聚合的项目数据
const cityProjectMap = ref({})
const districtProjectMap = ref({})

const buildProjectMaps = () => {
  const cityMap = {}
  const districtMap = {}

  projectStore.list.forEach(p => {
    const city = p.city || '未知'
    let district = (p.district || city)
    // 映射非标准区县名到标准行政名
    district = DISTRICT_NAME_MAP[district] || district

    // 城市级聚合
    if (!cityMap[city]) cityMap[city] = { projectCount: 0, totalArea: 0, exploredArea: 0 }
    cityMap[city].projectCount++
    cityMap[city].totalArea += (p.area || 0)
    cityMap[city].exploredArea += ((p.area || 0) * ((p.constructionProgress?.surveyProgress || 0) / 100))

    // 区县级聚合
    if (!districtMap[district]) districtMap[district] = { projectCount: 0, totalArea: 0, exploredArea: 0, city }
    districtMap[district].projectCount++
    districtMap[district].totalArea += (p.area || 0)
    districtMap[district].exploredArea += ((p.area || 0) * ((p.constructionProgress?.surveyProgress || 0) / 100))
  })

  cityProjectMap.value = cityMap
  districtProjectMap.value = districtMap
}

// 按城市分组的区县数据（供右侧面板展示）
const cityDistrictMap = computed(() => {
  const map = {}
  Object.entries(districtProjectMap.value).forEach(([district, data]) => {
    const city = data.city || '未知'
    if (!map[city]) map[city] = []
    map[city].push({ district, ...data })
  })
  return map
})

// 加载浙江省行政区划 GeoJSON（省界 + 所有区县界）
const loadAdminBoundaries = async () => {
  try {
    mapStatus.value = '① 加载省级边界...'
    try {
      const provRes = await fetch('https://geo.datav.aliyun.com/areas_v3/bound/330000.json')
      if (provRes.ok) {
        const provGeojson = await provRes.json()
        addFeaturesToSource(provGeojson, 'province')
        mapStatus.value = '① 省级边界 ✓'
      }
    } catch (e) { mapStatus.value = '① 省级边界 ✗' }

    mapStatus.value = '② 加载市级边界...'
    const cityRes = await fetch(ADMIN_BOUNDARY_URL)
    const cityGeojson = await cityRes.json()
    addFeaturesToSource(cityGeojson, 'city')
    mapStatus.value = `② 市级边界 ✓ (${cityGeojson.features.length}市)`

    mapStatus.value = '③ 加载区县级边界...'
    const districtPromises = ZHEJIANG_CITY_CODES.map(async (code) => {
      try {
        const res = await fetch(`https://geo.datav.aliyun.com/areas_v3/bound/${code}_full.json`)
        if (!res.ok) return null
        const data = await res.json()
        addFeaturesToSource(data, 'district')
        return data
      } catch (e) { return null }
    })
    const districtResults = await Promise.all(districtPromises)

    mapStatus.value = `④ 计算区县中心点...`
    // 从已加载的边界数据中找到各区县的几何中心
    const districtCenterMap = {}
    boundarySource.getFeatures().forEach(f => {
      const name = f.get('name')
      if (!name) return
      const geom = f.getGeometry()
      if (!geom) return
      const extent = geom.getExtent()
      const cx = (extent[0] + extent[2]) / 2
      const cy = (extent[1] + extent[3]) / 2
      districtCenterMap[name] = [cx, cy]
    })

    // 添加项目标注 - HTML Overlay，定位到各区县中心
    overlayTimer.value = setTimeout(() => {
      if (!map.value) return
      const districtData = districtProjectMap.value
      const keys = Object.keys(districtData)

      // 构建区县中心点索引（从已加载的行政边界计算）
      const centerMap = {}
      boundarySource.getFeatures().forEach(f => {
        const n = f.get('name')
        if (!n || centerMap[n]) return
        const extent = f.getGeometry().getExtent()
        centerMap[n] = [(extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2]
      })

      // 清除旧的 overlay
      projectOverlays.value.forEach(o => map.value.removeOverlay(o))
      projectOverlays.value = []

      keys.forEach((name) => {
        const data = districtData[name]
        // 获取中心点（找不到时用默认位置）
        let pos = centerMap[name]
        if (!pos) {
          // 尝试用 fromLonLat 转换一个近似坐标
          pos = fromLonLat([120.5, 29.3])
        }

        const el = document.createElement('div')
        el.innerHTML = `
          <div style="color:#fff;font-size:13px;font-weight:700;text-align:center;">${name}</div>
          <div style="color:#00D4FF;font-size:11px;text-align:center;margin-top:2px;">${data.projectCount}项 | ${Math.round(data.exploredArea).toLocaleString()}m²</div>
        `
        el.style.cssText = `
          background: rgba(0,20,50,0.85);
          border: 1.5px solid #00D4FF;
          border-radius: 8px;
          padding: 5px 10px;
          font-family: -apple-system, "PingFang SC", sans-serif;
          box-shadow: 0 3px 12px rgba(0,0,0,0.4);
          pointer-events: none;
          white-space: nowrap;
        `

        const overlay = new Overlay({
          element: el,
          positioning: 'center-center',
          stopEvent: false
        })
        overlay.setPosition(pos)
        map.value.addOverlay(overlay)
        projectOverlays.value.push(overlay)
      })
      mapStatus.value = `项目标注 ${keys.length}个 (各区县中心)`
    }, 100)
  } catch (e) {
    console.error('加载行政边界失败:', e)
    mapStatus.value = '❌ ' + e.message
  }
}

// 行政名称标注图层（只显示区县名称）
const nameSource = new VectorSource()
const nameLayer = new VectorLayer({
  source: nameSource,
  style: (feature) => {
    const isCity = feature.get('level') === 'city'
    return new Style({
      text: new Text({
        text: feature.get('name') || '',
        font: isCity ? 'bold 13px -apple-system, "PingFang SC", sans-serif' : '11px -apple-system, "PingFang SC", sans-serif',
        fill: new Fill({ color: isCity ? '#fff' : 'rgba(255,255,255,0.7)' }),
        stroke: new Stroke({ color: 'rgba(0,0,0,0.6)', width: isCity ? 4 : 3 }),
        textAlign: 'center',
        textBaseline: 'middle'
      })
    })
  }
})

// 项目标注 - 使用 HTML Overlay（保证可见）
const projectOverlays = ref([])
const overlayTimer = ref(null)

// 将 GeoJSON 要素添加到边界图层
let nameCount = 0
const addFeaturesToSource = (geojson, level) => {
  if (!geojson || !geojson.features) return
  geojson.features.forEach(f => {
    try {
      const name = f.properties?.name || ''
      // 边界要素
      const features = new GeoJSON().readFeatures(f, {
        dataProjection: 'EPSG:4326',
        featureProjection: 'EPSG:3857'
      })
      features.forEach(fe => {
        fe.set('level', level)
        fe.set('name', name)
        fe.set('adcode', f.properties?.adcode || '')
      })
      boundarySource.addFeatures(features)

      // 同时生成名称标注（取几何中心点）
      if (name) {
        const centroid = getCentroid(f.geometry)
        if (centroid) {
          const ptFeature = new GeoJSON().readFeatures({
            type: 'Feature', geometry: { type: 'Point', coordinates: centroid }
          }, { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' })[0]
          if (ptFeature) {
            ptFeature.set('name', name)
            ptFeature.set('level', level)
            nameSource.addFeatures(ptFeature)
            nameCount++
          }
        }
      }
    } catch (e) { /* 忽略单个要素错误 */ }
  })
}

// 简单计算多边形中心点
const getCentroid = (geometry) => {
  if (!geometry) return null
  const coords = geometry.type === 'Polygon' ? geometry.coordinates[0]
    : geometry.type === 'MultiPolygon' ? geometry.coordinates[0][0]
    : null
  if (!coords || !coords.length) return null
  let sumX = 0, sumY = 0
  coords.forEach(c => { sumX += c[0]; sumY += c[1] })
  return [sumX / coords.length, sumY / coords.length]
}

const mapStatus = ref('加载中...')

// 统计
const stats = ref({ total: 0, normal: 0, abnormal: 0, phaseStats: [], totalArea: 0, exploredArea: 0, totalAmount: 0, receivedAmount: 0, todayNew: 0, expiringCount: 0 })

const fetchStatistics = async () => {
  loading.value = true
  try { const res = await getProjectStatistics(); stats.value = res.data || res }
  catch (e) { console.error('获取统计数据失败:', e) }
  finally { loading.value = false }
}

const fetchProjectList = async () => {
  try {
    await projectStore.fetchAllProjects()
    buildProjectMaps()
  } catch (e) {}
}

const updateTime = () => { currentTime.value = dayjs().format('HH:mm:ss') }

const totalProjects = computed(() => stats.value.total)
const totalArea = computed(() => stats.value.totalArea)
const exploredArea = computed(() => stats.value.exploredArea)
const totalAmount = computed(() => stats.value.totalAmount)
const receivedAmount = computed(() => stats.value.receivedAmount)
const abnormalCount = computed(() => stats.value.abnormal)
const phaseStats = computed(() => stats.value.phaseStats || [])
const todayNewProjects = computed(() => stats.value.todayNew)
const expiringProjects = computed(() => stats.value.expiringCount)

const progressStats = computed(() => {
  const phases = phaseStats.value
  if (!phases.length) return { notStarted: 0, inProgress: 0, completed: 0 }
  const notStarted = (phases.find(p => p.phase === 1)?.count || 0)
  const completed = (phases.find(p => p.phase === 10)?.count || 0)
  const inProgress = totalProjects.value - notStarted - completed
  return { notStarted, inProgress: Math.max(0, inProgress), completed }
})

const completionRate = computed(() => totalProjects.value > 0 ? Math.round((progressStats.value.completed / totalProjects.value) * 100) : 0)

const projectsByPhase = computed(() => {
  const map = {
    1: { name: '合同签订', color: '#0AEFFF', projects: [] },
    2: { name: '现场踏勘', color: '#00E676', projects: [] },
    3: { name: '进场勘探', color: '#FFD740', projects: [] },
    4: { name: '报告审核', color: '#FF6E40', projects: [] },
    5: { name: '结款归档', color: '#FF4081', projects: [] }
  }
  projectStore.list.forEach(p => {
    const phase = p.processPhase || 1
    if (map[phase]) map[phase].projects.push(p)
  })
  return Object.values(map).filter(p => p.projects.length > 0)
})

const formatArea = (v) => v ? Number(v).toLocaleString() : '0'
const formatAmount = (v) => v ? Number(v).toLocaleString() : '0'
const handleProjectClick = (p) => router.push({ name: 'ProjectDetail', params: { id: p.projectId } })
const handleBack = () => router.push({ name: 'ProjectList' })

// ============ ECharts 图表 ============
const initCharts = () => {
  if (chartDonut.value) {
    chartDonutInstance = echarts.init(chartDonut.value)
    chartDonutInstance.setOption({
      tooltip: { trigger: 'item' },
      series: [{
        type: 'pie',
        radius: ['50%', '70%'],
        avoidLabelOverlap: false,
        label: { show: false },
        emphasis: { label: { show: false } },
        data: [
          { value: 1, name: '待开始', itemStyle: { color: '#3A3F4A' } },
          { value: 1, name: '进行中', itemStyle: { color: '#0A84FF' } },
          { value: 0, name: '已完成', itemStyle: { color: '#30D158' } }
        ]
      }]
    })
  }
  if (chartBar.value) {
    chartBarInstance = echarts.init(chartBar.value)
    chartBarInstance.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: 20, right: 10, top: 10, bottom: 25 },
      xAxis: { type: 'category', data: [], axisLabel: { color: 'rgba(255,255,255,0.4)', fontSize: 10 } },
      yAxis: { type: 'value', show: false },
      series: [{
        type: 'bar', data: [],
        barWidth: 12,
        itemStyle: { borderRadius: [4, 4, 0, 0] }
      }]
    })
  }
}

const updateCharts = () => {
  // 更新环形图
  if (chartDonutInstance) {
    chartDonutInstance.setOption({
      series: [{
        data: [
          { value: progressStats.value.notStarted, name: '待开始', itemStyle: { color: '#3A3F4A' } },
          { value: progressStats.value.inProgress, name: '进行中', itemStyle: { color: '#0A84FF' } },
          { value: progressStats.value.completed, name: '已完成', itemStyle: { color: '#30D158' } }
        ]
      }]
    })
  }
  // 更新柱状图
  if (chartBarInstance) {
    const phaseNames = ['合同签订', '现场踏勘', '进场勘探', '报告审核', '结款归档']
    const phaseColors = ['#0A84FF', '#30D158', '#FF9F0A', '#BF5AF2', '#FF375F']
    const phaseCounts = phaseNames.map(name => {
      const found = phaseStats.value.find(p => p.name === name)
      return found ? found.count : 0
    })
    chartBarInstance.setOption({
      xAxis: { data: phaseNames },
      series: [{
        data: phaseCounts.map((v, i) => ({ value: v, itemStyle: { color: phaseColors[i] } }))
      }]
    })
  }
}

onMounted(() => {
  document.documentElement.classList.add('cockpit-active')
  // 初始化地图
  map.value = new Map({
    target: mapContainer.value,
    layers: [
      new TileLayer({ source: new XYZ({ url: `${TIANDITU_URL}/DataServer?T=img_w&x={x}&y={y}&l={z}&tk=${TIANDITU_KEY}`, crossOrigin: 'anonymous' }) }),
      new TileLayer({ source: new XYZ({ url: `${TIANDITU_URL}/DataServer?T=cva_w&x={x}&y={y}&l={z}&tk=${TIANDITU_KEY}`, crossOrigin: 'anonymous' }), opacity: 0.5 }),
      boundaryLayer,
      nameLayer
    ],
    view: new View({ center: ZHEJIANG_CENTER, zoom: 8, maxZoom: 18, minZoom: 5, projection: 'EPSG:3857' }),
    controls: []
  })

  // 初始化 ECharts 图表
  initCharts()

  fetchStatistics().then(() => { updateCharts() })
  // 先加载项目列表，聚合城市数据，再加载行政边界和标注
  fetchProjectList().then(() => {
    loadAdminBoundaries()
    updateCharts()
  })

  timeTimer = setInterval(updateTime, 1000)
})

onUnmounted(() => {
  document.documentElement.classList.remove('cockpit-active')
  if (timeTimer) clearInterval(timeTimer)
  if (overlayTimer.value) clearTimeout(overlayTimer.value)
  // 清除地图 Overlay
  projectOverlays.value.forEach(o => { if (map.value) map.value.removeOverlay(o) })
  projectOverlays.value = []
  if (map.value) map.value.setTarget(null)
  if (chartDonutInstance) chartDonutInstance.dispose()
  if (chartBarInstance) chartBarInstance.dispose()
})
</script>

<template>
  <div class="cockpit">
    <div class="cockpit-bg"></div>

    <!-- 顶部导航 -->
    <header class="header">
      <div class="header-left">
        <button class="btn-back" @click="handleBack">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M19 12H5"/><polyline points="12 19 5 12 12 5"/></svg>
        </button>
        <div class="header-brand">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF3B30" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <span>浙江省勘探项目指挥舱</span>
        </div>
      </div>
      <div class="header-center">
        <span class="header-date">{{ dayjs().format('YYYY年MM月DD日') }}</span>
        <span class="header-time">{{ currentTime }}</span>
      </div>
      <div class="header-right">
        <div class="sys-status" :class="{ alert: abnormalCount > 0 }">
          <span class="sys-dot"></span>
          <span>{{ abnormalCount > 0 ? `${abnormalCount} 个异常` : '系统运行正常' }}</span>
        </div>
      </div>
    </header>

    <!-- 主体 -->
    <section class="body">
      <!-- 左侧面板 -->
      <aside class="col-left">
        <div class="panel">
          <div class="panel-title">业务核心指标</div>
          <div class="kpi-grid">
            <div class="kpi-card"><div class="kpi-val">{{ totalProjects }}</div><div class="kpi-lbl">项目总数</div></div>
            <div class="kpi-card"><div class="kpi-val green">{{ progressStats.completed }}</div><div class="kpi-lbl">已完成</div></div>
            <div class="kpi-card"><div class="kpi-val yellow">{{ completionRate }}%</div><div class="kpi-lbl">完成率</div></div>
            <div class="kpi-card"><div class="kpi-val cyan">{{ formatArea(totalArea) }}</div><div class="kpi-lbl">总面积(m²)</div></div>
            <div class="kpi-card"><div class="kpi-val">{{ formatAmount(totalAmount) }}</div><div class="kpi-lbl">合同金额(元)</div></div>
            <div class="kpi-card"><div class="kpi-val success">{{ formatAmount(receivedAmount) }}</div><div class="kpi-lbl">回款金额(元)</div></div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-title">今日动态</div>
          <div class="dyn-list">
            <div class="dyn-row"><span class="dyn-tag blue">+{{ todayNewProjects }}</span><span>今日新增项目</span></div>
            <div class="dyn-row"><span class="dyn-tag orange">{{ expiringProjects }}</span><span>即将到期</span></div>
            <div class="dyn-row"><span class="dyn-tag red">{{ abnormalCount }}</span><span>异常项目</span></div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-title">项目阶段</div>
          <div class="ph-bar-list">
            <div v-for="(p, i) in phaseStats" :key="i" class="ph-bar-row">
              <div class="ph-bar-label"><span class="ph-dot" :style="{ background: p.color || '#00D4FF' }"></span>{{ p.name }}</div>
              <div class="ph-bar-track"><div class="ph-bar-fill" :style="{ width: `${totalProjects > 0 ? (p.count/totalProjects)*100 : 0}%`, background: p.color || '#00D4FF' }"></div></div>
              <div class="ph-bar-pct">{{ totalProjects > 0 ? ((p.count/totalProjects)*100).toFixed(0) : 0 }}%</div>
            </div>
          </div>
        </div>
      </aside>

      <!-- 中间：地图 -->
      <main class="col-map">
        <div class="map-wrapper">
          <div ref="mapContainer" class="map-container"></div>
          <!-- 地图底部状态栏 -->
          <div class="map-status">
            <span>{{ mapStatus || '🗺️ 加载中...' }}</span>
          </div>
        </div>
      </main>

            <!-- 右侧面板 -->
      <aside class="col-right">
        <div class="panel">
          <div class="panel-title">项目进度</div>
          <div ref="chartDonut" style="height:160px;width:100%"></div>
        </div>
        <div class="panel">
          <div class="panel-title">阶段分布</div>
          <div ref="chartBar" style="height:160px;width:100%"></div>
        </div>
        <div class="panel">
          <div class="panel-title">区县项目分布</div>
          <div class="city-list">
            <template v-for="(districts, city) in cityDistrictMap" :key="city">
              <div class="city-group-header">{{ city.replace('市','') }}</div>
              <div v-for="d in districts" :key="d.district" class="city-row">
                <span class="city-name">{{ d.district }}</span>
                <span class="city-count">{{ d.projectCount }}项</span>
                <div class="city-bar-bg"><div class="city-bar-fill" :style="{ width: `${d.totalArea > 0 ? Math.min((d.exploredArea/d.totalArea)*100,100) : 0}%`, background: '#00D4FF' }"></div></div>
                <span class="city-area">{{ Math.round(d.exploredArea).toLocaleString() }}m²</span>
              </div>
            </template>
          </div>
        </div>

        <div class="panel">
          <div class="panel-title">近期项目</div>
          <div class="proj-list">
            <div v-for="p in projectStore.list.slice(0, 4)" :key="p.projectId" class="proj-row" @click="handleProjectClick(p)">
              <div class="proj-left">
                <div class="proj-name">{{ p.name }}</div>
                <div class="proj-meta">{{ p.city || '' }} · {{ (p.constructionProgress?.surveyProgress || 0).toFixed(0) }}%</div>
              </div>
              <div class="proj-right">
                <div class="proj-bar-bg"><div class="proj-bar-fill" :style="{ width: `${Math.min(p.constructionProgress?.surveyProgress || 0,100)}%` }"></div></div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </section>
  </div>
</template>

<style scoped>
.cockpit {
  position: fixed; inset: 0; z-index: 9999;
  display: flex; flex-direction: column;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', sans-serif;
  color: #fff; overflow: hidden;
}
.cockpit-bg { position: absolute; inset: 0; z-index: 0; background: radial-gradient(ellipse at 50% 0%, #0F2942 0%, #0A1628 50%, #060E18 100%); }

/* 顶部导航 */
.header {
  position: relative; z-index: 10; height: 52px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 20px; background: rgba(10,22,40,0.9); border-bottom: 1px solid rgba(255,59,48,0.1);
}
.header-left { display: flex; align-items: center; gap: 12px; }
.btn-back { width: 30px; height: 30px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.08); background: transparent; color: rgba(255,255,255,0.5); cursor: pointer; display: flex; align-items: center; justify-content: center; }
.btn-back:hover { background: rgba(255,59,48,0.1); border-color: rgba(255,59,48,0.3); color: #FF3B30; }
.header-brand { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 600; letter-spacing: 1px; }
.header-center { display: flex; align-items: baseline; gap: 16px; }
.header-date { font-size: 12px; color: rgba(255,255,255,0.35); }
.header-time { font-size: 22px; font-weight: 700; letter-spacing: 3px; font-variant-numeric: tabular-nums; color: #00D4FF; text-shadow: 0 0 16px rgba(0,212,255,0.25); }
.header-right { display: flex; align-items: center; }
.sys-status { display: flex; align-items: center; gap: 6px; font-size: 11px; color: #00E676; padding: 3px 12px; border-radius: 3px; border: 1px solid rgba(0,230,118,0.15); background: rgba(0,230,118,0.06); }
.sys-status.alert { color: #FF5252; border-color: rgba(255,82,82,0.2); background: rgba(255,82,82,0.08); }
.sys-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; box-shadow: 0 0 6px currentColor; }

/* 主体 */
.body { position: relative; z-index: 10; flex: 1; display: flex; gap: 10px; padding: 10px 14px 14px; min-height: 0; }
.col-left { width: 220px; display: flex; flex-direction: column; gap: 10px; flex-shrink: 0; }
.col-map { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.col-right { width: 250px; display: flex; flex-direction: column; gap: 10px; flex-shrink: 0; }

/* 面板 */
.panel { background: rgba(12,28,52,0.85); border: 1px solid rgba(0,212,255,0.08); border-radius: 6px; padding: 12px; }
.panel-title { font-size: 11px; font-weight: 600; color: rgba(255,255,255,0.45); margin-bottom: 10px; letter-spacing: 2px; text-transform: uppercase; display: flex; align-items: center; justify-content: space-between; }

/* KPI */
.kpi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.kpi-card { text-align: center; padding: 10px 6px; background: rgba(0,212,255,0.03); border: 1px solid rgba(0,212,255,0.05); border-radius: 4px; }
.kpi-val { font-size: 16px; font-weight: 700; letter-spacing: -0.02em; }
.kpi-val.cyan { color: #00D4FF; } .kpi-val.yellow { color: #FFD740; } .kpi-val.green { color: #00E676; } .kpi-val.success { color: #34C759; }
.kpi-lbl { font-size: 10px; color: rgba(255,255,255,0.3); margin-top: 3px; }

/* 今日动态 */
.dyn-list { display: flex; flex-direction: column; gap: 5px; }
.dyn-row { display: flex; align-items: center; gap: 8px; font-size: 12px; color: rgba(255,255,255,0.5); }
.dyn-tag { min-width: 30px; text-align: center; padding: 1px 6px; border-radius: 3px; font-size: 12px; font-weight: 700; }
.dyn-tag.blue { color: #00D4FF; background: rgba(0,212,255,0.08); }
.dyn-tag.orange { color: #FFD740; background: rgba(255,215,64,0.08); }
.dyn-tag.red { color: #FF5252; background: rgba(255,82,82,0.08); }

/* 阶段条 */
.ph-bar-list { display: flex; flex-direction: column; gap: 6px; }
.ph-bar-row { display: flex; align-items: center; gap: 6px; }
.ph-bar-label { width: 70px; display: flex; align-items: center; gap: 4px; font-size: 10px; color: rgba(255,255,255,0.45); flex-shrink: 0; }
.ph-dot { width: 5px; height: 5px; border-radius: 50%; flex-shrink: 0; }
.ph-bar-track { flex: 1; height: 4px; background: rgba(255,255,255,0.03); border-radius: 2px; overflow: hidden; }
.ph-bar-fill { height: 100%; border-radius: 2px; transition: width 0.4s; }
.ph-bar-pct { width: 26px; text-align: right; font-size: 10px; font-weight: 600; color: rgba(255,255,255,0.35); flex-shrink: 0; }

/* 地图 */
.map-wrapper { flex: 1; display: flex; flex-direction: column; position: relative; border: 1px solid rgba(255,59,48,0.12); border-radius: 6px; overflow: hidden; background: #0A1628; }
.map-container { flex: 1; min-height: 0; }
.map-container :deep(.ol-control) { display: none !important; }

.map-status {
  height: 26px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center; gap: 20px;
  background: rgba(0,0,0,0.4); border-top: 1px solid rgba(255,59,48,0.06);
  font-size: 10px; color: rgba(255,255,255,0.3);
}

/* 环形 */
.ring-box { display: flex; justify-content: center; margin-bottom: 10px; position: relative; }
.ring-svg { width: 90px; height: 90px; transform: rotate(-90deg); }
.ring-bg { fill: none; stroke: rgba(255,255,255,0.04); stroke-width: 8; }
.ring-fill { fill: none; stroke-width: 8; stroke-linecap: round; transition: stroke-dashoffset 0.6s; }
.ring-center { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; }
.ring-num { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
.ring-lbl { font-size: 9px; color: rgba(255,255,255,0.3); margin-top: 1px; }
.ring-legend { display: flex; flex-direction: column; gap: 4px; }
.rl-row { display: flex; align-items: center; gap: 6px; font-size: 10px; color: rgba(255,255,255,0.4); }
.rl-dot { width: 5px; height: 5px; border-radius: 50%; flex-shrink: 0; }

/* 地市列表 */
.city-list { display: flex; flex-direction: column; gap: 4px; }
.city-group-header { font-size: 10px; color: rgba(255,255,255,0.3); padding: 4px 2px 2px; border-bottom: 1px solid rgba(255,255,255,0.04); margin-bottom: 2px; }
.city-row { display: flex; align-items: center; gap: 4px; font-size: 10px; }
.city-name { width: 48px; color: rgba(255,255,255,0.5); flex-shrink: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.city-count { width: 24px; color: rgba(255,255,255,0.3); font-size: 9px; text-align: right; flex-shrink: 0; }
.city-bar-bg { flex: 1; height: 3px; background: rgba(255,255,255,0.03); border-radius: 2px; overflow: hidden; }
.city-bar-fill { height: 100%; border-radius: 2px; background: #00D4FF; }
.city-area { width: 52px; text-align: right; color: rgba(255,255,255,0.4); font-size: 9px; flex-shrink: 0; }

/* 项目列表 */
.proj-list { display: flex; flex-direction: column; gap: 1px; }
.proj-row { display: flex; align-items: center; gap: 6px; padding: 5px 6px; border-radius: 4px; cursor: pointer; transition: background 0.15s; }
.proj-row:hover { background: rgba(0,212,255,0.04); }
.proj-left { flex: 1; min-width: 0; }
.proj-name { font-size: 10px; font-weight: 500; color: rgba(255,255,255,0.7); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.proj-meta { font-size: 9px; color: rgba(255,255,255,0.2); margin-top: 1px; }
.proj-right { flex-shrink: 0; }
.proj-bar-bg { width: 40px; height: 3px; background: rgba(255,255,255,0.04); border-radius: 2px; overflow: hidden; }
.proj-bar-fill { height: 100%; border-radius: 2px; background: #00D4FF; transition: width 0.3s; }

/* 全屏 */
:global(.cockpit-active) { height: 100vh; overflow: hidden; }
:global(.cockpit-active) #app { height: 100%; overflow: hidden; }
</style>
