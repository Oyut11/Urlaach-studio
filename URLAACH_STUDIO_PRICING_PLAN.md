# Urlaach Studio — SaaS Pricing & Unit Economics Plan

> **Status:** Draft v1.0 (Pre-Launch Strategy)
> **Currency Anchor:** USD (`$` — convert to MNT dynamically using live FX rate at billing time rather than hardcoding an exchange rate)
> **Credit Anchor:** `10,000 Studio Credits = $1.00 raw OpenRouter cost` *(display abstraction so model weights can be adjusted cleanly if upstream API pricing changes)*
> **Cost Source:** Verified codebase rates in [src/generation/pricing.ts](src/generation/pricing.ts) + published 2026 platform pricing for OpenRouter, Railway, Supabase, Vercel, and Cloudflare R2.
> **Market Benchmark:** `tsetsen.ai/subscription` (Mongolian AI suite: Basic `$11` / Pro `$17` / Studio `$28`).

---

## 1. Strategic Positioning vs. Local Benchmark

| Dimension | `tsetsen.ai` (Observed Benchmark) | **Urlaach Studio** |
| :--- | :--- | :--- |
| **Core Positioning** | General all-in-one content suite (TTS, podcast, music, image, video, talking avatar) | **Cinema & Commercial Production Studio** (Storyboard Stage 1→2→3, `@Elements`, AI Director, Mongolian subtitle & LUFS mastering, clean metadata-stripped exports) |
| **Price Ladder** | `$11` / `$17` *(Recommended)* / `$28` | **`$12` / `$19` *(Recommended)* / `$35` / `$59`** (+ optional **`$15` BYOK**) |
| **Display Credits** | `50,000` / `100,000` / `150,000` cr | `35,000` / `65,000` / `140,000` / `250,000` cr *(10,000 cr = `$1.00` raw OpenRouter)* |
| **Entry Video Gate** | Basic (`$11`) blocks video (`"Video generation requires Pro"`) | Basic (`$12`) blocks video (Images, Storyboard, AI Director, Chat only) |

**Core Margin Principle:** Never match a low sticker price while granting an oversized OpenRouter spending cap, and never offer "unlimited" video generation. Every tier carries a **hard monthly credit cap** sized to hold **~49–55% gross margin even at 100% credit consumption**.

---

## 2. Pricing Formula & Verified Assumptions

$$P = \frac{(C_{\text{raw}} \times 1.055) + \text{Infra}_{\text{user}} + f}{1 - m - p}$$

- **OpenRouter top-up fee:** `5.5%` standard card fee (`0%` per-request markup on model prices; `5%` USDC; `8%` Business plan).
- **Fixed infra baseline (`Infra_user`):** `$1.50/active user/mo` planning allowance (covers shared compute, DB, auth, storage at early scale).
  - Lean MVP fixed stack (Railway Pro + Supabase Pro + R2 + domain/email): **`$55–$90/mo`**
  - Split production fixed stack (Vercel Pro + Railway Pro FFmpeg worker + Supabase Pro + R2 + domain/email): **`$120–$220/mo`** at Growth (~100 users) and **`$350–$700/mo`** at Scale (~500 users)
- **Payment processing assumptions:**
  - International card (conservative blended): **`3.5% + $0.30`**
  - Local Mongolia rail (illustrative QPay/local estimate — *verify exact contract fee before launch*): **`1.5% + $0.00`**

---

## 3. Recommended Monthly Subscription Tiers

*(Worst-case math assumes the subscriber consumes **100%** of their monthly credit allowance. Real-world blended margins are typically higher when light users leave credits unused.)*

| Tier | Price / mo | Raw AI Cap | Display Credits | AI + 5.5% Fee | Infra Est. | Card Net (`3.5%+$0.30`) | **Card GM** | Local Net (`1.5%`) | **Local GM** | Feature Access & Model Gates |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Basic** *(Эхлэл)* | **`$12`** | `$3.50` | `35,000 cr` | `$3.69` | `$1.50` | `$6.09` | **50.7%** | `$6.63` | **55.2%** | Images (`seedream-5.5`, `nano-banana-3`, `flux-3.1-image`, etc.), AI Director, Chat, Storyboard, `@Elements`. **No video generation.** |
| **Creator** *(Бүтээгч — Recommended)* | **`$19`** | `$6.50` | `65,000 cr` | `$6.86` | `$1.50` | `$9.68` | **50.9%** | `$10.36` | **54.5%** | Everything in Basic + **Video generation** (`veo-3.1-lite`, `hailuo-2.3`, `seedance-2.5-flash`, `grok-imagine-video-1.5-lite`) + clean metadata-stripped FFmpeg master export (`1080p`). |
| **Pro** *(Мэргэжлийн)* | **`$35`** | `$14.00` | `140,000 cr` | `$14.77` | `$1.50` | `$17.21` | **49.2%** | `$18.21` | **52.0%** | **All 24 live OpenRouter models** including `veo-3.1-fast`, `veo-3.1`, `wan-3`, `wan-3-prime`, `seedance-2.5`, `flux-3.1-video`, `runway-gen-4.5` (`1080p`/`4K`) + priority assembly queue. |
| **Studio** *(Студи)* | **`$59`** | `$25.00` | `250,000 cr` | `$26.38` | `$1.50` | `$28.76` | **48.7%** | `$30.24` | **51.3%** | Everything in Pro + commercial volume cap, multi-project pipeline, DaVinci Resolve `timeline_manifest.json` export. |
| **BYOK** *(Өөрийн түлхүүр)* | **`$15`** | `$0` *(user key)* | Unlimited | `$0.00` | `$1.50` | `$12.68` | **84.5%** | `$13.28` | **88.5%** | Full studio UI + FFmpeg mastering + metadata stripping. User supplies their own OpenRouter API key. |

> **Why tiered credit-per-dollar scaling matters:** Basic gives `2,917 cr/$`, Creator gives `3,421 cr/$`, Pro gives `4,000 cr/$`, and Studio gives `4,237 cr/$` — rewarding upgrades cleanly while **never** breaking the ~49% gross margin floor at 100% utilization.

---

## 4. What Each Plan Buys (Output Equivalents)

Based on [src/generation/pricing.ts](src/generation/pricing.ts) (`10,000 cr = $1.00 raw`). Illustrative 15-second reel estimate assumes `6` keyframes @ `$0.04` + `4 × 5s` video renders (allows 1 retry).

| Plan | Credits | Budget Images (`$0.02`) | Standard Images (`$0.04`) | `veo-3.1-lite` 720p (5s = `1,500 cr`) | `veo-3.1-lite` 1080p (5s = `2,500 cr`) | `veo-3.1-fast` 1080p (5s = `5,000 cr`) | Approx. 15s Finished Reels |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Basic (`$12`)** | `35,000` | 175 | 87 | — | — | — | Images & planning only |
| **Creator (`$19`)** | `65,000` | 325 | 162 | 43 clips | 26 clips | *(gated)* | ~5 budget reels *(1080p)* |
| **Pro (`$35`)** | `140,000` | 700 | 350 | 93 clips | 56 clips | 28 clips | ~11 budget / ~6 mid / ~3 premium |
| **Studio (`$59`)** | `250,000` | 1,250 | 625 | 166 clips | 100 clips | 50 clips | ~20 budget / ~11 mid / ~5–6 premium |

---

## 5. Credit Deduction Table (Mapped to `src/generation/pricing.ts`)

### Image Models (per generated image)
| Model ID | Raw USD | Studio Credits |
| :--- | :---: | :---: |
| `seedream-5.0-flash`, `qwen-image-2.1` | `$0.02` | `200 cr` |
| `flux-3-image`, `minimax-h3-image`, `recraft-4.1` | `$0.03` | `300 cr` |
| `seedream-5.5`, `nano-banana-3`, `flux-3.1-image` *(and unknown-model fallback)* | `$0.04` | `400 cr` |
| `gpt-image-2.6` | `$0.05` | `500 cr` |

### Video Models (per second, no audio)
| Model ID | 720p / 480p (cr/sec) | 1080p (cr/sec) | Audio Extra (cr/sec) | Tier Gate |
| :--- | :---: | :---: | :---: | :--- |
| `grok-imagine-video-1.5-lite` | `300 cr/s` (`$0.03`) | `1,400 cr/s` (`$0.14`) | — | Creator+ |
| `veo-3.1-lite` | `300 cr/s` (`$0.03`) | `500 cr/s` (`$0.05`) | `+300 cr/s` | Creator+ |
| `minimax-h3` | `800 cr/s` (`$0.08`) | `800 cr/s` (`$0.08`) | — | Creator+ |
| `minimax-hailuo-2.3` | `817 cr/s` (`$0.0817`) | `817 cr/s` (`$0.0817`) | — | Creator+ |
| `seedance-2.5-flash` | `1,400 cr/s` (`$0.14`) | `1,400 cr/s` (`$0.14`) | — | Creator+ |
| `veo-3.1-fast` | `800 cr/s` (`$0.08`) | `1,000 cr/s` (`$0.10`) | `+200 cr/s` | Pro+ |
| `happy-horse-1.1` | `800 cr/s` (`$0.08`) | `1,400 cr/s` (`$0.14`) | — | Pro+ |
| `runway-gen-4.5` | `1,000 cr/s` (`$0.10`) | `1,500 cr/s` (`$0.15`) | — | Pro+ |
| `veo-3.1` | `1,200 cr/s` (`$0.12`) | `1,500 cr/s` (`$0.15`) | `+400 cr/s` | Pro+ |
| `flux-3.1-video` | `1,200 cr/s` (`$0.12`) | `2,000 cr/s` (`$0.20`) | — | Pro+ |
| `seedance-2.0` | `1,500 cr/s` (`$0.15`) | `1,900 cr/s` (`$0.19`) | — | Pro+ |
| `seedance-2.5` | `1,600 cr/s` (`$0.16`) | `2,000 cr/s` (`$0.20`) | — | Pro+ |
| `wan-3` | `1,000 cr/s` (`$0.10`) | `2,000 cr/s` (`$0.20`) | — | Pro+ |
| `grok-imagine-video-1.5` | `1,400 cr/s` (`$0.14`) | `2,500 cr/s` (`$0.25`) | — | Pro+ |
| `wan-3-prime` | `1,400 cr/s` (`$0.14`) | `2,800 cr/s` (`$0.28`) | — | Pro+ |

- **`4K` multiplier:** `2×` the `1080p` per-second rate (matches `pricing.ts`).
- **AI Director / Chat (`google/gemini-2.5-flash`):** Bundled as "included" with fair-use rate limits (raw cost is typically `<$0.02` per session).

---

## 6. Top-Up Credit Packs (Overage Revenue)

Available to any active subscriber (credits roll over for 90 days; non-refundable):

| Pack | Price | Credits | Raw AI Cost | AI + 5.5% | Card Net (`3.5%+$0.30`) | **Card GM** | Local Net (`1.5%`) | **Local GM** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Mini Pack** | **`$9`** | `50,000 cr` | `$5.00` | `$5.27` | `$3.11` | **34.6%** | `$3.59` | **39.9%** |
| **Standard Pack** | **`$15`** | `100,000 cr` | `$10.00` | `$10.55` | `$3.63` | **24.2%** | `$4.23` | **28.2%** |
| **Agency Pack** | **`$35`** | `250,000 cr` | `$25.00` | `$26.38` | `$7.10` | **20.3%** | `$8.10` | **23.1%** |

*(Top-up packs carry lower margin than subscriptions intentionally — they retain subscribers mid-project without pushing them to cancel.)*

---

## 7. Break-Even User Counts (International Card Rails)

Contribution margin **before fixed infra** (`Price − AI×1.055 − Card Fee`):
- **Creator (`$19`):** `$11.18 / user / mo`
- **Pro (`$35`):** `$18.71 / user / mo`
- **Studio (`$59`):** `$30.26 / user / mo`

| Fixed Infra Scenario | Break-Even on **Creator (`$19`)** | Break-Even on **Pro (`$35`)** | Break-Even on **Studio (`$59`)** |
| :--- | :---: | :---: | :---: |
| **Beta Low (`$55/mo`)** | **5 users** | **3 users** | **2 users** |
| **Beta High (`$90/mo`)** | **9 users** | **5 users** | **3 users** |
| **Growth Mid (`$170/mo`)** | **16 users** | **10 users** | **6 users** |
| **Scale Mid (`$525/mo`)** | **47 users** | **29 users** | **18 users** |

---

## 8. Monthly Infrastructure Cost Reference

| Stage | Active Users | Recommended Stack | Fixed Infra (Est.) | Notes |
| :--- | :---: | :--- | :---: | :--- |
| **Beta** | 0–10 | Railway Pro (app + worker) + Supabase Pro + R2 | **`$55–$90/mo`** | Avoid serverless-only hosting (FFmpeg + Pillow require persistent disk & no gateway timeout). |
| **Growth** | ~100 | Vercel Pro + Railway Pro worker + Supabase Pro + R2 (`200–500 GB`) | **`$120–$220/mo`** | R2 Standard is `$0.015/GB-mo` (`$0` egress); Cloudflare announced `$0.0185/GB-mo` in early 2027. |
| **Scale** | ~500 | Multi-worker Railway + upgraded Supabase compute + R2 (`1–3 TB`) | **`$350–$700/mo`** | Add lifecycle auto-expiry for unexported drafts to bound storage growth. |

---

## 9. Bilingual UI Copy (Mongolian Primary / English Optional)

| Plan | Монгол (Үндсэн) | English (Optional) |
| :--- | :--- | :--- |
| **Section Title** | **Багцаа сонгоно уу** | Choose Your Plan |
| **Basic (`$12`)** | **Эхлэл** — `35,000 кредит` · *"Видео үүсгэхэд Бүтээгч багц шаардлагатай"* | **Basic** — `35,000 credits` · *"Video generation requires Creator"* |
| **Creator (`$19`)** | **Бүтээгч** *(Санал болгох)* — `65,000 кредит` · Суурь видео загварууд, цэвэр FFmpeg экспорт | **Creator** *(Recommended)* — `65,000 credits` · Core video models, clean FFmpeg master export |
| **Pro (`$35`)** | **Мэргэжлийн** — `140,000 кредит` · Бүх 24 загвар, `1080p/4K`, тэргүүлэх дараалал | **Pro** — `140,000 credits` · All 24 models, `1080p/4K`, priority queue |
| **Studio (`$59`)** | **Студи** — `250,000 кредит` · Олон төслийн багц, `timeline_manifest.json` экспорт | **Studio** — `250,000 credits` · Multi-project pipeline, `timeline_manifest.json` export |
| **BYOK (`$15`)** | **Өөрийн түлхүүр (BYOK)** — OpenRouter API түлхүүрээ холбоод хязгааргүй ашиглаарай | **BYOK** — Connect your own OpenRouter key with zero studio credit limits |

---

## 10. Pre-Launch Technical Prerequisites (SaaS Blockers)

Before collecting recurring subscription revenue, the current local-first build requires:
1. **Per-user authentication & tenant isolation** (Supabase Auth + Postgres Row Level Security, replacing `studio-state.json` and single-tenant `.urlaach-storage/`).
2. **Atomic credit ledger** (`reserve → settle / refund` on failed OpenRouter jobs) enforcing hard tier caps and model gates **server-side** before calling OpenRouter.
3. **Async worker queue** for `scripts/assemble_master.py` and `scripts/strip_metadata.py` (decoupled from web request threads).
4. **Storage lifecycle policies** on Cloudflare R2 (e.g., 30–60 day retention for unexported intermediate renders) and confirmed local/card payment webhook handlers.
5. **High-cost render confirmation prompt** in the Composer before dispatching `wan-3-prime`, `4K`, or `>10s` video jobs.

---

## 11. Known Limitations & Items to Verify Before Launch
- Exact **QPay / Mongolian bank** merchant fee percentages and MNT FX settlement spread (replace the illustrative `1.5%` assumption with contracted rates).
- **Live OpenRouter model rates** should be periodically reconciled against [src/generation/pricing.ts](src/generation/pricing.ts) — credit weights can be updated without changing advertised tier prices.
- **Tax/VAT obligations** (e.g., Mongolian VAT / international digital sales tax) are excluded from the gross margin figures above and should be reviewed with an accountant prior to launch.
