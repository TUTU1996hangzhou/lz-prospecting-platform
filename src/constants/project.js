// 良渚古城资产公司勘探项目管理平台 - 项目常量定义

// 项目类型
export const PROJECT_TYPES = [
  { id: 'PROSPECTING', name: '考古勘探项目' }
]

// 项目状态
export const PROJECT_STATUS = {
  ALL: 'all',
  NORMAL: 'true',
  ABNORMAL: 'false'
}

// 附件版本
export const ATTACHMENT_VERSION = {
  CURRENT: 'CURRENT',
  OLD: 'OLD'
}

// 考古勘探项目标准材料清单 - 按归档材料清单表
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

// 项目流程阶段
export const PROJECT_PHASES = [
  { id: 'CONTRACT_PENDING', name: '合同待签订', icon: 'Document', description: '等待合同审核签订' },
  { id: 'SURVEY_PENDING', name: '踏勘待进行', icon: 'Location', description: '等待现场踏勘' },
  { id: 'SURVEY_COMPLETED', name: '踏勘已完成', icon: 'CircleCheck', description: '现场踏勘已完成' },
  { id: 'EXPLORATION_PENDING', name: '进场待审批', icon: 'Clock', description: '等待进场审批' },
  { id: 'EXPLORATION_IN_PROGRESS', name: '勘探进行中', icon: 'Tools', description: '现场勘探作业中' },
  { id: 'EXPLORATION_COMPLETED', name: '勘探已完成', icon: 'CircleCheck', description: '勘探作业已完成' },
  { id: 'REPORT_PENDING', name: '报告待审核', icon: 'DocumentCopy', description: '报告编制审核中' },
  { id: 'REPORT_APPROVED', name: '报告已审批', icon: 'Stamp', description: '报告审批通过' },
  { id: 'SETTLEMENT_PENDING', name: '结款待完成', icon: 'Money', description: '等待项目回款' },
  { id: 'ARCHIVED', name: '已归档', icon: 'FolderChecked', description: '项目已归档完成' }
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