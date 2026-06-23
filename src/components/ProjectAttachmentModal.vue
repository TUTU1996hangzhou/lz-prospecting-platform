<!-- 附件管理弹窗 — 上传/下载/删除/验证/归档打包，含图片压缩+MD5校验 -->
<script setup>
import { ref, watch, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  getAttachmentList,
  uploadAttachment,
  deleteAttachment,
  downloadAttachment,
  exportAttachmentList,
  archiveAttachments,
  verifyAttachment,
  verifyAttachmentWithClient
} from '../api/attachment'
import { MATERIAL_LIST, ATTACHMENT_VERSION, ALLOWED_FILE_TYPES, FILE_SIZE_LIMITS, IMAGE_COMPRESS_CONFIG } from '../constants/project'
import { formatFileSize, formatDateTime, isImageFile, isPdfFile, downloadFile, computeSHA256 as computeMD5 } from '../utils/file'
import FilePreview from './FilePreview.vue'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  projectId: {
    type: String,
    default: ''
  },
  projectName: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['close', 'update:visible'])

// 是否有正在上传的文件
const hasUploadingFiles = computed(() => {
  return Object.values(uploadingFiles.value).some(list => list.length > 0)
})

// 正在上传的文件总数
const totalUploadingCount = computed(() => {
  return Object.values(uploadingFiles.value).reduce((sum, list) => sum + list.length, 0)
})

// 弹窗状态
const dialogVisible = ref(false)
const isMaximized = ref(false)
const dialogWidth = ref(1400)
const dialogHeight = ref(900)

// 当前选中版本（固定为当前版本，去掉旧版附件）
const currentVersion = ref(ATTACHMENT_VERSION.CURRENT)

// 左侧菜单选中项
const selectedCategory = ref('CONSTRUCTION_PROSPECTING')

// 附件列表数据
const attachmentList = ref([])

// 加载状态
const loading = ref(false)

// 上传进度跟踪 — 以 materialTypeId 为 key，记录正在上传的文件列表
const uploadingFiles = ref({})

// 上传相关
const uploadRef = ref(null)

// 文件预览相关
const previewVisible = ref(false)
const previewFileUrl = ref('')
const previewFileName = ref('')
const previewFileSize = ref(0)

// 项目类型菜单
const categoryMenu = [
  { id: 'PROSPECTING', name: '考古勘探项目' }
]

// 当前选中的材料类型ID（用于上传）
const currentUploadMaterialTypeId = ref(null)

// 监听visible变化
watch(() => props.visible, (val) => {
  dialogVisible.value = val
  if (val) {
    // 打开弹窗时获取数据
    fetchAttachmentList()
  }
}, { immediate: true })

// 监听内部dialogVisible变化
watch(dialogVisible, (val) => {
  emit('update:visible', val)
  if (!val) {
    emit('close')
  }
})

// 获取附件列表
const fetchAttachmentList = async () => {
  if (!props.projectId) return

  loading.value = true
  try {
    const res = await getAttachmentList(props.projectId, {
      projectCategory: selectedCategory.value,
      version: currentVersion.value
    })

    // 后端返回扁平附件数组，按 materialTypeId 分组
    const flatAttachments = res.data || []
    const groupedMap = {}
    flatAttachments.forEach(item => {
      const typeId = item.materialTypeId
      if (!groupedMap[typeId]) {
        groupedMap[typeId] = {
          materialTypeId: typeId,
          files: []
        }
      }
      groupedMap[typeId].files.push(item)
    })

    // 将返回的数据与材料清单合并
    attachmentList.value = MATERIAL_LIST.map(material => {
      const existingGroup = groupedMap[material.materialTypeId]
      return {
        ...material,
        files: existingGroup?.files || []
      }
    })
  } catch (error) {
    console.error('获取附件列表失败:', error)
    ElMessage.error('获取附件列表失败')
    attachmentList.value = MATERIAL_LIST.map(material => ({
      ...material,
      files: []
    }))
  } finally {
    loading.value = false
  }
}

// 切换项目类型
const handleCategoryChange = (categoryId) => {
  selectedCategory.value = categoryId
  fetchAttachmentList()
}

// 打开上传对话框
const handleOpenUpload = (materialTypeId) => {
  currentUploadMaterialTypeId.value = materialTypeId
  // 创建隐藏的input点击触发文件选择
  const input = document.createElement('input')
  input.type = 'file'
  input.multiple = true
  input.accept = '.pdf,.doc,.docx,.jpg,.jpeg'
  input.onchange = (e) => handleFileSelect(e, materialTypeId)
  input.click()
}

// 处理文件选择
const handleFileSelect = async (event, materialTypeId) => {
  const files = event.target.files
  if (!files || files.length === 0) return

  for (const file of files) {
    await uploadFile(file, materialTypeId)
  }
}

// 上传单个文件
const uploadFile = async (file, materialTypeId) => {
  const ext = '.' + file.name.split('.').pop().toLowerCase()

  // 验证文件类型
  if (!ALLOWED_FILE_TYPES.includes(ext)) {
    ElMessage.error(`${file.name} 不支持的文件格式，仅支持 PDF、doc、jpg`)
    return
  }

  // 验证文件大小
  const maxSize = FILE_SIZE_LIMITS[ext] || FILE_SIZE_LIMITS['.pdf']
  if (file.size > maxSize) {
    const maxSizeStr = formatFileSize(maxSize)
    ElMessage.error(`${file.name} 文件大小不能超过 ${maxSizeStr}`)
    return
  }

  // 图片压缩处理
  let fileToUpload = file
  if (['.jpg', '.jpeg'].includes(ext)) {
    try {
      fileToUpload = await compressImage(file)
      const originalSize = formatFileSize(file.size)
      const compressedSize = formatFileSize(fileToUpload.size)
      if (fileToUpload.size < file.size) {
        ElMessage.info(`${file.name}: ${originalSize} → ${compressedSize}`)
      }
    } catch (err) {
      console.error('图片压缩失败:', err)
      // 压缩失败仍使用原文件
    }
  }

  // 生成唯一上传ID
  const uploadId = Date.now() + '_' + Math.random().toString(36).slice(2, 8)

  // 初始化该 materialTypeId 的上传列表
  if (!uploadingFiles.value[materialTypeId]) {
    uploadingFiles.value[materialTypeId] = []
  }
  const uploadEntry = {
    uploadId,
    fileName: file.name,
    progress: 0,
    fileSize: fileToUpload.size
  }
  uploadingFiles.value[materialTypeId].push(uploadEntry)

  try {
    const formData = new FormData()
    formData.append('file', fileToUpload)
    formData.append('projectId', props.projectId)
    formData.append('materialTypeId', materialTypeId)
    formData.append('version', currentVersion.value)

    const res = await uploadAttachment(props.projectId, formData, (progressEvent) => {
      // 真实上传进度计算
      if (progressEvent.total > 0) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total)
        // 找到对应条目更新进度
        const entry = uploadingFiles.value[materialTypeId]?.find(e => e.uploadId === uploadId)
        if (entry) {
          entry.progress = Math.min(percent, 99) // 最多99%，完成后才设100
        }
      }
    })

    // 上传完成，设为100%
    const entry = uploadingFiles.value[materialTypeId]?.find(e => e.uploadId === uploadId)
    if (entry) {
      entry.progress = 100
    }

    // 检测重复文件（后端指纹去重）
    if (res.data?.duplicate) {
      const dup = res.data.existingFile
      ElMessage.warning({
        message: `文件重复：「${dup.fileName}」已在项目「${dup.projectName || dup.projectId}」中上传过（${dup.uploadTime}），已跳过`,
        duration: 5000
      })
      setTimeout(() => removeUploadEntry(materialTypeId, uploadId), 800)
      return
    }

    // 将上传成功的文件添加到列表
    const material = attachmentList.value.find(
      item => item.materialTypeId === materialTypeId
    )
    if (material) {
      material.files.push({
        fileId: res.data.fileId,
        fileName: res.data.fileName || file.name,
        fileSize: file.size,
        uploadTime: new Date().toISOString(),
        uploadUser: '当前用户',
        downloadUrl: res.data.downloadUrl
      })
    }

    ElMessage.success(`${file.name} 上传成功`)

    // 延迟移除上传进度条（让用户看到100%）
    setTimeout(() => {
      removeUploadEntry(materialTypeId, uploadId)
    }, 800)
  } catch (error) {
    console.error('上传失败:', error)
    ElMessage.error(`${file.name} 上传失败，请重试`)
    // 失败时移除进度条
    removeUploadEntry(materialTypeId, uploadId)
  }
}

// 移除上传进度条
const removeUploadEntry = (materialTypeId, uploadId) => {
  const list = uploadingFiles.value[materialTypeId]
  if (list) {
    const idx = list.findIndex(e => e.uploadId === uploadId)
    if (idx > -1) list.splice(idx, 1)
    // 如果列表为空，删除整个key
    if (list.length === 0) {
      delete uploadingFiles.value[materialTypeId]
    }
  }
}

// 图片压缩函数
const compressImage = async (file) => {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const objectUrl = URL.createObjectURL(file)

    img.onload = () => {
      try {
        // 计算压缩后的尺寸
        let { width, height } = img
        const { maxWidth, maxHeight, quality } = IMAGE_COMPRESS_CONFIG

        if (width > maxWidth) {
          height = (height * maxWidth) / width
          width = maxWidth
        }
        if (height > maxHeight) {
          width = (width * maxHeight) / height
          height = maxHeight
        }

        canvas.width = width
        canvas.height = height

        // 绘制并压缩
        ctx.drawImage(img, 0, 0, width, height)

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl)
            if (blob) {
              // 如果压缩后更大，使用原文件
              if (blob.size >= file.size) {
                resolve(file)
              } else {
                resolve(new File([blob], file.name, { type: file.type }))
              }
            } else {
              reject(new Error('压缩失败'))
            }
          },
          'image/jpeg',
          IMAGE_COMPRESS_CONFIG.quality
        )
      } catch (e) {
        URL.revokeObjectURL(objectUrl)
        reject(e)
      }
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('图片加载失败'))
    }
    img.src = objectUrl
  })
}

// 下载文件
const handleDownload = async (file) => {
  try {
    const res = await downloadAttachment(file.fileId)
    downloadFile(res, file.fileName)
    ElMessage.success('下载成功')
  } catch (error) {
    console.error('下载失败:', error)
    ElMessage.error('下载失败')
  }
}

// 删除文件
const handleDelete = async (file, material) => {
  try {
    await ElMessageBox.confirm(
      '确定要删除该文件吗？删除后无法恢复',
      '操作提示',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    await deleteAttachment(file.fileId)

    // 从列表中移除
    const index = material.files.findIndex(f => f.fileId === file.fileId)
    if (index > -1) {
      material.files.splice(index, 1)
    }

    ElMessage.success('删除成功')
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除失败:', error)
      ElMessage.error('删除失败')
    }
  }
}

// 预览文件
const handlePreview = (file) => {
  const fileType = isImageFile(file.fileName) ? 'image' : isPdfFile(file.fileName) ? 'pdf' : 'unsupported'

  if (fileType === 'unsupported') {
    ElMessage.info('该文件类型不支持预览，请下载后查看')
    return
  }

  // 没有下载URL时无法预览
  if (!file.downloadUrl) {
    ElMessage.info('文件URL不可用，无法预览')
    return
  }

  previewFileUrl.value = file.downloadUrl
  previewFileName.value = file.fileName
  previewFileSize.value = file.fileSize
  previewVisible.value = true
}

// 关闭预览
const handleClosePreview = () => {
  previewVisible.value = false
  previewFileUrl.value = ''
  previewFileName.value = ''
  previewFileSize.value = 0
}

// 导出附件清单
const handleExportList = async () => {
  try {
    const res = await exportAttachmentList(props.projectId, {
      projectCategory: selectedCategory.value,
      version: currentVersion.value
    })
    downloadFile(res, `${props.projectName}-附件清单.xlsx`)
    ElMessage.success('导出成功')
  } catch (error) {
    console.error('导出失败:', error)
    ElMessage.error('导出失败')
  }
}

// 一键归档
const handleArchive = async () => {
  try {
    const res = await archiveAttachments(props.projectId, {
      projectCategory: selectedCategory.value,
      version: currentVersion.value
    })
    downloadFile(res, `${props.projectName}-附件归档.zip`)
    ElMessage.success('归档成功')
  } catch (error) {
    console.error('归档失败:', error)
    ElMessage.error('归档失败')
  }
}

// 最小化
const handleMinimize = () => {
  dialogVisible.value = false
}

// 最大化/还原
const handleMaximize = () => {
  isMaximized.value = !isMaximized.value
}

// 关闭
const handleClose = () => {
  dialogVisible.value = false
}

// 验证文件完整性
const handleVerify = async (file) => {
  try {
    ElMessage.info('正在验证文件完整性...')

    // 获取服务器存储的MD5和大小信息
    const res = await verifyAttachment(file.fileId)

    if (res.code === 200 && res.data) {
      const { isValid, sizeMatch, storedMD5, currentMD5, storedSize, currentSize } = res.data

      if (isValid && sizeMatch) {
        ElMessage.success(`验证通过：文件完整未损坏`)
      } else {
        let msg = '验证结果：'
        if (!sizeMatch) msg += `文件大小不匹配（服务器: ${storedSize} bytes, 当前: ${currentSize} bytes）；`
        if (!isValid) msg += `MD5不一致（文件可能已损坏）`
        ElMessage.warning(msg)
      }
    } else {
      ElMessage.error('验证失败')
    }
  } catch (error) {
    console.error('验证失败:', error)
    ElMessage.error('验证失败')
  }
}

// 验证文件完整性（客户端计算MD5后比对）
const handleVerifyWithMD5 = async (file) => {
  try {
    ElMessage.info('正在计算文件MD5...')

    // 下载文件并计算MD5
    const res = await downloadAttachment(file.fileId)
    const clientMD5 = await computeMD5(res)
    const clientSize = res.size

    // 发送给服务器比对
    const verifyRes = await verifyAttachmentWithClient(file.fileId, clientMD5, clientSize)

    if (verifyRes.code === 200 && verifyRes.data) {
      const { match, md5Match, sizeMatch } = verifyRes.data

      if (match) {
        ElMessage.success(`验证通过：文件完整未损坏`)
      } else {
        let msg = '验证结果：'
        if (!sizeMatch) msg += `文件大小不匹配；`
        if (!md5Match) msg += `MD5不一致，文件可能已损坏`
        ElMessage.warning(msg)
      }
    }
  } catch (error) {
    console.error('验证失败:', error)
    ElMessage.error('验证失败')
  }
}
</script>

<template>
  <el-dialog
    v-model="dialogVisible"
    :title="`查看附件 - ${projectName}`"
    :width="isMaximized ? '100%' : dialogWidth + 'px'"
    :fullscreen="isMaximized"
    :close-on-click-modal="false"
    class="attachment-modal"
    @close="handleClose"
  >
    <!-- 顶部控制按钮 -->
    <template #header>
      <div class="modal-header">
        <span class="modal-title">查看附件 - {{ projectName }}</span>
        <div class="modal-controls">
          <el-button text @click="handleMinimize">－</el-button>
          <el-button text @click="handleMaximize">{{ isMaximized ? '还原' : '□' }}</el-button>
          <el-button text @click="handleClose">×</el-button>
        </div>
      </div>
    </template>

    <div class="attachment-content">
      <!-- 左侧分类导航 -->
      <div class="category-nav">
        <div class="nav-title">项目类型</div>
        <el-menu
          :default-active="selectedCategory"
          @select="handleCategoryChange"
        >
          <el-menu-item
            v-for="category in categoryMenu"
            :key="category.id"
            :index="category.id"
          >
            <el-icon><Document /></el-icon>
            <span>{{ category.name }}</span>
          </el-menu-item>
        </el-menu>
      </div>

      <!-- 右侧附件表格 -->
      <div class="attachment-main">
        <!-- 表格工具栏 -->
        <div class="table-toolbar">
          <el-button type="primary" @click="handleExportList">
            <el-icon><Download /></el-icon>
            导出附件清单
          </el-button>
          <el-button type="primary" @click="handleArchive">
            <el-icon><Folder /></el-icon>
            一键归档
          </el-button>
        </div>

        <!-- 附件表格 -->
        <div class="attachment-table-container">
          <el-table
            :data="attachmentList"
            :loading="loading"
            border
            height="100%"
            style="width: 100%"
          >
            <el-table-column prop="serialNo" label="序号" width="60" align="center" />

            <el-table-column prop="materialTypeName" label="上传申报材料类型" min-width="200">
              <template #default="{ row }">
                <div class="material-type">
                  <span class="type-name">{{ row.materialTypeName }}</span>
                  <el-tooltip :content="row.description" placement="top">
                    <el-icon><QuestionFilled /></el-icon>
                  </el-tooltip>
                </div>
              </template>
            </el-table-column>

            <el-table-column label="申报材料名称" min-width="400">
              <template #default="{ row }">
                <div class="file-list">
                  <!-- 文件列表 -->
                  <template v-if="row.files && row.files.length > 0">
                    <div
                      v-for="file in row.files"
                      :key="file.fileId"
                      class="file-item"
                    >
                      <span
                        class="file-name"
                        :title="`${file.fileName}\n大小: ${formatFileSize(file.fileSize)}\n上传时间: ${formatDateTime(file.uploadTime)}\n上传人: ${file.uploadUser}`"
                        @click="handlePreview(file)"
                      >
                        {{ file.fileName }}
                      </span>
                      <div class="file-actions">
                        <el-button type="primary" link @click="handleDownload(file)">下载</el-button>
                        <el-button type="success" link @click="handleVerify(file)">验证</el-button>
                        <el-button type="danger" link @click="handleDelete(file, row)">删除</el-button>
                      </div>
                    </div>
                  </template>
                  <span v-else class="no-file">暂无文件</span>

                  <!-- 上传进度条 -->
                  <template v-if="uploadingFiles[row.materialTypeId]?.length">
                    <div
                      v-for="entry in uploadingFiles[row.materialTypeId]"
                      :key="entry.uploadId"
                      class="upload-progress-item"
                    >
                      <div class="upload-progress-info">
                        <span class="upload-file-name">{{ entry.fileName }}</span>
                        <span class="upload-percent">{{ entry.progress }}%</span>
                      </div>
                      <el-progress
                        :percentage="entry.progress"
                        :status="entry.progress === 100 ? 'success' : undefined"
                        :stroke-width="6"
                        :show-text="false"
                      />
                    </div>
                  </template>

                  <!-- 上传按钮 -->
                  <el-button
                    type="primary"
                    link
                    class="upload-btn"
                    @click="handleOpenUpload(row.materialTypeId)"
                  >
                    <el-icon><Upload /></el-icon>
                    上传
                  </el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </div>
    </div>

    <!-- 全局上传状态提示 -->
    <div v-if="hasUploadingFiles" class="uploading-indicator">
      <el-icon class="is-loading"><Loading /></el-icon>
      正在上传 {{ totalUploadingCount }} 个文件...
    </div>
  </el-dialog>

  <!-- 文件预览弹窗 -->
  <FilePreview
    v-model:visible="previewVisible"
    :file-url="previewFileUrl"
    :file-name="previewFileName"
    :file-size="previewFileSize"
    @close="handleClosePreview"
  />
</template>

<style scoped lang="scss">
.attachment-modal {
  :deep(.el-dialog__header) {
    padding: 0;
    margin: 0;
  }

  :deep(.el-dialog__body) {
    padding: 0;
    height: calc(100% - 50px);
  }
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  border-bottom: 1px solid hsl(0 0% 100% / 0.40);
  background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.05);

  .modal-title {
    font-size: 16px;
    font-weight: 600;
    color: hsl(var(--foreground));
  }

  .modal-controls {
    display: flex;
    gap: 8px;
  }
}

.attachment-content {
  display: flex;
  height: calc(100% - 0px);
}

.category-nav {
  width: 220px;
  background: hsl(0 0% 100% / 0.45);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  border-right: 1px solid hsl(0 0% 100% / 0.45);
  flex-shrink: 0;

  .nav-title {
    padding: 16px;
    font-size: 14px;
    font-weight: 600;
    color: hsl(var(--foreground));
    border-bottom: 1px solid hsl(0 0% 100% / 0.40);
  }

  :deep(.el-menu) {
    border-right: none;
    background: transparent;
  }

  :deep(.el-menu-item) {
    transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);

    &.is-active {
      background-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
      color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    }

    &:hover {
      background-color: hsl(0 0% 100% / 0.35);
    }
  }
}

.attachment-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.02);
}

.table-toolbar {
  padding: 16px 20px;
  background: hsl(0 0% 100% / 0.40);
  backdrop-filter: saturate(180%) blur(16px);
  -webkit-backdrop-filter: saturate(180%) blur(16px);
  border-bottom: 1px solid hsl(0 0% 100% / 0.40);
  display: flex;
  gap: 12px;
  box-shadow: var(--glass-inner-glow);
}

.attachment-table-container {
  flex: 1;
  padding: 20px;
  overflow: hidden;

  :deep(.el-table) {
    border-radius: 16px;
    overflow: hidden;
  }
}

.material-type {
  display: flex;
  align-items: center;
  gap: 8px;

  .type-name {
    color: hsl(var(--foreground));
  }

  .el-icon {
    color: hsl(var(--muted-foreground));
  }
}

.file-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.file-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  background: hsl(0 0% 100% / 0.40);
  backdrop-filter: saturate(180%) blur(12px);
  -webkit-backdrop-filter: saturate(180%) blur(12px);
  border: 1px solid hsl(0 0% 100% / 0.45);
  border-radius: 10px;
  box-shadow: var(--glass-inner-glow);
  transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    box-shadow: var(--shadow-glass-hover), var(--glass-inner-glow);
    transform: translateY(-1px);
  }

  .file-name {
    color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    cursor: pointer;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 500;

    &:hover {
      text-decoration: underline;
    }
  }

  .file-actions {
    display: flex;
    gap: 8px;
    margin-left: 12px;
  }
}

.no-file {
  color: hsl(var(--muted-foreground));
  font-size: 13px;
  opacity: 0.7;
}

.upload-btn {
  margin-top: 8px;
  align-self: flex-start;
}

.upload-progress-item {
  padding: 10px 12px;
  background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.06);
  backdrop-filter: saturate(180%) blur(12px);
  -webkit-backdrop-filter: saturate(180%) blur(12px);
  border-radius: 10px;
  border: 1px solid hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.15);
  margin-top: 4px;
  box-shadow: var(--glass-inner-glow);

  .upload-progress-info {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 6px;

    .upload-file-name {
      font-size: 13px;
      color: hsl(var(--foreground));
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1;
      margin-right: 8px;
    }

    .upload-percent {
      font-size: 12px;
      font-weight: 600;
      color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
      flex-shrink: 0;
    }
  }

  :deep(.el-progress-bar__outer) {
    border-radius: 9999px;
  }

  :deep(.el-progress-bar__inner) {
    border-radius: 9999px;
    transition: width 0.3s ease;
  }
}

.uploading-indicator {
  position: absolute;
  bottom: 20px;
  right: 20px;
  padding: 12px 20px;
  background: hsl(0 0% 100% / 0.65);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 14px;
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
  display: flex;
  align-items: center;
  gap: 8px;
  color: hsl(var(--foreground));
  font-weight: 500;
}

/* Dark mode overrides */
:global(html.dark) {
  .modal-header {
    border-bottom-color: hsl(230 20% 22%);
    background: hsl(230 25% 12% / 0.50);

    .modal-title {
      color: hsl(210 40% 98%);
    }
  }

  .category-nav {
    background: hsl(230 25% 12% / 0.60);
    border-right-color: hsl(230 20% 20%);

    .nav-title {
      color: hsl(210 40% 98%);
      border-bottom-color: hsl(230 20% 20%);
    }

    :deep(.el-menu-item) {
      &.is-active {
        background-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.15);
        color: hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) + 10%));
      }

      &:hover {
        background-color: hsl(230 25% 18% / 0.50);
      }
    }
  }

  .attachment-main {
    background: hsl(230 25% 10%);
  }

  .table-toolbar {
    background: hsl(230 25% 14% / 0.50);
    border-bottom-color: hsl(230 20% 20%);
  }

  .material-type {
    .type-name {
      color: hsl(210 30% 90%);
    }
  }

  .file-item {
    background: hsl(230 25% 14% / 0.50);
    border-color: hsl(0 0% 100% / 0.06);

    .file-name {
      color: hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) + 12%));
    }
  }

  .no-file {
    color: hsl(218 18% 45%);
  }

  .upload-progress-item {
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.08);
    border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.20);

    .upload-file-name {
      color: hsl(210 30% 90%);
    }
  }

  .uploading-indicator {
    background: hsl(230 25% 14% / 0.80);
    border-color: hsl(0 0% 100% / 0.08);
    color: hsl(210 30% 90%);
  }
}
</style>
