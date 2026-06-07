<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  getDictionaries, addDictionaryItem, updateDictionaryItem,
  deleteDictionaryItem, updateDictionarySort, updateDictTypeLabel, resetDictTypeLabel
} from '@/api/dictionary'

// ===== 状态 =====
const dictionaries = ref({})
const typeLabels = ref({})
const selectedDictType = ref('')
const dictLoading = ref(false)
const newDictLabel = ref('')
const newDictValue = ref('')
const editingDictItem = ref(null)
const editingTypeName = ref('')
const editingTypeValue = ref('')

// ===== 计算属性 =====
const dictTypeList = computed(() => Object.keys(dictionaries.value))
const currentDictItems = computed(() => dictionaries.value[selectedDictType.value] || [])

// ===== 数据加载 =====
const loadDictionaries = async () => {
  dictLoading.value = true
  try {
    const res = await getDictionaries()
    if (res.code === 200) {
      dictionaries.value = res.data || {}
      typeLabels.value = res.typeLabels || {}
      if (!selectedDictType.value && dictTypeList.value.length > 0) {
        selectedDictType.value = dictTypeList.value[0]
      }
    }
  } catch (e) {
    console.error('加载字典失败', e)
  } finally {
    dictLoading.value = false
  }
}

// ===== 类型别名 =====
const getTypeDisplayName = (type) => typeLabels.value[type] || type

const startEditTypeName = (type) => {
  editingTypeName.value = type
  editingTypeValue.value = getTypeDisplayName(type)
}

const saveTypeName = async () => {
  if (!editingTypeValue.value.trim()) { ElMessage.warning('名称不能为空'); return }
  if (editingTypeValue.value.trim() === editingTypeName.value) {
    try {
      await resetDictTypeLabel(editingTypeName.value)
      typeLabels.value[editingTypeName.value] = undefined
      ElMessage.success('已恢复默认名称')
    } catch { ElMessage.error('操作失败') }
    editingTypeName.value = ''
    return
  }
  try {
    await updateDictTypeLabel(editingTypeName.value, editingTypeValue.value.trim())
    typeLabels.value = { ...typeLabels.value, [editingTypeName.value]: editingTypeValue.value.trim() }
    ElMessage.success('名称已更新')
  } catch { ElMessage.error('更新失败') }
  editingTypeName.value = ''
}

const cancelEditTypeName = () => { editingTypeName.value = '' }

// ===== 字典项 CRUD =====
const handleAddDictItem = async () => {
  if (!newDictLabel.value.trim() || !newDictValue.value.trim()) { ElMessage.warning('标签和值不能为空'); return }
  try {
    const res = await addDictionaryItem({ dictType: selectedDictType.value, label: newDictLabel.value.trim(), value: newDictValue.value.trim() })
    if (res.code === 200) {
      ElMessage.success('添加成功')
      newDictLabel.value = ''; newDictValue.value = ''
      await loadDictionaries()
    }
  } catch { ElMessage.error('添加失败') }
}

const handleUpdateDictItem = async (item) => {
  if (!editingDictItem.value) return
  if (!editingDictItem.value.label?.trim() || !editingDictItem.value.value?.trim()) { ElMessage.warning('标签和值不能为空'); return }
  try {
    const res = await updateDictionaryItem(item.id, { label: editingDictItem.value.label, value: editingDictItem.value.value })
    if (res.code === 200) { ElMessage.success('更新成功'); editingDictItem.value = null; await loadDictionaries() }
  } catch { ElMessage.error('更新失败') }
}

const handleDeleteDictItem = async (item) => {
  try {
    await ElMessageBox.confirm(`确定删除 "${item.label}" 吗？`, '删除确认', { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' })
    const res = await deleteDictionaryItem(item.id)
    if (res.code === 200) { ElMessage.success('删除成功'); await loadDictionaries() }
  } catch (e) { if (e !== 'cancel') ElMessage.error('删除失败') }
}

const moveDictItem = async (index, direction) => {
  const items = [...currentDictItems.value]
  const targetIndex = direction === 'up' ? index - 1 : index + 1
  if (targetIndex < 0 || targetIndex >= items.length) return
  ;[items[index], items[targetIndex]] = [items[targetIndex], items[index]]
  try { await updateDictionarySort(selectedDictType.value, items); await loadDictionaries() }
  catch { ElMessage.error('排序更新失败') }
}

onMounted(() => { loadDictionaries() })
</script>

<template>
  <div class="tab-content" v-loading="dictLoading">
    <div class="dict-layout">
      <!-- 左侧：字典类型列表 -->
      <div class="dict-types-panel">
        <div class="panel-title">字典类型</div>
        <div class="dict-type-list">
          <div
            v-for="type in dictTypeList"
            :key="type"
            :class="['dict-type-item', { active: selectedDictType === type }]"
            @click="selectedDictType = type"
          >
            <template v-if="editingTypeName === type">
              <el-input v-model="editingTypeValue" size="small" class="type-edit-input"
                @click.stop @keyup.enter="saveTypeName" @keyup.escape="cancelEditTypeName" @blur="saveTypeName" />
            </template>
            <template v-else>
              <span class="type-name" @dblclick.stop="startEditTypeName(type)" title="双击编辑显示名称">{{ getTypeDisplayName(type) }}</span>
              <el-tag v-if="typeLabels[type]" size="small" type="warning" class="type-custom-badge" title="已自定义名称">已改</el-tag>
            </template>
            <el-tag size="small" type="info">{{ (dictionaries[type] || []).length }}</el-tag>
          </div>
        </div>
      </div>

      <!-- 右侧：字典项列表 -->
      <div class="dict-items-panel">
        <div class="panel-header"><h3>{{ selectedDictType || '请选择字典类型' }}</h3></div>
        <div class="add-dict-row" v-if="selectedDictType">
          <el-input v-model="newDictLabel" placeholder="显示标签" size="default" />
          <el-input v-model="newDictValue" placeholder="存储值" size="default" />
          <el-button type="primary" @click="handleAddDictItem"><el-icon style="margin-right:4px"><Plus /></el-icon>添加</el-button>
        </div>
        <div class="dict-items-list" v-if="selectedDictType">
          <div v-if="currentDictItems.length === 0" class="dict-empty"><el-empty description="暂无字典项" :image-size="80" /></div>
          <div v-for="(item, index) in currentDictItems" :key="item.id" class="dict-item-row">
            <template v-if="editingDictItem?.id === item.id">
              <el-input v-model="editingDictItem.label" size="small" style="width:140px" />
              <el-input v-model="editingDictItem.value" size="small" style="width:140px" />
              <div class="dict-item-actions">
                <el-button type="primary" size="small" link @click="handleUpdateDictItem(item)"><el-icon><Check /></el-icon></el-button>
                <el-button size="small" link @click="editingDictItem = null"><el-icon><Close /></el-icon></el-button>
              </div>
            </template>
            <template v-else>
              <span class="dict-item-label">{{ item.label }}</span>
              <span class="dict-item-value">{{ item.value }}</span>
              <div class="dict-item-actions">
                <el-button size="small" link @click="moveDictItem(index, 'up')" :disabled="index===0"><el-icon><Top /></el-icon></el-button>
                <el-button size="small" link @click="moveDictItem(index, 'down')" :disabled="index===currentDictItems.length-1"><el-icon><Bottom /></el-icon></el-button>
                <el-button type="primary" size="small" link @click="editingDictItem = { ...item }"><el-icon><Edit /></el-icon></el-button>
                <el-button type="danger" size="small" link @click="handleDeleteDictItem(item)"><el-icon><Delete /></el-icon></el-button>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.dict-layout { display: flex; gap: 16px; @media (max-width: 768px) { flex-direction: column; } }
.dict-types-panel { width: 220px; flex-shrink: 0; background: hsl(0 0% 100% / 0.45); backdrop-filter: saturate(180%) blur(24px); border-radius: 16px; border: 1px solid hsl(0 0% 100% / 0.55); overflow: hidden; @media (max-width: 768px) { width: 100%; } }
.panel-title { padding: 12px 16px; font-size: 13px; font-weight: 700; color: hsl(220 9% 55%); text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid hsl(220 13% 91% / 0.5); }
.dict-type-list { padding: 8px; }
.dict-type-item { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; border-radius: 12px; cursor: pointer; transition: all 0.15s ease; font-size: 14px; font-weight: 500; color: hsl(224 71% 4% / 0.6); gap: 6px; &:hover { background: hsl(220 13% 91% / 0.3); } &.active { background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.1); color: hsl(var(--primary-h) var(--primary-s) var(--primary-l)); } }
.type-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; &:hover { text-decoration: underline; text-decoration-style: dashed; } }
.dict-items-panel { flex: 1; min-width: 0; background: hsl(0 0% 100% / 0.45); backdrop-filter: saturate(180%) blur(24px); border-radius: 16px; border: 1px solid hsl(0 0% 100% / 0.55); padding: 16px; }
.panel-header h3 { font-size: 15px; font-weight: 700; margin: 0 0 12px; }
.add-dict-row { display: flex; gap: 8px; margin-bottom: 12px; }
.dict-item-row { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px; &:hover { background: hsl(220 13% 91% / 0.2); } }
.dict-item-label { flex: 1; font-weight: 600; font-size: 14px; }
.dict-item-value { color: hsl(220 9% 55%); font-size: 13px; font-family: monospace; }
.dict-item-actions { display: flex; gap: 2px; flex-shrink: 0; }
.dict-empty { padding: 40px 0; }
:global(html.dark) { .panel-title,.dict-item-value { color: hsl(218 18% 65%); } .panel-header h3,.dict-item-label { color: hsl(210 40% 98%); } }
</style>
