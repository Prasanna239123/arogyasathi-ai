# ArogyaSathi AI — Architecture, Multilingual, Voice, Offline & Deployment Guide

## 1. System Architecture

ArogyaSathi AI is built as a unified, offline-first fullstack **Next.js (App Router) + TypeScript + PostgreSQL (Drizzle ORM) + Dexie IndexedDB + PWA Service Worker** application.

```
[ Browser PWA (React 19 + Tailwind CSS + Recharts + Web Speech API) ]
   ├── Global i18n Layer (src/i18n/ — EN, తెలుగు, हिन्दी)
   ├── Offline Engine (public/sw.js + Dexie IndexedDB Snapshot + Sync Queue)
   └── Authenticated REST Calls (HTTP-only Cookie + Bearer Token)
                    │
                    ▼
[ Next.js App Router API Layer (src/app/api/*) ]
   ├── Auth & RBAC (scrypt salted hashes, PostgreSQL sessions, 4 roles)
   ├── Document Processor (PDF via pdf-parse zero-offset Uint8Array, TXT, MD)
   ├── Multilingual RAG Engine (src/lib/rag/ — 256-dim cross-lingual vectors)
   ├── Deterministic Safety Engine (src/lib/safety/ — zero-LLM rules + audit)
   ├── Offline Sync Engine (/api/sync/pull, /api/sync/push — idempotent + 409 conflicts)
   └── Supervisor Analytics & Role-Protected CSV Export
                    │
                    ▼
[ PostgreSQL 16 (Drizzle ORM — 15 normalized tables with indexes & FKs) ]
```

---

## 2. Database Schema (`src/db/schema.ts`)

15 normalized PostgreSQL tables:
- `users`, `sessions` — salted scrypt credentials, role assignments, expiring hashed session tokens
- `households`, `patients` — versioned records with unique `client_operation_id` for idempotent offline sync
- `visits`, `follow_ups`, `facilities`, `referrals` — full longitudinal care workflow with JSONB vitals
- `safety_rules`, `safety_alerts`, `safety_audit_logs` — transparent deterministic rules & immutable escalation trail
- `protocol_documents`, `document_chunks` — SHA-256 content hashes, approval statuses, page numbers, multilingual vector embeddings (`embedding_json`), and cross-lingual semantic concepts (`concepts_json`)
- `ai_query_logs` — groundedness, abstention, citation validity score, latency telemetry
- `sync_operations` — idempotency ledger & conflict audit log

---

## 3. Document-to-RAG Pipeline (`src/lib/rag/`)

1. **Upload & Validation**: Accepts `.pdf`, `.txt`, `.md` up to 10 MB; rejects corrupt PDFs, unsupported MIME types, and empty files.
2. **Extraction with Page Numbers**:
   - PDFs parsed via `pdf-parse/lib/pdf-parse.js` using an isolated zero-offset `Uint8Array` (preventing Node.js shared Buffer slab pool `byteOffset` corruption!) and custom `pagerender` hook preserving exact `pageNumber`.
   - TXT/MD split on `\f` or `---PAGE---`.
3. **Duplicate Prevention & Approval Gate**:
   - Computes SHA-256 content hash (`protocol_documents.content_hash` unique index).
   - **ONLY** documents with `approval_status = 'approved'` are embedded and written to `document_chunks`. Draft, pending-review, rejected, and archived documents have zero active retrieval chunks.
4. **Multilingual Embeddings & Cross-Language Retrieval (`multilingual-concept-v1`)**:
   - Preserves Unicode combining marks (`\p{M}`) for Telugu (`\u0C00-\u0C7F`) and Hindi Devanagari (`\u0900-\u097F`).
   - Uses word-boundary Latin concept matching so substrings (e.g., `anc` inside `pancreatic`) never cause false semantic hits.
   - Supports EN→EN, TE→EN→TE, HI→EN→HI, and EN→TE→EN cross-language citations.
5. **Groundedness, Prompt-Injection Resistance & Citation Validity**:
   - Sanitizes retrieved chunks as untrusted data.
   - Abstains strictly when similarity falls below calibrated thresholds or prompt-injection patterns are detected.
   - Verifies every citation `{ documentId, filename, pageNumber, chunkId }` against retrieved PostgreSQL rows to compute an exact `citationValidityScore` (`0.0` to `1.0`).
   - Optionally delegates synthesis to OpenAI (`LLM_PROVIDER=openai`) or Ollama (`LLM_PROVIDER=ollama`), gracefully falling back to `offline-grounded-rag` when offline or unconfigured.

---

## 4. Multilingual Internationalization (`src/i18n/`)

- Centralized dictionaries: `src/i18n/locales/en.json`, `te.json`, `hi.json` (100% key parity verified by automated test `T15`).
- `LanguageProvider` persists user language in `localStorage` (`arogyasathi_lang`), updates `<html lang="...">`, and falls back safely to English.
- Official protocol text is preserved in its original language; translated summaries are stored separately in `translation_metadata_json` with explicit `reviewed` status.

---

## 5. Voice Assistant (`src/components/AssistantModule.tsx`)

- Speech Recognition via browser `SpeechRecognition` / `webkitSpeechRecognition` (`en-IN`, `te-IN`, `hi-IN`).
- Full confirmation flow: Start Mic → Live Indicator → Editable Transcription → Confirm & Submit → Grounded Answer + Citations → TTS Playback (`Play` / `Pause` / `Resume` / `Stop`).
- Explicitly discloses browser compatibility, permission denial, empty speech, OS voice availability, and zero default audio storage.

---

## 6. Offline-First PWA & Synchronization (`public/sw.js`, `src/lib/offline/`)

- Service Worker caches app shell assets and falls back on network failure.
- Dexie IndexedDB caches snapshots (`households`, `patients`, `visits`, `followUps`, `referrals`, `facilities`, `safetyAlerts`, `safetyRules`, `approvedProtocols`) and queues offline mutations with unique UUID `operationId`s.
- `/api/sync/push` guarantees idempotency via `sync_operations.operation_id` and `client_operation_id`, detects stale `expectedVersion` edits without silent overwrites, and surfaces a side-by-side Conflict Resolution UI (`Keep Server Version` vs `Apply My Local Changes`).

---

## 7. Deployment Readiness Guide

> **Deployment Status:** Local production build and local server healthcheck are verified. Live cloud deployment remains **UNVERIFIED** (no external cloud credentials provided in this sandbox).

For production hosting (e.g., Render, Railway, Fly.io, Azure App Service, or Self-Hosted VPS + Managed PostgreSQL):
1. Provision a persistent managed **PostgreSQL 16** database (never use ephemeral filesystem storage).
2. Configure environment variables (`DATABASE_URL`, optional `LLM_PROVIDER` / `OPENAI_API_KEY`).
3. Run schema push (`npx drizzle-kit push`) and initial seed (`npx tsx src/db/seed.ts`) once during release.
4. Build (`npm run build`) and run (`npm run start`) behind HTTPS/TLS (required by browsers for PWA Service Worker & Web Speech API microphone access!).
5. Point container/platform health probes to `GET /api/health` and readiness probes to `GET /api/ready`.
