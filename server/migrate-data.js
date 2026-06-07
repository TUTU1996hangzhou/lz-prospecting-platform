import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SQL = await initSqlJs();

// ---- 读取原始数据库 ----
const oldDbPath = path.join(__dirname, '..', 'backend', 'src', 'data.db');
const oldDb = new SQL.Database(fs.readFileSync(oldDbPath));

// ---- 读取当前数据库（保留表结构，清空假数据） ----
const newDbPath = path.join(__dirname, 'src', 'data.db');
const newDb = new SQL.Database(fs.readFileSync(newDbPath));

const SALT = 'lz_prospecting_2024';
function hashPassword(password) {
  return crypto.createHash('sha256').update(password + SALT).digest('hex').substring(0, 32);
}

// ---- 1. 清空当前假数据 ----
console.log('清空当前假数据...');
newDb.run('DELETE FROM project_events');
newDb.run('DELETE FROM projects');
newDb.run('DELETE FROM users');
newDb.run('DELETE FROM attachments');

// ---- 2. 迁移用户 ----
console.log('\n迁移用户...');
const users = oldDb.exec('SELECT * FROM users');
if (users.length > 0) {
  const cols = users[0].columns;
  const roleMap = { ADMIN: '系统管理员', USER: '普通用户' };
  for (const row of users[0].values) {
    const u = {};
    cols.forEach((c, i) => u[c] = row[i]);
    
    const roleName = roleMap[u.role] || '普通用户';
    // 重新设置密码：admin/admin123, 其他用户统一 user123
    const password = u.username === 'admin' ? 'admin123' : 'user123';
    const hashedPwd = hashPassword(password);
    
    newDb.run(
      'INSERT OR REPLACE INTO users (id, username, password, name, phone, email, role, roleName, status, createTime) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [u.id, u.username, hashedPwd, u.name, u.phone || null, u.email || null, u.role, roleName, u.status ?? 1, u.created_at || new Date().toISOString()]
    );
    console.log(`  ${u.username} -> ${u.name} (${roleName})`);
  }
}

// ---- 3. 迁移项目 ----
console.log('\n迁移项目...');
const projects = oldDb.exec('SELECT * FROM projects WHERE (is_deleted IS NULL OR is_deleted = 0)');
if (projects.length > 0) {
  const cols = projects[0].columns;
  for (const row of projects[0].values) {
    const p = {};
    cols.forEach((c, i) => p[c] = row[i]);

    // 计算 progress
    let progress = 0;
    try {
      const cp = JSON.parse(p.construction_progress || '{}');
      progress = cp.surveyProgress || 0;
    } catch(e) {}
    if (p.process_phase >= 5) progress = 100;

    // 映射字段
    const processStatus = p.process_phase >= 5 ? '已完成' : 
                          p.process_phase >= 4 ? '收尾中' :
                          p.process_phase >= 2 ? '勘探中' :
                          p.process_phase >= 1 ? '准备中' : '待启动';

    // 构建 contractInfo JSON
    let contractInfo = null;
    if (p.business_progress) {
      try {
        const bp = JSON.parse(p.business_progress);
        contractInfo = JSON.stringify({
          contractNo: '',
          amount: bp.totalAmount || 0,
          signDate: p.contract_sign_time || null,
          totalAmount: bp.totalAmount || 0,
          receivedAmount: bp.receivedAmount || 0,
          paymentProgress: bp.paymentProgress || 0
        });
      } catch(e) { contractInfo = null; }
    }

    // 构建 surveyInfo JSON
    let surveyInfo = null;
    try {
      const cp = JSON.parse(p.construction_progress || '{}');
      if (cp.surveyProgress !== undefined) {
        surveyInfo = JSON.stringify({
          surveyNo: '',
          totalPoints: 0,
          completedPoints: 0,
          surveyProgress: cp.surveyProgress || 0,
          exploredArea: cp.exploredArea || 0
        });
      }
    } catch(e) {}

    // 构建 acceptanceInfo
    let acceptanceInfo = null;
    if (p.project_acceptance_time) {
      acceptanceInfo = JSON.stringify({
        acceptDate: p.project_acceptance_time,
        result: '合格',
        reportSubmitted: !!p.report_submit_time
      });
    }

    // 构建 reportInfo
    let reportInfo = null;
    if (p.report_submit_time) {
      reportInfo = JSON.stringify({
        reportDate: p.report_submit_time,
        reportNo: ''
      });
    }

    // region 格式
    const region = p.province || '';
    const formatRegion = [p.province, p.city, p.district].filter(Boolean).join('/');

    newDb.run(
      `INSERT OR REPLACE INTO projects (
        projectId, name, type, typeName, commissionTime, startTime, endTime,
        province, city, district, region, formatRegion, area, address,
        status, urgency, remark, progress, processStatus, processPhase,
        contractInfo, surveyInfo, acceptanceInfo, reportInfo,
        businessProgress, constructionProgress,
        entrustingUnit, localHeritageOffice, constructionUnit, teamLeader,
        isArchived, archivedTime, archiveAttachmentCheck, createTime
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.id, p.name, p.type || 'PROSPECTING', p.type_name || '考古勘探项目',
        p.commission_time || null, p.start_time || null, p.end_time || null,
        p.province || null, p.city || null, p.district || null, region, formatRegion,
        p.area || null, p.address || null,
        p.status ?? 1, p.urgency ?? 1, p.remark || '',
        progress, processStatus, p.process_phase ?? 0,
        contractInfo, surveyInfo, acceptanceInfo, reportInfo,
        p.business_progress || null, p.construction_progress || null,
        p.entrusting_unit || null, p.local_heritage_office || null,
        p.construction_unit || null, p.team_leader || null,
        p.is_archived ?? 0, p.archive_time || null,
        p.is_archived ? 1 : 0,
        p.created_at || new Date().toISOString()
      ]
    );
    console.log(`  ${p.name} (phase=${p.process_phase}, area=${p.area})`);
  }
}

// ---- 4. 迁移事件 ----
console.log('\n迁移事件...');
const events = oldDb.exec('SELECT * FROM events');
let eventCount = 0;
if (events.length > 0) {
  const cols = events[0].columns;
  for (const row of events[0].values) {
    const e = {};
    cols.forEach((c, i) => e[c] = row[i]);

    newDb.run(
      'INSERT OR IGNORE INTO project_events (eventId, projectId, event, progress, paymentAmount, remark, createUser, createTime) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [e.id, e.project_id, e.event, e.progress || 0, e.payment_amount || null, e.remark || '', e.create_user || 'system', e.create_time || e.created_at || new Date().toISOString()]
    );
    eventCount++;
  }
  console.log(`  迁移 ${eventCount} 条事件记录`);
}

// ---- 5. 迁移通讯录 ----
console.log('\n迁移通讯录...');
const contacts = oldDb.exec('SELECT * FROM contacts');
let contactCount = 0;
if (contacts.length > 0) {
  const cols = contacts[0].columns;
  for (const row of contacts[0].values) {
    const c = {};
    cols.forEach((col, i) => c[col] = row[i]);
    
    newDb.run(
      'INSERT OR IGNORE INTO address_book (id, name, unit, phone, email, remark, createTime) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [c.id, c.name, c.unit || '', c.phone || '', c.email || '', c.remark || '', c.created_at || new Date().toISOString()]
    );
    contactCount++;
  }
  console.log(`  迁移 ${contactCount} 条联系人`);
}

// ---- 6. 保存 ----
console.log('\n保存数据库...');
const data = newDb.export();
const buffer = Buffer.from(data);
fs.writeFileSync(newDbPath, buffer);
console.log(`数据库已保存: ${newDbPath} (${buffer.length} bytes)`);

// ---- 7. 验证 ----
const verifyDb = new SQL.Database(fs.readFileSync(newDbPath));
const vProj = verifyDb.exec('SELECT COUNT(*) FROM projects');
const vUser = verifyDb.exec('SELECT COUNT(*) FROM users');
const vEvent = verifyDb.exec('SELECT COUNT(*) FROM project_events');
const vAddr = verifyDb.exec('SELECT COUNT(*) FROM address_book');
console.log('\n=== 验证结果 ===');
console.log(`  Projects: ${vProj[0].values[0][0]}`);
console.log(`  Users: ${vUser[0].values[0][0]}`);
console.log(`  Events: ${vEvent[0].values[0][0]}`);
console.log(`  Address book: ${vAddr[0].values[0][0]}`);

const sampleProj = verifyDb.exec('SELECT projectId, name, progress, processStatus FROM projects LIMIT 3');
console.log('\n=== 项目样例 ===');
sampleProj[0].values.forEach(r => console.log(`  ${r[0].substring(0, 8)}... | ${r[1]} | ${r[2]}% | ${r[3]}`));

oldDb.close();
newDb.close();
verifyDb.close();

console.log('\n迁移完成！');
process.exit(0);
