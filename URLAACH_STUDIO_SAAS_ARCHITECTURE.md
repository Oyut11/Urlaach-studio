# Urlaach Studio — Surge-Safe SaaS Queue & Worker Architecture Blueprint

> **Status:** Architecture Specification v1.0 (Pre-SaaS Target Design)
> **Companion Docs:** [URLAACH_STUDIO_PRICING_PLAN.md](URLAACH_STUDIO_PRICING_PLAN.md) · [URLAACH_STUDIO_PRO_UI_PLAN.md](URLAACH_STUDIO_PRO_UI_PLAN.md)
> **Core Principle:** *The HTTP click handler only authenticates, rate-limits, reserves credits, and enqueues (`<50ms`). All OpenRouter calls, media downloads, AI metadata stripping, and FFmpeg assembly execute asynchronously inside bounded worker pools.*

---

## 1. Why the Current Local Build Cannot Absorb a 1,000-Click Surge

Tracing the current single-user local implementation (`urlaach-app.tsx` → `actions.ts` → `platform.ts` → `storage.ts` → `media-hygiene.ts` / `assemble/route.ts`):

| Failure Mode | Current Code Path | Impact Under 1,000 Simultaneous Clicks |
| :--- | :--- | :--- |
| **No Admission Control / Idempotency** | `src/generation/actions.ts` (`submitGeneration`) | All 1,000 requests execute immediately in parallel; retries and double-clicks trigger duplicate paid OpenRouter jobs. |
| **Subprocess Storm (CPU/RAM)** | `src/generation/media-hygiene.ts` & `src/app/api/assemble/route.ts` | Spawns a fresh `python` + Pillow / `ffmpeg` OS process per asset; hundreds of concurrent processes cause CPU/RAM exhaustion. |
| **Base64 Memory Spike (OOM)** | `src/generation/storage.ts` (`resolveMediaUrlForOpenRouter`) | Loads reference files into RAM and base64-encodes them (`+33%` overhead); 1,000 × 5 MB references ≈ **6.7 GB+ transient RAM**. |
| **Upstream `429` & Financial Spike** | `src/generation/platform.ts` | Fires 1,000 paid jobs instantly with no backoff, circuit breaker, or daily spend ceiling (`1,000 × 8s veo-3.1-fast = $800` in 1s; `wan-3-prime = $2,240` in 1s). |
| **Polling Amplification** | `src/openhiggsfield/urlaach-app.tsx` (`getGenerationStatuses`) | 1,000 waiting tabs polling OpenRouter multiply upstream read traffic instead of reading one cached status record. |
| **Single-File Write Contention** | `src/app/api/studio-state/route.ts` (`studio-state.json`) | Concurrent saves overwrite each other (last-write-wins corruption) and cannot scale across multiple web instances. |

---

## 2. Target Surge-Safe Architecture

```mermaid
flowchart LR
    U["Users (1k+ Simultaneous Clicks)"] --> Edge["Cloudflare Edge / Rate Limit / WAF"]
    Edge --> Web["Stateless Next.js API (Auth + Idempotency + Validation)"]
    Web --> DB[("Supabase Postgres (RLS + Credit Ledger + Jobs)")]
    Web --> Redis[("Redis (Token Buckets + Queue + Status Cache)")]
    Web -- "202 Accepted (jobId + position) or 429 Retry-After" --> U

    Redis --> Q_AI["AI Queues: ai-image / ai-video"]
    Redis --> Q_MED["Media Queues: media-strip / ffmpeg-assemble"]

    Q_AI --> W_AI["AI Dispatch Workers (Node/TS, Bounded Concurrency)"]
    W_AI --> OR["OpenRouter API (Presigned R2 URLs, Zero Base64)"]
    W_AI --> Q_MED
    W_AI --> DB

    Q_MED --> W_MED["Isolated Media Workers (Python + Pillow + FFmpeg Pool)"]
    W_MED --> R2[("Cloudflare R2 ($0 Egress + Lifecycle Expiry)")]
    W_MED --> DB

    U -. "SSE / Cached Poll (Reads DB/Redis Only)" .-> Web
```

---

## 3. Higgsfield-Style Traffic Control Layer

OpenRouter and upstream labs already operate the GPU clusters. Urlaach Studio mirrors the **software traffic-control layer** publicly documented by high-concurrency video platforms such as Higgsfield:

| Control | Policy | Behavior Under Surge |
| :--- | :--- | :--- |
| **Account Concurrency Cap** | Tier-gated active jobs (`Basic`: 2 image, `Creator`: 2, `Pro`: 5, `Studio`: 10) | Prevents one user or agency from monopolizing shared capacity. |
| **Model Concurrency Cap** | Independent caps on heavy models (`wan-3-prime`, `4K`, `>10s` video) | Keeps expensive long-running jobs from starving fast image and `veo-3.1-lite` jobs. |
| **Automatic Enqueuing** | Requests above active cap enter queue as `status: "queued"` with immutable `jobId` | Clients never hammer retries while waiting; UI displays live queue position and ETA. |
| **Bounded Queue Depth + `429`** | Hard cap per account (e.g., `3×` active cap) and global ceiling | Once full, return `HTTP 429 Too Many Requests` (`queue_full`) + `Retry-After` — **zero job created, zero credits reserved**. |
| **`Idempotency-Key` Header** | Required on every `POST /api/jobs` request (TTL 24h in Postgres/Redis) | Dropped connections, browser refreshes, and double-clicks return the original `jobId` with zero duplicate charge. |
| **Single Status Fan-Out** | Only workers poll OpenRouter (or receive webhooks) and persist state once | All 1,000 connected browsers stream status from Redis/Postgres via SSE or cached polling. |

---

## 4. Queue Separation & Worker Design

Isolating queues ensures heavy video assembly cannot block lightweight image calls:

| Queue Name | Runtime / Language | Concurrency Model | Scaling Signal |
| :--- | :--- | :--- | :--- |
| **`ai-image`** | Node.js / TypeScript *(shares `pricing.ts` & model catalog)* | High I/O concurrency, capped to OpenRouter rate limit (token bucket + jittered backoff) | Queue depth & oldest job age |
| **`ai-video`** | Node.js / TypeScript | Lower dispatch concurrency + per-model token bucket + circuit breaker on upstream `429`/`5xx` | Active vs. queued video jobs |
| **`media-strip`** | **Persistent Python + Pillow + FFmpeg worker** *(no cold-import per file)* | Bounded worker pool per container (e.g., 4–8 concurrent lightweight strips) | Queue depth |
| **`ffmpeg-assemble`** | **Isolated Python + FFmpeg container worker** (Railway / Fly / ECS) | Strict cap (**1–2 `libx264` encodes per 4-vCPU container**); temp disk cleaned in `finally` | Queue depth & CPU saturation |

**Dead-Letter Queue (DLQ) & Stuck-Job Reaper:**
- Each worker holds a lease with heartbeat renewal.
- Jobs exceeding max retries move to a DLQ with structured error context (never silent loss).
- A periodic reaper checks expired leases, reconciles final status with OpenRouter, and either resumes polling or triggers an automatic credit refund.

---

## 5. Atomic Credit Ledger State Machine

Every credit movement is append-only and auditable — mapped directly to [URLAACH_STUDIO_PRICING_PLAN.md](URLAACH_STUDIO_PRICING_PLAN.md) (`10,000 credits = $1.00 raw OpenRouter cost`).

```mermaid
stateDiagram-v2
    [*] --> reserved : Atomic DB tx (balance >= cost, check tier & model gate)
    reserved --> queued : Enqueue jobId + Idempotency-Key
    queued --> submitted : Worker acquires slot & calls OpenRouter
    submitted --> stripping : Raw asset downloaded to R2 staging
    stripping --> completed : Metadata verified clean & moved to R2 outputs
    completed --> [*] : Ledger entry = settled (permanent debit)

    queued --> failed : Queue timeout / admin cancel
    submitted --> failed : Upstream 4xx/5xx after bounded retries / NSFW
    stripping --> failed : Metadata strip verification failed
    failed --> [*] : Ledger entry = refunded (100% auto-refund)
```

**Financial Circuit Breakers:**
- Server-side price computation strictly from `pricing.ts` (never trust client-supplied credit totals).
- Hard **global hourly/daily OpenRouter spend ceiling** + alerting to prevent runaway bugs or abusive traffic from draining the account balance.

---

## 6. Storage, Security & Metadata Hygiene at Scale

- **Object Storage:** Replace local `.urlaach-storage/` with **Cloudflare R2** (`$0` egress), partitioned strictly by tenant (`tenants/{userId}/uploads/...`, `tenants/{userId}/outputs/...`).
- **Zero Base64 Transfers:** Uploads go directly from browser → R2 via short-lived **presigned PUT URLs**. OpenRouter receives short-lived **presigned GET URLs** (no Node.js RAM buffering).
- **Mandatory Clean Output Gate:** Every generated image/video lands first in a private staging prefix, runs through `strip_metadata.py` (Pillow raw pixel rebuild / FFmpeg `-map_metadata -1 -map_chapters -1 -fflags +bitexact`), passes automated tag check (zero `AIGC`, `C2PA`, `ContentProducer`), and only then moves to the tenant's downloadable output prefix.
- **Lifecycle Policies:** Auto-expire intermediate staging files after **24 hours** and unexported draft renders after **30–60 days** to keep R2 storage bounded.
- **Tenant Isolation:** Postgres Row Level Security (RLS) on every project, `@Element`, storyboard, job, and credit ledger table; never serve another tenant's signed media URL.

---

## 7. Language & Ownership Summary

| Component | Language / Stack | Why It Lives Here |
| :--- | :--- | :--- |
| **Web UI, Auth, Billing Webhooks, API Intake** | **TypeScript / Next.js 16** | Shared types, Mongolian-first UI, fast `<50ms` stateless request admission. |
| **AI Dispatch Workers (`ai-image`, `ai-video`)** | **TypeScript / Node.js** | I/O-bound OpenRouter orchestration; reuses `src/generation/catalog` and `pricing.ts` directly. |
| **Media Workers (`media-strip`, `ffmpeg-assemble`)** | **Python 3.x + Pillow + FFmpeg** | Isolated CPU/RAM container pool with strict concurrency limits and warm Pillow runtime. |
| **Primary State & Ledger** | **PostgreSQL (Supabase)** | ACID transactions for credit reservation, RLS tenant isolation, durable job records. |
| **Queue, Rate Limits & Status Cache** | **Redis (e.g., Upstash / Railway Redis) + BullMQ** | Fast atomic token buckets, priority lanes, fair per-tenant queues, pub/sub for SSE. |

---

## 8. Phased Migration Roadmap & Verification Gates

| Phase | Target Scale | Changes | Verification Gate |
| :--- | :--- | :--- | :--- |
| **Phase 0 (Today)** | 1 local user | Single bundled Next.js standalone app + one-click launcher (`Start Urlaach Studio.cmd`) + local Python helpers | `pnpm bundle` + HTTP smoke check + clean metadata scan |
| **Phase 1 (SaaS MVP)** | 1–50 users | Supabase Auth/RLS + Postgres jobs & ledger + Cloudflare R2 + Stripe/QPay webhooks + Railway Python media worker | Integration test: duplicate `Idempotency-Key` charges once; failed job auto-refunds |
| **Phase 2 (Growth)** | 50–500 users | Redis + BullMQ 4-queue split + SSE status fan-out + OpenRouter circuit breaker + presigned R2 URLs | Load test: 200 concurrent clicks return `202` in `<200ms` with zero OOM & bounded FFmpeg count |
| **Phase 3 (Surge-Ready)** | 500–10k+ users | Horizontal Next.js replicas + autoscaled media worker fleet + read-replicas + daily spend kill-switch + DLQ alerts | Chaos test: simulate OpenRouter `429` storm & worker kill mid-job; zero lost credits, zero orphaned jobs |

---

## 9. Operational Transparency (User-Visible States)

Every submitted job reports accurate, non-misleading states:
1. `queued` — *"Дараалалд байна (#12) — ~45 сек"* / *"Queued (#12) — ~45s"*
2. `generating` — *"OpenRouter-т үүсгэж байна..."* / *"Generating..."*
3. `cleaning` — *"Мета өгөгдөл цэвэрлэж байна..."* / *"Stripping metadata..."*
4. `completed` — *"Бэлэн"* / *"Ready"* (only after metadata verification + R2 write + ledger settlement succeed)
5. `failed` — Clear error reason + automatic *"Кредит буцаагдлаа"* / *"Credits refunded"* confirmation
