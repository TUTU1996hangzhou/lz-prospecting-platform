# 良渚古城勘探项目管理平台 — 项目全记录

> 生成日期：2026-06-06 | 基于全量源码阅读

---

## 一、项目概览

**项目名称**：lz-prospecting-platform（良渚古城资产公司 — 考古勘探项目管理平台）

**定位**：面向杭州良渚古城资产经营管理有限公司的考古勘探项目全生命周期管理系统，覆盖从合同签订到归档的 10 个标准阶段。

**技术栈**：

| 层级 | 技术 | 版本 |
|------|------|------|
| 框架 | Vue 3 | 3.5 |
| 构建 | Vite | 8 |
| UI 库 | Element Plus | 2.14 |
| 状态管理 | Pinia | 2.3 |
| 路由 | Vue Router | 4.6 |
| 图表 | ECharts | 6.1 |
| 地图 | OpenLayers | 10.9 |
| HTTP | Axios | 1.16 |
| 样式 | SCSS | — |
| 后端 | Express + sql.js (SQLite) | — |
| 部署 | IIS + PM2 (阿里云 ECS) | — |

**部署地址**：`http://47.96.156.226`（阿里云杭州节点 Windows Server 2022）

**设计风格**：Aurora Glass（玻璃拟态 / Glassmorphism）— 4 种主题预设 + 暗色模式

---

## 二、目录结构

```
lz-prospecting-platform/
├── src/                          # 前端源码
│   ├── api/                      # API 接口层（13 个模块）
│   ├── assets/styles/main.scss   # 全局样式（Aurora Glass 设计系统，1212行）
│   ├── components/               # 全局组件（4 个弹窗/预览组件）
│   ├── composables/              # Composition API（useBoundaryUpload）
│   ├── constants/project.js      # 业务常量（阶段、材料、文件限制）
│   ├── router/index.js           # 路由配置（17 条路由）
│   ├── stores/                   # Pinia 状态（auth/project/app）
│   ├── utils/                    # 工具函数（file.js + geoParser.js）
│   ├── views/                    # 页面视图（19 个 Vue 文件）
│   ├── main.js                   # 入口
│   └── App.vue                   # 根组件（布局框架，697行）
│
├── server/                       # 新版后端（当前使用）
│   ├── src/index.js              # 主文件（1499行，ESM）
│   ├── backup.js                 # 备份模块
│   ├── migrate-data.js           # 数据迁移脚本（从 backend 迁入）
│   └── seed-projects.js          # 样例数据脚本
│
├── backend/                      # 原版后端（功能更丰富，3011行）
│   ├── src/index.js              # 主文件（CommonJS）
│   ├── src/data.db               # 原始真实数据库（11项目/3用户/35事件/17联系人）
│   ├── seed-real-data.js         # 真实数据导入脚本
│   └── export_db.js              # 数据库导出 Excel
│
├── scripts/                      # 运维脚本
│   ├── Backup-Database.ps1       # 生产级备份（每日凌晨1点）
│   ├── Backup-Database.bat       # 批处理备用方案
│   ├── Set-BackupPassword.ps1    # 密码加密工具
│   └── 部署文档.md               # 运维手册
│
├── deploy.ps1                    # 一键部署脚本（完整版）
├── deploy-simple.ps1             # 简化版部署
├── backup.ps1                    # 手动备份
├── server.js                     # 生产统一服务器（IIS 前端 + API 代理）
├── vite.config.js                # Vite 配置（端口5173，代理/api→3002）
├── CLAUDE.md                     # AI 助手上下文文档
└── index.html                    # SPA 入口（Outfit 字体）
```

---

## 三、前端页面清单

### 3.1 核心页面（已完成 Aurora Glass 设计重构）

| 页面 | 文件 | 行数 | 说明 |
|------|------|------|------|
| 登录 | `views/login/Login.vue` | 511 | 沉浸式玻璃拟态登录，浮动光晕装饰，记住我功能 |
| 决策看板 | `views/dashboard/Dashboard.vue` | 537 | 4 个 KPI 卡片 + 4 个 ECharts 图表 |
| 项目列表 | `views/project/ProjectList.vue` | 1146 | 多维度筛选 + 高级搜索 + 表格/网格双视图 + 批量操作 |
| 布局框架 | `App.vue` | 697 | 毛玻璃侧边栏/顶栏 + Aurora 渐变背景 + 3种布局模式 |

### 3.2 项目模块

| 页面 | 文件 | 行数 | 说明 |
|------|------|------|------|
| 项目详情 | `views/project/ProjectDetail.vue` | 1706 | 流程图 + 时间线 + 勘探日志 CRUD + 联系人管理（最大视图文件） |
| 新建项目 | `views/project/ProjectCreate.vue` | 707 | 表单 + 浙江省区县级联选择 + 面积-金额自动计算 |
| 编辑项目 | `views/project/ProjectEdit.vue` | 539 | 与创建页高度相似，区域编辑用文本框而非级联 |
| 项目表格 | `views/project/components/ProjectTable.vue` | 489 | 表格/网格双视图 + 分页 |
| 筛选组件 | `views/project/components/ProjectFilter.vue` | 485 | 两行筛选条件 + 高级搜索 |

### 3.3 进度与流程模块

| 页面 | 文件 | 行数 | 说明 |
|------|------|------|------|
| 甘特图 | `views/progress/Gantt.vue` | 1392 | 手写甘特图，4种时间粒度，左右分栏同步滚动 |
| 进度管理 | `views/progress/Progress.vue` | 502 | 商务进度表 + 施工进度表 + 阶段分布 |
| 流程概览 | `views/process/ProjectProcess.vue` | 527 | 5大主阶段卡片 + 10子阶段网格 + 项目明细表 |

### 3.4 数据展示模块

| 页面 | 文件 | 行数 | 说明 |
|------|------|------|------|
| 指挥舱 | `views/Cockpit.vue` | 1134 | 全屏三栏大屏，OpenLayers地图 + ECharts + 实时时钟 |
| 统计分析 | `views/Statistics.vue` | 928 | 4个Tab（总览/月度/人员/台账），支持Excel导出 |

### 3.5 功能模块

| 页面 | 文件 | 行数 | 说明 |
|------|------|------|------|
| 通讯录 | `views/addressBook/AddressBook.vue` | 883 | CRUD + 搜索/排序/分页 + Excel/文本批量导入 |
| 系统设置 | `views/system/Settings.vue` | 1565 | 5个Tab（个性化/字典/用户/日志/数据同步） |
| 用户管理 | `views/system/UserManagement.vue` | 494 | 与Settings中用户管理Tab功能重复 |
| 归档列表 | `views/archive/Archive.vue` | 273 | 已归档项目列表 + 取消归档 |
| 回收站 | `views/recycle/RecycleBin.vue` | 435 | 软删除项目 + 恢复/永久删除 |
| 项目地图 | `views/map/ProjectMap.vue` | 1152 | OpenLayers + 红线上传(shp/kml/kmz/geojson) |

### 3.6 全局组件

| 组件 | 文件 | 说明 |
|------|------|------|
| 文件预览 | `components/FilePreview.vue` | 图片/PDF弹窗预览 |
| 附件管理 | `components/ProjectAttachmentModal.vue` | 上传/下载/验证/归档，含图片压缩 + MD5校验 |
| 事件记录 | `components/ProjectEventModal.vue` | 项目大事记CRUD，11种事件类型 |
| 项目导入 | `components/ProjectImportModal.vue` | Excel模板下载 + 上传 + 格式说明 |

---

## 四、API 接口层

### 4.1 请求架构

- **统一实例**：`src/api/request.js` — Axios 封装，JWT 注入，401 自动刷新 + 请求排队
- **Mock 开关**：`src/api/index.js` 中 `USE_MOCK = false`（当前使用真实API）
- **基础地址**：开发环境走 Vite proxy，生产环境直连 `hostname:3002`

### 4.2 接口模块

| 模块 | 文件 | 端点数 | 说明 |
|------|------|--------|------|
| 认证 | `api/auth.js` | 4 | login/logout/current/refresh |
| 项目 | `api/project.js` | 20 | CRUD + 批量操作 + 导入导出 + 回收站 |
| 附件 | `api/attachment.js` | 9 | 上传/下载/验证/归档打包 |
| 事件 | `api/event.js` | 4 | 事件CRUD + 类型列表 |
| 通讯录 | `api/addressBook.js` | 6 | CRUD + 文本导入 + Excel导入 |
| 字典 | `api/dictionary.js` | 8 | CRUD + 排序 + 类型标签 |
| 用户 | `api/user.js` | 6 | CRUD + 密码重置 |
| 归档 | `api/archive.js` | 3 | 归档/归档列表/取消归档 |
| 操作日志 | `api/operationLog.js` | 1 | 只读查询 |
| Mock数据 | `api/mock.js` | — | 7个样例项目 + 20个联系人 |
| Mock服务 | `api/mockService.js` | 44 | 模拟全部接口行为 |

---

## 五、状态管理

### 5.1 Auth Store (`stores/auth.js`)

- Token 双令牌方案：Access Token (2h) + Refresh Token (7d)
- localStorage 持久化，启动时自动恢复
- 路由守卫中静默刷新过期 Token

### 5.2 Project Store (`stores/project.js`)

- **SWR 缓存策略**：stale-while-revalidate，15分钟新鲜 + 5分钟陈旧可用
- 按 `processPhase` 分组统计，JSON-in-string 字段解析
- 支持全量拉取（cockpit/dashboard 用）

### 5.3 App Store (`stores/app.js`)

- 侧边栏折叠状态、全局 loading、页面标题
- 注：App.vue 实际使用本地 ref 管理侧边栏，此 store 部分字段未被使用

---

## 六、后端对比

### 6.1 server/（新版，当前部署使用）

- ES Module，~1500行
- 8张表：projects, project_events, attachments, users, address_book, daily_logs, operation_logs, dictionaries, backup_records
- 字段风格：camelCase（projectId, processPhase）
- 认证：伪 Token（`REAL_TOKEN_` 前缀），无真正 JWT
- 删除：物理删除（级联）
- 备份模块（backup.js）

### 6.2 backend/（原版，功能更丰富）

- CommonJS，~3000行
- 额外表：project_boundaries（地图红线）, dictionary_type_labels
- 字段风格：snake_case（project_id, process_phase）
- 认证：HMAC-SHA256 签名双 Token
- 删除：软删除（is_deleted）+ 回收站 + 恢复
- 独有能力：Excel导入导出、文件MD5校验、项目红线管理、联系人自动同步、16种默认字典
- 真实数据库：11个项目（金华地区考古勘探）、3个用户、35条事件、17个联系人

### 6.3 数据迁移

`server/migrate-data.js` 实现了从 backend → server 的数据迁移：
- snake_case → camelCase 字段映射
- 密码重新哈希（固定 salt）
- JSON 字段重构（business_progress → contractInfo 等）
- 事件表 events → project_events
- 通讯录 contacts → address_book

---

## 七、设计系统（Aurora Glass）

### 7.1 核心令牌

```css
--glass-bg: hsl(0 0% 100% / 0.58);
--glass-border: hsl(0 0% 100% / 0.60);
--glass-blur: 24px;
--glass-inner-glow: inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
--shadow-glass: 0 8px 32px hsl(0 0% 0% / 0.06);
```

### 7.2 主题预设

| 主题 | data-theme | 主色调 |
|------|-----------|--------|
| 默认 | default | 靛蓝 H239 |
| 自然 | nature | 绿色 H152 |
| 琥珀 | amber | 暖橙 H32 |
| 紫韵 | purple | 紫色 H270 |

### 7.3 设计特征

- Aurora 渐变背景：多层 radial-gradient 营造柔和光晕
- 毛玻璃面板：backdrop-filter: saturate(180%) blur(24px)
- 弹簧动效：cubic-bezier(0.34, 1.56, 0.64, 1)
- 交错入场：stagger-children > * 逐帧延迟 60ms
- 完整暗色模式：html.dark 覆盖全部 Element Plus 组件

---

## 八、GIS 能力

- **地图引擎**：OpenLayers 10.9
- **底图**：天地图卫星影像 + 注记图层（API Key 通过 .env 注入）
- **红线解析**：`geoParser.js` 支持 GeoJSON / KML / KMZ / Shapefile
- **坐标系**：自动检测 CGCS2000 3度带投影（EPSG:4543-4551），转换至 WGS84
- **行政边界**：从 geo.datav.aliyun.com 加载浙江省/市/区县三级 GeoJSON
- **边界上传**：`useBoundaryUpload.js` composable，状态机驱动（idle→parsing→preview→uploading→success）

---

## 九、部署方案

### 9.1 生产环境

```
阿里云 ECS Windows Server 2022（杭州）
├── IIS（端口 80）
│   ├── 静态文件服务（dist/）
│   ├── Vue Router URL 重写
│   ├── /api/* 反向代理 → localhost:3002
│   └── CORS 头注入
└── PM2（Node.js 进程）
    └── backend/src/index.js（端口 3002）
```

### 9.2 备份策略

- **每日凌晨 1:00**：`scripts/Backup-Database.ps1` 自动执行
- **保留周期**：60 天
- **备份内容**：data.db + uploads/ 压缩包 + info.json + MD5 校验
- **存储位置**：`C:\lz-prospecting\backups\`
- **磁盘预检**：可用空间 > 10GB

---

## 十、已发现的问题和风险

### 10.1 代码质量

| 问题 | 位置 | 严重度 |
|------|------|--------|
| 文件过大 | Settings.vue (1565行)、ProjectDetail.vue (1706行)、Gantt.vue (1392行) | 中 |
| 功能重复 | UserManagement.vue 与 Settings 用户管理Tab 完全重复 | 低 |
| 硬编码区划 | 浙江省区县数据在 ProjectCreate.vue 和 ProjectFilter.vue 中各写一份 | 低 |
| API 路径不一致 | 导入/模板用 `/api/project/`（单数），其他用 `/api/projects/`（复数） | 低 |
| server.js 模块冲突 | CommonJS require 在 ESM 项目中可能报错 | 中 |

### 10.2 安全

| 问题 | 位置 | 说明 |
|------|------|------|
| 密码明文编码 | Login.vue | `btoa/atob` 编码存 localStorage，非加密 |
| API Key 暴露 | Cockpit.vue, ProjectMap.vue | 天地图 Key 有明文 fallback |
| 认证实现薄弱 | server/index.js | 伪 Token 方案，无签名验证 |
| 密码显示 | UserManagement.vue | 重置后 ElMessage 直接显示新密码 |

### 10.3 性能

| 问题 | 位置 | 说明 |
|------|------|------|
| 全量加载 | Dashboard/Statistics/Progress/ProjectProcess | `pageSize: 1000` 一次拉全部 |
| 前端分页 | AddressBook.vue | 一次获取全部后前端排序/分页 |
| 甘特图无虚拟滚动 | Gantt.vue | 项目多时可能卡顿 |

### 10.4 两套后端差异

当前前端通过 `server/` 运行，但 `backend/` 功能更完整（Excel导入导出、回收站、文件校验、红线管理）。这意味着前端调用的部分 API 端点在 `server/` 中可能未实现或行为不一致。

---

## 十一、业务常量

### 11.1 项目流程阶段（10 阶段）

| 阶段 | 名称 | 颜色 |
|------|------|------|
| 1 | 合同待签订 | #909399 |
| 2 | 现场踏勘 | #E6A23C |
| 3 | 进场勘探 | #409EFF |
| 4 | 勘探中 | #165DFF |
| 5 | 报告编制 | #8B5CF6 |
| 6 | 报告提交 | #10B981 |
| 7 | 项目结款 | #059669 |
| 8 | 项目验收 | #047857 |
| 9 | 开票 | #0D9488 |
| 10 | 归档 | #6B7280 |

### 11.2 标准归档材料（9 类）

1. 合同会签单
2. 法律意见书
3. 勘探合同
4. 勘探日记
5. 验收单
6. 照相登记表
7. 探孔登记表
8. 勘探报告
9. 电子材料及扫描件

### 11.3 事件类型（11 种）

合同签订、现场踏勘、进场勘探、报告编制、报告提交、项目结款、结款申请、项目验收、项目归档、异常提醒、其他

---

## 十二、数据库现状

### server/src/data.db（当前运行）

经 `migrate-data.js` 从 backend 迁移而来：

- **9 个项目**（金华地区考古勘探，含 2 个测试项目）
- **3 个用户**：admin/管理员、wanglin/王琳、tuguanghao/屠光浩
- **35 条事件记录**
- **17 个通讯录联系人**（浙江省文物考古研究所研究员等）

### backend/src/data.db（原始数据库）

完整的生产数据，包含 project_boundaries（地图红线）和 dictionary_type_labels（字典标签）等 server 端不具备的表。
