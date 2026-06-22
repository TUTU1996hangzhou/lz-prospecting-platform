<template>
  <div class="ledger-page">
    <div class="page-header"><h2>⛏️ 勘探数据台账</h2><p class="subtitle">探孔记录、地层描述、遗物发现等勘探技术数据</p></div>

    <div class="toolbar">
      <el-select v-model="filter.projectId" placeholder="选择项目" clearable filterable style="width: 280px">
        <el-option v-for="p in projectList" :key="p.projectId" :label="p.name" :value="p.projectId" />
      </el-select>
      <el-date-picker v-model="filter.dateRange" type="daterange" range-separator="至" start-placeholder="开始" end-placeholder="结束" value-format="YYYY-MM-DD" />
      <el-button type="primary" @click="loadData">查询</el-button>
      <el-button @click="showDialog()">新增记录</el-button>
    </div>

    <el-table :data="tableData" v-loading="loading" stripe border>
      <el-table-column prop="record_date" label="日期" width="120" />
      <el-table-column prop="borehole_no" label="探孔编号" width="120" />
      <el-table-column prop="stratum_desc" label="地层描述" min-width="200" />
      <el-table-column prop="depth" label="深度(m)" width="100" />
      <el-table-column prop="soil_type" label="土质类型" width="100" />
      <el-table-column prop="artifact_findings" label="遗物发现" min-width="200" />
      <el-table-column prop="weather" label="天气" width="80" />
      <el-table-column prop="recorder" label="记录人" width="100" />
      <el-table-column prop="remark" label="备注" min-width="150" />
      <el-table-column label="操作" width="140" fixed="right">
        <template #default="{ row }">
          <el-button text size="small" @click="showDialog(row)">编辑</el-button>
          <el-popconfirm title="确定删除？" @confirm="handleDelete(row.id)"><template #reference><el-button text size="small" type="danger">删除</el-button></template></el-popconfirm>
        </template>
      </el-table-column>
    </el-table>
    <div class="pager"><el-pagination background layout="total, prev, pager, next" :total="total" :page-size="50" v-model:current-page="page" @current-change="loadData" /></div>

    <el-dialog :title="editingId ? '编辑记录' : '新增记录'" v-model="dialogVisible" width="500px" @closed="resetForm">
      <el-form :model="form" label-width="100px">
        <el-form-item label="所属项目" v-if="!editingId"><el-select v-model="form.project_id" filterable style="width: 100%"><el-option v-for="p in projectList" :key="p.projectId" :label="p.name" :value="p.projectId" /></el-select></el-form-item>
        <el-form-item label="记录日期"><el-date-picker v-model="form.record_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" /></el-form-item>
        <el-form-item label="探孔编号"><el-input v-model="form.borehole_no" placeholder="如 BH-001" /></el-form-item>
        <el-form-item label="地层描述"><el-input v-model="form.stratum_desc" type="textarea" :rows="2" placeholder="如：表层耕土0-30cm，下为黄褐色黏土" /></el-form-item>
        <el-form-item label="深度(m)"><el-input-number v-model="form.depth" :min="0" :precision="2" style="width: 100%" /></el-form-item>
        <el-form-item label="土质类型"><el-select v-model="form.soil_type"><el-option v-for="s in soilTypes" :key="s" :label="s" :value="s" /></el-select></el-form-item>
        <el-form-item label="遗物发现"><el-input v-model="form.artifact_findings" type="textarea" :rows="2" placeholder="如：出土陶片3件、石器1件" /></el-form-item>
        <el-form-item label="天气"><el-select v-model="form.weather"><el-option v-for="w in weathers" :key="w" :label="w" :value="w" /></el-select></el-form-item>
        <el-form-item label="记录人"><el-input v-model="form.recorder" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="form.remark" type="textarea" :rows="2" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="dialogVisible = false">取消</el-button><el-button type="primary" @click="handleSave">{{ editingId ? '更新' : '创建' }}</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getExplorationLedger, createExplorationLedger, updateExplorationLedger, deleteExplorationLedger } from '@/api/ledger'
import { getProjectList } from '@/api/project'

const soilTypes = ['黏土', '粉质黏土', '砂质黏土', '淤泥', '砂土', '砾石层', '基岩', '杂填土', '耕土']
const weathers = ['晴', '多云', '阴', '小雨', '中雨', '大雨']

const projectList = ref([])
const tableData = ref([])
const loading = ref(false)
const total = ref(0)
const page = ref(1)
const dialogVisible = ref(false)
const editingId = ref('')
const filter = reactive({ projectId: '', dateRange: [] })
const form = reactive({ project_id: '', record_date: '', borehole_no: '', stratum_desc: '', depth: null, artifact_findings: '', soil_type: '黏土', weather: '晴', recorder: '', remark: '' })

onMounted(async () => {
  try { const res = await getProjectList({ page: 1, pageSize: 999 }); projectList.value = res.data?.records || [] } catch {}
  loadData()
})

async function loadData() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: 50, projectId: filter.projectId || undefined }
    if (filter.dateRange?.length === 2) { params.startDate = filter.dateRange[0]; params.endDate = filter.dateRange[1] }
    const res = await getExplorationLedger(params)
    tableData.value = res.data?.records || []
    total.value = res.data?.total || 0
  } finally { loading.value = false }
}

function showDialog(row) {
  if (row) { editingId.value = row.id; Object.assign(form, row) }
  else { editingId.value = ''; resetForm() }
  dialogVisible.value = true
}

function resetForm() {
  Object.assign(form, { project_id: filter.projectId || '', record_date: '', borehole_no: '', stratum_desc: '', depth: null, artifact_findings: '', soil_type: '黏土', weather: '晴', recorder: '', remark: '' })
}

async function handleSave() {
  try {
    if (editingId.value) {
      const { project_id, ...rest } = form
      await updateExplorationLedger(editingId.value, rest)
    } else {
      await createExplorationLedger({ ...form })
    }
    ElMessage.success(editingId.value ? '更新成功' : '创建成功')
    dialogVisible.value = false
    loadData()
  } catch { ElMessage.error('保存失败') }
}

async function handleDelete(id) { try { await deleteExplorationLedger(id); ElMessage.success('已删除'); loadData() } catch { ElMessage.error('删除失败') } }
</script>

<style scoped>
.ledger-page { padding: 20px; }
.page-header h2 { margin: 0 0 4px; font-size: 22px; }
.subtitle { color: #909399; margin: 0 0 16px; font-size: 14px; }
.toolbar { margin-bottom: 16px; display: flex; gap: 8px; flex-wrap: wrap; }
.pager { margin-top: 16px; display: flex; justify-content: flex-end; }
</style>
