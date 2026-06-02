# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

良渚古城资产公司勘探项目管理平台 — a full-stack application for managing archaeological prospecting projects, document attachments, and contacts.

## Architecture

Frontend and backend are colocated in this directory:

```
lz-prospecting-platform/
├── src/                          # Vue 3 frontend
│   ├── api/                      # API layer (real + mock)
│   ├── components/               # Shared components
│   ├── constants/project.js      # Business constants (types, phases, materials, file rules)
│   ├── router/index.js           # Routes with auth guards
│   ├── utils/file.js             # File validation, hashing, download helpers
│   ├── views/                    # Page-level components
│   │   ├── project/              # Project CRUD (list, create, edit, detail)
│   │   ├── process/              # Project workflow/phase management
│   │   ├── progress/             # Progress tracking with Gantt chart
│   │   ├── archive/              # Archived projects
│   │   ├── addressBook/          # Contact management
│   │   ├── system/               # User management (ADMIN only)
│   │   ├── login/                # Login page
│   │   ├── Cockpit.vue           # Full-screen dashboard
│   │   └── Statistics.vue        # Project statistics
│   └── test/                     # Tests (api/, e2e/, utils/, components/)
├── backend/
│   └── src/
│       ├── index.js              # Express API server (~55KB, all routes in one file)
│       └── data.db               # sql.js SQLite database (auto-created)
├── uploads/                      # Uploaded attachments (served statically)
├── vite.config.js                # Vite config with proxy to backend (:3002)
└── playwright.config.js          # Playwright E2E config
```

### Frontend Stack
- Vue 3.5+ with Composition API (`<script setup>`)
- Vite 8 for build/dev
- Element Plus 2.14 for UI components
- Vue Router 4 for routing
- Axios for API calls
- xlsx for Excel import/export
- SCSS for styles

### Backend Stack
- Express.js API server (port 3002)
- sql.js (SQLite, persisted to `backend/src/data.db`)
- multer for file uploads (max 1GB/file)
- xlsx for Excel generation

### API Mock/Real Toggle

`src/api/index.js` controls whether the frontend uses mock data or the real backend:
- `USE_MOCK = true` — all API calls go through `src/api/mockService.js` (in-memory mock data)
- `USE_MOCK = false` — calls go to `API_BASE_URL` (default: `http://localhost:3002`)

Each API function in `src/api/project.js`, `src/api/attachment.js`, etc. checks `USE_MOCK` and delegates accordingly. When adding new API endpoints, follow this pattern.

### Auth Model

- JWT-like token stored in `localStorage` as `accessToken`
- Token expires after 7 days (checked in router guard)
- User info stored in `localStorage` as `userInfo` (JSON)
- Roles: `ADMIN` (full access including user management) and `USER`
- Default credentials: `admin` / `admin123`

### Key Business Logic

**Project phases** (`constants/project.js` — `PROJECT_PHASES`): 10 stages from contract signing through archival.

**Material types** (`constants/project.js` — `MATERIAL_LIST`): 9 standard document types required for archival (contracts, reports, photos, etc.).

**File uploads**: Only `.pdf`, `.doc`, `.docx`, `.jpg`, `.jpeg`. Size limits vary by type (PDF 50MB, Word 100MB, images 10MB). Images auto-compressed. SHA-256 integrity verification on upload.

**Project archival**: Validates that all 9 required material types have attachments and construction progress is 100% before allowing archive.

**Gantt chart**: Uses 5 phase time fields (contract_sign_time, survey_start_time, construction_start_time, report_submit_time, archive_time) for colored segment display.

## Commands

```bash
# Frontend
npm install
npm run dev              # Dev server on port 5173 (with --host)
npm run build            # Production build → dist/

# Backend (from backend/)
npm install
node src/index.js        # API server on port 3002

# Testing
npm run test             # Vitest watch mode
npm run test:run         # Vitest single run
npm run test:coverage    # With coverage
npm run test:e2e         # Playwright E2E (requires backend running on :3002)
npm run test:e2e:ui      # Playwright with UI
```

Run a single test file:
```bash
npx vitest run src/test/api/project.test.js
```

## Key API Endpoints

**Projects**: `GET/POST /api/projects`, `GET/PUT/DELETE /api/projects/:id`, `POST /api/projects/:id/archive`, `POST /api/projects/:id/unarchive`

**Attachments**: `GET/POST /api/projects/:projectId/attachments`, `DELETE /api/attachments/:id`

**Import/Export**: `GET /api/project/template`, `POST /api/project/import`, `GET /api/projects/export`

**Address Book**: `GET/POST /api/address-book`, `GET /api/address-book/template`, `POST /api/address-book/import/excel`

**Auth**: login/logout endpoints in `src/api/auth.js`

**Other**: `GET /api/health`, `GET /api/statistics`

## Database Schema

**projects** — Core project data: name, type, location (province/city/district/address), area, status, urgency (1-3), process_phase (1-6), entrusting_unit, team_leader, business_progress (JSON), construction_progress (JSON), is_archived, phase timestamps.

**attachments** — Linked via project_id + material_type_id (9 standard types). Includes md5_hash and original_size for integrity verification.

**events** — Project timeline entries with event type, progress, payment_amount, remark.

**contacts** — Address book: name, unit, position, phone, email.

**users** — User accounts with role (ADMIN/USER). Default: admin/admin123.

## Deployment

Production runs on Alibaba Cloud ECS (`47.96.156.226`):
- **Frontend**: IIS serves `dist/` on port 80 with URL rewrite (Vue Router fallback) and reverse proxy for `/api` → `localhost:3002`
- **Backend**: PM2-managed Node.js (`pm2 start src/index.js --name lz-backend`)
- **Full guide**: `../阿里云服务器部署指南.md`

## Testing

- `src/test/api/` — Unit tests for API service functions
- `src/test/e2e/` — Playwright end-to-end tests (project workflow, attachments, data persistence, import/export)
- `src/test/utils/` — Utility function tests (file helpers)
- `src/test/components/` — Vue component tests
- Vitest config in `vite.config.js` under `test` key (jsdom environment, setup: `src/test/setup.js`)
