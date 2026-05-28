# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

良渚古城资产公司勘探项目管理平台 (Liangzhu Archaeological Prospecting Project Management Platform) - a Vue3 + Element Plus application for managing archaeological exploration projects, attachments, and address books.

## Architecture

```
lz-prospecting-platform/
├── frontend/                    # Vue3 SPA (src/, public/, vite.config.js)
├── backend/
│   └── src/
│       └── index.js           # Express API server (port 3002)
│       └── data.db            # sql.js SQLite database
├── dist/                       # Built frontend files
└── uploads/                    # Uploaded attachments
```

### Frontend Stack
- Vue 3.5+ with Composition API
- Vite 8 for build/dev
- Element Plus 2.14 for UI components
- Vue Router 4 for routing
- Axios for API calls
- xlsx for Excel import/export

### Backend Stack
- Express.js API server
- sql.js (SQLite in-memory/persisted to data.db)
- multer for file uploads (max 1GB/file)
- xlsx for Excel generation

### API Configuration
Frontend API config is in `src/api/index.js`:
- `USE_MOCK = true`: uses mock data in `src/api/mock.js`
- `USE_MOCK = false`: connects to backend at `API_BASE_URL` (default: `http://localhost:3002`)

## Commands

### Frontend (lz-prospecting-platform/)
```bash
npm install
npm run dev      # Development server (includes --host for external access)
npm run build    # Production build
```

### Backend (lz-prospecting-platform/backend/)
```bash
npm install
node src/index.js  # Starts API server on port 3002
```

### Testing
```bash
npm run test:run        # Run unit tests (Vitest)
npm run test           # Run unit tests in watch mode
npm run test:e2e       # Run E2E tests (Playwright, requires backend running)
npm run test:e2e:ui    # Run E2E tests with UI
```

**Note**: E2E tests require the backend server running on `http://localhost:3002` before starting.

## Key API Endpoints

**Projects**
- `GET /api/projects` - List projects (supports pagination, filtering, sorting)
- `GET /api/projects/:id` - Get project detail
- `POST /api/projects` - Create project
- `PUT /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project
- `POST /api/projects/:id/archive` - Archive project (validates attachment completeness)
- `POST /api/projects/:id/unarchive` - Unarchive project

**Attachments**
- `GET /api/projects/:projectId/attachments` - List project attachments
- `POST /api/projects/:projectId/attachments` - Upload attachment
- `DELETE /api/attachments/:id` - Delete attachment

**Import/Export**
- `GET /api/project/template` - Download project import Excel template
- `POST /api/project/import` - Import projects from Excel
- `GET /api/projects/export` - Export projects to Excel

**Address Book**
- `GET /api/address-book` - List contacts
- `POST /api/address-book` - Add contact
- `GET /api/address-book/template` - Download address book import template
- `POST /api/address-book/import/excel` - Import contacts from Excel

**Other**
- `GET /api/health` - Health check
- `GET /api/statistics` - Project statistics

## Database Schema

**projects** - Core project data with fields like name, type, location, area, status, urgency, process_phase, and phase timestamps (contract_sign_time, survey_start_time, construction_start_time, report_submit_time, archive_time)

**attachments** - Project attachments linked via project_id and material_type_id (15 standard material types)

**events** - Project events/timeline entries

**contacts** - Address book contacts

**users** - User accounts (default: admin/admin123)

## Development Notes

1. Backend uses sql.js which loads from `backend/src/data.db` - database auto-creates tables on first run
2. File uploads go to `backend/uploads/` directory served statically at `/uploads/`
3. Project archiving validates that required materials (9 types) are present before allowing archive
4. Gantt chart uses 5 phase time fields for colored segment display
5. Multi-field sorting supported: commissionTime, createdAt, name, area, processPhase, urgency

## Testing

Test files are located in `src/test/`:
- `src/test/api/` - Unit tests for API endpoints
- `src/test/e2e/` - End-to-end tests with Playwright
- `src/test/utils/` - Utility function tests
- `src/test/components/` - Component tests

## Deployment

### Vercel (Frontend)

1. Push code to GitHub
2. Import repository in Vercel (https://vercel.com)
3. Set environment variable: `VITE_API_BASE_URL` = your backend URL
4. Deploy

**Important**: Before deploying, update `src/api/index.js`:
```javascript
export const USE_MOCK = false
export const API_BASE_URL = 'https://your-backend.railway.app'  // Your actual backend URL
```

### Backend Deployment (Railway/Render)

The backend runs on Node.js and can be deployed to:
- **Railway** (railway.app) - Recommended, easy Node.js deployment
- **Render** (render.com) - Also supports Node.js apps

1. Create account on Railway/Render
2. Connect your GitHub repository
3. Set start command: `node backend/src/index.js`
4. Set environment variable: `PORT=3002`
5. Deploy

The backend will be available at `https://your-app.railway.app` or similar.

### File Integrity Verification

The system includes MD5-based file integrity verification:
- On upload: MD5 is computed and stored with the file
- On download: Client can verify file matches stored MD5
- UI shows "验证" button for each attachment
- Verification results: ✅ VALID / ❌ MISMATCH

## Database Schema

**attachments** table now includes:
- `md5_hash` - MD5 checksum of uploaded file
- `original_size` - Original file size in bytes
- `integrity_verified` - Boolean flag for verification status