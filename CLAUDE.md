# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

良渚古城资产公司考古勘探项目管理平台 — 基于 Vue3 + Element Plus 的 SPA 应用，管理考古勘探项目全生命周期（合同签订→现场踏勘→进场勘探→报告审核→结款归档），含附件管理、GIS 地图、甘特图、电子台账、统计分析、数据导入导出。

- **主要用户**：良渚古城资产管理公司内部员工
- **部署环境**：阿里云 ECS Windows Server 2022，IIS + PM2，公网 IP 47.96.156.226
- **同级项目**：`../lz-prospecting-desktop/` — Electron 桌面版，U盘便携运行，sql.js 本地数据库

## Git 分支策略（2026-06-22 整并）

```
main — 稳定可部署版（服务器运行此分支）
  └── dev — 开发版（日常开发在此分支）
```

**工作流**：
1. 日常开发在 `dev` 分支 → 本地验证通过
2. 准备部署时：`git checkout main && git merge dev && git push origin main`
3. 服务器端：`git pull origin main && pm2 restart lz-prospecting`

**分支差异**：`dev` 比 `main` 多了字典驱动重构、台账系统、数据交换、Electron 支持、安全中间件。`main` 分支保留完整部署基础设施（deploy脚本/server.js/archiver等）。

**注意**：
- 不要直接在 `main` 上开发
- 数据库文件（`*.db`）不入库，已在 `.gitignore` 排除
- Electron 缓存（`.electron-cache/`）不入库
- 旧的 `考古勘探 - 在线部署/lz-prospecting-platform/` 已归档备份，不再使用

## Git 分支策略

```
main — 稳定可部署版（服务器运行此分支，你当前在此）
  └── dev — 开发版（含字典驱动重构、台账系统、数据交换、Electron支持等新功能）
```

**注意**：`main` 分支的代码是 10 阶段硬编码版本。`dev` 分支已重构为字典驱动体系。日常开发请切换到 `dev` 分支。

## 开发命令

```bash
# 前端（根目录）
npm install              # 安装依赖
npm run dev              # 启动开发服务器 (端口 5173, --host)
npm run build            # 生产构建 → dist/
npm run test             # Vitest 交互模式
npm run test:run         # Vitest 单次运行
npm run test:coverage    # Vitest + 覆盖率报告
npm run test:e2e         # Playwright E2E 测试
npm run test:e2e:ui      # Playwright E2E 交互界面

# 后端（backend/ 目录）
cd backend
npm install              # 安装后端依赖
npm start                # 启动后端 (端口 3002)

# 种子数据
node backend/seed-real-data.js   # 填充测试数据到 backend/src/data.db
```

## 技术栈

| 层 | 技术 | 版本 |
|---|---|---|
| 框架 | Vue 3 (Composition API, `<script setup>`) | 3.5 |
| 构建 | Vite（含 `@` → `src/` 别名） | 8 |
| UI | Element Plus (中文) + @element-plus/icons-vue | 2.14 |
| 状态 | Pinia | 2.3 |
| 路由 | Vue Router 4（含全局守卫 + Token 刷新） | 4.6 |
| HTTP | Axios（统一拦截器 + 401 排队重放） | 1.16 |
| 图表 | ECharts | 6.1 |
| 地图 | OpenLayers（含 GeoJSON/KML/KMZ/Shapefile 解析） | 10.9 |
| 坐标转换 | proj4（中国测绘坐标系支持） | 2.20 |
| 日期 | dayjs | 1.11 |
| Excel | xlsx（读写） | 0.18 |
| 工具 | @vueuse/core | 14.3 |
| 测试 | Vitest + @vue/test-utils + Playwright | 4.1 / 1.60 |
| 后端 | Express + sql.js (SQLite WASM) + bcryptjs | 4.18 |
| 安全 | helmet + express-rate-limit + CORS | — |
| 部署 | IIS + PM2 (Windows Server) | — |

## 架构核心

### 字典驱动阶段体系（2026-06-06 重构）

项目阶段不再硬编码在前端代码中。所有阶段配置（名称、子状态、颜色）存在数据库 `dictionaries` 表，管理员在「系统设置→字典管理」界面即可修改，无需改代码+重新部署。

```
数据库 dictionaries 表 → 后端 /api/dictionaries → useDictionaryStore → 所有页面
                                                  ↕ (10分钟缓存)
                                          constants/project.js (fallback 默认值)
```

- `useDictionaryStore`（`src/stores/dictionary.js`）：10 分钟缓存，加载失败自动用内置默认值兜底
- 5 大阶段：合同签订(1) → 现场踏勘(2) → 进场勘探(3) → 报告审核(4) → 结款归档(5)
- 每阶段 1-4 个子状态（如阶段 3：待审批→勘探中→勘探完工→项目验收）
- 子状态推导：`deriveSubStatus(project)` 根据里程碑时间字段判断（有验收时间=项目验收，有完工时间=勘探完工...）
- 旧常量 `PROJECT_PHASES`（`src/constants/project.js`）仍保留作为 fallback

### Mock 开发模式

`src/api/index.js` 中 `USE_MOCK` 开关。设为 `true` 时走 `src/api/mockService.js`，完全离线运行前端，无需启动后端。所有 API 模块通过 `withMock(realFn, mockFn)` 包装，统一切换。

### 认证流程

- 自研 Token 体系（base64url HMAC-SHA256，非标准 JWT）：Access Token 2 小时，Refresh Token 7 天
- 活跃 Token 存内存 Map，服务重启后全部失效（需重新登录）
- 路由守卫 `src/router/index.js`：检查 token → 过期自动静默刷新 → 失败踢登录页
- Axios 拦截器 `src/api/request.js`：401 时排队重放（`isRefreshing + refreshSubscribers` 防并发刷新）
- 密码：bcrypt 12 轮哈希，兼容旧版明文/SHA-256 格式（验证通过自动升级）
- 登录限流：同一 IP 15 分钟内最多 5 次失败尝试
- Token 存储在 localStorage：`accessToken`、`refreshToken`、`loginTime`、`userInfo`

### 项目缓存策略（SWR）

`src/stores/project.js` 实现 **stale-while-revalidate**：
- < 15 分钟 → 直接返回缓存（秒开）
- 15-20 分钟 → 返回缓存 + 后台静默刷新
- > 20 分钟或手动 `markNeedsRefresh()` → 强制拉取
- 统计数据独立缓存周期，同时适用相同策略

### 布局系统

`src/App.vue` 三种布局模式：
1. **Login** — 全屏独立布局
2. **Cockpit** — 全屏驾驶舱 (z-index 9999)
3. **默认** — 顶部导航 + 侧边栏 + 内容区，极光渐变背景 + 毛玻璃效果

侧边栏菜单分组：项目管理（决策看板/项目列表/归档）→ 项目跟踪（进度/时间线/统计/地图）→ 电子台账（4 类）→ 系统（通讯录/数据交换/设置/回收站-仅管理员）

### GIS 支持

- `src/utils/geoParser.js` — 统一解析 GeoJSON/KML/KMZ/Shapefile，内置 6 种中国常用投影坐标系（CGCS2000、XIAN80、Beijing54 等），自动 proj4 转换
- `src/composables/useBoundaryUpload.js` — 地块边界上传状态机 (idle→parsing→preview→uploading→success/error)
- 天地图 WMTS 作为底图（密钥已配置），OpenLayers 渲染
- 项目地块边界存 `project_boundaries` 表，后端 `/api/project-boundaries` CRUD

### 电子台账系统

4 类台账，各有独立页面（`src/views/ledger/`）：
- **归档材料台账** (`ArchiveLedger`) — 基于 attachments 表计算，9 类标准材料完整性检查
- **流程节点台账** (`ProcessLedger`) — 后端表 `process_ledger`
- **财务收支台账** (`FinanceLedger`) — 后端表 `finance_ledger`
- **勘探数据台账** (`ExplorationLedger`) — 后端表 `exploration_ledger`

台账后端用泛型工厂函数 `ledgerListHandler/CreateHandler/UpdateHandler/DeleteHandler` 注册，统一 CRUD。

### 数据交换模块

`src/views/exchange/DataExchange.vue` + 后端 API：
- Excel 导入导出（项目数据 + 附件批量打包 zip）
- 导入 preview → 确认 → execute 两步流程
- 通讯录模板下载 + Excel 批量导入

### Electron 桌面版（`../lz-prospecting-desktop/`）

独立项目，专为 U 盘便携运行设计：
- 主进程 `electron/main.cjs`：窗口管理 + IPC 处理（文件系统、数据库读写、对话框、电子归档）
- 渲染进程复用前端代码，sql.js 在渲染进程运行，通过 `window.electronAPI` IPC 读写磁盘数据库
- 数据库文件直接存 `data/data.db`，附件存 `data/uploads/`
- 支持一键电子归档：主进程直接创建 9 类材料文件夹结构，复制附件到本地
- `src/api/index.js` 中自动检测 Electron 环境（`window.electronAPI?.isElectron`），直接连 `localhost:3002`

## 目录约定

```
src/
├── api/           # API 接口 + request.js 拦截器 + mock 服务
├── assets/styles/ # 全局 SCSS 样式
├── components/    # 全局可复用组件（FilePreview, ProjectAttachmentModal 等）
├── composables/   # Vue Composition API 组合式函数
├── constants/     # 业务常量（项目类型、材料清单、子状态推导）
├── router/        # 路由配置（含全局守卫 + Token 刷新逻辑）
├── stores/        # Pinia 状态管理（auth, project, dictionary）
├── test/          # Vitest 测试（api/components/stores/utils/e2e 子目录）
├── utils/         # 工具函数（file.js, geoParser.js）
└── views/         # 页面组件（按业务模块分子目录）
    ├── login/     # 登录页
    ├── project/   # 项目列表/详情/新建/编辑/归档 + 筛选/表格组件
    ├── dashboard/ # 经营决策看板
    ├── tracking/  # 进度跟踪/时间线/统计报表
    ├── ledger/    # 4 类电子台账
    ├── map/       # 项目地图（OpenLayers + 天地图）
    ├── exchange/  # 数据交换（导入导出）
    ├── addressBook/ # 通讯录
    ├── system/    # 系统设置（含字典管理 DictManagement.vue）
    └── recycle/   # 回收站（仅管理员）
backend/           # 生产后端（Express + sql.js），单文件 src/index.js
backend/uploads/   # 上传文件存储
```

## 后端 API 路由一览

| 前缀 | 主要路由 | 说明 |
|------|---------|------|
| `/api/auth` | login, refresh, logout | 认证（login 有限流，refresh 换新 token） |
| `/api/projects` | CRUD + archive/unarchive + export + restore/permanent-delete + boundary | 项目核心 CRUD，归档/取消归档，回收站恢复/永久删除，地块边界 |
| `/api/statistics` | summary | 统计汇总（阶段/面积/金额/趋势） |
| `/api/dictionaries` | CRUD + sort + type-label | 字典管理（管理员），支持按 type 分组查询 |
| `/api/attachments` | upload/download/verify + batch-download/export/archive | 附件管理，验证文件完整性 |
| `/api/address-book` | CRUD + import + template | 通讯录，支持 Excel 导入 |
| `/api/users` | CRUD + reset-password | 用户管理（管理员） |
| `/api/events` | types, 按项目查询/创建 | 项目事件/时间线 |
| `/api/operation-logs` | 查询 | 操作日志 |
| `/api/units` | 查询 | 单位字典 |
| `/api/project-boundaries` | CRUD | 项目 GIS 地块边界 |
| `/api/export` | excel, zip | 数据导出（Excel 单文件 / ZIP 批量打包） |
| `/api/import` | preview, execute | 数据导入（两步：预览→确认执行） |
| `/api/process-ledger` | CRUD | 流程节点台账 |
| `/api/finance-ledger` | CRUD | 财务收支台账 |
| `/api/exploration-ledger` | CRUD | 勘探数据台账 |
| `/api/ledger/archive-completeness` | 查询 + refresh | 归档材料完整性台账 |
| `/api/health` | GET | 健康检查 |

## 修改边界

- **不要**修改密钥、环境变量和生产配置
- **不要**删除 `backend/src/data.db`、`backend/uploads/` 中的用户数据
- **不要**自动执行 `git push` 或触发部署
- 前后端通信使用 `/api` 前缀，Vite 开发代理 → `localhost:3002`
- 路径别名 `@` → `src/`，Vite 和 Vitest 均已配置
- 字典驱动体系：**优先读 Store 而非直接引用 `constants/project.js` 常量**

## 测试

- 测试文件位于 `src/test/`，按类型分目录：api/ components/ e2e/ stores/ utils/ integration/
- Vitest 环境：jsdom，全局 API 启用，setup 文件 `src/test/setup.js`
- 测试覆盖：API 层（project/attachment/addressBook）、工具函数（file）、组件（ProjectAttachmentModal）
- E2E 测试使用 Playwright
