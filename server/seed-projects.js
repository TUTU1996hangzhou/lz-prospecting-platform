import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, 'src', 'data.db');

async function seed() {
  const SQL = await initSqlJs();
  const fileBuffer = fs.readFileSync(dbPath);
  const db = new SQL.Database(fileBuffer);

  const now = new Date();
  const fmt = (d) => d.toISOString().replace('T', ' ').substring(0, 19);
  const daysAgo = (n) => { const d = new Date(now); d.setDate(d.getDate() - n); return fmt(d); };
  const daysLater = (n) => { const d = new Date(now); d.setDate(d.getDate() + n); return fmt(d); };

  const projects = [
    {
      projectId: 'PRJ2026001', name: '兰州新区第七小学建设项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(45), startTime: daysAgo(30), endTime: daysLater(15),
      province: '甘肃省', city: '兰州市', district: '兰州新区', region: '西北',
      formatRegion: '甘肃省/兰州市/兰州新区',
      area: 12500, address: '兰州新区经十二路与纬三路交汇处东北角',
      status: 1, urgency: 2, remark: '学校建设工期紧迫，需加快勘探进度',
      progress: 65, processStatus: '勘探中', processPhase: 3,
      contractInfo: JSON.stringify({ contractNo: 'HT-2026-001', amount: 185000, signDate: daysAgo(50) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2026-001', totalPoints: 420, completedPoints: 273 }),
      businessProgress: '合同签订', constructionProgress: '外业勘探',
      entrustingUnit: '兰州新区城市建设投资有限公司', localHeritageOffice: '兰州新区文化和旅游局',
      constructionUnit: '甘肃中建第七工程局', teamLeader: '王建国',
      isArchived: 0, createTime: daysAgo(50)
    },
    {
      projectId: 'PRJ2026002', name: '天水市麦积区棚户区改造项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(60), startTime: daysAgo(50), endTime: daysLater(5),
      province: '甘肃省', city: '天水市', district: '麦积区', region: '西北',
      formatRegion: '甘肃省/天水市/麦积区',
      area: 28000, address: '天水市麦积区桥南街道原纺织厂片区',
      status: 1, urgency: 1, remark: '老城区改造，地下情况复杂',
      progress: 82, processStatus: '收尾中', processPhase: 4,
      contractInfo: JSON.stringify({ contractNo: 'HT-2026-002', amount: 320000, signDate: daysAgo(65) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2026-002', totalPoints: 850, completedPoints: 697 }),
      businessProgress: '合同签订', constructionProgress: '内业整理',
      entrustingUnit: '天水市麦积区住房和城乡建设局', localHeritageOffice: '天水市麦积区文体广电和旅游局',
      constructionUnit: '甘肃建投第三集团', teamLeader: '李明辉',
      isArchived: 0, createTime: daysAgo(65)
    },
    {
      projectId: 'PRJ2026003', name: '敦煌市莫高镇文旅综合体项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(90), startTime: daysAgo(75), endTime: daysAgo(10),
      province: '甘肃省', city: '酒泉市', district: '敦煌市', region: '西北',
      formatRegion: '甘肃省/酒泉市/敦煌市',
      area: 45000, address: '敦煌市莫高镇数字大道南侧',
      status: 1, urgency: 3, remark: '临近莫高窟保护范围，勘探标准提高',
      progress: 100, processStatus: '已完成', processPhase: 5,
      contractInfo: JSON.stringify({ contractNo: 'HT-2025-045', amount: 580000, signDate: daysAgo(95) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2025-045', totalPoints: 1200, completedPoints: 1200 }),
      acceptanceInfo: JSON.stringify({ acceptDate: daysAgo(10), result: '合格', reportSubmitted: true }),
      reportInfo: JSON.stringify({ reportDate: daysAgo(8), reportNo: 'BG-2026-003' }),
      businessProgress: '合同签订', constructionProgress: '已完工',
      entrustingUnit: '敦煌市文化旅游投资集团有限公司', localHeritageOffice: '敦煌市文物局',
      constructionUnit: '中交第二航务工程局', teamLeader: '张慧芳',
      isArchived: 0, createTime: daysAgo(95)
    },
    {
      projectId: 'PRJ2026004', name: '庆阳市西峰区城北新区道路工程考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(20), startTime: daysAgo(10), endTime: daysLater(40),
      province: '甘肃省', city: '庆阳市', district: '西峰区', region: '西北',
      formatRegion: '甘肃省/庆阳市/西峰区',
      area: 8200, address: '西峰区城北新区经四路',
      status: 1, urgency: 1, remark: '',
      progress: 25, processStatus: '勘探中', processPhase: 2,
      contractInfo: JSON.stringify({ contractNo: 'HT-2026-008', amount: 128000, signDate: daysAgo(22) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2026-008', totalPoints: 280, completedPoints: 70 }),
      businessProgress: '合同签订', constructionProgress: '外业勘探',
      entrustingUnit: '庆阳市西峰区交通运输局', localHeritageOffice: '庆阳市西峰区文体广电和旅游局',
      constructionUnit: '庆阳市交通建设集团', teamLeader: '赵志强',
      isArchived: 0, createTime: daysAgo(22)
    },
    {
      projectId: 'PRJ2026005', name: '平凉市崆峒区康养中心项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(35), startTime: daysAgo(25), endTime: daysLater(20),
      province: '甘肃省', city: '平凉市', district: '崆峒区', region: '西北',
      formatRegion: '甘肃省/平凉市/崆峒区',
      area: 18600, address: '崆峒区泾河北岸生态新区',
      status: 1, urgency: 2, remark: '泾河沿岸历史遗存较多',
      progress: 48, processStatus: '勘探中', processPhase: 3,
      contractInfo: JSON.stringify({ contractNo: 'HT-2026-005', amount: 245000, signDate: daysAgo(38) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2026-005', totalPoints: 560, completedPoints: 269 }),
      businessProgress: '合同签订', constructionProgress: '外业勘探',
      entrustingUnit: '平凉市崆峒区卫生健康局', localHeritageOffice: '平凉市崆峒区文体广电和旅游局',
      constructionUnit: '甘肃第四建设集团', teamLeader: '刘晓燕',
      isArchived: 0, createTime: daysAgo(38)
    },
    {
      projectId: 'PRJ2026006', name: '张掖市甘州区滨河新区学校建设项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(15), startTime: daysAgo(5), endTime: daysLater(50),
      province: '甘肃省', city: '张掖市', district: '甘州区', region: '西北',
      formatRegion: '甘肃省/张掖市/甘州区',
      area: 22000, address: '甘州区滨河新区育才路18号',
      status: 1, urgency: 1, remark: '新建九年一贯制学校',
      progress: 10, processStatus: '准备中', processPhase: 1,
      contractInfo: JSON.stringify({ contractNo: 'HT-2026-012', amount: 268000, signDate: daysAgo(16) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2026-012', totalPoints: 650, completedPoints: 65 }),
      businessProgress: '合同签订', constructionProgress: '进场准备',
      entrustingUnit: '张掖市甘州区教育局', localHeritageOffice: '张掖市甘州区文体广电和旅游局',
      constructionUnit: '张掖市城投集团', teamLeader: '马文华',
      isArchived: 0, createTime: daysAgo(16)
    },
    {
      projectId: 'PRJ2026007', name: '武威市凉州区历史文化街区保护项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(120), startTime: daysAgo(100), endTime: daysAgo(30),
      province: '甘肃省', city: '武威市', district: '凉州区', region: '西北',
      formatRegion: '甘肃省/武威市/凉州区',
      area: 35000, address: '凉州区南关路-文庙路历史街区',
      status: 1, urgency: 3, remark: '省级重点文保区域，需特别注意文物保护',
      progress: 100, processStatus: '已完成', processPhase: 5,
      contractInfo: JSON.stringify({ contractNo: 'HT-2025-038', amount: 420000, signDate: daysAgo(125) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2025-038', totalPoints: 980, completedPoints: 980 }),
      acceptanceInfo: JSON.stringify({ acceptDate: daysAgo(30), result: '合格', reportSubmitted: true }),
      reportInfo: JSON.stringify({ reportDate: daysAgo(25), reportNo: 'BG-2026-007' }),
      businessProgress: '合同签订', constructionProgress: '已完工',
      entrustingUnit: '武威市凉州区住房和城乡建设局', localHeritageOffice: '武威市文物考古研究所',
      constructionUnit: '甘肃古建筑修缮工程有限公司', teamLeader: '陈志远',
      isArchived: 0, createTime: daysAgo(125)
    },
    {
      projectId: 'PRJ2026008', name: '白银市平川区工业园区扩建项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(28), startTime: daysAgo(18), endTime: daysLater(25),
      province: '甘肃省', city: '白银市', district: '平川区', region: '西北',
      formatRegion: '甘肃省/白银市/平川区',
      area: 52000, address: '平川区经济开发区东区扩区范围',
      status: 1, urgency: 2, remark: '工业园区大面积勘探，分区域推进',
      progress: 38, processStatus: '勘探中', processPhase: 3,
      contractInfo: JSON.stringify({ contractNo: 'HT-2026-006', amount: 620000, signDate: daysAgo(30) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2026-006', totalPoints: 1500, completedPoints: 570 }),
      businessProgress: '合同签订', constructionProgress: '外业勘探',
      entrustingUnit: '白银市平川区经济开发区管委会', localHeritageOffice: '白银市平川区文体广电和旅游局',
      constructionUnit: '中国中铁五局集团', teamLeader: '孙国栋',
      isArchived: 0, createTime: daysAgo(30)
    },
    {
      projectId: 'PRJ2026009', name: '定西市安定区新城商业中心项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(8), startTime: null, endTime: null,
      province: '甘肃省', city: '定西市', district: '安定区', region: '西北',
      formatRegion: '甘肃省/定西市/安定区',
      area: 15000, address: '安定区新城区商业综合体地块',
      status: 1, urgency: 1, remark: '合同已签，等待进场',
      progress: 5, processStatus: '待启动', processPhase: 0,
      contractInfo: JSON.stringify({ contractNo: 'HT-2026-015', amount: 195000, signDate: daysAgo(8) }),
      surveyInfo: null,
      businessProgress: '合同签订', constructionProgress: '未开始',
      entrustingUnit: '定西市安定区商务局', localHeritageOffice: '定西市安定区文体广电和旅游局',
      constructionUnit: '待定', teamLeader: '杨丽萍',
      isArchived: 0, createTime: daysAgo(8)
    },
    {
      projectId: 'PRJ2026010', name: '酒泉市肃州区新城区住宅项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(55), startTime: daysAgo(45), endTime: daysAgo(5),
      province: '甘肃省', city: '酒泉市', district: '肃州区', region: '西北',
      formatRegion: '甘肃省/酒泉市/肃州区',
      area: 38000, address: '肃州区新城区世纪大道西侧住宅区',
      status: 0, urgency: 2, remark: '已暂停，等待规划调整',
      progress: 70, processStatus: '已暂停', processPhase: 3,
      contractInfo: JSON.stringify({ contractNo: 'HT-2026-003', amount: 456000, signDate: daysAgo(58) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2026-003', totalPoints: 1100, completedPoints: 770 }),
      businessProgress: '合同签订', constructionProgress: '外业勘探(暂停)',
      entrustingUnit: '酒泉市肃州区住房和城乡建设局', localHeritageOffice: '酒泉市肃州区文体广电和旅游局',
      constructionUnit: '甘肃中天建设集团', teamLeader: '王建国',
      isArchived: 0, createTime: daysAgo(58)
    },
    {
      projectId: 'PRJ2025011', name: '临夏市折桥镇乡村旅游公路项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(150), startTime: daysAgo(130), endTime: daysAgo(60),
      province: '甘肃省', city: '临夏州', district: '临夏市', region: '西北',
      formatRegion: '甘肃省/临夏州/临夏市',
      area: 6800, address: '临夏市折桥镇至枹罕镇旅游公路沿线',
      status: 0, urgency: 1, remark: '已完成全部勘探工作',
      progress: 100, processStatus: '已归档', processPhase: 5,
      contractInfo: JSON.stringify({ contractNo: 'HT-2025-022', amount: 98000, signDate: daysAgo(155) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2025-022', totalPoints: 210, completedPoints: 210 }),
      acceptanceInfo: JSON.stringify({ acceptDate: daysAgo(60), result: '合格', reportSubmitted: true }),
      reportInfo: JSON.stringify({ reportDate: daysAgo(55), reportNo: 'BG-2025-011' }),
      businessProgress: '合同签订', constructionProgress: '已完工',
      entrustingUnit: '临夏市交通运输局', localHeritageOffice: '临夏市文体广电和旅游局',
      constructionUnit: '临夏州路桥工程公司', teamLeader: '马文华',
      isArchived: 1, archivedTime: daysAgo(40), archiveAttachmentCheck: 1,
      createTime: daysAgo(155)
    },
    {
      projectId: 'PRJ2026012', name: '嘉峪关市镜铁山区矿场生态修复项目考古勘探',
      type: 'PROSPECTING', typeName: '考古勘探项目',
      commissionTime: daysAgo(42), startTime: daysAgo(32), endTime: daysLater(10),
      province: '甘肃省', city: '嘉峪关市', district: '镜铁山区', region: '西北',
      formatRegion: '甘肃省/嘉峪关市/镜铁山区',
      area: 68000, address: '嘉峪关市镜铁山区废弃矿区生态修复范围',
      status: 1, urgency: 2, remark: '矿区面积大，地质条件特殊，需配合修复工程进度',
      progress: 55, processStatus: '勘探中', processPhase: 3,
      contractInfo: JSON.stringify({ contractNo: 'HT-2026-004', amount: 780000, signDate: daysAgo(45) }),
      surveyInfo: JSON.stringify({ surveyNo: 'DC-2026-004', totalPoints: 1800, completedPoints: 990 }),
      businessProgress: '合同签订', constructionProgress: '外业勘探',
      entrustingUnit: '嘉峪关市自然资源局', localHeritageOffice: '嘉峪关市文化和旅游局',
      constructionUnit: '中煤地质工程总公司', teamLeader: '陈志远',
      isArchived: 0, createTime: daysAgo(45)
    }
  ];

  const fields = [
    'projectId', 'name', 'type', 'typeName', 'commissionTime', 'startTime', 'endTime',
    'province', 'city', 'district', 'region', 'formatRegion', 'area', 'address',
    'status', 'urgency', 'remark', 'progress', 'processStatus', 'processPhase',
    'contractInfo', 'surveyInfo', 'acceptanceInfo', 'reportInfo',
    'businessProgress', 'constructionProgress',
    'entrustingUnit', 'localHeritageOffice', 'constructionUnit', 'teamLeader',
    'isArchived', 'archivedTime', 'archiveAttachmentCheck', 'createTime'
  ];

  const placeholders = fields.map(() => '?').join(', ');
  const insertSql = `INSERT OR IGNORE INTO projects (${fields.join(', ')}) VALUES (${placeholders})`;

  let count = 0;
  for (const p of projects) {
    const values = fields.map(f => p[f] !== undefined ? p[f] : null);
    db.run(insertSql, values);
    count++;
  }

  // Insert some project events
  const events = [
    { eventId: 'EVT001', projectId: 'PRJ2026001', event: '合同签订完成，项目正式启动', progress: 5, remark: '合同编号HT-2026-001', createUser: 'admin', createTime: daysAgo(50) },
    { eventId: 'EVT002', projectId: 'PRJ2026001', event: '勘探队伍进场，开始外业工作', progress: 15, remark: '3支队伍同时作业', createUser: 'admin', createTime: daysAgo(30) },
    { eventId: 'EVT003', projectId: 'PRJ2026001', event: '完成A区勘探，发现疑似墓葬痕迹', progress: 40, remark: 'A区发现陶片', createUser: 'admin', createTime: daysAgo(15) },
    { eventId: 'EVT004', projectId: 'PRJ2026001', event: 'B区勘探完成，进度正常', progress: 65, remark: '', createUser: 'admin', createTime: daysAgo(3) },
    { eventId: 'EVT005', projectId: 'PRJ2026002', event: '合同签订完成', progress: 5, remark: '', createUser: 'admin', createTime: daysAgo(65) },
    { eventId: 'EVT006', projectId: 'PRJ2026002', event: '老城区地下管线排查完成', progress: 20, remark: '地下管线密集', createUser: 'admin', createTime: daysAgo(45) },
    { eventId: 'EVT007', projectId: 'PRJ2026002', event: '外业勘探基本完成，转入内业', progress: 82, remark: '未发现重要遗存', createUser: 'admin', createTime: daysAgo(5) },
    { eventId: 'EVT008', projectId: 'PRJ2026003', event: '莫高窟保护范围内勘探启动', progress: 10, remark: '特别审批流程完成', createUser: 'admin', createTime: daysAgo(75) },
    { eventId: 'EVT009', projectId: 'PRJ2026003', event: '发现唐代窑址遗迹', progress: 50, remark: '已报备文物局', createUser: 'admin', createTime: daysAgo(40) },
    { eventId: 'EVT010', projectId: 'PRJ2026003', event: '项目验收通过', progress: 100, remark: '验收合格', createUser: 'admin', createTime: daysAgo(10) },
    { eventId: 'EVT011', projectId: 'PRJ2026005', event: '泾河沿岸勘探启动', progress: 15, remark: '', createUser: 'admin', createTime: daysAgo(25) },
    { eventId: 'EVT012', projectId: 'PRJ2026005', event: '发现新石器时代文化层', progress: 35, remark: '深度1.2m处发现', createUser: 'admin', createTime: daysAgo(10) },
    { eventId: 'EVT013', projectId: 'PRJ2026007', event: '历史街区勘探启动', progress: 10, remark: '省级文保区域', createUser: 'admin', createTime: daysAgo(100) },
    { eventId: 'EVT014', projectId: 'PRJ2026007', event: '发现明代城墙基础', progress: 60, remark: '保存较好', createUser: 'admin', createTime: daysAgo(55) },
    { eventId: 'EVT015', projectId: 'PRJ2026007', event: '项目验收通过并归档', progress: 100, remark: '发现已列入文保档案', createUser: 'admin', createTime: daysAgo(30) },
    { eventId: 'EVT016', projectId: 'PRJ2026008', event: '工业园区勘探进场', progress: 10, remark: '分三个区域推进', createUser: 'admin', createTime: daysAgo(18) },
    { eventId: 'EVT017', projectId: 'PRJ2026010', event: '项目暂停，规划调整中', progress: 70, remark: '等待规划局通知', createUser: 'admin', createTime: daysAgo(5) },
    { eventId: 'EVT018', projectId: 'PRJ2026012', event: '矿区勘探启动', progress: 10, remark: '大面积作业', createUser: 'admin', createTime: daysAgo(32) },
    { eventId: 'EVT019', projectId: 'PRJ2026012', event: 'C区发现疑似冶炼遗址', progress: 40, remark: '初步判断为汉代', createUser: 'admin', createTime: daysAgo(12) },
  ];

  const eventFields = ['eventId', 'projectId', 'event', 'progress', 'remark', 'createUser', 'createTime'];
  const eventPlaceholders = eventFields.map(() => '?').join(', ');
  const eventSql = `INSERT OR IGNORE INTO project_events (${eventFields.join(', ')}) VALUES (${eventPlaceholders})`;

  for (const e of events) {
    const values = eventFields.map(f => e[f] !== undefined ? e[f] : null);
    db.run(eventSql, values);
  }

  // Save database
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);

  console.log(`Seeded ${count} projects and ${events.length} events successfully!`);
  db.close();
}

seed().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
