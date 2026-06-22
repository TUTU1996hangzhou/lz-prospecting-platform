<template>
  <div class="ledger-page">
    <div class="page-header"><h2>🔄 流程节点台账</h2><p class="subtitle">项目全生命周期各阶段节点记录与跟踪</p></div>

    <div class="toolbar">
      <el-select v-model="filter.projectId" placeholder="选择项目" clearable filterable style="width: 280px">
        <el-option v-for="p in projectList" :key="p.projectId" :label="p.name" :value="p.projectId" />
      </el-select>
      <el-date-picker v-model="filter.dateRange" type="daterange" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD" />
      <el-button type="primary" @click="loadData">查询</el-button>
      <el-button @click="showDialog()">新增节点</el-button>
    </div>

    <el-table :data="tableData" v-loading="loading" stripe border>
      <el-table-column prop="project_id" label="项目ID" width="100" v-if="false" />
      <el-table-column prop="phase_name" label="阶段名称" width="140" />
      <el-table-column prop="phase_code" label="阶段编码" width="160" />
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.status === 'done' ? 'success' : row.status === 'pending' ? 'info' : 'warning'" size="small">
            {{ { pending: '待办', done: '已完成', skipped: '已跳过' }[row.status] || row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="planned_date" label="计划日期" width="120" />
      <el-table-column prop="actual_date" label="实际日期" width="120" />
      <el-table-column prop="operator" label="操作人" width="100" />
      <el-table-column prop="remark" label="备注" min-width="200" />
      <el-table-column label="操作" width="140" fixed="right">
        <template #default="{ row }">
          <el-button text size="small" @click="showDialog(row)">编辑</el-button>
          <el-popconfirm title="确定删除？" @confirm="handleDelete(row.id)"><template #reference><el-button text size="small" type="danger">删除</el-button></template></el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <div class="pager"><el-pagination background layout="total, prev, pager, next" :total="total" :page-size="50" v-model:current-page="page" @current-change="loadData" /></div>

    <el-dialog :title="editingId ? '编辑节点' : '新增节点'" v-model="dialogVisible" width="500px" @closed="resetForm">
      <el-form :model="form" label-width="100px">
        <el-form-item label="所属项目" v-if="!editingId"><el-select v-model="form.project_id" placeholder="选择项目" filterable style="width: 100%"><el-option v-for="p in projectList" :key="p.projectId" :label="p.name" :value="p.projectId" /></el-select></el-form-item>
        <el-form-item label="阶段名称"><el-input v-model="form.phase_name" /></el-form-item>
        <el-form-item label="阶段编码"><el-input v-model="form.phase_code" placeholder="如 CONTRACT_SIGN" /></el-form-item>
        <el-form-item label="状态"><el-select v-model="form.status"><el-option label="待办" value="pending" /><el-option label="已完成" value="done" /><el-option label="已跳过" value="skipped" /></el-select></el-form-item>
        <el-form-item label="计划日期"><el-date-picker v-model="form.planned_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" /></el-form-item>
        <el-form-item label="实际日期"><el-date-picker v-model="form.actual_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" /></el-form-item>
        <el-form-item label="操作人"><el-input v-model="form.operator" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="form.remark" type="textarea" :rows="3" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="dialogVisible = false">取消</el-button><el-button type="primary" @click="handleSave">{{ editingId ? '更新' : '创建' }}</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getProcessLedger, createProcessLedger, updateProcessLedger, deleteProcessLedger } from '@/api/ledger'
import { getProjectList } from '@/api/project'

const projectList = ref([])
const tableData = ref([])
const loading = ref(false)
const total = ref(0)
const page = ref(1)
const dialogVisible = ref(false)
const editingId = ref('')
const filter = reactive({ projectId: '', dateRange: [] })

const form = reactive({ project_id: '', phase_name: '', phase_code: '', status: 'pending', planned_date: '', actual_date: '', operator: '', remark: '' })

onMounted(async () => {
  try { const res = await getProjectList({ page: 1, pageSize: 999 }); projectList.value = res.data?.records || [] } catch {}
  loadData()
})

async function loadData() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: 50, projectId: filter.projectId || undefined }
    if (filter.dateRange?.length === 2) { params.startDate = filter.dateRange[0]; params.endDate = filter.dateRange[1] }
    const res = await getProcessLedger(params)
    tableData.value = res.data?.records || []
    total.value = res.data?.total || 0
  } finally { loading.value = false }
}

function showDialog(row) {
  if (row) {
    editingId.value = row.id
    Object.assign(form, { project_id: row.project_id, phase_name: row.phase_name, phase_code: row.phase_code, status: row.status, planned_date: row.planned_date, actual_date: row.actual_date, operator: row.operator, remark: row.remark })
  } else {
    editingId.value = ''
    resetForm()
  }
  dialogVisible.value = true
}

function resetForm() {
  Object.assign(form, { project_id: filter.projectId || '', phase_name: '', phase_code: '', status: 'pending', planned_date: '', actual_date: '', operator: '', remark: '' })
}

async function handleSave() {
  try {
    if (editingId.value) {
      await updateProcessLedger(editingId.value, { ...form })
    } else {
      await createProcessLedger({ ...form })
    }
    ElMessage.success(editingId.value ? '更新成功' : '创建成功')
    dialogVisible.value = false
    loadData()
  } catch { ElMessage.error('保存失败') }
}

async function handleDelete(id) { try { await deleteProcessLedger(id); ElMessage.success('已删除'); loadData() } catch { ElMessage.error('删除失败') } }
</script>

<style scoped>
.ledger-page { padding: 20px; }
.page-header h2 { margin: 0 0 4px; font-size: 22px; }
.subtitle { color: #909399; margin: 0 0 16px; font-size: 14px; }
.toolbar { margin-bottom: 16px; display: flex; gap: 8px; flex-wrap: wrap; }
.pager { margin-top: 16px; display: flex; justify-content: flex-end; }
</style>
