/**
 * 项目业务常量定义
 *
 * 【这个文件是干嘛的】
 * 定义整个平台共用的"死数据"——项目类型、材料清单、阶段流程、文件限制等。
 * 所有页面都从这里引用，保证数据一致性。
 *
 * 【重要】阶段名称（PROJECT_PHASES）已迁移到字典驱动体系，
 * 这里仅作为 fallback 默认值。实际运行时优先从 useDictionaryStore() 读取。
 */

/** 项目类型（目前只有"考古勘探项目"一种） */
export const PROJECT_TYPES = [
  { id: 'PROSPECTING', name: '考古勘探项目' }
]

/** 项目状态枚举 */
export const PROJECT_STATUS = {
  ALL: 'all',
  NORMAL: 'true',
  ABNORMAL: 'false'
}

/** 附件版本（预留新旧版本切换） */
export const ATTACHMENT_VERSION = {
  CURRENT: 'CURRENT',
  OLD: 'OLD'
}

/** 考古勘探归档材料标准清单（9类，按文物局要求） */
export const MATERIAL_LIST = [
  {
    serialNo: 1,
    materialTypeId: 'CONTRACT_SIGN',
    materialTypeName: '合同会签单',
    description: '合同内部审批会签记录'
  },
  {
    serialNo: 2,
    materialTypeId: 'LEGAL_OPINION',
    materialTypeName: '法律意见书',
    description: '公司法务出具的合同法律意见书'
  },
  {
    serialNo: 3,
    materialTypeId: 'PROSPECTING_CONTRACT',
    materialTypeName: '考古勘探项目合同',
    description: '与委托方签订的正式勘探合同（3份）'
  },
  {
    serialNo: 4,
    materialTypeId: 'EXPLORATION_DIARY',
    materialTypeName: '勘探日记',
    description: '每日勘探工作详细记录'
  },
  {
    serialNo: 5,
    materialTypeId: 'ACCEPTANCE_FORM',
    materialTypeName: '考古勘探项目验收单',
    description: '项目验收签字确认单（3份）'
  },
  {
    serialNo: 6,
    materialTypeId: 'PHOTO_REGISTER',
    materialTypeName: '照相（摄像）登记表',
    description: '现场拍摄照片及视频的登记清单'
  },
  {
    serialNo: 7,
    materialTypeId: 'DRILL_HOLE_REGISTER',
    materialTypeName: '探孔登记表',
    description: '所有探孔位置、深度、地层信息的记录'
  },
  {
    serialNo: 8,
    materialTypeId: 'EXPLORATION_REPORT',
    materialTypeName: '考古勘探报告',
    description: '完整的考古勘探成果报告'
  },
  {
    serialNo: 9,
    materialTypeId: 'ELECTRONIC_MATERIALS',
    materialTypeName: '电子材料扫描件（U盘）',
    description: '所有材料的电子扫描件汇总'
  }
]

/**
 * 项目流程阶段（@deprecated 已迁移至字典驱动体系，请使用 useDictionaryStore().projectPhases）
 * 此处仅作为字典Store加载失败时的fallback默认值，以及模板中v-for循环使用
 */
export const PROJECT_PHASES = [
  { id: 1, name: '合同签订', icon: 'Document', description: '合同签订阶段', color: '#2D5B99' },
  { id: 2, name: '现场踏勘', icon: 'Location', description: '现场踏勘阶段', color: '#3A7D44' },
  { id: 3, name: '进场勘探', icon: 'Tools', description: '进场勘探阶段', color: '#D97706' },
  { id: 4, name: '报告审核', icon: 'DocumentCopy', description: '报告审核阶段', color: '#7C3AED' },
  { id: 5, name: '结款归档', icon: 'FolderChecked', description: '结款归档阶段', color: '#059669' }
]

// 支持的文件上传格式 - 限制为 PDF、doc、jpg
export const ALLOWED_FILE_TYPES = [
  '.pdf', '.doc', '.docx',   // 文档
  '.jpg', '.jpeg'           // 图片
]

// 文件大小限制
// PDF: 最大 50MB
// Word文档(.doc/.docx): 最大 100MB
// 图片(.jpg/.jpeg): 最大 10MB（会自动压缩）
export const FILE_SIZE_LIMITS = {
  '.pdf': 50 * 1024 * 1024,     // 50MB
  '.doc': 100 * 1024 * 1024,     // 100MB
  '.docx': 100 * 1024 * 1024,   // 100MB
  '.jpg': 10 * 1024 * 1024,     // 10MB
  '.jpeg': 10 * 1024 * 1024,    // 10MB
}

// 图片压缩配置
export const IMAGE_COMPRESS_CONFIG = {
  quality: 0.8,          // 压缩质量 0-1
  maxWidth: 1920,       // 最大宽度
  maxHeight: 1920,      // 最大高度
  maintainRatio: true   // 保持宽高比
}

// 通用最大文件大小（字节）- 默认限制
export const MAX_FILE_SIZE = 100 * 1024 * 1024  // 100MB

// 区域类型
export const REGION_TYPES = [
  { id: 'HERITAGE_AREA', name: '遗产区' },
  { id: 'BUFFER_ZONE', name: '缓冲区' },
  { id: 'CONSTRUCTION_CONTROL', name: '建设控制地带' },
  { id: 'OTHER', name: '其他区域' }
]

// ===== 子状态推导（字典驱动体系的核心算法）=====

/**
 * 根据项目的大阶段 + 里程碑时间字段，推导出当前的精确子状态
 *
 * 【为什么需要这个函数】
 * 数据库只存了大阶段（processPhase: 1-5），不存子状态。
 * 但界面上需要显示更精细的状态，比如"进场勘探"下面的：
 *   待审批 → 勘探中 → 勘探完工 → 项目验收
 *
 * 【推导逻辑】
 * 不依赖数据库查询，纯粹根据"有没有填某个时间"来判断。
 * 填了合同签订时间 → 已签订；没填 → 待签订。
 * 填了归档时间 → 已归档；没填 → 待结款。
 *
 * 【子状态对照表】
 *  1=待签订  2=已签订     (阶段1: 合同签订)
 *  3=待踏勘  4=踏勘完成   (阶段2: 现场踏勘)
 *  5=待审批  6=勘探中  7=勘探完工  8=项目验收  (阶段3: 进场勘探)
 *  9=待审核  10=已审批    (阶段4: 报告审核)
 * 11=待结款  12=已归档    (阶段5: 结款归档)
 *
 * @param {Object} project - 项目对象
 * @returns {number} 子状态ID (1-12)
 */
export function deriveSubStatus(project) {
  const phase = project.processPhase || 1
  switch (phase) {
    case 1: return project.contractSignTime ? 2 : 1     // 有签订时间=已签订
    case 2: return project.surveyEndTime ? 4 : 3         // 有踏勘结束时间=踏勘完成
    case 3:
      if (project.projectAcceptanceTime) return 8         // 最高优先级：验收时间
      if (project.projectCompletionTime) return 7         // 其次：完工时间
      if (project.constructionStartTime) return 6         // 再次：开工时间
      return 5                                             // 都没有：待审批
    case 4: return project.approvalTime ? 10 : 9          // 有审批时间=已审批
    case 5: return project.archiveTime ? 12 : 11          // 有归档时间=已归档
    default: return 1
  }
}

/**
 * 获取阶段显示名称（@deprecated 推荐使用 useDictionaryStore().projectPhases）
 * @param {number} processPhase - 阶段ID
 * @returns {string} 阶段名称
 */
export function getPhaseName(processPhase) {
  const phase = PROJECT_PHASES.find(p => p.id === processPhase)
  return phase ? phase.name : `阶段${processPhase}`
}

/**
 * 获取子状态显示名称（@deprecated 推荐使用 useDictionaryStore().getSubStatusName()）
 * @param {number} subId - 子状态ID
 * @returns {string} 子状态名称
 */
export function getSubStatusName(subId) {
  const subStatusMap = {
    1: '待签订', 2: '已签订',
    3: '待踏勘', 4: '踏勘完成',
    5: '待审批', 6: '勘探中', 7: '勘探完工', 8: '项目验收',
    9: '待审核', 10: '已审批',
    11: '待结款', 12: '已归档'
  }
  return subStatusMap[subId] || '未知'
}