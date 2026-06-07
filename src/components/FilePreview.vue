<!-- 文件预览弹窗 — 图片/PDF弹窗预览 -->
<script setup>
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { isImageFile, isPdfFile, formatFileSize } from '../utils/file'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  fileUrl: {
    type: String,
    default: ''
  },
  fileName: {
    type: String,
    default: ''
  },
  fileSize: {
    type: Number,
    default: 0
  }
})

const emit = defineEmits(['update:visible', 'close'])

const dialogVisible = computed({
  get: () => props.visible,
  set: (val) => emit('update:visible', val)
})

const loading = ref(false)
const previewError = ref(false)

// 文件类型判断
const fileType = computed(() => {
  if (isImageFile(props.fileName)) return 'image'
  if (isPdfFile(props.fileName)) return 'pdf'
  return 'unsupported'
})

const fileSizeFormatted = computed(() => formatFileSize(props.fileSize))

// 监听visible变化
watch(() => props.visible, (val) => {
  if (val) {
    loading.value = true
    previewError.value = false
  }
})

const handleLoad = () => {
  loading.value = false
}

const handleError = () => {
  loading.value = false
  previewError.value = true
}

const handleClose = () => {
  dialogVisible.value = false
  emit('close')
}
</script>

<template>
  <el-dialog
    v-model="dialogVisible"
    :title="fileName"
    width="900px"
    height="800px"
    class="file-preview-dialog"
    :close-on-click-modal="true"
    @close="handleClose"
  >
    <template #header>
      <div class="preview-header">
        <span class="file-name">{{ fileName }}</span>
        <span class="file-size">{{ fileSizeFormatted }}</span>
      </div>
    </template>

    <div class="preview-content">
      <!-- 图片预览 -->
      <div v-if="fileType === 'image'" class="image-preview">
        <div v-if="loading" class="preview-loading">
          <el-icon class="is-loading"><Loading /></el-icon>
          <span>加载中...</span>
        </div>
        <div v-if="previewError" class="preview-error">
          <el-icon><Warning /></el-icon>
          <span>图片加载失败</span>
        </div>
        <img
          v-show="!loading && !previewError"
          :src="fileUrl"
          :alt="fileName"
          @load="handleLoad"
          @error="handleError"
        />
      </div>

      <!-- PDF预览 -->
      <div v-else-if="fileType === 'pdf'" class="pdf-preview">
        <div v-if="loading" class="preview-loading">
          <el-icon class="is-loading"><Loading /></el-icon>
          <span>加载中...</span>
        </div>
        <iframe
          v-show="!loading"
          :src="fileUrl"
          class="pdf-iframe"
          @load="handleLoad"
          @error="handleError"
        />
      </div>

      <!-- 不支持的文件类型 -->
      <div v-else class="unsupported-preview">
        <el-icon :size="60"><Document /></el-icon>
        <p>该文件类型不支持在线预览</p>
        <p class="hint">请下载后查看</p>
      </div>
    </div>
  </el-dialog>
</template>

<style scoped lang="scss">
.file-preview-dialog {
  :deep(.el-dialog__header) {
    padding: 14px 24px;
    border-bottom: 1px solid hsl(0 0% 100% / 0.35);
    margin: 0;
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.05);
  }

  :deep(.el-dialog__body) {
    padding: 0;
  }

  :deep(.el-dialog__headerbtn) {
    top: 14px;
    right: 14px;
  }
}

.preview-header {
  display: flex;
  align-items: center;
  gap: 16px;

  .file-name {
    font-size: 16px;
    font-weight: 600;
    color: hsl(var(--foreground));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file-size {
    font-size: 13px;
    color: hsl(var(--muted-foreground));
  }
}

.preview-content {
  width: 100%;
  height: 70vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.03);
  overflow: hidden;
}

.image-preview {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;

  img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    border-radius: 4px;
  }
}

.pdf-preview {
  width: 100%;
  height: 100%;

  .pdf-iframe {
    width: 100%;
    height: 100%;
    border: none;
  }
}

.preview-loading,
.preview-error,
.unsupported-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: hsl(var(--muted-foreground));

  .el-icon {
    font-size: 48px;
    color: hsl(var(--muted-foreground));
    opacity: 0.6;
  }
}

.preview-error {
  color: hsl(var(--danger-h) var(--danger-s) var(--danger-l));
}

.hint {
  font-size: 13px;
  color: hsl(var(--muted-foreground));
}

/* Dark mode overrides */
:global(html.dark) {
  .file-preview-dialog {
    :deep(.el-dialog__header) {
      border-bottom-color: hsl(230 20% 22%);
      background: hsl(230 25% 12% / 0.5);
    }
  }

  .preview-content {
    background: hsl(230 25% 10%);
  }

  .preview-header {
    .file-name {
      color: hsl(210 40% 98%);
    }
    .file-size {
      color: hsl(218 18% 58%);
    }
  }

  .preview-loading,
  .preview-error,
  .unsupported-preview {
    color: hsl(218 18% 60%);

    .el-icon {
      color: hsl(218 18% 50%);
    }
  }

  .hint {
    color: hsl(218 18% 50%);
  }
}
</style>
