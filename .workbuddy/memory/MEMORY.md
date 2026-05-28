# 良渚古城資產公司勘探項目管理平台

## 技術棧
- 前端: Vue 3 + Vite 8 + Element Plus + Vue Router 4 + Axios + dayjs + SCSS
- 後端: Express + sql.js (SQLite) + multer + uuid (backend/ 目錄, CommonJS, 端口 3002)
- 備用後端: server/ 目錄 (ESM 版, 未使用)

## 關鍵修復記錄 (2026-05-27)
1. 後端路由順序問題: /api/projects/:id 在 /api/projects/archived 之前，導致 archived 被當作 ID。修復: 將 statistics/export/archived 路由移到 :id 之前
2. 登錄字段: 後端返回 userInfo，前端用 user → 兼容處理
3. 事件類型: 後端返回對象數組，前端當字符串 → 格式轉換
4. 統計API路徑: 前端 /api/statistics, 後端只有 /api/projects/statistics/summary → 兩端都修復
5. 附件列表: 後端扁平數組，前端期望分組 → 前端分組處理
6. 新增後端API: /api/statistics, /api/projects/export, /api/projects/archived, 歸檔/取消歸檔, 通訊錄導入
7. ProjectProcess.vue: processStatus/contractInfo 等字段不存在 → 改用 processPhase 推算
8. Progress.vue: progress 字段不存在 → fallback 到 constructionProgress.surveyProgress
9. AddressBook.vue: 批量導入接入後端API
10. ProjectEdit.vue: 類型選項改為從API動態加載
11. Archive.vue: reactive import 位置修復
12. UserManagement.vue: 清理調試 console.log

## 後端字段缺失(前端兼容處理)
- processStatus: 後端不返回, ProjectProcess.vue 改用 processPhase
- contractInfo/surveyInfo/acceptanceInfo/reportInfo: 後端不返回, 改用 processPhase 推算狀態
- dailyLogs: 後端不返回, Cockpit.vue 用 || [] 兼容
- progress: 後端不返回, Progress.vue fallback 到 surveyProgress
- currentPhase/siteStatus/estimatedCompletion: 後端不返回, 用 processPhase 推算

## 數據格式
- 通訊錄 API: 返回扁平數組
- 歸檔列表 API: 返回 {records, total, pages, page, pageSize} 分頁格式
- 項目列表 API: 返回 {records, total, page, pageSize} 分頁格式
