<!-- 项目导入弹窗 — Excel模板下载 + 上传导入 + 格式说明 -->
<script setup>
import { ref, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { importProjects } from '../api/project'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:visible', 'import-success'])

const dialogVisible = computed({
  get: () => props.visible,
  set: (val) => emit('update:visible', val)
})

const uploadLoading = ref(false)
const uploadRef = ref(null)
const currentFile = ref(null)
const importProgress = ref(0)
const importStatus = ref('')
const templateDownloading = ref(false)

// 下载导入模板
const handleDownloadTemplate = async () => {
  templateDownloading.value = true
  try {
    const link = document.createElement('a')
    link.href = '/api/project/template'
    link.download = '项目导入模板.xlsx'
    link.click()
    ElMessage.success('模板下载已开始')
  } catch (error) {
    console.error('下载模板失败:', error)
    ElMessage.error('下载模板失败，请重试')
  } finally {
    templateDownloading.value = false
  }
}

// 处理文件选择
const handleFileChange = (file) => {
  if (!file) return

  const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls')
  if (!isExcel) {
    ElMessage.error('只能上传 Excel 文件（.xlsx 或 .xls）')
    return false
  }

  const isLt10M = file.size / 1024 / 1024 < 10
  if (!isLt10M) {
    ElMessage.error('文件大小不能超过 10MB')
    return false
  }

  currentFile.value = file.raw
  return false
}

// 移除文件
const handleRemove = () => {
  currentFile.value = null
}

// 确认导入 — 直接上传文件到后端（真实上传进度）
const handleImport = async () => {
  if (!currentFile.value) {
    ElMessage.warning('请先选择要导入的 Excel 文件')
    return
  }

  try {
    await ElMessageBox.confirm(
      '确定要导入该项目数据吗？请确保文件格式与模板一致。',
      '确认导入',
      {
        confirmButtonText: '确定导入',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    uploadLoading.value = true
    importStatus.value = '正在上传...'

    const formData = new FormData()
    formData.append('file', currentFile.value)

    const res = await importProjects(formData, (progressEvent) => {
      // 真实上传进度
      if (progressEvent.total > 0) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total)
        importProgress.value = Math.min(percent, 99)
        importStatus.value = percent < 100 ? `正在上传... ${percent}%` : '正在处理...'
      }
    })

    importProgress.value = 100
    importStatus.value = '导入完成'
    uploadLoading.value = false

    if (res.code === 200) {
      const resultMsg = res.message || '导入完成'
      ElMessage.success(resultMsg)
      emit('import-success')
      handleClose()
    } else {
      ElMessage.error(res.message || '导入失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('导入失败:', error)
      ElMessage.error('导入失败：' + (error.message || '未知错误'))
    }
    uploadLoading.value = false
  }
}

// 关闭弹窗
const handleClose = () => {
  currentFile.value = null
  importProgress.value = 0
  importStatus.value = ''
  dialogVisible.value = false
}
</script>

<template>
  <el-dialog
    v-model="dialogVisible"
    title="导入项目数据"
    width="640px"
    :close-on-click-modal="false"
  >
    <div class="import-container">
      <!-- 步骤提示 -->
      <div class="import-steps">
        <div class="step-item">
          <span class="step-num">1</span>
          <span class="step-text">下载导入模板</span>
        </div>
        <div class="step-arrow">→</div>
        <div class="step-item">
          <span class="step-num">2</span>
          <span class="step-text">按模板格式填写数据</span>
        </div>
        <div class="step-arrow">→</div>
        <div class="step-item">
          <span class="step-num">3</span>
          <span class="step-text">上传填写好的文件</span>
        </div>
      </div>

      <!-- 下载模板 -->
      <div class="template-section">
        <div class="template-info">
          <el-icon :size="20"><Document /></el-icon>
          <div class="template-detail">
            <span class="template-name">项目导入模板.xlsx</span>
            <span class="template-desc">包含项目信息字段及字段说明，请按格式填写后上传</span>
          </div>
        </div>
        <el-button
          type="primary"
          plain
          :loading="templateDownloading"
          @click="handleDownloadTemplate"
        >
          <el-icon><Download /></el-icon>
          下载模板
        </el-button>
      </div>

      <!-- 文件上传区 -->
      <div class="upload-section">
        <el-upload
          ref="uploadRef"
          :auto-upload="false"
          :limit="1"
          accept=".xlsx,.xls"
          :on-change="handleFileChange"
          :on-remove="handleRemove"
          drag
        >
          <el-icon class="upload-icon"><UploadFilled /></el-icon>
          <div class="upload-text">
            <span>将 Excel 文件拖到此处，或点击选择文件</span>
            <span class="upload-tip">支持 .xlsx / .xls 格式，文件大小不超过 10MB</span>
          </div>
        </el-upload>
      </div>

      <!-- 格式说明 -->
      <div class="format-tips">
        <div class="tips-title">
          <el-icon :size="14"><InfoFilled /></el-icon>
          模板填写说明
        </div>
        <ul class="tips-list">
          <li>红色标记列为必填项：<b>项目名称、委托时间、面积</b></li>
          <li>日期格式：YYYY-MM-DD，如 2026-03-15</li>
          <li>项目类型：PROSPECTING（考古勘探）/ INSPECTION（考古检查）/ EXCAVATION（考古发掘）/ MONITORING（文物保护监测）</li>
          <li>紧急程度：1（普通）/ 2（重要）/ 3（紧急）</li>
          <li>所处阶段：1~10（合同待签订→踏勘待进行→踏勘已完成→进场待审批→勘探进行中→勘探已完成→报告待审核→报告已审批→结款待完成→已归档）</li>
          <li>金额单位：元（人民币）；面积单位：平方米</li>
        </ul>
      </div>

      <!-- 导入进度 -->
      <div v-if="importProgress > 0" class="progress-section">
        <el-progress
          :percentage="importProgress"
          :status="importProgress === 100 ? 'success' : undefined"
          :stroke-width="10"
        />
        <span class="progress-text">{{ importStatus }}</span>
      </div>
    </div>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button
        type="primary"
        :disabled="!currentFile"
        :loading="uploadLoading"
        @click="handleImport"
      >
        确认导入
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.import-container {
  /* Step indicator bar with glass treatment */
  .import-steps {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 16px 24px;
    background: hsl(0 0% 100% / 0.45);
    backdrop-filter: saturate(180%) blur(18px);
    -webkit-backdrop-filter: saturate(180%) blur(18px);
    border: 1px solid hsl(0 0% 100% / 0.50);
    box-shadow: var(--shadow-glass), var(--glass-inner-glow);
    border-radius: 14px;
    margin-bottom: 20px;

    .step-item {
      display: flex;
      align-items: center;
      gap: 8px;

      .step-num {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
        color: hsl(var(--primary-foreground));
        font-size: 13px;
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 8px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.30);
      }

      .step-text {
        font-size: 14px;
        color: hsl(var(--foreground));
        font-weight: 500;
      }
    }

    .step-arrow {
      color: hsl(var(--muted-foreground));
      font-size: 18px;
      opacity: 0.5;
    }
  }

  /* Template download section with glass border */
  .template-section {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 18px;
    background: hsl(0 0% 100% / 0.45);
    backdrop-filter: saturate(180%) blur(16px);
    -webkit-backdrop-filter: saturate(180%) blur(16px);
    border: 1px solid hsl(0 0% 100% / 0.50);
    box-shadow: var(--shadow-glass), var(--glass-inner-glow);
    border-radius: 14px;
    margin-bottom: 20px;

    .template-info {
      display: flex;
      align-items: center;
      gap: 12px;

      .el-icon {
        color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
      }

      .template-detail {
        display: flex;
        flex-direction: column;
        gap: 2px;

        .template-name {
          font-size: 14px;
          font-weight: 500;
          color: hsl(var(--foreground));
        }

        .template-desc {
          font-size: 12px;
          color: hsl(var(--muted-foreground));
        }
      }
    }
  }

  /* Upload zone with dashed glass border */
  .upload-section {
    margin-bottom: 16px;

    :deep(.el-upload) {
      width: 100%;
    }

    :deep(.el-upload-dragger) {
      background: hsl(0 0% 100% / 0.35);
      backdrop-filter: saturate(180%) blur(18px);
      -webkit-backdrop-filter: saturate(180%) blur(18px);
      border: 2px dashed hsl(0 0% 100% / 0.55);
      border-radius: 16px;
      padding: 32px 20px;
      transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: var(--glass-inner-glow);

      &:hover {
        border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.45);
        background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.04);
        box-shadow: var(--shadow-glass), var(--glass-inner-glow);
      }
    }

    .upload-icon {
      font-size: 48px;
      color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.40);
      margin-bottom: 12px;
    }

    .upload-text {
      display: flex;
      flex-direction: column;
      gap: 4px;
      color: hsl(var(--foreground));
      font-size: 14px;
    }

    .upload-tip {
      font-size: 12px;
      color: hsl(var(--muted-foreground));
    }
  }

  /* Format tips with warning-colored glass */
  .format-tips {
    padding: 14px 16px;
    background: hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.08);
    backdrop-filter: saturate(180%) blur(16px);
    -webkit-backdrop-filter: saturate(180%) blur(16px);
    border: 1px solid hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.18);
    border-radius: 12px;
    margin-bottom: 16px;
    box-shadow: var(--glass-inner-glow);

    .tips-title {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      font-weight: 600;
      color: hsl(var(--warning-h) 80% 35%);
      margin-bottom: 8px;
    }

    .tips-list {
      margin: 0;
      padding-left: 18px;
      font-size: 12px;
      color: hsl(var(--warning-h) 70% 30%);
      line-height: 2;

      b {
        color: hsl(var(--warning-h) 90% 40%);
      }
    }
  }

  /* Progress section with glass backing */
  .progress-section {
    margin-top: 16px;
    padding: 16px 20px;
    background: hsl(0 0% 100% / 0.40);
    backdrop-filter: saturate(180%) blur(16px);
    -webkit-backdrop-filter: saturate(180%) blur(16px);
    border: 1px solid hsl(0 0% 100% / 0.45);
    border-radius: 12px;
    box-shadow: var(--glass-inner-glow);

    .progress-text {
      display: block;
      text-align: center;
      margin-top: 8px;
      font-size: 12px;
      color: hsl(var(--muted-foreground));
    }
  }
}

/* Dark mode overrides */
:global(html.dark) {
  .import-container {
    .import-steps {
      background: hsl(230 25% 14% / 0.50);
      border-color: hsl(0 0% 100% / 0.06);

      .step-text {
        color: hsl(210 30% 90%);
      }

      .step-arrow {
        color: hsl(218 18% 40%);
      }
    }

    .template-section {
      background: hsl(230 25% 14% / 0.50);
      border-color: hsl(0 0% 100% / 0.06);

      .template-name {
        color: hsl(210 30% 90%);
      }

      .template-desc {
        color: hsl(218 18% 55%);
      }
    }

    .upload-section {
      :deep(.el-upload-dragger) {
        background: hsl(230 25% 12% / 0.50);
        border-color: hsl(0 0% 100% / 0.10);

        &:hover {
          border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.35);
          background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.06);
        }
      }

      .upload-text {
        color: hsl(210 30% 90%);
      }

      .upload-tip {
        color: hsl(218 18% 50%);
      }
    }

    .format-tips {
      background: hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.06);
      border-color: hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.12);

      .tips-title {
        color: hsl(var(--warning-h) 80% 65%);
      }

      .tips-list {
        color: hsl(var(--warning-h) 60% 60%);

        b {
          color: hsl(var(--warning-h) 80% 70%);
        }
      }
    }

    .progress-section {
      background: hsl(230 25% 14% / 0.50);
      border-color: hsl(0 0% 100% / 0.06);

      .progress-text {
        color: hsl(218 18% 55%);
      }
    }
  }
}
</style>
