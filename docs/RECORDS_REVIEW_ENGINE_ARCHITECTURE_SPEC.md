# Waypoint Advocates — Records Review Engine (`PG-056`) Architecture & Engineering Specification

**Status:** Approved Baseline (Phase 00 Decisions Ratified)  
**Scope:** Functional Engineering Blueprint (`Phase 00.5` through `Phase 07`)  
**Applies To:** All 9 Approved Waypoint Realism Stations (`PG-056-S01` through `PG-056-S09`)

---

## 1. Foundational Principles

1. **Preparation is automatic.** AI ingestion, extraction, comparison, synthesis, and draft package compilation run without manual busywork.
2. **Verification is human.** Automated preparation must NEVER falsely record human verification, clinical judgment, or advocate approval.
3. **Progress is persistent.** Multi-advocate edits, background preparation jobs, and review cycles survive reloads, isolate restarts, and browser close.
4. **Complexity behind the scenes.** Durable job orchestration, OCR chunking, citation grounding, and schema normalization happen transparently on the server.
5. **Clarity in front of the client.** Parent-facing outputs present clean, professional advocacy language and NEVER expose internal automation state, verification lamps, QA exceptions, IDEA risk diagnostics, private notes, or audit history.

### UI Preservation Mandate
All nine approved **Waypoint Realism** station designs (`PG-056-S01` through `PG-056-S09`), their unified 4K Admiralty chassis, overhead pneumatic carriers, and 9 wide Admiralty brass oval top rail are **visually frozen**. Functional engineering MUST NOT redesign, simplify, round off, replace, or remove approved visual elements.

| Station | Page ID | Approved Name |
|---|---|---|
| 01 | `PG-056-S01` | Records Intake Station |
| 02 | `PG-056-S02` | Student Intelligence Station |
| 03 | `PG-056-S03` | Parent Concerns Station |
| 04 | `PG-056-S04` | Evaluation Observatory |
| 05 | `PG-056-S05` | IEP Inspection Engine |
| 06 | `PG-056-S06` | Alignment Circuit Board |
| 07 | `PG-056-S07` | Findings Dispatch Station |
| 08 | `PG-056-S08` | Quality Assurance Inspection Press |
| 09 | `PG-056-S09` | Records Review Dispatch Terminal |

---

## 2. Ratified Architectural Decisions

### Decision 1 — Dedicated Schema Module Preserving `drizzle/schema.ts` Integrity
- New Records Review Engine tables live in a dedicated schema file (`drizzle/recordsReviewSchema.ts`) alongside idempotent D1/SQLite DDL and numbered SQL migrations in `drizzle/`.
- Existing `drizzle/schema.ts` SHA-256 integrity safeguards (`server/wap1b1GmailHub.test.ts`, `server/wap31Pipeline.test.ts`) remain 100% preserved.

### Decision 2 — D1-Native Atomic Lease Queue & Authenticated Outbound Pull-Worker
- Durable background execution is anchored on D1-native tables (`rre_jobs`, `rre_job_steps`) with strict **atomic conditional lease claiming** (`UPDATE ... WHERE status = 'queued' OR (status = 'running' AND lease_expires_at < ?)`) and stale-lease recovery.
- **Zero reuse** of the legacy `automations.ts` in-memory job cache or non-atomic `SELECT` → `INSERT OR REPLACE` claim path.
- Before Phase 01 job implementation, Cloudflare Workers execution limits (CPU time, wall clock, subrequest ceiling, D1 row/payload limits, and concurrent cron overlap) must be validated so every stage step fits safely within a single bounded execution slice (e.g., chunked OCR batches of 3–4 pages per job step).
- Supports an **authenticated outbound pull-worker protocol** so a local GPU/workstation worker can claim and execute AI/OCR steps over TLS without exposing any inbound endpoint to the internet.

### Decision 3 — Phase 00.5 Security Prerequisite (Mandatory Gate)
- All confirmed P0 security vulnerabilities and equivalent authorization weaknesses are remediated and verified in **staging** before Records Review functional engineering begins:
  - Authenticated `/storage/*`, `/api/files/presign`, `/api/files/iep-presign`, `/api/images/upload`, `/api/voice/upload`, `/api/first-mate/assembly-token`.
  - Strict server-side staff authorization on Meeting Workspace (`PG-043`), Records Review Engine (`PG-056`), State Complaint Builder (`PG-020`), Complaint Engine, and Lawyer Prep.
  - Strict family/student ownership enforcement on Client Portal Parking Lot (`PG-023-PRK`) and all portal endpoints.
  - Elimination of internal `projectTasks` leakage to Client Portal (`seenByClient = true` required).
  - Server-side client file visibility enforcement (`client_file_visibility` + internal category enforcement across list, feed, and `/storage/*` download paths).
  - Removal of hardcoded production credential fallbacks (fail closed when secrets are absent outside isolated test environments).
  - Hardened `adminProcedure` Workspace Privacy Lock parity and REST API key fail-closed enforcement.

### Decision 4 — Fully Automated Draft Boundaries
- `FULLY AUTOMATED` mode may populate **internal, unapproved drafts** across:
  - Records Review Engine (`rre_stage_artifacts`, `rre_findings`, `rre_qa_exceptions`, `rre_deliverables` draft package),
  - Blueprint Call & Meeting Workspace (`meeting_workspaces` draft targets/concerns clearly flagged `origin: "rre_automated_draft"`, `advocateApproved: false`), and
  - Case Compass (`caseCompassDrafts` pending review).
- Automated runs MUST NEVER:
  - Set `human_verified = true`, `approval_status = "approved"`, or populate `approved_by_user_id`.
  - Publish any summary, document, or status to the Client Portal.
  - Overwrite human-verified fields or advocate/parent Blueprint Call decisions on re-runs.

### Decision 5 — Station 09 Case Compass Policy
- Station 09 (`Case Compass (Update Status)`) MUST create or update a **pending `caseCompassDrafts`** record for explicit advocate review/approval in `PG-025` rather than directly overwriting live parent-visible `caseCompass`.

### Decision 6 — Multi-Cycle Versioned Historical Reviews
- Students support multiple historical review cycles (`cycle_number`, unique `review_code`, `parent_review_id` for supplemental reviews).
- Once finalized, a review version is **immutable / read-only** (snapshot-locked with content hash and audit entry).
- Supplemental reviews (e.g., when new evaluations or draft IEPs arrive later) create a linked child revision preserving prior history and exact `rre_source_snapshots` provenance.

### Decision 7 — Safe Retirement of Orphaned Step 10 & Legacy Binder
- Step 10 (`PG-056-S10`) and `RecordsBinderScreen.tsx` will only be retired in a dedicated cleanup pass **after** verifying zero active DB sessions pinned at `current_step = 10`, preserving backward-compatible URL redirect (`/step/10` → `/step/9`), and keeping `resolveRecordsReviewStepId` / task deep-links non-breaking.

### Decision 8 — Provider-Independent AI Processing Gateway
- All Records Review AI stages call a unified **AI Processing Gateway** (`server/services/aiGateway/`) exposing standardized, Zod-validated input and output contracts across:
  - Structured JSON inference (`invokeStructured`),
  - Text extraction / OCR (`extractDocumentPages`),
  - Embeddings / semantic retrieval (`embedTexts`),
  - Processing telemetry (`provider`, `model`, `executionMode`, `latencyMs`, `tokenUsage`, `failureCode`).
- All three operating modes (`GUIDED`, `ASSISTED`, `FULLY AUTOMATED`) invoke the **exact same stage services, data models, and output structures**.

---

## 3. Local AI Architecture (Scope A Approved · Scope B Migration Path Preserved)

### Approved Operating Scope: Scope A (Hosted CRM + Optional Local-Only AI Inference)
The hosted CRM continues running on Cloudflare Workers, D1, and R2 while supporting three explicit administrative AI execution policies:

| Policy Mode | Permitted Providers | External Cloud Fallback | Typical Use Case |
|---|---|---|---|
| **`cloud_approved`** | Approved Cloudflare Workers AI (`env.AI`) / configured cloud provider | Approved cloud fallback only | Standard cloud-hosted team operation |
| **`local_only_ai`** | Authenticated local pull-worker / local inference engine ONLY | **STRICTLY FORBIDDEN (FAIL CLOSED)** | Zero student document content sent to external LLM/OCR APIs |
| **`controlled_hybrid`** | Explicit per-capability allowlist (e.g., local OCR/IEP inference + approved cloud non-PHI utility) | Fail closed for any capability pinned to `local` | Transitional or burst-capacity operations |

### Mandatory Local-Only Fail-Closed Guarantees
When `local_only_ai` is active for a workspace, review, or capability:
- **Zero silent fallback** to Cloudflare Workers AI (`env.AI`, `toMarkdown`, `llama-3.2-11b-vision-instruct`), OpenAI, AssemblyAI, or any external AI API.
- Policy enforcement spans **all six AI surfaces**:
  1. OCR (Tier 2 & Tier 3 scanned PDFs)
  2. Embeddings / semantic matching
  3. Structured extraction (Student Profile, Evaluations, IEP Sections, SMART Goals)
  4. Reasoning & synthesis inference (Alignment, Findings, Draft Summaries)
  5. Document Vault classification & analysis
  6. Processing telemetry (no student PII/document excerpts transmitted in external logs or traces)
- If the local AI worker is offline or unreachable, the job step transitions cleanly to an explicit **`worker_unavailable`** exception state and surfaces a clear staff-only alert — never fabricating output or falling back to cloud AI.

### Administrative Clarity Requirement
All administrative settings screens MUST explicitly distinguish:
- **Local-Only AI Inference (Scope A):** Student PDFs and CRM records remain stored in hosted Cloudflare R2/D1; AI inference & OCR execute exclusively on local hardware.
- **Fully Offline Data Storage (Scope B — Future Path):** Local authentication, encrypted local SQLite, encrypted local file vault, and local AI with zero cloud storage.

All gateway interfaces, storage resolvers, and job contracts MUST keep Scope B cleanly achievable without rewriting Records Review business logic.

### Authenticated Outbound Local Pull-Worker Protocol
- **Zero inbound endpoints exposed** on the local office network or workstation.
- The local worker initiates **outbound-only TLS connections** to dedicated hosted CRM worker endpoints (`/api/trpc/rreWorker.*` or `/api/rre-worker/*`) authenticated by a rotated, scoped machine credential (HMAC-signed short-lived JWT or mTLS / Cloudflare Access Service Token).
- **Protocol Lifecycle**:
  1. `POST /claim`: Atomically leases one eligible `rre_job_step` matching worker capabilities (`ocr`, `extract`, `infer`, `embed`) with a bounded lease TTL (e.g., 120s).
  2. `GET /artifact-grant`: Issues a single-use, short-lived (60s), key-scoped download grant strictly for the leased job's `student_contact_id` & `file_id`.
  3. `POST /heartbeat`: Extends lease while long multi-page OCR/inference executes.
  4. `POST /complete` or `POST /fail`: Submits Zod-validated structured JSON output + provenance telemetry (or explicit structured failure code), verified against the active `lease_token` and `worker_id`.

---

## 4. Full Automation Requirement & Blueprint Call Safety Net

### Unattended End-to-End Pipeline
`FULLY AUTOMATED` mode is **mandatory** and MUST execute the full analysis pipeline without manual station advancement or an open browser:
1. Freeze `rre_source_snapshots` and index/OCR all student Vault records in bounded chunks.
2. Execute all analysis stages (`S02` Student Profile, `S03` Multi-Source Parent Concerns, `S04` Evaluations & Historical Deltas, `S05` 12-Section IEP Inspection + Previous-vs-Current Diff + SMART Goals, `S06` Alignment Matrix, `S07` Legally Grounded Findings, `S08` Automated Pre-QA Exception Audit).
3. Assemble the **complete preliminary Records Review & Blueprint Call package** (full findings, verified citations, concerns, SMART goals, alignment matrix, draft Blueprint Call targets, and pending Case Compass draft — NEVER an abbreviated stub summary).
4. Set `preparation_status = "prepared"`, `human_verification_status = "pending_advocate_review"`, `approval_status = "unapproved"`.

### Automatic Blueprint Call Preparation Safety Net
- Whenever a **Blueprint Call** appointment is scheduled (or within a configurable lead window, e.g., 48–72 hours before `scheduledAt` via scheduled D1 sweep) and the student does **not** yet have a finalized or in-progress current-cycle Records Review:
  - The system automatically initializes a `FULLY AUTOMATED` Records Review job (`trigger_source = "blueprint_safety_net"`).
  - If all required sources are available, the advocate arrives at the Blueprint Call with a complete, citation-grounded **preliminary draft package** already prepared.
  - If required documents are missing, OCR fails, or the local AI worker is unavailable, the safety net records explicit **QA exceptions** and creates an internal advocate alert/task — NEVER fabricating findings or marking the package ready.

---

## 5. Three-Axis State & Privacy Boundary Contract

| Axis | Allowed States | Mutated By | Visible To |
|---|---|---|---|
| **`preparation_status`** | `not_started \| queued \| running \| prepared \| partial_with_exceptions \| failed \| stale` | Automation / AI Gateway | Authorized Staff ONLY |
| **`human_verification_status`** | `unverified \| in_review \| verified \| needs_correction` | Authenticated Human Staff ONLY | Authorized Staff ONLY |
| **`approval_status`** | `unapproved \| approved \| superseded` | Authenticated Human Staff (`files: edit`) ONLY | Authorized Staff ONLY |
| **`release_status`** | `unreleased \| draft_packaged \| partially_dispatched \| finalized` | Draft by Automation; Release/Portal Publish by Human Staff ONLY | Clean Parent Summary ONLY after explicit Portal publish |

---

## 6. Phased Delivery Roadmap & Implementation Checklist

- [x] **Phase 00.5 — Security Hardening Prerequisite:** Worker storage/presign auth, router RBAC/tenant isolation, `client_file_visibility`, project task isolation, credential fallback removal, `JWT_SECRET` provisioned on staging & production Workers, 26 regression tests (`server/phase005SecurityHardening.test.ts`), staging verified.
- [x] **Phase 01 — Multi-Cycle Schema, Fail-Closed AI Gateway & Atomic Lease Queue:** `drizzle/recordsReviewSchema.ts`, `drizzle/0092_records_review_v2.sql`, `server/db/rreReviews.ts`, `server/services/aiGateway/` (6-surface fail-closed Scope A enforcement + repaired `llm.ts` / `pdfOcrFallback.ts`), `server/db/rreJobs.ts` (D1 atomic conditional lease queue + scoped HMAC artifact grants), `server/routers/rreWorker.ts` (`/api/rre-worker/*`), 10 regression tests (`server/phase01RreFoundation.test.ts`).
- [x] **Phase 02 — Living Parent Concerns Registry & Shared Stations 01–04:** `drizzle/parentConcernsSchema.ts`, `drizzle/0093_parent_concerns_registry.sql`, `server/db/parentConcernsRegistry.ts` (multi-channel aggregation, deduplication preserving all original sources, manual combine, no auto-resolve invariant), `server/services/rrePipeline/stations01to04.ts` (Records Intake auto-selection & snapshot hashing, Student Intelligence extraction + CRM persistence, Parent Concerns sync, Evaluation Observatory score/delta/gap analysis).
- [x] **Phase 03 — Shared Stations 05–09 Analysis, QA Press & Dispatch Engines:** `server/services/rrePipeline/stations05to09.ts` (12-section IEP Inspection + SMART goal evaluator + historical IEP diff, 5-pillar Alignment Circuit Board, consolidated & deduplicated Findings with permanent IDs & IDEA citations, 8-domain Quality Assurance Press with human-only approval gate, Station 09 Dispatch Terminal producing dual-audience packages, Meeting Workspace drafts, pending Case Compass drafts, and finalized read-only locking).
- [x] **Phase 04 — Unattended Full Automation, Blueprint Call Safety Net & Local Pull-Worker:** `server/services/rrePipeline/orchestrator.ts` (shared 9-stage durable pipeline across Guided/Assisted/Fully Automated + cron/background ticks + Blueprint Call automatic safety net), `server/services/rrePipeline/localWorkerClient.ts`, standalone `scripts/rre-local-worker.mjs` outbound Ollama/OpenAI-compatible daemon, and `getParentSafeBlueprintSummary` parent-isolated tRPC endpoint.
- [x] **Phase 05 — 9-Station Waypoint Realism UI Integration:** Mechanical Master Automation Key (`GUIDED` / `ASSISTED` / `FULLY AUTOMATED`) + Run Full Review console (`RreMasterAutomationConsole.tsx`) on Station 01, top-right Advocate-only Guided Orientation & Live Job Plaque (`RreGuidedDirectorPlaque.tsx`), Station 02 CRM persistence, Station 03 Living Registry sync, Station 08 genuine human checklist & cryptographic approval gate, Station 09 genuine release dispatch & read-only cycle lock.
- [x] **Phase 06 — 15-Scenario Synthetic Acceptance Suite & Staging Verification:** `server/phase02to05RreCompleteWorkflow.test.ts` (all 15 mandatory scenarios passing), full TypeScript/Vitest/Build verification, staging D1 migrations (`0092` & `0093`), and live staging Worker deployment.
- [ ] **Phase 07 — Production Rollout (User-Controlled):** Rotate R2 credentials in Cloudflare Dashboard, configure `VITE_CLERK_PUBLISHABLE_KEY` in GitHub Secrets, apply `0091`/`0092`/`0093` to production D1, and merge feature branch to `main`.
