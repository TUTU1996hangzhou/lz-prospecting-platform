/**
 * useBoundaryUpload.js — 红线上传状态管理
 *
 * 封装上传全流程：选文件 → 即时解析 → 预览 → 确认上传
 * 状态机: idle → parsing → preview → uploading → success/error
 */

import { ref, computed, shallowRef } from 'vue'
import { parseGeoFile } from '../utils/geoParser.js'
import request from '../api/request.js'

// ==================== 状态机 ====================

/**
 * @param {object} options
 * @param {import('vue').Ref<Array>} options.existingBoundaries — 已有红线列表（用于检测覆盖）
 */
export function useBoundaryUpload({ existingBoundaries } = {}) {
  // ---- 核心状态 ----
  const projectId = ref('')
  const file = shallowRef(null)
  const parseResult = shallowRef(null)    // { geojson, metadata, format }
  const parseError = ref('')
  const uploadError = ref('')

  /** @type {'idle'|'parsing'|'preview'|'uploading'|'success'|'error'} */
  const phase = ref('idle')

  // ---- 计算属性 ----
  const metadata = computed(() => parseResult.value?.metadata || null)
  const fileName = computed(() => file.value?.name || '')

  /** 所选项目是否已有红线 */
  const willOverwrite = computed(() => {
    if (!existingBoundaries?.value || !projectId.value) return false
    return existingBoundaries.value.some(b => b.projectId === projectId.value)
  })

  /** 是否可以提交上传 */
  const canUpload = computed(() =>
    phase.value === 'preview' && projectId.value && parseResult.value
  )

  // ---- 方法 ----

  /** 选择文件后立即解析 */
  async function selectFile(rawFile) {
    // 重置
    parseError.value = ''
    uploadError.value = ''
    parseResult.value = null
    file.value = rawFile

    if (!rawFile) {
      phase.value = 'idle'
      return
    }

    phase.value = 'parsing'

    try {
      const result = await parseGeoFile(rawFile)
      parseResult.value = result
      phase.value = 'preview'
    } catch (err) {
      parseError.value = err.message || '文件解析失败'
      phase.value = 'error'
      // 保留 file 以便用户看到是哪个文件出错了
    }
  }

  /** 执行上传 */
  async function upload() {
    if (!canUpload.value) return

    phase.value = 'uploading'
    uploadError.value = ''

    try {
      const { geojson, metadata } = parseResult.value
      const fileData = file.value

      const data = await request({
        url: '/api/project-boundaries',
        method: 'post',
        data: {
          projectId: projectId.value,
          geometryJson: JSON.stringify(geojson),
          fileName: fileData.name,
          centroidLat: metadata.centroid ? metadata.centroid[1] : null,
          centroidLon: metadata.centroid ? metadata.centroid[0] : null,
          bounds: metadata.extent ? metadata.extent.join(',') : ''
        }
      })

      if (data.code === 200) {
        phase.value = 'success'
        return { success: true, centroid: metadata.centroid }
      } else {
        uploadError.value = data.message || '上传失败，服务器未返回成功状态'
        phase.value = 'error'
        return { success: false, message: data.message }
      }
    } catch (err) {
      uploadError.value = err.message || '网络错误，请检查连接后重试'
      phase.value = 'error'
      return { success: false, message: err.message }
    }
  }

  /** 重置所有状态 */
  function reset() {
    projectId.value = ''
    file.value = null
    parseResult.value = null
    parseError.value = ''
    uploadError.value = ''
    phase.value = 'idle'
  }

  // ---- 几何类型中文名映射 ----
  const geometryTypeLabels = {
    'Polygon': '多边形',
    'MultiPolygon': '多个多边形',
    'Point': '点',
    'MultiPoint': '多个点',
    'LineString': '线段',
    'MultiLineString': '多条线段',
    'GeometryCollection': '混合几何'
  }

  return {
    // 状态
    projectId,
    file,
    parseResult,
    parseError,
    uploadError,
    phase,
    // 计算
    metadata,
    fileName,
    willOverwrite,
    canUpload,
    // 方法
    selectFile,
    upload,
    reset,
    // 常量
    geometryTypeLabels
  }
}
