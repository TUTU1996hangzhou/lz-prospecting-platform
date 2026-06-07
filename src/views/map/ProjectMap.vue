<!-- 项目地图 — OpenLayers + 天地图底图 + 地块红线(shp/kml/kmz)上传与展示 -->
<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElButton, ElDialog, ElSelect, ElOption, ElInput } from 'element-plus'
import { Map, View } from 'ol'
import TileLayer from 'ol/layer/Tile.js'
import XYZ from 'ol/source/XYZ.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import GeoJSON from 'ol/format/GeoJSON.js'
import { Style, Stroke, Fill } from 'ol/style.js'
import { fromLonLat } from 'ol/proj.js'
import { useBoundaryUpload } from '../../composables/useBoundaryUpload.js'
import request from '../../api/request'
import { getProjectList } from '../../api/project'
import 'ol/ol.css'

const TIANDITU_KEY = import.meta.env.VITE_TIANDITU_KEY || '35f4d7c361b0a5f7bfbbb509b2417386'
const TIANDITU_URL = 'https://t0.tianditu.gov.cn'
const DEFAULT_CENTER = fromLonLat([120.2, 30.3]) // 浙江区域
const DEFAULT_ZOOM = 8

const ESRI_SATELLITE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'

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
const searchKeyword = ref('')
const baseLayerType = ref('tianditu') // tianditu | esri-satellite

// ---- 红线上传 ----
const upload = useBoundaryUpload({ existingBoundaries: boundaries })
const isDragover = ref(false)

// ---- 底图 ----
const baseLayerOptions = [
  { key: 'tianditu', label: '天地图卫星', icon: '🗺️' },
  { key: 'esri-satellite', label: 'Esri 卫星', icon: '🛰️' }
]

// 底图图层引用（初始化后赋值）
const baseLayers = {
  tianditu: { layers: [] },
  'esri-satellite': { layers: [] }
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
    const res = await request({ url: '/api/project-boundaries', method: 'get' })
    if (res.code === 200 && res.data) {
      boundaries.value = res.data
      updateMapLayers()
    }
  } catch (error) {
    console.error('获取边界失败:', error)
  }
}

// 获取所有项目（供上传对话框选择）
const fetchAllProjects = async () => {
  try {
    const res = await getProjectList({ pageSize: 9999 })
    const data = res.data || res
    allProjects.value = data.records || []
  } catch (error) {
    console.error('获取项目列表失败:', error)
  }
}

// 更新地图图层
const updateMapLayers = () => {
  if (!map.value) { console.warn('updateMapLayers: map not ready'); return }

  vectorSource.clear()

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

    map.value = new Map({
      target: mapContainer.value,
      layers: [tdtImg, tdtCva, esriSat, vectorLayer],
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

// ---- 上传对话框 ----

/** 打开上传对话框时初始化 */
const handleDialogOpen = () => {
  upload.reset()
  dialogVisible.value = true
}

/** 处理文件选择（来自拖拽或点击） */
const handleFileSelect = (rawFile) => {
  upload.selectFile(rawFile)
}

/** 确认上传 */
const handleUploadConfirm = async () => {
  const result = await upload.upload()
  if (result.success) {
    ElMessage.success(`${upload.parseResult.value.format.toUpperCase()} 红线上传成功`)
    dialogVisible.value = false
    fetchBoundaries()
    if (map.value) {
      map.value.getView().animate({
        center: fromLonLat(result.centroid || [120.2, 30.3]),
        zoom: 14,
        duration: 500
      })
    }
  } else {
    ElMessage.error(result.message || '上传失败')
  }
}

// 删除边界
const deleteBoundary = async (projectId) => {
  try {
    const res = await request({ url: `/api/project-boundaries/${projectId}`, method: 'delete' })
    if (res.code === 200) {
      ElMessage.success('红线已删除')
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
        <el-button type="primary" @click="handleDialogOpen">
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
    <el-dialog v-model="dialogVisible" title="上传项目红线" width="560px" @closed="upload.reset()">
      <!-- 步骤 1：选择项目 -->
      <div class="upload-section">
        <div class="upload-step-label">📋 选择项目</div>
        <el-select
          :model-value="upload.projectId.value"
          @update:model-value="upload.projectId.value = $event"
          placeholder="搜索并选择项目..."
          filterable
          style="width: 100%"
        >
          <el-option
            v-for="p in allProjects"
            :key="p.projectId"
            :label="(p.name || p.projectId) + (boundaries.some(b => b.projectId === p.projectId) ? ' ⚠️已有红线' : '')"
            :value="p.projectId"
          />
        </el-select>
      </div>

      <!-- 步骤 2：选择文件（拖拽上传区） -->
      <div class="upload-section">
        <div class="upload-step-label">📁 选择红线文件</div>

        <!-- 未选择文件：显示拖拽区 -->
        <div
          v-if="upload.phase.value === 'idle' || (upload.phase.value === 'error' && !upload.file.value)"
          class="drop-zone"
          :class="{ 'drop-zone--active': isDragover, 'drop-zone--error': upload.phase.value === 'error' && upload.parseError.value }"
          @dragover.prevent="isDragover = true; $event.dataTransfer.dropEffect = 'copy'"
          @dragleave.prevent="isDragover = false"
          @drop.prevent="(e) => { isDragover = false; const f = e.dataTransfer?.files?.[0]; f && handleFileSelect(f) }"
        >
          <div class="drop-zone-icon">📂</div>
          <div class="drop-zone-text">拖拽文件到此处，或点击下方按钮</div>
          <div class="drop-zone-hint">支持 .shp / .kml / .kmz / .geojson 格式</div>
          <input
            type="file"
            accept=".shp,.kml,.kmz,.geojson,.json"
            class="drop-zone-input"
            @change="(e) => { const f = e.target?.files?.[0]; f && handleFileSelect(f) }"
          />
        </div>

        <!-- 文件已选择：显示文件卡片 + 解析状态 -->
        <div v-else class="file-card" :class="'file-card--' + upload.phase.value">
          <div class="file-card-main">
            <span class="file-card-icon">
              {{ upload.phase.value === 'parsing' ? '⏳' : upload.phase.value === 'error' ? '❌' : '✅' }}
            </span>
            <div class="file-card-info">
              <div class="file-card-name">{{ upload.fileName.value }}</div>
              <div class="file-card-meta">
                <template v-if="upload.phase.value === 'parsing'">正在解析文件…</template>
                <template v-else-if="upload.phase.value === 'error'">{{ upload.parseError.value }}</template>
                <template v-else-if="upload.metadata.value">
                  {{ upload.metadata.value.featureCount }} 个要素 ·
                  {{ upload.metadata.value.geometryTypes.map(t => upload.geometryTypeLabels[t] || t).join('、') }}
                  <span v-if="upload.metadata.value.pointCount"> · {{ upload.metadata.value.pointCount }} 个坐标点</span>
                </template>
              </div>
            </div>
            <el-button
              v-if="upload.phase.value !== 'parsing'"
              size="small"
              type="danger"
              text
              @click="upload.reset(); dialogVisible = true"
            >
              移除
            </el-button>
          </div>
          <!-- 解析进度条 -->
          <div v-if="upload.phase.value === 'parsing'" class="file-card-progress">
            <div class="file-card-bar" />
          </div>
        </div>
      </div>

      <!-- 步骤 3：覆盖警告 -->
      <div v-if="upload.willOverwrite.value && upload.phase.value === 'preview'" class="upload-section upload-warning">
        ⚠️ 项目 <strong>{{ allProjects.find(p => p.projectId === upload.projectId.value)?.name || upload.projectId.value }}</strong> 已有红线数据，上传将<strong>覆盖</strong>原有红线。
      </div>

      <!-- 底部操作 -->
      <div class="upload-actions">
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button
          type="primary"
          :disabled="!upload.canUpload.value"
          :loading="upload.phase.value === 'uploading'"
          @click="handleUploadConfirm"
        >
          {{ upload.phase.value === 'uploading' ? '上传中…' : upload.willOverwrite.value ? '覆盖上传' : '确认上传' }}
        </el-button>
      </div>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.map-page {
  height: 100%;
  display: flex;
  position: relative;
}

/* ========== Left sidebar ========== */
.project-sidebar {
  width: 280px;
  min-width: 280px;
  background: hsl(0 0% 100% / 0.58);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border-right: 1px solid hsl(0 0% 100% / 0.50);
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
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
  font-size: 18px;
  font-weight: 800;
  color: hsl(224 71% 4%);
  letter-spacing: -0.02em;
}

.sidebar-count {
  font-size: 12px;
  color: hsl(220 9% 46%);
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
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  margin-bottom: 2px;

  &:hover {
    background: hsl(0 0% 100% / 0.45);
    transform: translateX(2px);
  }

  &.active {
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.08);
    box-shadow: inset 3px 0 0 hsl(var(--primary-h) var(--primary-s) var(--primary-l));
  }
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
  font-weight: 600;
  color: hsl(224 71% 4%);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-meta {
  font-size: 11px;
  color: hsl(220 9% 46%);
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
  color: hsl(220 9% 46%);
  font-weight: 500;
}

.empty-hint {
  font-size: 12px;
  color: hsl(220 9% 65%);
  margin-top: 4px;
}

/* ========== Right map area ========== */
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
  background: hsl(0 0% 100% / 0.65);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  padding: 10px 16px;
  border-radius: 16px;
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
  margin: 10px;
  z-index: 1000;
  flex-shrink: 0;
}

.legend {
  font-size: 12px;
  color: hsl(220 9% 46%);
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
  background: hsl(220 13% 91% / 0.50);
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
  color: hsl(220 9% 46%);
  white-space: nowrap;
}

.map-container {
  flex: 1;
  min-height: 400px;
  background: hsl(210 30% 94%);
}

.info-popup {
  position: absolute;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: hsl(0 0% 100% / 0.70);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  padding: 12px 16px;
  border-radius: 16px;
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 12px;
}

.popup-title {
  font-weight: 700;
  color: hsl(224 71% 4%);
}

/* ========== 上传对话框 ========== */
.upload-section {
  margin-bottom: 20px;
}

.upload-step-label {
  font-size: 14px;
  font-weight: 700;
  color: hsl(224 71% 4%);
  margin-bottom: 10px;
}

/* ---- 拖拽上传区 ---- */
.drop-zone {
  position: relative;
  border: 2px dashed hsl(220 13% 80%);
  border-radius: 16px;
  padding: 32px 20px;
  text-align: center;
  cursor: pointer;
  transition: all 0.2s ease;
  background: hsl(0 0% 100% / 0.25);

  &:hover,
  &--active {
    border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.04);
    transform: translateY(-1px);
  }

  &--error {
    border-color: hsl(4 90% 58%);
    background: hsl(4 90% 58% / 0.04);
  }
}

.drop-zone-icon {
  font-size: 36px;
  margin-bottom: 8px;
}

.drop-zone-text {
  font-size: 14px;
  font-weight: 600;
  color: hsl(224 71% 4%);
  margin-bottom: 4px;
}

.drop-zone-hint {
  font-size: 12px;
  color: hsl(220 9% 58%);
}

.drop-zone-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

/* ---- 文件卡片 ---- */
.file-card {
  border: 1px solid hsl(220 13% 91%);
  border-radius: 14px;
  padding: 14px;
  background: hsl(0 0% 100% / 0.35);
  transition: all 0.2s ease;

  &--parsing {
    border-color: hsl(48 89% 55% / 0.50);
    background: hsl(48 89% 55% / 0.05);
  }

  &--preview {
    border-color: hsl(142 52% 45% / 0.35);
    background: hsl(142 52% 45% / 0.04);
  }

  &--error {
    border-color: hsl(4 90% 58% / 0.35);
    background: hsl(4 90% 58% / 0.04);
  }
}

.file-card-main {
  display: flex;
  align-items: center;
  gap: 10px;
}

.file-card-icon {
  font-size: 22px;
  flex-shrink: 0;
}

.file-card-info {
  flex: 1;
  min-width: 0;
}

.file-card-name {
  font-size: 14px;
  font-weight: 600;
  color: hsl(224 71% 4%);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-card-meta {
  font-size: 12px;
  color: hsl(220 9% 46%);
  margin-top: 2px;
}

.file-card-progress {
  margin-top: 10px;
  height: 4px;
  background: hsl(220 13% 91% / 0.60);
  border-radius: 2px;
  overflow: hidden;
}

.file-card-bar {
  height: 100%;
  width: 60%;
  background: linear-gradient(90deg,
    hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.40),
    hsl(var(--primary-h) var(--primary-s) var(--primary-l))
  );
  border-radius: 2px;
  animation: bar-slide 1.2s ease-in-out infinite;
}

@keyframes bar-slide {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(260%); }
}

/* ---- 覆盖警告 ---- */
.upload-warning {
  padding: 12px 14px;
  background: hsl(36 100% 50% / 0.10);
  border: 1px solid hsl(36 100% 50% / 0.30);
  border-radius: 12px;
  font-size: 13px;
  color: hsl(30 75% 38%);
  line-height: 1.5;
}

/* ---- 底部按钮 ---- */
.upload-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 8px;
  padding-top: 6px;
  border-top: 1px solid hsl(220 13% 91% / 0.40);
}

/* ========== Style settings panel ========== */
.style-panel {
  position: absolute;
  top: 52px;
  right: 10px;
  z-index: 1000;
  background: hsl(0 0% 100% / 0.70);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  padding: 14px 16px;
  border-radius: 16px;
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
  min-width: 220px;
}

.style-row {
  margin-bottom: 12px;

  &:last-child {
    margin-bottom: 0;
  }

  label {
    display: block;
    font-size: 12px;
    color: hsl(220 9% 46%);
    margin-bottom: 4px;
    font-weight: 600;
  }
}

.color-picker-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.color-input {
  width: 36px;
  height: 36px;
  border: 1px solid hsl(220 13% 91% / 0.60);
  border-radius: 10px;
  padding: 2px;
  cursor: pointer;
  background: none;
}

.color-value {
  font-size: 13px;
  color: hsl(224 71% 4%);
  font-family: 'SF Mono', 'Consolas', monospace;
}

.range-input {
  width: 100%;
  height: 6px;
  -webkit-appearance: none;
  appearance: none;
  background: hsl(220 13% 91% / 0.60);
  border-radius: 3px;
  outline: none;
  cursor: pointer;

  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    border: 2px solid hsl(0 0% 100%);
    box-shadow: 0 1px 3px hsl(0 0% 0% / 0.20);
    cursor: pointer;
  }
}

// ========== Dark mode ==========
:global(html.dark) {
  .project-sidebar {
    background: var(--glass-bg);
    border-right-color: var(--glass-border);
  }

  .sidebar-title {
    color: hsl(210 40% 98%);
  }

  .sidebar-count {
    color: hsl(218 18% 58%);
  }

  .list-item {
    &:hover {
      background: hsl(0 0% 100% / 0.06);
    }

    &.active {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.12);
    }
  }

  .item-name {
    color: hsl(210 40% 98%);
  }

  .item-meta {
    color: hsl(218 18% 58%);
  }

  .map-toolbar {
    background: hsl(230 25% 14% / 0.65);
    border-color: var(--glass-border);
  }

  .info-popup {
    background: hsl(230 25% 14% / 0.70);
    border-color: var(--glass-border);
  }

  .popup-title {
    color: hsl(210 40% 98%);
  }

  .style-panel {
    background: hsl(230 25% 14% / 0.70);
    border-color: var(--glass-border);
  }

  .toolbar-divider {
    background: hsl(0 0% 100% / 0.10);
  }

  .legend {
    color: hsl(218 18% 58%);
  }

  .switcher-label {
    color: hsl(218 18% 58%);
  }

  .color-value {
    color: hsl(210 40% 98%);
  }

  .color-input {
    border-color: hsl(0 0% 100% / 0.10);
  }

  .range-input {
    background: hsl(0 0% 100% / 0.10);
  }

  .upload-step-label {
    color: hsl(210 40% 98%);
  }

  .drop-zone {
    border-color: hsl(0 0% 100% / 0.12);
    background: hsl(0 0% 100% / 0.03);

    &:hover,
    &--active {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.08);
    }

    &--error {
      background: hsl(4 90% 58% / 0.06);
    }
  }

  .drop-zone-text {
    color: hsl(210 40% 98%);
  }

  .drop-zone-hint {
    color: hsl(218 18% 45%);
  }

  .file-card {
    border-color: hsl(0 0% 100% / 0.10);
    background: hsl(0 0% 100% / 0.03);
  }

  .file-card-name {
    color: hsl(210 40% 98%);
  }

  .file-card-meta {
    color: hsl(218 18% 58%);
  }

  .file-card-progress {
    background: hsl(0 0% 100% / 0.08);
  }

  .upload-actions {
    border-top-color: hsl(0 0% 100% / 0.08);
  }
}
</style>

