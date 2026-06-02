// Mock数据 - 用于开发调试
import { MATERIAL_LIST } from '../constants/project'

// 生成随机ID
const generateId = () => Math.random().toString(36).substr(2, 15)

// 生成随机日期
const generateDate = (daysAgo = 365) => {
  const date = new Date()
  date.setDate(date.getDate() - Math.floor(Math.random() * daysAgo))
  return date.toISOString()
}

// 项目列表Mock数据 - 基于 Excel 数据
export const mockProjectList = [
  {
    projectId: 'PRJ001',
    name: '经八街(新吉路-纬十路)道路新建工程考古勘探项目',
    type: 'PROSPECTING',
    typeName: '考古勘探项目',
    commissionTime: '2026-02-28',
    formatCommissionTime: '2026.02.28',
    contractSignTime: '2026-03-05',
    startTime: '2026-03-19',
    endTime: '2026-04-14',
    province: '浙江省',
    city: '金华市',
    district: '经济开发区',
    region: ['浙江省', '金华市', '经济开发区'],
    formatRegion: '浙江省 金华市 经济开发区',
    area: 19297,
    address: '金华市经济开发区经八街(新吉路-纬十路)',
    status: true,
    urgency: 2,
    remark: '3米*3米梅花状布孔，综合单价为2.5元/平方米，勘探面积为19297平方米。合同签订之日起30日',
    progress: 100,
    processStatus: 'REPORT_SUBMITTED',
    processPhase: 4,
    contractInfo: {
      status: 'SIGNED',
      signTime: '2026-03-05',
      contractCount: 6,
      partyA: '浙江省文物考古研究所',
      partyB: '杭州良渚古城资产经营管理有限公司'
    },
    surveyInfo: {
      status: 'COMPLETED',
      surveyTime: '2026-03-05',
      findings: '现场已踏查，因地块赔偿问题暂时不能入场勘探，具体时间等待建设单位的通知。',
      entryTime: '2026-03-19'
    },
    businessProgress: {
      totalAmount: 48242.5,
      receivedAmount: 48242.5,
      paymentProgress: 100,
      businessOwner: '王琳',
      expectedPaymentDate: '2026-05-15'
    },
    constructionProgress: {
      surveyProgress: 100,
      currentPhase: '已完成',
      siteStatus: '已完成',
      estimatedCompletion: '2026-04-14',
      totalArea: 19297,
      exploredArea: 19297,
      sitePersonnel: 8,
      dailyLogs: [
        { date: '2026-03-19', area: 3000, remark: 'A区勘探', operator: '勘探队' },
        { date: '2026-03-25', area: 5000, remark: 'B区勘探', operator: '勘探队' },
        { date: '2026-04-01', area: 4000, remark: 'C区勘探', operator: '勘探队' },
        { date: '2026-04-08', area: 4000, remark: 'D区勘探', operator: '勘探队' },
        { date: '2026-04-14', area: 3297, remark: '完成全部勘探', operator: '勘探队' }
      ]
    },
    reportInfo: {
      status: 'COMPLETED',
      submitDate: '2026-04-13',
      firstReviewDate: '2026-04-17',
      secondReviewDate: null
    },
    landMassEventVO: {
      event: '勘探报告提交',
      remark: '2026.4.13勘探报告已提交考古所邮箱，有遗迹。'
    },
    entrustingUnit: '浙江省文物考古研究所',
    localHeritageOffice: '金华市文物考古研究所',
    constructionUnit: '金华经济开发区建设局',
    teamLeader: '王琳',
    entrustingContactId: 'C001',
    entrustingContactName: '张明',
    entrustingContactPhone: '13800138001',
    localHeritageContactId: 'C002',
    localHeritageContactName: '李华',
    localHeritageContactPhone: '13900139001',
    constructionContactId: 'C003',
    constructionContactName: '王强',
    constructionContactPhone: '13700137001',
    teamLeaderContactId: 'C004',
    teamLeaderContactName: '王琳',
    teamLeaderContactPhone: '13600136001',
    myselfRouteIds: ['ViewLandBlock'],
    myselfPermissions: ['LAND_MASS_REMINDER'],
    isArchived: false
  },
  {
    projectId: 'PRJ002',
    name: '新材料产业园二期（扩园）横七路待用地块考古勘探项目',
    type: 'PROSPECTING',
    typeName: '考古勘探项目',
    commissionTime: '2026-03-04',
    formatCommissionTime: '2026.03.04',
    contractSignTime: '2026-03-11',
    startTime: '2026-03-23',
    province: '浙江省',
    city: '金华市',
    district: '武义县',
    region: ['浙江省', '金华市', '武义县'],
    formatRegion: '浙江省 金华市 武义县',
    area: 8999,
    address: '金华市武义县新材料产业园二期',
    status: true,
    urgency: 1,
    remark: '3米*3米梅花状布孔，综合单价为2.5元/平方米，勘探面积为8999平方米。合同签订之日起15日',
    progress: 100,
    processStatus: 'REPORT_SUBMITTED',
    processPhase: 4,
    contractInfo: {
      status: 'SIGNED',
      signTime: '2026-03-11',
      contractCount: 6,
      partyA: '浙江省文物考古研究所',
      partyB: '杭州良渚古城资产经营管理有限公司'
    },
    surveyInfo: {
      status: 'COMPLETED',
      surveyTime: '2026-03-05',
      findings: '现场踏查后具备作业条件，可安排进场作业。',
      entryTime: '2026-03-23'
    },
    businessProgress: {
      totalAmount: 22497.5,
      receivedAmount: 22497.5,
      paymentProgress: 100,
      businessOwner: '王琳',
      expectedPaymentDate: '2026-05-15'
    },
    constructionProgress: {
      surveyProgress: 100,
      currentPhase: '已完成',
      siteStatus: '已完成',
      estimatedCompletion: '2026-04-28',
      totalArea: 8999,
      exploredArea: 8999,
      sitePersonnel: 10,
      dailyLogs: [
        { date: '2026-03-23', area: 2000, remark: '清表中暂停', operator: '勘探队' },
        { date: '2026-04-13', area: 3000, remark: '恢复勘探', operator: '勘探队' },
        { date: '2026-04-28', area: 3999, remark: '完成全部勘探', operator: '勘探队' }
      ]
    },
    reportInfo: {
      status: 'COMPLETED',
      submitDate: '2026-04-24',
      firstReviewDate: '2026-04-28',
      secondReviewDate: null
    },
    landMassEventVO: {
      event: '勘探报告提交',
      remark: '2026.4.24勘探报告已提交考古所邮箱，无遗迹。'
    },
    entrustingUnit: '浙江省文物考古研究所',
    localHeritageOffice: '武义县文物管理所',
    constructionUnit: '武义县工业园区管委会',
    teamLeader: '王琳',
    entrustingContactId: 'C005',
    entrustingContactName: '赵伟',
    entrustingContactPhone: '13800138002',
    localHeritageContactId: 'C006',
    localHeritageContactName: '刘芳',
    localHeritageContactPhone: '13900139002',
    constructionContactId: 'C007',
    constructionContactName: '陈刚',
    constructionContactPhone: '13700137002',
    teamLeaderContactId: 'C004',
    teamLeaderContactName: '王琳',
    teamLeaderContactPhone: '13600136001',
    myselfRouteIds: ['ViewLandBlock'],
    myselfPermissions: []
  },
  {
    projectId: 'PRJ003',
    name: '桐琴镇众岫公司以北待用地块（一）考古勘探项目',
    type: 'PROSPECTING',
    typeName: '考古勘探项目',
    commissionTime: '2026-03-17',
    formatCommissionTime: '2026.03.17',
    contractSignTime: '2026-03-19',
    startTime: '2026-03-30',
    province: '浙江省',
    city: '金华市',
    district: '武义县',
    region: ['浙江省', '金华市', '武义县'],
    formatRegion: '浙江省 金华市 武义县',
    area: 31101.2,
    address: '金华市武义县桐琴镇众岫公司以北',
    status: true,
    urgency: 2,
    remark: '3米*3米梅花状布孔，综合单价为2.5元/平方米，勘探面积为31101.2平方米。',
    progress: 100,
    processStatus: 'REPORT_SUBMITTED',
    processPhase: 4,
    contractInfo: {
      status: 'SIGNED',
      signTime: '2026-03-19',
      contractCount: 6,
      partyA: '浙江省文物考古研究所',
      partyB: '杭州良渚古城资产经营管理有限公司'
    },
    surveyInfo: {
      status: 'COMPLETED',
      surveyTime: '2026-03-18',
      findings: '地块已踏查，地块红线内有建筑垃圾层，厚度约4米，需机械配合，入场时间等待建设单位通知。',
      entryTime: '2026-03-30'
    },
    businessProgress: {
      totalAmount: 77753,
      receivedAmount: 77753,
      paymentProgress: 100,
      businessOwner: '王琳',
      expectedPaymentDate: '2026-05-11'
    },
    constructionProgress: {
      surveyProgress: 100,
      currentPhase: '已完成',
      siteStatus: '已完成',
      estimatedCompletion: '2026-05-08',
      totalArea: 31101.2,
      exploredArea: 31101.2,
      sitePersonnel: 8,
      dailyLogs: [
        { date: '2026-03-30', area: 5000, remark: '进场开始勘探', operator: '勘探队' },
        { date: '2026-04-15', area: 10000, remark: '继续勘探', operator: '勘探队' },
        { date: '2026-05-08', area: 16101.2, remark: '完成全部勘探', operator: '勘探队' }
      ]
    },
    reportInfo: {
      status: 'COMPLETED',
      submitDate: '2026-05-08',
      firstReviewDate: null,
      secondReviewDate: null
    },
    landMassEventVO: {
      event: '勘探报告提交',
      remark: '2026.5.8勘探报告已提交考古所邮箱，有遗迹。'
    },
    entrustingUnit: '浙江省文物考古研究所',
    localHeritageOffice: '武义县文物管理所',
    constructionUnit: '武义县国土资源局',
    teamLeader: '王琳',
    entrustingContactId: 'C008',
    entrustingContactName: '孙磊',
    entrustingContactPhone: '13800138003',
    localHeritageContactId: 'C006',
    localHeritageContactName: '刘芳',
    localHeritageContactPhone: '13900139002',
    constructionContactId: 'C009',
    constructionContactName: '周涛',
    constructionContactPhone: '13700137003',
    teamLeaderContactId: 'C004',
    teamLeaderContactName: '王琳',
    teamLeaderContactPhone: '13600136001',
    myselfRouteIds: ['ViewLandBlock'],
    myselfPermissions: ['LAND_MASS_REMINDER']
  },
  {
    projectId: 'PRJ004',
    name: '鞋塘高速出口地块一考古勘探项目',
    type: 'PROSPECTING',
    typeName: '考古勘探项目',
    commissionTime: '2026-03-30',
    formatCommissionTime: '2026.03.30',
    contractSignTime: '2026-04-08',
    startTime: '2026-03-31',
    province: '浙江省',
    city: '金华市',
    district: '金东区',
    region: ['浙江省', '金华市', '金东区'],
    formatRegion: '浙江省 金华市 金东区',
    area: 23539.6,
    address: '金华市金东区鞋塘高速出口',
    status: true,
    urgency: 1,
    remark: '3米*3米梅花状布孔，综合单价为2.5元/平方米，勘探面积为23539.6平方米。合同签订之日起20日',
    progress: 100,
    processStatus: 'COMPLETED',
    processPhase: 5,
    contractInfo: {
      status: 'SIGNED',
      signTime: '2026-04-08',
      contractCount: 6,
      partyA: '浙江省文物考古研究所',
      partyB: '杭州良渚古城资产经营管理有限公司'
    },
    surveyInfo: {
      status: 'COMPLETED',
      surveyTime: '2026-03-30',
      findings: '现场已踏查，明天入场勘探。',
      entryTime: '2026-03-31'
    },
    businessProgress: {
      totalAmount: 58849,
      receivedAmount: 58849,
      paymentProgress: 100,
      businessOwner: '王琳',
      expectedPaymentDate: '2026-05-11'
    },
    constructionProgress: {
      surveyProgress: 100,
      currentPhase: '已完成',
      siteStatus: '已完成',
      estimatedCompletion: '2026-04-17',
      totalArea: 23539.6,
      exploredArea: 23539.6,
      sitePersonnel: 8,
      dailyLogs: []
    },
    reportInfo: {
      status: 'COMPLETED',
      submitDate: '2026-05-08',
      firstReviewDate: null,
      secondReviewDate: null
    },
    landMassEventVO: {
      event: '项目结款',
      paymentAmount: 58849,
      remark: '项目已完成勘探'
    },
    entrustingUnit: '浙江省文物考古研究所',
    localHeritageOffice: '金东区文物管理所',
    constructionUnit: '金东新城建设投资有限公司',
    teamLeader: '王琳',
    entrustingContactId: 'C010',
    entrustingContactName: '吴杰',
    entrustingContactPhone: '13800138004',
    localHeritageContactId: 'C011',
    localHeritageContactName: '郑丽',
    localHeritageContactPhone: '13900139003',
    constructionContactId: 'C012',
    constructionContactName: '黄鹏',
    constructionContactPhone: '13700137004',
    teamLeaderContactId: 'C004',
    teamLeaderContactName: '王琳',
    teamLeaderContactPhone: '13600136001',
    myselfRouteIds: ['ViewLandBlock'],
    myselfPermissions: []
  },
  {
    projectId: 'PRJ005',
    name: '口岸路(城北路-文盛路）市政工程考古勘探项目',
    type: 'PROSPECTING',
    typeName: '考古勘探项目',
    commissionTime: '2026-04-21',
    formatCommissionTime: '2026.04.21',
    contractSignTime: '2026-04-24',
    startTime: '2026-04-22',
    province: '浙江省',
    city: '金华市',
    district: '义乌市',
    region: ['浙江省', '金华市', '义乌市'],
    formatRegion: '浙江省 金华市 义乌市',
    area: 17629.27,
    address: '金华市义乌市口岸路(城北路-文盛路)',
    status: true,
    urgency: 2,
    remark: '3米*3米梅花状布孔，综合单价为2.5元/平方米，勘探面积为17629.27平方米。合同签订之日起20日',
    progress: 90,
    processStatus: 'EXPLORATION_IN_PROGRESS',
    processPhase: 3,
    contractInfo: {
      status: 'SIGNED',
      signTime: '2026-04-24',
      contractCount: 6,
      partyA: '浙江省文物考古研究所',
      partyB: '杭州良渚古城资产经营管理有限公司'
    },
    surveyInfo: {
      status: 'COMPLETED',
      surveyTime: '2026-04-22',
      findings: '地块已踏查，现场有部分地块是绿化带需要建设单位协商后方可勘探，另外一部分属于回填层需挖掘机配合清理同步勘探，建设单位正在协商以上问题，等待通知入场勘探。',
      entryTime: '2026-04-22'
    },
    businessProgress: {
      totalAmount: 44073.18,
      receivedAmount: 20000,
      paymentProgress: 45,
      businessOwner: '王琳',
      expectedPaymentDate: '2026-06-30'
    },
    constructionProgress: {
      surveyProgress: 90,
      currentPhase: '进场勘探',
      siteStatus: '进行中',
      estimatedCompletion: '2026-05-30',
      totalArea: 17629.27,
      exploredArea: 15866.34,
      sitePersonnel: 8,
      dailyLogs: [
        { date: '2026-04-22', area: 3000, remark: '开始勘探', operator: '勘探队' },
        { date: '2026-04-28', area: 5000, remark: '继续勘探', operator: '勘探队' },
        { date: '2026-05-05', area: 4000, remark: '继续勘探', operator: '勘探队' },
        { date: '2026-05-12', area: 3866.34, remark: '剩余区域勘探', operator: '勘探队' }
      ]
    },
    reportInfo: {
      status: 'PENDING',
      submitDate: null,
      firstReviewDate: null,
      secondReviewDate: null
    },
    landMassEventVO: {
      event: '进场勘探',
      progress: 90,
      remark: '勘探进行中，预计5月底完成'
    },
    entrustingUnit: '浙江省文物考古研究所',
    localHeritageOffice: '义乌市文物管理所',
    constructionUnit: '义乌市城建局',
    teamLeader: '王琳',
    entrustingContactId: 'C013',
    entrustingContactName: '林峰',
    entrustingContactPhone: '13800138005',
    localHeritageContactId: 'C014',
    localHeritageContactName: '何静',
    localHeritageContactPhone: '13900139004',
    constructionContactId: 'C015',
    constructionContactName: '马超',
    constructionContactPhone: '13700137005',
    teamLeaderContactId: 'C004',
    teamLeaderContactName: '王琳',
    teamLeaderContactPhone: '13600136001',
    myselfRouteIds: ['ViewLandBlock'],
    myselfPermissions: ['LAND_MASS_REMINDER'],
    isArchived: false
  },
  {
    projectId: 'PRJ006',
    name: '义乌港西地块考古勘探项目',
    type: 'PROSPECTING',
    typeName: '考古勘探项目',
    commissionTime: '2026-05-14',
    formatCommissionTime: '2026.05.14',
    contractSignTime: null,
    startTime: '2026-05-16',
    province: '浙江省',
    city: '金华市',
    district: '义乌市',
    region: ['浙江省', '金华市', '义乌市'],
    formatRegion: '浙江省 金华市 义乌市',
    area: 26557.5,
    address: '金华市义乌市义乌港西',
    status: true,
    urgency: 2,
    remark: '3米*3米梅花状布孔，综合单价为2.5元/平方米，勘探面积为26557.5平方米。合同签订之日起20日',
    progress: 50,
    processStatus: 'EXPLORATION_READY',
    processPhase: 2,
    contractInfo: {
      status: 'PENDING',
      signTime: null,
      contractCount: 6,
      partyA: '浙江省文物考古研究所',
      partyB: '杭州良渚古城资产经营管理有限公司'
    },
    surveyInfo: {
      status: 'COMPLETED',
      surveyTime: '2026-05-14',
      findings: '此项目已踏查，现场大面积为竹林可勘探，剩余部分有活动板房，经沟通可以搬迁外移。预计2026.5.16田野入场勘探。',
      entryTime: '2026-05-16'
    },
    businessProgress: {
      totalAmount: 66393.75,
      receivedAmount: 0,
      paymentProgress: 0,
      businessOwner: '王琳',
      expectedPaymentDate: '2026-08-31'
    },
    constructionProgress: {
      surveyProgress: 50,
      currentPhase: '准备进场',
      siteStatus: '准备进场',
      estimatedCompletion: '2026-06-15',
      totalArea: 26557.5,
      exploredArea: 13278.75,
      sitePersonnel: 7,
      dailyLogs: [
        { date: '2026-05-16', area: 5000, remark: '开始勘探', operator: '勘探队' },
        { date: '2026-05-22', area: 5000, remark: '继续勘探', operator: '勘探队' },
        { date: '2026-05-28', area: 3278.75, remark: '继续勘探', operator: '勘探队' }
      ]
    },
    reportInfo: {
      status: 'PENDING',
      submitDate: null,
      firstReviewDate: null,
      secondReviewDate: null
    },
    landMassEventVO: {
      event: '进场勘探',
      progress: 50,
      remark: '准备进场勘探中'
    },
    entrustingUnit: '浙江省文物考古研究所',
    localHeritageOffice: '义乌市文物管理所',
    constructionUnit: '义乌港集团',
    teamLeader: '王琳',
    entrustingContactId: 'C016',
    entrustingContactName: '杨帆',
    entrustingContactPhone: '13800138006',
    localHeritageContactId: 'C014',
    localHeritageContactName: '何静',
    localHeritageContactPhone: '13900139004',
    constructionContactId: 'C017',
    constructionContactName: '朱军',
    constructionContactPhone: '13700137006',
    teamLeaderContactId: 'C004',
    teamLeaderContactName: '王琳',
    teamLeaderContactPhone: '13600136001',
    myselfRouteIds: ['ViewLandBlock'],
    myselfPermissions: ['LAND_MASS_REMINDER'],
    isArchived: false
  },
  {
    projectId: 'PRJ007',
    name: '东阳市南马镇后葛线以东、环镇北路以南工业拟出让项目地块考古勘探项目',
    type: 'PROSPECTING',
    typeName: '考古勘探项目',
    commissionTime: '2026-05-25',
    formatCommissionTime: '2026.05.25',
    contractSignTime: null,
    startTime: null,
    province: '浙江省',
    city: '金华市',
    district: '东阳市',
    region: ['浙江省', '金华市', '东阳市'],
    formatRegion: '浙江省 金华市 东阳市',
    area: 13941.4,
    address: '金华市东阳市南马镇后葛线以东、环镇北路以南',
    status: true,
    urgency: 3,
    remark: '3米*3米梅花状布孔，综合单价为2.5元/平方米，勘探面积为13941.4平方米。合同签订之日起20日',
    progress: 0,
    processStatus: 'CONTRACT_PENDING',
    processPhase: 1,
    contractInfo: {
      status: 'PENDING',
      signTime: null,
      contractCount: 6,
      partyA: '浙江省文物考古研究所',
      partyB: '杭州良渚古城资产经营管理有限公司'
    },
    surveyInfo: {
      status: 'PENDING',
      surveyTime: null,
      findings: null,
      entryTime: null
    },
    businessProgress: {
      totalAmount: 34853.5,
      receivedAmount: 0,
      paymentProgress: 0,
      businessOwner: '王琳',
      expectedPaymentDate: '2026-09-30'
    },
    constructionProgress: {
      surveyProgress: 0,
      currentPhase: '合同签订',
      siteStatus: '待踏勘',
      estimatedCompletion: '2026-07-31',
      totalArea: 13941.4,
      exploredArea: 0,
      sitePersonnel: 0,
      dailyLogs: []
    },
    reportInfo: {
      status: 'PENDING',
      submitDate: null,
      firstReviewDate: null,
      secondReviewDate: null
    },
    landMassEventVO: {
      event: '合同签订',
      remark: '2026.05.26事记添加：1、合同签订：合同签订。2、项目对接：项目已对接联系，预约2026.5.27上午现场踏查。'
    },
    entrustingUnit: '浙江省文物考古研究所',
    localHeritageOffice: '东阳市文物管理所',
    constructionUnit: '东阳市工业园区管委会',
    teamLeader: '王琳',
    entrustingContactId: 'C018',
    entrustingContactName: '徐海',
    entrustingContactPhone: '13800138007',
    localHeritageContactId: 'C019',
    localHeritageContactName: '高敏',
    localHeritageContactPhone: '13900139005',
    constructionContactId: 'C020',
    constructionContactName: '梁斌',
    constructionContactPhone: '13700137007',
    teamLeaderContactId: 'C004',
    teamLeaderContactName: '王琳',
    teamLeaderContactPhone: '13600136001',
    myselfRouteIds: ['ViewLandBlock'],
    myselfPermissions: ['LAND_MASS_REMINDER'],
    isArchived: false
  }
]

// 附件列表Mock数据
export const mockAttachmentList = (projectId) => {
  return MATERIAL_LIST.map((material, index) => {
    const hasFiles = Math.random() > 0.6
    const files = []

    if (hasFiles) {
      const fileCount = Math.floor(Math.random() * 3) + 1
      for (let i = 0; i < fileCount; i++) {
        files.push({
          fileId: `FILE_${generateId()}`,
          fileName: `${material.materialTypeName}_${i + 1}.pdf`,
          fileSize: Math.floor(Math.random() * 10 * 1024 * 1024) + 1024 * 100,
          uploadTime: generateDate(30),
          uploadUser: ['王琳', '李明', '张伟', '陈静'][Math.floor(Math.random() * 4)],
          downloadUrl: `/api/v1/files/download/FILE_${generateId()}`
        })
      }
    }

    return {
      serialNo: material.serialNo,
      materialTypeId: material.materialTypeId,
      materialTypeName: material.materialTypeName,
      files
    }
  })
}

// 单位列表Mock数据
export const mockUnitList = [
  '浙江省文物考古研究所',
  '杭州良渚古城资产经营管理有限公司',
  '金华市文物考古研究所',
  '武义县文物管理所',
  '金东区文物管理所',
  '义乌市文物管理所',
  '东阳市文物管理所'
]

// 通讯录Mock数据
export const mockAddressBook = [
  {
    id: 'CNT001', type: 1,
    name: '王琳',
    unit: '杭州良渚古城资产经营管理有限公司',
    phone: '13800138001',
    email: 'wanglin@liangzhu.cn',
    remark: '项目负责人'
  },
  {
    id: 'CNT002', type: 2,
    name: '李明',
    unit: '浙江省文物考古研究所',
    phone: '13800138002',
    email: 'liming@zjk archaeology.cn',
    remark: '考古专家'
  },
  {
    id: 'CNT003', type: 2,
    name: '张伟',
    unit: '金华市文物考古研究所',
    phone: '13800138003',
    email: 'zhangwei@jhwh.cn',
    remark: '现场负责人'
  },
  {
    id: 'CNT004', type: 4,
    name: '陈静',
    unit: '义乌市文物管理所',
    phone: '13800138004',
    email: 'chenjing@ywci.cn',
    remark: '地方联络人'
  },
  {
    id: 'CNT005', type: 2,
    name: '刘强',
    unit: '东阳市文物管理所',
    phone: '13800138005',
    email: 'liuqiang@dywci.cn',
    remark: '项目联络人'
  },
  // 浙江省文物考古研究所
  {
    id: 'CNT101', type: 2,
    name: '张乃博',
    unit: '浙江省文物考古研究所',
    phone: '18042791526',
    email: '2211236375@qq.com',
    remark: '负责区域：武义、东阳'
  },
  {
    id: 'CNT102', type: 2,
    name: '徐峥晨',
    unit: '浙江省文物考古研究所',
    phone: '15024393108',
    email: '736897356@qq.com',
    remark: '负责区域：金华市区'
  },
  {
    id: 'CNT103', type: 2,
    name: '易俊龙',
    unit: '浙江省文物考古研究所',
    phone: '17771745986',
    email: '',
    remark: '负责区域：义乌市'
  },
  {
    id: 'CNT104', type: 2,
    name: '郭军锐',
    unit: '浙江省文物考古研究所',
    phone: '13894742198',
    email: '',
    remark: '负责区域：武义'
  },
  {
    id: 'CNT105', type: 2,
    name: '尚小珊',
    unit: '浙江省文物考古研究所',
    phone: '15158090165',
    email: '',
    remark: '负责业务：合同审查'
  },
  {
    id: 'CNT106', type: 2,
    name: '刘雨宁',
    unit: '浙江省文物考古研究所',
    phone: '15757130855',
    email: 'skgsreport@yeah.net',
    remark: '负责业务：报告审核'
  },
  // 地方文保所
  {
    id: 'CNT201', type: 2,
    name: '龚斌斌',
    unit: '义乌市文物保护所',
    phone: '13575989858',
    email: '',
    remark: '义乌文保所'
  },
  {
    id: 'CNT202', type: 2,
    name: '林发良',
    unit: '东阳市文物保护所',
    phone: '13780122003',
    email: '',
    remark: '东阳文保所'
  },
  // 陕西金石
  {
    id: 'CNT301', type: 3,
    name: '郑子琪',
    unit: '陕西金石',
    phone: '18706752576',
    email: '',
    remark: ''
  },
  {
    id: 'CNT302', type: 3,
    name: '马金虎',
    unit: '陕西金石',
    phone: '13402933898',
    email: '',
    remark: ''
  },
  {
    id: 'CNT303', type: 3,
    name: '雷军岐',
    unit: '陕西金石',
    phone: '13892727803',
    email: '',
    remark: ''
  },
  {
    id: 'CNT304', type: 3,
    name: '田永良',
    unit: '陕西金石',
    phone: '13571529457',
    email: '',
    remark: ''
  },
  {
    id: 'CNT305', type: 3,
    name: '杨凯',
    unit: '陕西金石',
    phone: '18091879365',
    email: '',
    remark: ''
  }
]

// 事件类型Mock数据 - 对应项目流程阶段
export const mockEventTypes = [
  '合同签订',
  '现场踏勘',
  '进场勘探',
  '进度报告',
  '报告提交',
  '报告一审',
  '报告二审',
  '结款申请',
  '项目结款',
  '项目归档',
  '异常提醒'
]

// 用户列表Mock数据
export const mockUsers = [
  {
    id: 'USR001',
    username: 'admin',
    password: 'admin123',
    name: '系统管理员',
    phone: '13800000001',
    email: 'admin@liangzhu.cn',
    role: 'ADMIN',
    roleName: '系统管理员',
    status: true,
    createTime: '2026-01-01 09:00:00'
  },
  {
    id: 'USR002',
    username: 'user',
    password: 'user123',
    name: '王琳',
    phone: '13800138001',
    email: 'wanglin@liangzhu.cn',
    role: 'USER',
    roleName: '普通用户',
    status: true,
    createTime: '2026-02-15 10:30:00'
  },
  {
    id: 'USR003',
    username: 'liming',
    password: 'user123',
    name: '李明',
    phone: '13800138002',
    email: 'liming@liangzhu.cn',
    role: 'USER',
    roleName: '普通用户',
    status: true,
    createTime: '2026-03-20 14:00:00'
  },
  {
    id: 'USR004',
    username: 'wangfang',
    password: 'user123',
    name: '王芳',
    phone: '13800138003',
    email: 'wangfang@liangzhu.cn',
    role: 'USER',
    roleName: '普通用户',
    status: false,
    createTime: '2026-04-10 08:00:00'
  }
]

// 导出函数
export default {
  mockProjectList,
  mockAttachmentList,
  mockUnitList,
  mockEventTypes,
  mockUsers
}