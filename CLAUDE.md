# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

良渚古城资产公司勘探项目管理平台 — a full-stack application for managing archaeological prospecting projects, document attachments, and contacts. Built for 良渚古城资产公司 (Liangzhu Ancient City Asset Company).

## Architecture

All source code lives in `lz-prospecting-platform/`. The project is a single repo with frontend and backend colocated:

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
├── vite.config.js                # Vite config with proxy to backend
└── playwright.config.js          # Playwright E2E config
```

### Tech Stack

**Frontend**: Vue 3.5 (Composition API) + Vite 8 + Element Plus 2.14 + Vue Router 4 + Axios + xlsx + SCSS

**Backend**: Express.js + sql.js (SQLite) + multer (file uploads, max 1GB) + xlsx (Excel generation)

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

**File uploads**: Only `.pdf`, `.doc`, `.docx`, `.jpg`, `.jpeg`. Size limits vary by type (PDF 50MB, Word 100MB, images 10MB). Images auto-compressed. SHA-256 integrity verification on upload. The 1GB `maxFileSize` in multer is the hard ceiling; individual route handlers enforce the stricter per-type limits.

**Project archival**: Validates that all 9 required material types have attachments and construction progress is 100% before allowing archive.

## Key API Endpoints

All API routes are prefixed with `/api`. Main route files in `backend/src/index.js`:

| Route | Methods | Description |
|---|---|---|
| `/projects` | GET, POST | List/create projects |
| `/projects/:id` | GET, PUT, DELETE | Project CRUD |
| `/projects/:id/archive` | POST | Archive project |
| `/projects/:id/unarchive` | POST | Restore archived project |
| `/projects/:id/attachments` | GET, POST | List/upload attachments |
| `/projects/:id/events` | GET, POST | Project timeline events |
| `/attachments/:id` | DELETE | Delete attachment |
| `/projects/export` | GET | Export projects to Excel |
| `/project/template` | GET | Download import template |
| `/project/import` | POST | Import projects from Excel |
| `/address-book` | GET, POST | Contact list |
| `/address-book/import/excel` | POST | Import contacts from Excel |
| `/statistics` | GET | Dashboard statistics |
| `/health` | GET | Server health check |
| `/files/:id` | GET | Download file by attachment ID |

## Commands

All commands run from `lz-prospecting-platform/`:

```bash
# Frontend
npm install
npm run dev              # Dev server on port 5173 (with --host)
npm run build            # Production build → dist/

# Backend (from lz-prospecting-platform/backend/)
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

## Deployment

Production deployment is on Alibaba Cloud (阿里云) ECS at `47.96.156.226`:
- **Frontend**: IIS serves `dist/` on port 80 with URL rewrite (Vue Router fallback) and reverse proxy for `/api` → `localhost:3002`
- **Backend**: PM2-managed Node.js process (`pm2 start src/index.js --name lz-backend`)
- **Database**: `backend/src/data.db` (sql.js, persisted to disk)
- **Full guide**: `阿里云服务器部署指南.md` at repo root

## Testing

- `src/test/api/` — Unit tests for API service functions
- `src/test/e2e/` — Playwright end-to-end tests (project workflow, attachments, data persistence, import/export)
- `src/test/utils/` — Utility function tests (file helpers)
- `src/test/components/` — Vue component tests
- Test setup: `src/test/setup.js`
- Vitest config in `vite.config.js` under `test` key (jsdom environment)
