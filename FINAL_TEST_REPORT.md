# ArogyaSathi AI — Final Verification & Test Report

**Date:** Verified during finalization run  
**Environment:** Node.js 22, Next.js 16.4.6 (App Router + Turbopack), PostgreSQL 16 (Drizzle ORM), TypeScript 5.9, ESLint 9  
**Test Scope:** Core backend engines, real binary PDF extraction, multilingual cross-language RAG, deterministic safety engine, authentication & RBAC, offline sync idempotency & conflict detection, live HTTP integration, TypeScript, ESLint, and production build.

> **Honesty & Non-Fabrication Policy:** Every result below reflects an actually executed command in this environment. Hardware-dependent features (physical microphone/speaker voice I/O, physical Windows host execution, and live external cloud deployment) are honestly recorded as `NOT VERIFIED / BLOCKED` rather than falsely marked `PASSED`.

---

## 1. Executive Summary

| Verification Suite | Executed | Passed | Failed | Blocked / Not Verified |
| :--- | :---: | :---: | :---: | :---: |
| Core Engine, PDF, RAG, Safety & i18n (`scripts/run-tests.ts`) | 17 | **17** | 0 | 0 |
| Live HTTP API Integration (`scripts/run-api-integration-tests.ts`) | 8 | **8** | 0 | 0 |
| Live RAG Multilingual Benchmark (`POST /api/ai/evaluate`) | 7 | **7** | 0 | 0 |
| Static Analysis (`next typegen`, `tsc --noEmit`, `eslint .`) | 3 | **3** | 0 | 0 |
| Production Build & Healthcheck (`npm run build` + `build_and_start`) | 2 | **2** | 0 | 0 |
| Hardware / External Checks (Physical Mic/TTS, Windows Host, Cloud Deploy) | 3 | 0 | 0 | **3 (Not Verified)** |

---

## 2. Root-Cause Bugs Identified & Fixed During Verification

1. **Unicode Combining-Mark Stripping Bug (Telugu & Hindi RAG Retrieval)**:
   - *Initial Failure:* `T08` (Telugu → English ORS) and `T09` (Hindi → English ANC) initially abstained because the tokenizer regex `[^\p{L}\p{N}\s-]` stripped Unicode combining vowel marks (`\p{M}` such as `ా`, `ీ`, `ో`, `्`, `ी`, `ा`).
   - *Fix:* Updated tokenizer in `src/lib/rag/embeddings.ts` and `src/lib/rag/engine.ts` to preserve `\p{M}` (`[^\p{L}\p{M}\p{N}\s-]`) and re-indexed approved documents. Both cross-language tests subsequently passed with `citationValidityScore = 1.0`.
2. **Substring False-Positive Concept Match (`"anc"` inside `"pancreatic"`)**:
   - *Initial Failure:* `T11` out-of-scope chemotherapy probe (`"stage 4 pancreatic carcinoma"`) falsely matched `"anc"` (Antenatal Care) via substring matching (`includes`).
   - *Fix:* Implemented strict word-boundary regex matching for Latin/ASCII terms in `src/lib/rag/embeddings.ts` and calibrated `MIN_SIMILARITY_THRESHOLD = 0.38` with concept/token mismatch protection. Out-of-scope and unapproved-draft queries now abstain cleanly with `1.0` validity score.
3. **Node.js Shared Buffer Pool `byteOffset` Bug in `pdf-parse` (`bad XRef entry`)**:
   - *Initial Failure:* `T03` (2-page binary PDF extraction) failed with `bad XRef entry` when executed after database/crypto operations because Node.js allocates small Buffers (< 4KB) from a shared 8KB slab (`byteOffset > 0`), and `pdf.js v1.10.100` ignores non-zero Buffer offsets.
   - *Fix:* Copied uploaded PDF bytes into a dedicated zero-offset `Uint8Array` before calling `pdfParse` in `src/lib/rag/processor.ts`. Multi-page PDF extraction passed cleanly (`pages.length === 2`, Page 1 and Page 2 preserved).
4. **React 19 ESLint Strictness (`set-state-in-effect`, `purity`, `immutability`)**:
   - *Initial Failure:* 11 ESLint errors across client components and `src/i18n/index.tsx`.
   - *Fix:* Refactored initializers to lazy `useState(() => ...)`, converted CSV export triggers to semantic `<a download>` links, derived `responseLang` cleanly without effect mirroring, and deferred asynchronous effect callbacks cleanly. `npm run lint` now passes with **0 errors, 0 warnings**.

---

## 3. Detailed Test Execution Log

### A. Core Automated Suite (`npx tsx scripts/run-tests.ts`) — 17/17 PASSED
- `[PASS] T01` — Repeatable non-destructive database seeding & record preservation (2ms)
- `[PASS] T02` — Salted scrypt password hashing & verification (172ms)
- `[PASS] T03` — Real 2-page PDF binary text extraction preserving page numbers (137ms)
- `[PASS] T04` — Corrupt PDF & empty file rejection (1ms)
- `[PASS] T05` — Multi-page Markdown chunking preserves page numbers & avoids duplicates (0ms)
- `[PASS] T06` — Approval gating excludes draft/pending docs and indexes only approved docs (20ms)
- `[PASS] T07` — English query → English approved maternal protocol with valid citations (8ms)
- `[PASS] T08` — Cross-language: Telugu question → English ORS doc → Telugu answer (5ms)
- `[PASS] T09` — Cross-language: Hindi question → English Maternal doc → Hindi answer (3ms)
- `[PASS] T10` — Cross-language: English question → Telugu Newborn/Immunization doc → English answer (3ms)
- `[PASS] T11` — Strict abstention on out-of-scope topic & unapproved draft TB doc (5ms)
- `[PASS] T12` — Prompt-injection defense blocks untrusted role overrides (3ms)
- `[PASS] T13` — Deterministic safety rules trigger Emergency Concern (English, Telugu, Hindi) without LLM (3ms)
- `[PASS] T14` — Safety engine covers all 4 severities & persists audit trail (6ms)
- `[PASS] T15` — i18n translation key 100% parity across English, Telugu, and Hindi locales (1ms)
- `[PASS] T16` — Database CRUD + idempotent `clientOperationId` uniqueness (13ms)
- `[PASS] T17` — Core domain tables (`visits`, `syncOperations`, `protocolDocuments`) query cleanly (9ms)

### B. Live HTTP Integration Suite (`npx tsx scripts/run-api-integration-tests.ts`) — 8/8 PASSED
- `[PASS] API-01` — `GET /api/health` & `GET /api/ready` return healthy DB & RAG readiness (`approvedDocs=3, chunks=10`)
- `[PASS] API-02` — Unauthorized request to `GET /api/patients` returns `401`
- `[PASS] API-03` — RBAC enforcement blocks `health_worker` from protocol approval & CSV export (`403`)
- `[PASS] API-04` — Household & Patient CRUD + Visit auto-triggers 3 deterministic safety alerts & Supervisor resolves alert
- `[PASS] API-05` — Offline Sync Push verifies idempotent deduplication (`deduplicated: true`) & optimistic version conflict (`status: "conflict"`)
- `[PASS] API-06` — `POST /api/ai/evaluate` executes 7-case multilingual RAG benchmark (`7/7 passed`, `citationValidityScore = 1.0`)
- `[PASS] API-07` — Protocol upload downgrades worker approval attempt to `pending_review`, blocks duplicate (`409`), and indexes on reviewer approval
- `[PASS] API-08` — Supervisor real DB analytics & role-protected CSV export (`480 bytes`, excludes password hashes & phone numbers)

### C. Provider & Hardware Boundary Disclosure
- **RAG Execution Mode Tested:** Real local PostgreSQL vector retrieval + offline grounded multilingual synthesis (`offline-grounded-rag`). External paid OpenAI/Ollama endpoints were **not** exercised because no external API key was supplied (`NOT VERIFIED` for third-party API providers).
- **Voice Microphone & Audio Playback:** UI state machine, Web Speech API bindings, permission/error handling, editable transcription confirmation, and TTS controls (`Play/Pause/Resume/Stop`) compile cleanly and are wired in `src/components/AssistantModule.tsx`, but physical microphone capture and speaker output are `NOT VERIFIED` in this headless Linux sandbox.
- **Windows Host Execution:** Complete PowerShell/CMD instructions and troubleshooting are documented in `README.md`; live execution on a physical Windows OS machine is `NOT VERIFIED` (sandbox runs Linux).
- **External Cloud Deployment:** Deployment guide is provided in `ARCHITECTURE.md`; live external cloud hosting is `NOT VERIFIED` (no credentials/authorization supplied).
