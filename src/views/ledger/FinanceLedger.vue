<template>
  <div class="ledger-page">
    <div class="page-header"><h2>💰 财务收支台账</h2><p class="subtitle">项目经费收支明细与汇总</p></div>

    <div class="toolbar">
      <el-select v-model="filter.projectId" placeholder="选择项目" clearable filterable style="width: 280px">
        <el-option v-for="p in projectList" :key="p.projectId" :label="p.name" :value="p.projectId" />
      </el-select>
      <el-date-picker v-model="filter.dateRange" type="daterange" range-separator="至" start-placeholder="开始" end-placeholder="结束" value-format="YYYY-MM-DD" />
      <el-button type="primary" @click="loadData">查询</el-button>
      <el-button @click="showDialog()">新增记录</el-button>
    </div>

    <div class="summary-cards">
      <el-card shadow="hover"><div class="card-val income">¥{{ fmt(summary.totalIncome) }}</div><div class="card-label">总收入</div></el-card>
      <el-card shadow="hover"><div class="card-val expense">¥{{ fmt(summary.totalExpense) }}</div><div class="card-label">总支出</div></el-card>
      <el-card shadow="hover"><div class="card-val" :class="summary.balance >= 0 ? 'income' : 'expense'">¥{{ fmt(summary.balance) }}</div><div class="card-label">结余</div></el-card>
    </div>

    <el-table :data="tableData" v-loading="loading" stripe border>
      <el-table-column label="类型" width="80">
        <template #default="{ row }"><el-tag :type="row.entry_type === 'income' ? 'success' : 'danger'" size="small">{{ row.entry_type === 'income' ? '收入' : '支出' }}</el-tag></template>
      </el-table-column>
      <el-table-column prop="category" label="类别" width="100" />
      <el-table-column prop="amount" label="金额" width="120">
        <template #default="{ row }"><span :style="{ color: row.entry_type === 'income' ? '#67c23a' : '#f56c6c', fontWeight: 'bold' }">¥{{ fmt(row.amount) }}</span></template>
      </el-table-column>
      <el-table-column prop="entry_date" label="日期" width="120" />
      <el-table-column prop="payer_payee" label="收/付款方" min-width="160" />
      <el-table-column prop="payment_method" label="方式" width="100" />
      <el-table-column prop="invoice_no" label="发票号" width="140" />
      <el-table-column prop="remark" label="备注" min-width="200" />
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
        <el-form-item label="类型"><el-radio-group v-model="form.entry_type"><el-radio value="income">收入</el-radio><el-radio value="expense">支出</el-radio></el-radio-group></el-form-item>
        <el-form-item label="类别"><el-select v-model="form.category"><el-option v-for="c in categories" :key="c" :label="c" :value="c" /></el-select></el-form-item>
        <el-form-item label="金额"><el-input-number v-model="form.amount" :min="0" :precision="2" style="width: 100%" /></el-form-item>
        <el-form-item label="日期"><el-date-picker v-model="form.entry_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" /></el-form-item>
        <el-form-item label="收/付款方"><el-input v-model="form.payer_payee" /></el-form-item>
        <el-form-item label="支付方式"><el-select v-model="form.payment_method"><el-option v-for="m in methods" :key="m" :label="m" :value="m" /></el-select></el-form-item>
        <el-form-item label="发票号"><el-input v-model="form.invoice_no" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="form.remark" type="textarea" :rows="3" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="dialogVisible = false">取消</el-button><el-button type="primary" @click="handleSave">{{ editingId ? '更新' : '创建' }}</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getFinanceLedger, createFinanceLedger, updateFinanceLedger, deleteFinanceLedger } from '@/api/ledger'
import { getProjectList } from '@/api/project'

const categories = ['合同款', '人工费', '设备费', '差旅费', '材料费', '其他']
const methods = ['银行转账', '现金', '微信/支付宝', '其他']

const projectList = ref([])
const tableData = ref([])
const loading = ref(false)
const total = ref(0)
const page = ref(1)
const dialogVisible = ref(false)
const editingId = ref('')
const filter = reactive({ projectId: '', dateRange: [] })
const form = reactive({ project_id: '', entry_type: 'income', category: '合同款', amount: 0, entry_date: '', payer_payee: '', payment_method: '银行转账', invoice_no: '', remark: '' })

const summary = computed(() => {
  const income = tableData.value.filter(r => r.entry_type === 'income').reduce((s, r) => s + (r.amount || 0), 0)
  const expense = tableData.value.filter(r => r.entry_type === 'expense').reduce((s, r) => s + (r.amount || 0), 0)
  return { totalIncome: income, totalExpense: expense, balance: income - expense }
})

const fmt = (v) => (v || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

onMounted(async () => {
  try { const res = await getProjectList({ page: 1, pageSize: 999 }); projectList.value = res.data?.records || [] } catch {}
  loadData()
})

async function loadData() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: 50, projectId: filter.projectId || undefined }
    if (filter.dateRange?.length === 2) { params.startDate = filter.dateRange[0]; params.endDate = filter.dateRange[1] }
    const res = await getFinanceLedger(params)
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
  Object.assign(form, { project_id: filter.projectId || '', entry_type: 'income', category: '合同款', amount: 0, entry_date: '', payer_payee: '', payment_method: '银行转账', invoice_no: '', remark: '' })
}

async function handleSave() {
  try {
    const payload = { ...form }
    delete payload.project_id // 编辑时不更新 project_id
    if (editingId.value) { await updateFinanceLedger(editingId.value, editingId.value ? payload : form) }
    else { await createFinanceLedger({ ...form }) }
    ElMessage.success(editingId.value ? '更新成功' : '创建成功')
    dialogVisible.value = false
    loadData()
  } catch { ElMessage.error('保存失败') }
}

async function handleDelete(id) { try { await deleteFinanceLedger(id); ElMessage.success('已删除'); loadData() } catch { ElMessage.error('删除失败') } }
</script>

<style scoped>
.ledger-page { padding: 20px; }
.page-header h2 { margin: 0 0 4px; font-size: 22px; }
.subtitle { color: #909399; margin: 0 0 16px; font-size: 14px; }
.toolbar { margin-bottom: 16px; display: flex; gap: 8px; flex-wrap: wrap; }
.summary-cards { display: flex; gap: 16px; margin-bottom: 16px; }
.summary-cards .el-card { flex: 1; text-align: center; cursor: default; }
.card-val { font-size: 28px; font-weight: bold; }
.card-val.income { color: #67c23a; }
.card-val.expense { color: #f56c6c; }
.card-label { font-size: 13px; color: #909399; margin-top: 4px; }
.pager { margin-top: 16px; display: flex; justify-content: flex-end; }
</style>
