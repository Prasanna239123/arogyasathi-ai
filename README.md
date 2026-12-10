# ArogyaSathi AI — Frontline Health-Worker Companion

> **Folders:** `frontend/` (UI, http://localhost:3000) and `backend/` (API and database, port 4000). Run `npm install` and `npm run dev` from the project root.

> **"When the Network Fails, Healthcare Support Doesn't."**

> **HACKATHON DEMONSTRATION NOTICE:** This application is a hackathon demonstration prototype populated strictly with **synthetic demo data** and **synthetic demo safety rules**. It is **NOT** a clinically validated medical device and must **NEVER** be used for real medical diagnosis, medication prescribing, or emergency decision-making.

---

## Overview

**ArogyaSathi AI** is an offline-first, multilingual (**English**, **Telugu / తెలుగు**, **Hindi / हिन्दी**) AI-powered companion for Frontline Health Workers (ASHA/ANM), Supervisors, Protocol Reviewers, and Administrators.

### Core Modules
1. **Field Operations Dashboard** — Live database KPIs, pending offline sync badge, open safety alerts, and scheduled visits.
2. **Patient & Household Management** — Full CRUD with search, filtering, risk tracking, household linkage, and offline queueing.
3. **Visit Scheduling, Completion & Follow-ups** — Structured vitals & EN/TE/HI symptom logging with automatic deterministic safety screening.
4. **Referrals & Facility Directory** — PHC/CHC/District Hospital directory (ambulance & 24x7 emergency badges) and referral lifecycle tracking.
5. **Multilingual Cross-Language RAG & Voice Assistant** — Strictly grounded answers from approved protocols with verified document & page citations, strict abstention, prompt-injection defense, and Web Speech API voice input/output.
6. **Knowledge Base & Document Processing** — Real PDF, TXT, and Markdown upload, page-number preservation, SHA-256 duplicate prevention, role-gated approval (`draft` / `pending_review` / `approved` / `rejected` / `archived`), and vector re-indexing.
7. **Deterministic Safety Engine & Audit Trail** — Zero-LLM transparent rules across all 4 severity levels (`emergency_concern`, `urgent_attention`, `review_required`, `informational`) with supervisor escalation and immutable audit logs.
8. **Offline-First PWA & Sync Manager** — Service Worker app shell caching, Dexie IndexedDB local cache + persistent mutation queue, idempotent sync push, optimistic version conflict detection, and side-by-side manual conflict resolution UI.
9. **Supervisor Analytics & Role-Protected CSV Export** — 100% live PostgreSQL charts (Recharts) and privacy-aware CSV exports.
10. **AI Evaluation Suite** — Live executable 7-case multilingual RAG benchmark measuring citation validity, groundedness, cross-language recall, abstention, and prompt-injection defense.
11. **Authentication & RBAC** — Salted `scrypt` password hashing, PostgreSQL-backed HTTP-only sessions, and 4 role tiers.

---

## Quick Synthetic Demo Accounts

All seeded synthetic demo accounts share the demo password **`DemoPass123!`**:

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| Frontline Health Worker | `asha@arogyasathi.demo` | Patients, households, visits, follow-ups, referrals, AI & voice assistant, safety check, offline sync |
| Supervisor | `supervisor@arogyasathi.demo` | Monitoring, live analytics, CSV exports, resolve/escalate safety alerts, run AI evaluation |
| Protocol Reviewer | `reviewer@arogyasathi.demo` | Upload, approve/reject/archive Knowledge Base protocols, re-index vectors, run AI evaluation |
| Administrator | `admin@arogyasathi.demo` | Full system access including user creation & role assignment |

---

## Complete Windows Setup Guide (PowerShell / CMD)

### Prerequisites
- **Node.js 20 LTS or 22 LTS** — Download from [https://nodejs.org](https://nodejs.org)
- **PostgreSQL 15 or 16** — Download from [https://www.postgresql.org/download/windows/](https://www.postgresql.org/download/windows/) (or run via Docker Desktop)
- **Modern Chromium Browser** (Microsoft Edge or Google Chrome recommended for Web Speech API voice dictation and PWA installation)

### Step 1: Extract & Open Project
```powershell
Expand-Archive -Path .\arogyasathi-ai-final-complete.zip -DestinationPath .\arogyasathi-ai
cd .\arogyasathi-ai
```

### Step 2: Configure Environment Variables
```powershell
Copy-Item backend\.env.example backend\.env
```
Edit `backend/.env` in Notepad or VS Code and confirm `DATABASE_URL` matches your local PostgreSQL credentials:
```env
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/app_db"
LLM_PROVIDER="offline-grounded-rag"
```

### Step 3: Create the PostgreSQL Database (if not created)
Using PostgreSQL `psql` (or pgAdmin 4):
```powershell
psql -U postgres -c "CREATE DATABASE app_db;"
```

### Step 4: Install Dependencies
```powershell
npm install
```

### Step 5: Initialize Database Schema & Seed Synthetic Demo Data
```powershell
cd backend
npx drizzle-kit push --force
npm run seed
cd ..
```
*(Note: `backend/src/db/seed.ts` is idempotent and non-destructive — running it multiple times preserves existing records.)*

### Step 6: Start the Application
For local development:
```powershell
npm run dev
```
Or build and run in production mode:
```powershell
npm run build
npm run start
```
Open **`http://localhost:3000`** in Chrome or Edge.
Health & readiness probes:
- `http://localhost:3000/api/health`
- `http://localhost:3000/api/ready`

### Step 7: Run Verification Tests on Windows
```powershell
# TypeScript & Next.js build verification
npx next typegen
npm run typecheck
npm run build

# Automated engine, PDF, RAG, Safety & i18n verification (17 tests)
npx tsx scripts/run-tests.ts

# Live HTTP API integration suite (while server is running on port 3000)
npx tsx scripts/run-api-integration-tests.ts
```

---

## Windows Troubleshooting

| Symptom | Cause | Resolution |
| :--- | :--- | :--- |
| `ECONNREFUSED 127.0.0.1:5432` | PostgreSQL service not running | Open Windows `Services` (`services.msc`) and start `postgresql-x64-*`, or check your port/password in `backend/.env`. |
| `DATABASE_URL is required` | Missing `backend/.env` file | Run `Copy-Item backend\.env.example backend\.env` and verify the file exists in the `backend` folder. |
| PowerShell blocks `npm` scripts (`ExecutionPolicy`) | Windows default script policy | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` or use Command Prompt (`cmd.exe`). |
| Voice dictation shows "Not supported" | Firefox or restricted HTTP origin | Open `http://localhost:3000` in **Google Chrome** or **Microsoft Edge** and allow microphone permission. |
| Telugu/Hindi TTS reads in default voice | Windows OS language voice pack not installed | Install Telugu (`te-IN`) / Hindi (`hi-IN`) speech packs in *Windows Settings → Time & Language → Speech*. |
| Port 3000 already in use | Another process bound to 3000 | Set `$env:PORT=3001; npm run dev` or stop the conflicting process. |

---

## Additional Documentation
- `ARCHITECTURE.md` — System architecture, database schema, RAG pipeline, i18n, voice, offline sync & deployment guide
- `FINAL_TEST_REPORT.md` — Recorded automated unit, RAG, safety, i18n, TypeScript, build, and live HTTP integration test results
- `FINAL_FEATURE_AUDIT.md` — Honest feature & acceptance checklist
- `HACKATHON_DEMO_GUIDE.md` — 5–7 minute live hackathon presentation guide
- `KNOWN_LIMITATIONS.md` — Honest technical and clinical limitations
