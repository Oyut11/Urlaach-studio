# Urlaach Studio — Hosting & Cost Analysis

> **Status:** Decision reference (2026-12-19)
> **Companion Docs:** [URLAACH_STUDIO_SAAS_ARCHITECTURE.md](../URLAACH_STUDIO_SAAS_ARCHITECTURE.md) · [URLAACH_STUDIO_PRICING_PLAN.md](../URLAACH_STUDIO_PRICING_PLAN.md)
> **Question answered:** What are cheaper-yet-competitive alternatives to Railway for hosting Urlaach Studio — and what changes at 10,000 users?

---

## 1. Workload Shape (What the App Actually Needs)

Before comparing hosts, the deployment requirements are fixed by the current architecture:

| Requirement | Consequence for hosting |
| :--- | :--- |
| Long-running Next.js 16 + Node server | Rules out serverless-only platforms |
| FFmpeg binary + Python (`assemble_master.py`, `strip_metadata.py`) | Image must include `ffmpeg` + Python; CPU-heavy jobs need bounded workers |
| Persistent local disk (`.urlaach-storage`: uploads / outputs / jobs) | Requires persistent volumes or object storage; ephemeral containers lose user media on redeploy |
| SSE-friendly, polling-tolerant API | Standard HTTP is fine; no WebSocket requirement |

---

## 2. Single-User / Small-Team Options (Current Phase)

Ranked by value for this specific stack:

| Option | ~Cost/mo | Notes |
| :--- | :--- | :--- |
| **Oracle Cloud Always Free** (ARM VM) | **$0** | 4 OCPU Ampere + 24 GB RAM + 200 GB block storage, free forever. Enough headroom for FFmpeg + TTS alongside Next.js. Catch: ARM builds, signup friction, 2-VM cap. |
| **Hetzner CX22/CPX11 + Coolify** | **~€4–5** | CX22: 2 vCPU / 4 GB / 40 GB NVMe. Coolify gives a Heroku-like PaaS experience (git-push deploys, TLS, volumes). Closest "Railway experience" at ~1/3 the price, flat predictable billing. |
| **Fly.io** | ~$3–8 | Anycast edge, persistent volumes, Docker-native. Usage-based like Railway but typically cheaper at low traffic. |
| **Render** | ~$7+ | Simple, but persistent disks billed separately and free instances sleep. Dominated by Hetzner+Coolify on price. |
| **Railway (baseline)** | usage-based | Convenient, but the most expensive of the managed options at steady state. |
| ~~Vercel / Netlify~~ | — | **Not viable**: serverless cannot host FFmpeg jobs or guarantee the persistent storage that `/api/media`, `/api/assemble`, and the job cache assume. |

### Deployment notes (any target)

- The container image must include `ffmpeg` and Python 3 (for `assemble_master.py` and metadata stripping).
- `URLAACH_STORAGE_DIR` must point at a **mounted persistent volume**, not the container filesystem — otherwise every deploy wipes user uploads/outputs.
- Secrets (`OPENROUTER_API_KEY`, `ELEVENLABS_API_KEY`, `VIRUSTOTAL_API_KEY`) belong in the platform's secret store, never in the image.

**Recommendation (current phase):** Hetzner CX22 + Coolify ≈ $4.50/mo flat for effort-to-reliability; Oracle Always Free if $0 is the priority.

---

## 3. At 10,000 Users — This Becomes an Architecture Decision

`URLAACH_STUDIO_SAAS_ARCHITECTURE.md` already establishes that the current local build cannot absorb even 1,000 clicks (no admission control, subprocess storms, base64 RAM spikes, `studio-state.json` last-write-wins corruption). Phase 3 (500–10k+) requires:

| Layer | Single-VM reality | What 10k users requires |
| :--- | :--- | :--- |
| Web tier | 1 container, local disk | Stateless Next.js replicas behind Cloudflare; **local `.urlaach-storage` must be replaced by R2** or deploys/user files break |
| State | `studio-state.json` last-write-wins | Postgres + RLS (Supabase) — durable jobs, credit ledger, tenant isolation |
| Jobs | In-process execution | Redis + BullMQ, 4 separated queues: `ai-image`, `ai-video`, `media-strip`, `ffmpeg-assemble` |
| Media workers | FFmpeg subprocess per request → OOM | Isolated Python+FFmpeg container pool, ~1–2 encodes per 4 vCPU (FFmpeg is the scaling bottleneck) |
| Cost control | None | Credit ledger + `Idempotency-Key` + global spend ceiling — non-negotiable at this scale |

## 4. Fleet Economics by Growth Phase

| Phase | Scale | Stack | Est. infra/mo |
| :--- | :--- | :--- | :--- |
| **1** | 1–50 users | Hetzner CX22 + Coolify + Supabase free + R2 free + Upstash free | **~$5–25** |
| **2** | 50–500 users | Hetzner CX43/CCX13 + second worker VM + Redis + R2 | **~$40–80** |
| **3** | 500–10k users | Web replicas (Hetzner AX42 dedicated ~€50 or CX fleet) behind Cloudflare LB + autoscaled media-worker pool + Supabase Pro ($25) + Upstash Redis (~$10–30) + R2 | **~$150–350** |

Managed equivalents (Railway/Fly at the same load) typically land **$400–800+/mo** because every CPU-second and GB-hour carries their margin.

**Scaling path:** stay on Hetzner (dedicated AX line at Phase 3) + Cloudflare + Supabase + R2. Cheapest architecture that doesn't paint into a corner; every component is replaceable (100-Year Rule). Fly.io is the fallback if managed autoscaling for media workers is preferred at ~2× cost.

---

## 5. The Dominant Cost Is Not Hosting — It Is OpenRouter Spend

Per `URLAACH_STUDIO_PRICING_PLAN.md`: **10,000 credits = $1.00 raw OpenRouter cost.**

If 10,000 users each spend ~$5–20/month on generations, the platform processes **$50k–200k/month** through OpenRouter. The credit ledger, tier gates, per-model concurrency caps, and global spend circuit breaker (§5 of the SaaS blueprint) matter far more than which VPS host is chosen. Underpricing the passthrough — not hosting — is what sinks studios.

---

## 6. Summary

- **Today:** Hetzner CX22 + Coolify (~$4.50/mo) or Oracle Always Free ($0).
- **10k users:** Hetzner fleet + Cloudflare + Supabase + R2 + BullMQ workers ≈ **$150–350/mo infra**, with OpenRouter passthrough as the real variable cost.
- **Non-negotiable before scale:** R2 object storage, Postgres + RLS, queue-separated workers, idempotent credit ledger — all already specified in `URLAACH_STUDIO_SAAS_ARCHITECTURE.md`.
