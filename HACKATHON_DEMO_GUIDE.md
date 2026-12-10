# ArogyaSathi AI — 5–7 Minute Hackathon Live Demo Guide

> **Core Tagline:** *"When the Network Fails, Healthcare Support Doesn't."*
> **Reminder:** Always note to judges that all patients, contacts, and safety rules are **synthetic demo data** and **not clinically validated**.

---

## Minute 0:00 – 0:45 | Problem Statement & Overview
1. Open the login screen (`http://localhost:3000`).
2. Highlight the **persistent Hackathon Synthetic Demo Banner** and live **EN / తెలుగు / हिन्दी** switcher directly on the login screen.
3. Click the **Lakshmi Devi (ASHA · Telugu)** quick demo account to sign in.
4. Point out the clean healthcare workspace: Field Operations Dashboard, live PostgreSQL counts, and instant switching between **English**, **తెలుగు**, and **हिन्दी** in the top header bar.

## Minute 0:45 – 1:45 | Patients, Households & Visit Recording with Deterministic Safety
1. Open **Households** and **Patients** to show real PostgreSQL-backed rural synthetic profiles.
2. Open **Visits & Follow-ups** → click **Record / Schedule Visit**.
3. Select **Anitha Devi (Synthetic)**, enter `Systolic BP = 152` and symptom `blurred vision` (or Telugu `మసక చూపు`), and save.
4. Show the immediate **Deterministic Safety Engine alert** banner — emphasize that safety rules run **without waiting for an LLM or network AI** and log an immutable audit entry.

## Minute 1:45 – 3:15 | Cross-Language RAG & Verified Citations (TE → EN, HI → EN, EN → TE)
1. Navigate to **AI & Voice Assistant**.
2. Click sample query **`[తెలుగు → EN Doc]`** (Telugu ORS & childhood diarrhea question):
   - Show the **Telugu grounded answer** citing the original **English** protocol (`childhood-diarrhea-ors-demo.md`, Page 1) with **Citation Validity: 100%**.
3. Click **`[हिन्दी → EN Doc]`** (Hindi maternal danger signs question):
   - Show the **Hindi grounded answer** citing `maternal-anc-danger-signs-demo.md`, Page 2.
4. Click **`[EN → తెలుగు Doc]`** (English newborn warmth & vaccination query):
   - Show cross-language retrieval pulling from the approved **Telugu** protocol (`newborn-care-immunization-te-demo.md`) with exact page citations!
5. Click **`[Safety Abstention]`** (chemotherapy query) to prove the assistant **abstains instead of hallucinating clinical guidance**.

## Minute 3:15 – 4:00 | Voice Input & Spoken Output
1. In **AI & Voice Assistant**, demonstrate **Start Mic** (in Chrome/Edge):
   - Show the live recording pulse, editable transcription review box, explicit **Confirm & Submit** confirmation gate, and **Play Answer / Pause / Resume / Stop** TTS controls.
   - Note the honest privacy & browser compatibility notice (audio is not stored by default).

## Minute 4:00 – 5:00 | Knowledge Base Governance & Approval Gating
1. Sign out and sign in as **Dr. Meena Nair (`reviewer@arogyasathi.demo`)**.
2. Open **Knowledge Base**:
   - Point out that **Draft** and **Pending Review** documents have `0 chunks (skipped_unapproved)` and are excluded from AI search.
   - Click **Inspect Chunks** on an approved document to show real preserved page numbers and cross-lingual concept embeddings.
   - Optionally approve the `Pending Review` malaria checklist to watch live chunk indexing happen immediately.

## Minute 5:00 – 6:00 | Offline-First Operation, Sync Queue & Conflict Resolution
1. Click the top-right **Online** badge to toggle **Simulate Offline Mode**.
2. Go to **Households** or **Visits** and record a new entry while offline — show the **"Saved offline to local queue"** toast and live **Pending Sync** counter in the header.
3. Open **Offline & Sync**, click **Simulate Offline Record Edit** to queue a stale-version update, then click **Reconnect Online** and watch automatic sync + **Side-by-Side Conflict Resolution UI** appear with **Keep Server Version** vs **Apply My Local Changes**!

## Minute 6:00 – 7:00 | Supervisor Analytics, CSV Export & Live AI Evaluation
1. Sign in as **Dr. Rajesh Rao (`supervisor@arogyasathi.demo`)**.
2. Open **Supervisor Analytics** to display real-time Recharts worker activity, village coverage, visit & alert breakdowns, and click **Export Patients CSV**.
3. Open **AI Evaluation** and click **Run Live AI Evaluation Suite** — judges watch all **7/7 live multilingual, cross-language, abstention, draft-exclusion, and prompt-injection tests PASS** with **100% Citation Validity** in milliseconds!
