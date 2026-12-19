# Urlaach Studio

**Urlaach Studio** is a local-first AI image and video production studio powered by **OpenRouter** and local disk media storage — built for commercials, brand films, microdramas, explainers, short animations, UGC, and social reels.

## Architecture

- **Framework:** Next.js 16 App Router · React 19 · TypeScript · Zustand · pnpm
- **Generation Backend:** OpenRouter REST API (`/api/v1/images` and `/api/v1/videos`)
  - 15 live OpenRouter video models (`Veo 3.1 Lite / Fast / Pro`, `Seedance 2.5 / Flash / 2.0`, `Wan 3.0 / Prime`, `HappyHorse 1.1`, `Hailuo 2.3 / 3 Max`, `FLUX 3.1 Video`, `Grok Video 1.5 / Lite`, `Runway Gen-4.5`)
  - 9 live OpenRouter image models (`Seedream 5.5 / 5.0 Flash`, `Nano Banana 3`, `FLUX 3.1 / 3`, `MiniMax H3 Image`, `GPT Image 2.6`, `Recraft 4.1`, `Qwen Image 2.1 Pro`)
- **Local Media Storage (No Cloud Blob Required):**
  - `POST /api/upload` saves reference uploads locally to `.urlaach-storage/uploads/`
  - `GET /api/media/[...path]` serves local uploads and downloaded OpenRouter outputs from `.urlaach-storage/`
  - Server actions automatically convert local `/api/media/...` references to base64 data URLs for OpenRouter.

## Environment (`.env.local`)

```env
OPENROUTER_API_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_API_KEY=
URLAACH_STORAGE_DIR=.urlaach-storage
OPENROUTER_STUDIO_DATA_DIR=
```

Key resolution priority (server-only):
1. Browser httpOnly cookie set via the **OpenRouter API key** modal
2. `OPENROUTER_API_KEY` in `.env.local`
3. Local `credentials.json` inside `OPENROUTER_STUDIO_DATA_DIR` (optional)

## Running Locally

```powershell
pnpm install
pnpm dev      # http://localhost:3000
pnpm build    # Production build
```
