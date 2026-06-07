<!-- 项目筛选组件 — 两行筛选条件 + 高级搜索 + 浙江省区县级联选择 -->
<script setup>
import { computed } from 'vue'

const props = defineProps({
  filterParams: {
    type: Object,
    required: true
  },
  dropdownOptions: {
    type: Object,
    default: () => ({})
  },
  dropdownLoading: {
    type: Object,
    default: () => ({})
  }
})

// 日期选择器快捷选项
const dateShortcuts = [
  { text: '今天', value: new Date() }
]

const emit = defineEmits([
  'update:filterParams',
  'search',
  'reset',
  'export'
])

const filterParams = computed({
  get: () => props.filterParams,
  set: (val) => emit('update:filterParams', val)
})

const handleSearch = () => {
  emit('search')
}

const handleReset = () => {
  emit('reset')
}

const handleExport = () => {
  emit('export')
}

const handleUnitSearch = (query) => {
  // 单位远程搜索逻辑（预留远程搜索接口）
}

// 浙江省全部 11 个地级市行政区划数据
const zhejiangRegions = [
  { value: '杭州市', label: '杭州市', children: [
    { value: '上城区', label: '上城区', children: [] }, { value: '西湖区', label: '西湖区', children: [] },
    { value: '拱墅区', label: '拱墅区', children: [] }, { value: '滨江区', label: '滨江区', children: [] },
    { value: '萧山区', label: '萧山区', children: [] }, { value: '余杭区', label: '余杭区', children: [] },
    { value: '临平区', label: '临平区', children: [] }, { value: '钱塘区', label: '钱塘区', children: [] },
    { value: '富阳区', label: '富阳区', children: [] }, { value: '临安区', label: '临安区', children: [] },
    { value: '桐庐县', label: '桐庐县', children: [] }, { value: '淳安县', label: '淳安县', children: [] }
  ]},
  { value: '宁波市', label: '宁波市', children: [
    { value: '海曙区', label: '海曙区', children: [] }, { value: '江北区', label: '江北区', children: [] },
    { value: '北仑区', label: '北仑区', children: [] }, { value: '镇海区', label: '镇海区', children: [] },
    { value: '鄞州区', label: '鄞州区', children: [] }, { value: '奉化区', label: '奉化区', children: [] },
    { value: '余姚市', label: '余姚市', children: [] }, { value: '慈溪市', label: '慈溪市', children: [] },
    { value: '宁海县', label: '宁海县', children: [] }, { value: '象山县', label: '象山县', children: [] }
  ]},
  { value: '温州市', label: '温州市', children: [
    { value: '鹿城区', label: '鹿城区', children: [] }, { value: '龙湾区', label: '龙湾区', children: [] },
    { value: '瓯海区', label: '瓯海区', children: [] }, { value: '洞头区', label: '洞头区', children: [] },
    { value: '瑞安市', label: '瑞安市', children: [] }, { value: '乐清市', label: '乐清市', children: [] },
    { value: '龙港市', label: '龙港市', children: [] }, { value: '永嘉县', label: '永嘉县', children: [] },
    { value: '平阳县', label: '平阳县', children: [] }, { value: '苍南县', label: '苍南县', children: [] },
    { value: '文成县', label: '文成县', children: [] }, { value: '泰顺县', label: '泰顺县', children: [] }
  ]},
  { value: '嘉兴市', label: '嘉兴市', children: [
    { value: '南湖区', label: '南湖区', children: [] }, { value: '秀洲区', label: '秀洲区', children: [] },
    { value: '海宁市', label: '海宁市', children: [] }, { value: '平湖市', label: '平湖市', children: [] },
    { value: '桐乡市', label: '桐乡市', children: [] }, { value: '嘉善县', label: '嘉善县', children: [] },
    { value: '海盐县', label: '海盐县', children: [] }
  ]},
  { value: '湖州市', label: '湖州市', children: [
    { value: '吴兴区', label: '吴兴区', children: [] }, { value: '南浔区', label: '南浔区', children: [] },
    { value: '德清县', label: '德清县', children: [] }, { value: '长兴县', label: '长兴县', children: [] },
    { value: '安吉县', label: '安吉县', children: [] }
  ]},
  { value: '绍兴市', label: '绍兴市', children: [
    { value: '越城区', label: '越城区', children: [] }, { value: '柯桥区', label: '柯桥区', children: [] },
    { value: '上虞区', label: '上虞区', children: [] }, { value: '诸暨市', label: '诸暨市', children: [] },
    { value: '嵊州市', label: '嵊州市', children: [] }, { value: '新昌县', label: '新昌县', children: [] }
  ]},
  { value: '金华市', label: '金华市', children: [
    { value: '婺城区', label: '婺城区', children: [] }, { value: '金东区', label: '金东区', children: [] },
    { value: '兰溪市', label: '兰溪市', children: [] }, { value: '义乌市', label: '义乌市', children: [] },
    { value: '东阳市', label: '东阳市', children: [] }, { value: '永康市', label: '永康市', children: [] },
    { value: '浦江县', label: '浦江县', children: [] }, { value: '武义县', label: '武义县', children: [] },
    { value: '磐安县', label: '磐安县', children: [] }
  ]},
  { value: '衢州市', label: '衢州市', children: [
    { value: '柯城区', label: '柯城区', children: [] }, { value: '衢江区', label: '衢江区', children: [] },
    { value: '江山市', label: '江山市', children: [] }, { value: '常山县', label: '常山县', children: [] },
    { value: '开化县', label: '开化县', children: [] }, { value: '龙游县', label: '龙游县', children: [] }
  ]},
  { value: '舟山市', label: '舟山市', children: [
    { value: '定海区', label: '定海区', children: [] }, { value: '普陀区', label: '普陀区', children: [] },
    { value: '岱山县', label: '岱山县', children: [] }, { value: '嵊泗县', label: '嵊泗县', children: [] }
  ]},
  { value: '台州市', label: '台州市', children: [
    { value: '椒江区', label: '椒江区', children: [] }, { value: '黄岩区', label: '黄岩区', children: [] },
    { value: '路桥区', label: '路桥区', children: [] }, { value: '温岭市', label: '温岭市', children: [] },
    { value: '临海市', label: '临海市', children: [] }, { value: '玉环市', label: '玉环市', children: [] },
    { value: '三门县', label: '三门县', children: [] }, { value: '天台县', label: '天台县', children: [] },
    { value: '仙居县', label: '仙居县', children: [] }
  ]},
  { value: '丽水市', label: '丽水市', children: [
    { value: '莲都区', label: '莲都区', children: [] }, { value: '龙泉市', label: '龙泉市', children: [] },
    { value: '青田县', label: '青田县', children: [] }, { value: '缙云县', label: '缙云县', children: [] },
    { value: '遂昌县', label: '遂昌县', children: [] }, { value: '松阳县', label: '松阳县', children: [] },
    { value: '云和县', label: '云和县', children: [] }, { value: '庆元县', label: '庆元县', children: [] },
    { value: '景宁畲族自治县', label: '景宁畲族自治县', children: [] }
  ]}
]
</script>

<template>
  <div class="filter-container">
    <!-- 第一行筛选条件 -->
    <div class="filter-row">
      <!-- 模糊搜索 -->
      <div class="filter-item">
        <span class="filter-label">模糊搜索：</span>
        <el-input
          v-model="filterParams.keyword"
          placeholder="搜索项目名称"
          clearable
          class="filter-input"
          @keyup.enter="handleSearch"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
      </div>

      <!-- 项目人员 -->
      <div class="filter-item">
        <span class="filter-label">项目人员：</span>
        <el-input
          v-model="filterParams.personnel"
          placeholder="请输入项目人员"
          clearable
          class="filter-input"
        />
      </div>

      <!-- 委托时间 -->
      <div class="filter-item">
        <span class="filter-label">委托时间：</span>
        <el-date-picker
          v-model="filterParams.commissionStartTime"
          type="date"
          placeholder="开始日期"
          class="filter-date"
          format="YYYY/MM/DD"
          value-format="YYYY-MM-DD"
          :shortcuts="dateShortcuts"
        />
        <span class="date-separator">至</span>
        <el-date-picker
          v-model="filterParams.commissionEndTime"
          type="date"
          placeholder="结束日期"
          class="filter-date"
          format="YYYY/MM/DD"
          value-format="YYYY-MM-DD"
          :shortcuts="dateShortcuts"
        />
      </div>
    </div>

    <!-- 第二行筛选条件 -->
    <div class="filter-row">
      <!-- 委托单位 -->
      <div class="filter-item">
        <span class="filter-label">委托单位：</span>
        <el-input
          v-model="filterParams.entrustingUnit"
          placeholder="请输入委托单位"
          clearable
          class="filter-input"
        />
      </div>

      <!-- 所在区域 -->
      <div class="filter-item">
        <span class="filter-label">所在区域：</span>
        <el-cascader
          v-model="filterParams.location"
          :options="zhejiangRegions"
          clearable
          placeholder="请选择省市区"
          class="filter-cascader"
          :props="{ expandTrigger: 'hover', label: 'label', value: 'value' }"
        />
      </div>

      <!-- 最新事件 -->
      <div class="filter-item">
        <span class="filter-label">最新事件：</span>
        <el-select
          v-model="filterParams.events"
          multiple
          collapse-tags
          collapse-tags-tooltip
          clearable
          placeholder="请选择事件类型"
          class="filter-select"
        >
          <el-option
            v-for="event in dropdownOptions.eventArr"
            :key="event"
            :label="event"
            :value="event"
          />
        </el-select>
      </div>

      <!-- 项目类型 -->
      <div class="filter-item">
        <span class="filter-label">项目类型：</span>
        <el-select
          v-model="filterParams.type"
          clearable
          placeholder="请选择项目类型"
          class="filter-select"
          :loading="dropdownLoading.type"
        >
          <el-option
            v-for="type in dropdownOptions.typeArr"
            :key="type.id"
            :label="type.name"
            :value="type.id"
          />
        </el-select>
      </div>

      <!-- 项目状态 -->
      <div class="filter-item">
        <span class="filter-label">项目状态：</span>
        <el-radio-group v-model="filterParams.status" class="filter-radio">
          <el-radio-button value="all">全部</el-radio-button>
          <el-radio-button value="true">正常</el-radio-button>
          <el-radio-button value="false">异常</el-radio-button>
        </el-radio-group>
      </div>
    </div>

    <!-- 操作按钮 -->
    <div class="filter-actions">
      <el-button type="primary" @click="handleSearch">
        <el-icon><Search /></el-icon>
        查询
      </el-button>
      <el-button @click="handleExport">
        <el-icon><Download /></el-icon>
        导出
      </el-button>
      <el-button @click="handleReset">
        <el-icon><Refresh /></el-icon>
        重置
      </el-button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.filter-container {
  background: var(--glass-bg);
  backdrop-filter: saturate(var(--glass-saturate)) blur(var(--glass-blur));
  border-radius: 16px;
  padding: 20px;
  margin-bottom: 16px;
  border: 1px solid var(--glass-border);
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 16px;

  &:last-of-type {
    margin-bottom: 0;
  }
}

.filter-item {
  display: flex;
  align-items: center;
  min-width: 280px;

  .filter-label {
    flex-shrink: 0;
    width: 80px;
    color: hsl(var(--muted-foreground));
    font-size: 13px;
    font-weight: 500;
  }

  .filter-input {
    flex: 1;
    min-width: 160px;

    :deep(.el-input__wrapper) {
      background: hsl(0 0% 100% / 0.45);
      backdrop-filter: blur(8px);
      border: 1px solid hsl(0 0% 100% / 0.50);
      border-radius: 10px;
      box-shadow: none;
      transition: all 0.25s ease;

      &:hover {
        border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.30);
      }

      &.is-focus {
        border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.50);
        box-shadow: 0 0 0 3px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
      }
    }
  }

  .filter-select {
    flex: 1;
    min-width: 160px;

    :deep(.el-input__wrapper) {
      background: hsl(0 0% 100% / 0.45);
      backdrop-filter: blur(8px);
      border: 1px solid hsl(0 0% 100% / 0.50);
      border-radius: 10px;
      box-shadow: none;
      transition: all 0.25s ease;

      &:hover {
        border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.30);
      }

      &.is-focus {
        border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.50);
        box-shadow: 0 0 0 3px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
      }
    }
  }

  .filter-date {
    width: calc(50% - 20px);

    :deep(.el-input__wrapper) {
      background: hsl(0 0% 100% / 0.45);
      backdrop-filter: blur(8px);
      border: 1px solid hsl(0 0% 100% / 0.50);
      border-radius: 10px;
      box-shadow: none;
      transition: all 0.25s ease;

      &:hover {
        border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.30);
      }

      &.is-focus {
        border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.50);
        box-shadow: 0 0 0 3px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
      }
    }
  }

  .date-separator {
    padding: 0 8px;
    color: hsl(var(--muted-foreground));
  }

  .filter-cascader {
    flex: 1;
    min-width: 160px;

    :deep(.el-input__wrapper) {
      background: hsl(0 0% 100% / 0.45);
      backdrop-filter: blur(8px);
      border: 1px solid hsl(0 0% 100% / 0.50);
      border-radius: 10px;
      box-shadow: none;
      transition: all 0.25s ease;

      &:hover {
        border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.30);
      }

      &.is-focus {
        border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.50);
        box-shadow: 0 0 0 3px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
      }
    }
  }

  .filter-radio {
    :deep(.el-radio-button__inner) {
      border-radius: 8px;
      background: hsl(0 0% 100% / 0.45);
      backdrop-filter: blur(8px);
      border: 1px solid hsl(0 0% 100% / 0.50);
      transition: all 0.25s ease;
    }

    :deep(.el-radio-button__original-radio:checked + .el-radio-button__inner) {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.15);
      border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.40);
      color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
      box-shadow: 0 0 0 2px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.12);
    }
  }
}

.filter-actions {
  display: flex;
  justify-content: flex-start;
  gap: 10px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);

  .el-button {
    border-radius: 10px;
    padding: 8px 20px;
  }
}

// 暗色模式
:global(html.dark) {
  .filter-container {
    background: var(--glass-bg);
    border-color: var(--glass-border);
  }

  .filter-item {
    .filter-input,
    .filter-select,
    .filter-date,
    .filter-cascader {
      :deep(.el-input__wrapper) {
        background: hsl(230 25% 14% / 0.50);
        border-color: hsl(0 0% 100% / 0.08);

        &:hover {
          border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.35);
        }

        &.is-focus {
          border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.50);
          box-shadow: 0 0 0 3px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.15);
        }
      }
    }

    .filter-radio {
      :deep(.el-radio-button__inner) {
        background: hsl(230 25% 14% / 0.50);
        border-color: hsl(0 0% 100% / 0.08);
      }

      :deep(.el-radio-button__original-radio:checked + .el-radio-button__inner) {
        background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.20);
        border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.45);
      }
    }
  }

  .filter-actions {
    border-top-color: hsl(var(--border));
  }
}
</style>
