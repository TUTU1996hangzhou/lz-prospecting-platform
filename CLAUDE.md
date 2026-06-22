# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

良渚古城资产公司考古勘探项目管理平台 — 基于 Vue3 + Element Plus 的 SPA 应用，管理考古勘探项目全生命周期（从合同签订到归档），含附件管理、GIS 地图、甘特图、统计分析。

- **主要用户**：良渚古城资产管理公司内部员工
- **部署环境**：阿里云 ECS Windows Server 2022，IIS + PM2，公网 IP 47.96.156.226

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
npm run test:e2e:ui     # Playwright E2E 交互界面

# 后端（backend/ 目录 — 生产版）
cd backend
npm install              # 安装后端依赖
npm start                # 启动后端 (端口 3002)

# 后端种子数据
node backend/seed-real-data.js   # 填充测试数据到 backend/src/data.db
```

## 技术栈

| 层 | 技术 | 版本 |
|---|---|---|
| 框架 | Vue 3 (Composition API) | 3.5 |
| 构建 | Vite | 8 |
| UI | Element Plus (中文) | 2.14 |
| 状态 | Pinia | 2.3 |
| 路由 | Vue Router 4 | 4.6 |
| HTTP | Axios | 1.16 |
| 图表 | ECharts | 6.1 |
| 地图 | OpenLayers | 10.9 |
| 日期 | dayjs | 1.11 |
| Excel | xlsx | 0.18 |
| 测试 | Vitest + @vue/test-utils + Playwright | 4.1 / 1.60 |
| 后端 | Express + sql.js (SQLite WASM) | 4.18 |
| 部署 | IIS + PM2 (Windows Server) | — |

## 架构核心

### 双后端目录

- **`backend/`** — 生产后端，更成熟的实现，数据库 `backend/src/data.db`（预填充）
- **`server/`** — 开发测试后端，功能更简
- 两者都是 Express + SQL.js，端口均为 3002，**当前以 `backend/` 为准**
- Vite 开发服务器将 `/api` 代理到 `http://localhost:3002`

### Mock 开发模式

所有 API 模块都有 `USE_MOCK` 开关（见 `src/api/index.js`）。设为 `true` 时走 `src/api/mockService.js`，完全离线运行前端，无需启动后端。

### 认证流程

- Access Token 有效期 **2 小时**，Refresh Token **7 天**
- 路由守卫 `src/router/index.js`：检查 token，过期自动静默刷新
- Axios 拦截器 `src/api/request.js`：401 时排队重放请求（防止并发刷新）
- Token 存储在 localStorage：`accessToken`、`refreshToken`、`loginTime`

### 项目缓存策略

`src/stores/project.js` 实现了 **stale-while-revalidate**：
- 新鲜窗口 15 分钟 → 直接返回缓存
- 15-20 分钟 → 返回缓存 + 后台静默刷新
- 超过 20 分钟或手动标记 `needsRefresh` → 强制拉取

### 10 阶段项目流程

`src/constants/project.js` 中 `PROJECT_PHASES`：
合同待签订 → 踏勘待进行 → 踏勘已完成 → 进场待审批 → 勘探进行中 → 勘探已完成 → 报告待审核 → 报告已审批 → 结款待完成 → 已归档

### 9 类标准归档材料

`src/constants/project.js` 中 `MATERIAL_LIST`：合同会签单、法律审核意见书、合同、勘探日记、验收单、照片册、探孔登记表、勘探报告、电子文件

### GIS 支持

`src/utils/geoParser.js` — 统一解析 GeoJSON/KML/KMZ/Shapefile，返回 `{geojson, metadata, format}`
`src/composables/useBoundaryUpload.js` — 地块边界上传状态机 (idle→parsing→preview→uploading→success/error)

### 布局系统

`src/App.vue` 三种布局模式：
1. **Login** — 全屏独立布局
2. **Cockpit** — 全屏驾驶舱 (z-index 9999)
3. **默认** — 顶部导航 + 侧边栏 + 内容区，极光渐变背景 + 毛玻璃效果

侧边栏菜单分三组：项目管理（决策看板/项目列表/归档）、项目跟踪（流程/进度/甘特图/统计/地图）、系统设置（通讯录/设置/回收站-仅管理员）

## 目录约定

```
src/
├── api/           # API 接口（每个文件对应一个业务域）
├── assets/styles/ # 全局 SCSS 样式
├── components/    # 全局可复用组件
├── composables/   # Vue Composition API 组合式函数
├── constants/     # 常量定义（项目类型、状态、材料清单）
├── router/        # 路由配置（含守卫）
├── stores/        # Pinia 状态管理
├── test/          # Vitest 测试文件
├── utils/         # 工具函数
└── views/         # 页面组件（按业务模块分子目录）
backend/           # 生产后端（Express + SQL.js）
server/            # 开发后端（Express + SQL.js）
archiver/          # 归档工具脚本
```

## 修改边界

- **不要**修改密钥、环境变量和生产配置
- **不要**删除用户数据、迁移文件和历史记录
- **不要**自动执行 `git push` 或触发部署
- 需要破坏性操作时先停止并询问
- 前后端通信使用 `/api` 前缀，由 Vite 代理或 IIS URL Rewrite 转发

## 测试

- 测试文件位于 `src/test/`，命名 `*.test.js`
- Vitest 配置在 `vite.config.js` 的 `test` 字段：jsdom 环境，全局 API 启用
- 测试覆盖：API 层（project/attachment/addressBook）、工具函数（file）、组件（ProjectAttachmentModal）
- E2E 测试使用 Playwright，配置见 `playwright.config.js`（如存在）
