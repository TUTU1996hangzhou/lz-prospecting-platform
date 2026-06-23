<template>
  <div class="ledger-page">
    <div class="page-header">
      <h2>📋 归档材料台账</h2>
      <p class="subtitle">各项目 9 类标准归档材料的完整性一览</p>
    </div>

    <div class="toolbar">
      <el-select v-model="projectId" placeholder="全部项目" clearable filterable style="width: 280px" @change="loadData">
        <el-option v-for="p in projectList" :key="p.projectId" :label="p.name" :value="p.projectId" />
      </el-select>
      <el-button type="primary" @click="loadData">查询</el-button>
      <el-button @click="handleRefresh">刷新快照</el-button>
    </div>

    <div class="summary-cards">
      <el-card shadow="hover"><div class="card-val">{{ summary.complete }}</div><div class="card-label">齐全项目</div></el-card>
      <el-card shadow="hover"><div class="card-val">{{ summary.incomplete }}</div><div class="card-label">不完整项目</div></el-card>
      <el-card shadow="hover"><div class="card-val">{{ summary.avgRate }}%</div><div class="card-label">平均完成率</div></el-card>
    </div>

    <el-table :data="tableData" v-loading="loading" stripe border>
      <el-table-column prop="projectName" label="项目名称" min-width="180" />
      <el-table-column label="完成率" width="120">
        <template #default="{ row }">
          <el-progress :percentage="Math.round(row.uploadedMaterials / row.totalMaterials * 100)" :color="row.uploadedMaterials === row.totalMaterials ? '#67c23a' : '#e6a23c'" />
        </template>
      </el-table-column>
      <el-table-column label="材料详情" min-width="400">
        <template #default="{ row }">
          <el-tag v-for="d in row.details" :key="d.type" :type="d.complete ? 'success' : 'info'" size="small" style="margin: 2px">
            {{ typeNameMap[d.type] || d.type }}{{ d.complete ? ` (${d.count}个)` : ' ✗' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="missingMaterials" label="缺失" min-width="250">
        <template #default="{ row }">
          <span v-if="!row.missingMaterials" style="color: #67c23a">✓ 齐全</span>
          <span v-else style="color: #f56c6c">{{ row.missingMaterials.split(',').map(m => typeNameMap[m] || m).join('、') }}</span>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getArchiveCompleteness, refreshArchiveCompleteness } from '@/api/ledger'
import { getProjectList } from '@/api/project'

const typeNameMap = {
  CONTRACT_SIGN: '合同会签单', LEGAL_OPINION: '法律意见书',
  PROSPECTING_CONTRACT: '勘探合同', EXPLORATION_DIARY: '勘探日记',
  ACCEPTANCE_FORM: '验收单', PHOTO_ALBUM: '照片册',
  BOREHOLE_REGISTRY: '探孔登记表', EXPLORATION_REPORT: '勘探报告',
  ELECTRONIC_FILES: '电子文件'
}

const projectId = ref('')
const projectList = ref([])
const tableData = ref([])
const loading = ref(false)

const summary = computed(() => {
  const complete = tableData.value.filter(r => r.uploadedMaterials === r.totalMaterials).length
  const incomplete = tableData.value.length - complete
  const avgRate = tableData.value.length > 0
    ? Math.round(tableData.value.reduce((s, r) => s + r.uploadedMaterials / r.totalMaterials, 0) / tableData.value.length * 100)
    : 0
  return { complete, incomplete, avgRate }
})

onMounted(async () => {
  try { const res = await getProjectList({ page: 1, pageSize: 999 }); projectList.value = res.data?.records || [] } catch {}
  loadData()
})

async function loadData() {
  loading.value = true
  try {
    const res = await getArchiveCompleteness({ projectId: projectId.value || undefined })
    tableData.value = res.data?.records || []
  } finally { loading.value = false }
}

async function handleRefresh() {
  try {
    await refreshArchiveCompleteness()
    ElMessage.success('快照已刷新')
    loadData()
  } catch { ElMessage.error('刷新失败') }
}
</script>

<style scoped>
.ledger-page { padding: 20px; }
.page-header h2 { margin: 0 0 4px; font-size: 22px; }
.subtitle { color: #909399; margin: 0 0 16px; font-size: 14px; }
.toolbar { margin-bottom: 16px; display: flex; gap: 8px; }
.summary-cards { display: flex; gap: 16px; margin-bottom: 16px; }
.summary-cards .el-card { flex: 1; text-align: center; cursor: default; }
.card-val { font-size: 28px; font-weight: bold; color: #303133; }
.card-label { font-size: 13px; color: #909399; margin-top: 4px; }
</style>
