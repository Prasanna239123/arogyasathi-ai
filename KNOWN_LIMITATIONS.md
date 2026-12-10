# ArogyaSathi AI — Known Limitations & Honest Engineering Disclosures

In accordance with strict engineering transparency and healthcare safety principles, the following limitations are explicitly documented:

1. **Not Clinically Validated (Hackathon Demo Only)**:
   - All patients, households, facilities, protocol documents, and deterministic safety rules are **synthetic demonstration content**.
   - Thresholds and alerts are clearly labeled `SYNTHETIC DEMO RULE — NOT FOR CLINICAL USE` and must never be used to diagnose conditions or prescribe treatments.

2. **Original ZIP & Architecture Note**:
   - No pre-existing ArogyaSathi AI ZIP archive was attached inside this sandbox filesystem prior to execution (only the green medical-cross app icon images and the Next.js + PostgreSQL + Drizzle starter template were present).
   - Therefore, this release implements the complete ArogyaSathi AI specification end-to-end as a unified **Next.js App Router + TypeScript + PostgreSQL (Drizzle ORM) + Dexie IndexedDB + PWA** fullstack application rather than a split Python FastAPI + SQLite + ChromaDB + Vite stack. All core capabilities (real PDF/TXT/MD ingestion, persistent vector storage, multilingual cross-language RAG with citations, deterministic safety rules, RBAC auth, offline-first PWA sync with conflict resolution, voice assistant, supervisor analytics, and live AI evaluation) are genuinely built and verified in this stack.

3. **Offline Vector Embeddings vs External Neural Models**:
   - The default offline embedding engine (`multilingual-concept-v1`) runs 100% locally with zero external model downloads using a curated trilingual EN/TE/HI frontline health concept space combined with lexical n-gram hashing persisted in PostgreSQL `document_chunks`.
   - While cross-language retrieval across core frontline healthcare topics (maternal care, danger signs, ORS/diarrhea, newborn care, immunizations, fever, respiratory distress, hygiene, referrals, anemia, TB) is verified at 100% accuracy in automated tests, open-domain arbitrary medical terminology outside the concept lexicon benefits from enabling an external multilingual LLM/embedding provider (`LLM_PROVIDER=openai` or `LLM_PROVIDER=ollama`) when connectivity is available.
   - When no external LLM key is configured, answers use honest deterministic extractive synthesis (`providerUsed: "offline-grounded-rag"`), preserving exact source excerpts rather than fabricating generative prose.

4. **Browser Web Speech API & OS Voice Dependencies**:
   - Speech-to-Text (`SpeechRecognition` / `webkitSpeechRecognition`) works in Chromium browsers (Chrome, Edge) over `localhost` or HTTPS, and depends on browser vendor speech services (which typically require internet access in standard desktop Chrome/Edge).
   - Text-to-Speech (`speechSynthesis`) quality for Telugu (`te-IN`) and Hindi (`hi-IN`) depends on OS language voice packs installed on the user's device. The UI explicitly detects and reports voice availability and degrades gracefully.
   - Automated headless sandbox testing cannot exercise physical microphone hardware; voice recognition and audio playback require manual verification in a desktop/mobile browser with microphone & speakers (marked `NOT VERIFIED` in hardware column of `FINAL_FEATURE_AUDIT.md`).

5. **Local Offline Cache Storage (Unencrypted Browser IndexedDB)**:
   - Local offline snapshots and queued mutations stored in browser IndexedDB (`Dexie`) are **unencrypted** browser-scoped storage. The application explicitly displays an honest storage notice advising device passcodes/locks and never claims client-side database encryption.

6. **Scanned Image-Only PDFs**:
   - Text-based PDFs (`.pdf`) are parsed cleanly with page numbers preserved. Scanned image-only PDFs without an embedded text layer require external OCR preprocessing before upload (and return a clear error rather than indexing blank pages).

7. **Live Cloud Deployment**:
   - Production builds and local PostgreSQL + Next.js server execution have been verified inside the sandbox. Live deployment to external cloud hosting remains **UNVERIFIED** because no cloud provider credentials or deployment authorization were supplied.
