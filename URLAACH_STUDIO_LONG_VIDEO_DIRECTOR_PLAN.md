# Urlaach Studio — Universal Long-Video Chapter Director Plan

> **Status:** Implemented v1.0 (Waves 1–3 Complete — Verified with `tsc`, `pnpm build`, and Live Two-Stage FFmpeg E2E)
> **Companion Docs:** [URLAACH_STUDIO_HOME_HUB_PLAN.md](URLAACH_STUDIO_HOME_HUB_PLAN.md) · [URLAACH_STUDIO_CANVAS_PLAN.md](URLAACH_STUDIO_CANVAS_PLAN.md) · [URLAACH_STUDIO_SAAS_ARCHITECTURE.md](URLAACH_STUDIO_SAAS_ARCHITECTURE.md)
> **Goal:** Enable any creator—even completely non-technical users—to produce **2 to 10-minute videos (hero target: 5 minutes)** across **any genre** (Anime, Short Film, Explainer, Documentary, Microdrama, Commercial Ad, Product Video) inside Urlaach Studio Director Mode, with **universal `@Elements` continuity lock**, **calm chapter-by-chapter pacing**, **strict 3-stage approval gates**, **consistent Duut Lab Mongolian voice casting**, and **two-stage FFmpeg master assembly**.

---

## 1. Core Architectural Insight: Why Chapter-by-Chapter Beats a 50-Card Wall

Underlying AI video models still generate **4–10 second clips**. A 5-minute (300-second) video therefore requires roughly **35 to 55 shots**.

Showing 50 shot cards in one flat view overwhelms non-technical creators, causes faces and locations to drift by minute 3, risks massive accidental video-credit spend, and makes a single FFmpeg render brittle.

Urlaach Studio solves this with a **4-Stage Universal Chapter Pipeline**:

```mermaid
flowchart LR
    S1["1. Санаа ба бүлэг<br/>Format + Length (e.g. 5 min)<br/>→ 5 Chapters × ~1 min"] --> S2["2. Суурь элемент түгжих<br/>Characters · Locations · Props<br/>Style · Narrator Voices<br/>Locked once → Auto-carried"]
    S2 --> S3["3. Бүлэг бүрээр бүтээх<br/>Canvas shows 1 Chapter (6–10 shots)<br/>Keyframe → Approve ✓ → Video + Voice<br/>→ 1-min Chapter Preview"]
    S3 --> S4["4. Бүтэн видео угсрах<br/>Two-Stage FFmpeg Stitch<br/>Transitions · LUFS · Clean MP4<br/>+ DaVinci Manifest v2"]
```

---

## 2. Universal Continuity Lock (`Суурь элементүүд`) — Built for Any Genre

Instead of hardcoding a brand-ad template, Step 2 uses one **universal typed `@Element` system** that adapts automatically to whichever video genre the user chooses:

| Element Kind (`ElementKind`) | Mongolian Label | Example: Anime / Short Film / Microdrama | Example: Explainer / Documentary | Example: Commercial / Product Video |
| :--- | :--- | :--- | :--- | :--- |
| **`character`** | `Дүр` | Protagonist, sidekick (face, hair, wardrobe, age) | Interviewee or animated presenter | Spokesperson, lifestyle model |
| **`location`** | `Орчин` | School rooftop, steppe yurt, neon alley | Clean studio, historical setting | Minimalist studio, sunlit kitchen |
| **`prop`** | `Эд зүйл` | Ancient sword, letter, vintage car | Featured object, historical artifact | Packaging, hero product angles |
| **`style`** | `Хэв маяг` | 90s cel-shaded anime, 35mm film, warm dusk | Clean vector motion, editorial infographic | High-contrast commercial lighting |
| **`narrator`** | `Хөтлөгч / Хоолой` | Story narrator (locked Duut Lab voice + pace) | Calm documentary / teacher voice | Energetic brand voiceover |
| **`brand`** | `Брэнд` | Studio end-card (optional) | Channel watermark / title palette | Logo, brand colors, typography |

### How Auto-Carry Works Across All Chapters
1. **Extract Once, Lock Once:** After Step 1 generates the Chapter Outline, the Director automatically extracts the recurring `@Elements` needed across the full video. The user uploads or generates reference images (and picks each character/narrator's Mongolian voice actor) **once**, then clicks **`Суурь элементүүдийг түгжих`** (Lock Core World).
2. **Automatic Prompt & Reference Injection:** Every chapter (Chapters 1 → 5) automatically receives every locked `@Element`:
   - In the AI Director's chapter-expansion prompt (`@handle` + visual traits + locked style).
   - In every shot card's image/video reference binding—so the creator never re-uploads a character or location at minute 4.
   - In every shot's default **Duut Lab Mongolian voice actor** and acting state, keeping voice identity identical from start to finish.
3. **Chapter-Level Overrides (Optional Flexibility):** If a character changes outfits in Chapter 3, or a new supporting character/location enters in Chapter 4, the user can add or override an element with `scope: "from_chapter"` (starting at Chapter 3) without altering Chapters 1–2.
4. **Cross-Chapter Visual Handoff:** Each chapter has an optional toggle (`Өмнөх бүлгийн сүүлийн зургаас үргэлжлүүлэх`) that automatically passes the final approved frame of Chapter $N$ as a lighting and color continuity anchor into Shot 1 of Chapter $N+1$.

---

## 3. Calm 4-Step User Experience (OpenArt UX × Kling UI)

### Step 1 — Idea, Format & Target Duration (Home Hub)
- Inside the existing Director Mode composer in [home-hub.tsx](src/openhiggsfield/home-hub.tsx), add a clean **Duration Pill**:
  - `15с` · `30с` · `1 мин` · `3 мин` · `5 мин` · `10 мин`
- Supports both plain-language Mongolian ideas and uploaded scripts/briefs (`.txt`, `.md`, `.pdf`, `.docx` — scanned via existing `browser-scan.ts` + `file-safety.ts`).
- When target duration is **`<= 90s`**, Director Mode works directly as today (single lane of shots).
- When target duration is **`>= 120s` (2+ minutes)**, Director Mode automatically activates **Chapter Mode (`Бүлэглэсэн найруулга`)**:
  - Calls `POST /api/director` with `mode: "outline"`.
  - Returns a clean **Chapter Outline** (e.g., 5 chapters × ~60s for a 5-minute video) + suggested `@Elements` list.
  - User can rename, reorder, add, or trim chapters before generating a single image.

### Step 2 — Lock Core World (`Суурь элементүүдээ түгжих`)
- Opens a clean, focused **World Lock Panel** (`world-lock-panel.tsx`) above or beside the Canvas:
  - Displays each extracted `@Element` card with kind badge, `@handle`, visual description, multi-angle reference image slot (`↑ Зураг оруулах` or `Зураг үүсгэх`), and Duut Lab Mongolian voice picker (for `character` / `narrator`).
  - Shows a crisp readiness meter (`4 / 5 элемент бэлэн`).
  - Clicking **`Түгжиж, 1-р бүлэг эхлүүлэх`** locks the Continuity Bible (`locked: true`) and transitions straight into Chapter 1.

### Step 3 — Build Chapter by Chapter (`Бүлэг бүрээр бүтээх`)
- A slim, Kling-styled **Chapter Stepper Bar** (`chapter-strip.tsx`) sits directly above the Guided Canvas:
  - `🔒 Суурь (5)` | `Бүлэг 1 ✓` · `Бүлэг 2 ●` · `Бүлэг 3` · `Бүлэг 4` · `Бүлэг 5` | `🎬 Бүтэн угсралт (4:58)`
- **Focused Viewport:** The Canvas renders **only the active chapter's 6–10 shots** (~1 minute) alongside the locked `@Elements` lane (marked with a subtle lock indicator).
- **Lazy On-Demand Expansion:** Chapters 2–5 start as lightweight outlines. Clicking **`Энэ бүлгийн үзэгдлүүдийг үүсгэх`** expands just that chapter into 6–10 shots using the locked `@Elements` and the previous chapter's ending beat—saving tokens and letting the story evolve naturally.
- **Mandatory 3-Stage Approval Gate (Preserved Strictly):**
  1. **Shot Plan & Mongolian Subtitles:** Edit prompts, `@handles`, and dialogue with live syllable budget (`✓ ~4.2s / 5s`) and Mongolian style guard (`-гд-`, `-лт`, `, харин`, `«»`).
  2. **Keyframes (`Гол зураг`):** Render keyframes per shot (or batch-generate chapter keyframes). Video buttons stay strictly locked until `keyframeApproved: true` is checked.
  3. **Video + Mongolian Voice:** Live **Chapter Cost Meter** (`Энэ бүлэг: ~$2.40 · Нийт төсөл: ~$12.00`) displays clearly before any OpenRouter video call runs. Users can regenerate any single faulty shot (`@shot`) without redoing the chapter.
- **Per-Chapter Preview (`Бүлэг 1 угсрах`):** One click renders a 1-minute chapter preview MP4 with Duut Lab voiceover, subtitles, and BGM so the user can watch minute 1 immediately.

### Step 4 — Full Master Stitch (`Бүтэн видео угсрах`)
- Clicking **`Бүтэн угсралт`** on the Chapter Strip (or the Final Master Card) opens the Master Summary:
  - Lists every chapter with duration, rendered video count, voice count, and preview status (`Бүлэг 1: 60s ✓` … `Бүлэг 5: 58s ✓`).
  - Lets the user choose inter-chapter transition (`Шууд шилжилт` / `Зөөлөн уусалт 0.4с` / `Хар дэлгэцээр шилжих`) and target loudness (`-14 LUFS` social / `-16 LUFS` film & YouTube).
  - Runs **Two-Stage FFmpeg Master Stitch** and delivers one clean, metadata-stripped 5-minute MP4 + downloadable `timeline_manifest.json` (`urlaach.timeline.v2`).

---

## 4. Technical Architecture & Backward-Compatible Data Model

Adhering strictly to the **100-Year Engineering Rule** (§3 Separation of Concerns, §5 Failure Resilience, §6 State Integrity, §9 Data Sovereignty, §17 Reversibility):

### A. Data Model Extensions (Zero Breaking Changes)
1. **New Store: `src/generation/stores/chapters.ts` (`useChapters`)**
   - Persisted under `urlaach-studio.chapters.v1` and mirrored in `/api/studio-state` (`studio-state.v2` — optional top-level `chaptersByProject`, `worldLockByProject` keys so older state files load cleanly).
   - Types:
     ```ts
     export type ChapterStatus =
       | "outline"
       | "shots_ready"
       | "keyframes_approved"
       | "videos_ready"
       | "assembled";

     export type ProjectChapter = {
       id: string;
       index: number; // 0-based
       title: string; // e.g. "Бүлэг 1: Эхлэл"
       summary: string; // 2-3 sentence narrative beat
       targetDuration: number; // typically 45-75s
       status: ChapterStatus;
       continuityFromPrev: boolean;
       chapterVideoUrl?: string; // Stage A assembled 1-min MP4
       estimatedCostUsd?: number;
     };

     export type ProjectWorldLock = {
       locked: boolean;
       lockedAt?: number;
       elementIds: string[]; // global elements auto-carried to every chapter
       styleNote?: string;
     };
     ```
2. **Extend `src/generation/stores/elements.ts` (`StudioElement`)**
   - Expand `ElementKind` to `"character" | "location" | "prop" | "style" | "brand" | "narrator"`.
   - Add optional fields: `locked?: boolean`, `referenceImages?: string[]`, `startChapterIndex?: number` (omitted or `0` means carried across all chapters).
3. **Extend `src/generation/stores/storyboard.ts` (`StoryboardShot`)**
   - Add optional `chapterId?: string`.
   - Existing short-video projects have `chapterId: undefined` and continue working identically with zero migration.
   - Upgrade `buildTimelineManifest()` to include chapter markers when chapters exist (`schema: "urlaach.timeline.v2"`, preserving all v1 fields).

### B. API Extensions (Additive & Bounded)
1. **`POST /api/director` (`src/app/api/director/route.ts`)**
   - Lift `targetDuration` ceiling from `180` to `600` seconds (10 minutes) for outline mode.
   - Add optional `mode?: "shots" | "outline" | "chapter_shots"` (defaults to `"shots"` for 100% backward compatibility):
     - **`mode: "outline"`:** Accepts concept/script, format, targetDuration, aspectRatio, locale. Returns `{ chapters: OutlineChapter[], suggestedElements: SuggestedElement[], styleNote: string }`. Automatically computes clean chapter count (`Math.max(2, Math.min(10, Math.round(targetDuration / 60)))`).
     - **`mode: "chapter_shots"`:** Accepts `chapter` (index, title, summary, targetDuration), `lockedElements[]` (all global + active chapter overrides), `previousChapterSummary`, `previousLastShotPrompt`, and `locale`. Returns `{ shots: DirectorShot[] }` scoped strictly to that 1-minute chapter (6–12 shots), enforcing `@handle` usage and Mongolian stylistic invariants.
   - Structured JSON validation + bounded single retry on malformed LLM JSON.

2. **`POST /api/assemble` (`src/app/api/assemble/route.ts`) + `scripts/assemble_master.py`**
   - Add optional `mode?: "shots" | "chapter" | "master_stitch"` (default `"shots"`):
     - **`"chapter"`:** Assembles 6–12 shots of one chapter into `/api/media/outputs/urlaach-ch-<id>.mp4` (bounded, fast, ~15–35s, with per-shot Duut Lab TTS, subtitles, BGM ducking, LUFS normalization, and `-map_metadata -1 -map_chapters -1`).
     - **`"master_stitch"`:** Accepts ordered `chapterVideoUrls[]` (validated via `localFileFromMediaUrl`), `transition: "cut" | "fade" | "dip_black"`, `transitionDurationSec` (default `0.4`), `bgmUrl?`, and `targetLufs`.
     - **Why Two-Stage Stitch Matters:** Passing 50 raw clips + 50 audio files + 50 subtitle overlays into one FFmpeg filtergraph risks memory exhaustion and 180s timeouts. Stitching 5 already-normalized 1-minute chapter MP4s is fast, deterministic, uses minimal RAM, and lets users re-render only Chapter 3 if they fix one shot—without re-rendering Chapters 1, 2, 4, and 5.
     - **Mandatory Media Hygiene:** Both `"chapter"` and `"master_stitch"` enforce `-map_metadata -1 -map_chapters -1` and run a post-render `ffprobe` / tag check confirming zero `AIGC`, `C2PA`, `ContentProducer`, or vendor provenance tags remain.

---

## 5. Planned File Changes (Minimal & Modular)

| File | Action | Scope |
| :--- | :---: | :--- |
| `src/generation/stores/chapters.ts` | **New** | `useChapters` Zustand store (`chaptersByProject`, `activeChapterByProject`, `worldLockByProject`, chapter CRUD, status auto-sync). |
| `src/generation/stores/elements.ts` | **Edit** | Extend `ElementKind` (`prop`, `style`, `narrator`) + optional `locked`, `referenceImages`, `startChapterIndex`. |
| `src/generation/stores/storyboard.ts` | **Edit** | Add optional `chapterId?: string` to `StoryboardShot`; chapter-aware `buildTimelineManifest`. |
| `src/app/api/director/route.ts` | **Edit** | Add `mode: "outline" | "chapter_shots"`, lift outline max duration to `600s`, enforce locked `@Elements` injection & JSON validation. |
| `src/app/api/assemble/route.ts` & `scripts/assemble_master.py` | **Edit** | Add `mode: "chapter" | "master_stitch"` with clean inter-chapter transitions, LUFS normalization, and verified metadata stripping. |
| `src/openhiggsfield/chapter-strip.tsx` | **New** | Clean Kling-styled horizontal chapter stepper bar + World Lock pill + Full Master button. |
| `src/openhiggsfield/world-lock-panel.tsx` | **New** | Universal Continuity Lock screen (`Суурь элементүүд`) with genre-adaptive roles, reference upload/gen, voice assignment, and Lock CTA. |
| `src/openhiggsfield/home-hub.tsx` | **Edit** | Add Director Mode duration selector pill (`15с · 30с · 1 мин · 3 мин · 5 мин · 10 мин`) + script upload routing into Chapter Mode when `>= 2 мин`. |
| `src/openhiggsfield/canvas-view.tsx` & `urlaach-app.tsx` | **Edit** | Mount `ChapterStrip` & `WorldLockPanel`; filter Canvas lane by `activeChapterId`; show locked `@Elements` badge; wire Chapter Preview vs Full Master assembly; enforce per-chapter cost meter. |
| `src/openhiggsfield/theme-kling.css` | **Edit** | Styles for Chapter Strip, World Lock cards, lock indicators, and Master Stitch summary. |
| `src/i18n/mn.ts` & `src/i18n/en.ts` | **Edit** | Fluent, natural active Mongolian (and English) copy for all Chapter Mode controls. |

---

## 6. Mongolian-First UI Vocabulary (Active, Natural Copy)

| Control / Concept | Монгол (Үндсэн) | English (Optional) |
| :--- | :--- | :--- |
| **Long-Video Mode** | **Бүлэглэсэн найруулга** | Chapter Director |
| **Step 1 — Outline** | **Бүлгийн төлөвлөгөө** | Chapter Outline |
| **Step 2 — Continuity Lock** | **Суурь элементүүд** | Core World Elements |
| **Lock CTA** | **Түгжиж, 1-р бүлэг эхлүүлэх** | Lock & Start Chapter 1 |
| **Locked Badge** | **Бүх бүлэгт хадгалагдсан** | Auto-carried across chapters |
| **Expand Chapter** | **Энэ бүлгийн үзэгдлүүдийг үүсгэх** | Expand chapter shots |
| **Cross-Chapter Handoff** | **Өмнөх бүлгийн сүүлийн зургаас үргэлжлүүлэх** | Carry last frame from previous chapter |
| **Chapter Preview** | **Бүлэг угсрах** | Assemble chapter |
| **Full 5-Min Stitch** | **Бүтэн видео угсрах** | Stitch full master |
| **Transition Options** | **Шууд шилжилт · Зөөлөн уусалт · Хар дэлгэц** | Cut · Crossfade · Dip to black |

---

## 7. Failure Modes & Safeguards (100-Year Engineering Discipline)

| Failure Scenario | Built-In Safeguard |
| :--- | :--- |
| **Accidental 5-minute OpenRouter video spend** | Stage 2 → Stage 3 approval gate remains strictly enforced per shot; video generation never auto-runs without `keyframeApproved: true` and visible chapter cost estimate. |
| **Browser refresh / crash mid-project (at Chapter 3)** | Every chapter outline, locked `@Element`, shot, keyframe URL, audio URL, and assembled chapter MP4 persists atomically via `studio-state.v2` on disk—resume exactly where you stopped. |
| **Character/location drift in Chapters 4–5** | Locked `@Elements` are re-injected on every `chapter_shots` LLM call and automatically bound to shot reference slots; optional Chapter $N \to N+1$ last-frame handoff preserves lighting/color. |
| **One bad clip inside a 5-minute video** | Re-render only that single shot → re-assemble only that 1-minute chapter (~20s) → re-stitch the 5 chapter MP4s (~10s). Zero wasted credits on the other 4 chapters. |
| **FFmpeg timeout or memory spike on 50 clips** | Eliminated by Two-Stage Assembly: each chapter renders 6–12 clips independently, and Master Stitch only joins 2–10 pre-normalized chapter MP4s. |
| **AI provenance metadata leakage** | Both chapter assembly and master stitch apply `-map_metadata -1 -map_chapters -1` and verify clean output via `ffprobe`. |
| **Short-video regression (15s–60s projects)** | Projects without chapters (`chapters.length === 0`) bypass Chapter Strip entirely and behave 100% identically to existing single-lane Guided Canvas. |

---

## 8. Phased Implementation Waves & Verification Gates

1. **Wave 1 — Core Data & API Foundation**
   - Add `src/generation/stores/chapters.ts`, extend `elements.ts` & `storyboard.ts`, sync with `studio-state.v2`.
   - Upgrade `POST /api/director` (`mode: "outline"` + `mode: "chapter_shots"`, up to `600s`, locked `@Elements` injection).
   - **Gate:** `npx tsc --noEmit` passes; unit/HTTP test verifies `mode: "outline"` produces 5 balanced chapters for `300s` and `mode: "chapter_shots"` preserves locked `@handles`.
2. **Wave 2 — Calm UI: Home Duration Pill, World Lock Panel & Chapter Canvas**
   - Add Duration pill to `home-hub.tsx`.
   - Build `world-lock-panel.tsx` and `chapter-strip.tsx`; wire chapter filtering, lazy chapter expansion, cross-chapter handoff toggle, and per-chapter cost meter into `canvas-view.tsx`.
   - **Gate:** `npx tsc --noEmit` + `pnpm build` pass cleanly; short-video projects (`< 2 мин`) remain unaffected.
3. **Wave 3 — Two-Stage FFmpeg Master Stitch & E2E Verification**
   - Upgrade `/api/assemble` + `scripts/assemble_master.py` with `mode: "chapter"` and `mode: "master_stitch"` (cut / crossfade / dip-to-black + LUFS + metadata strip).
   - **Gate:** Live E2E test stitching multi-chapter clips into one clean master MP4, verified with `ffprobe` for exact duration, audio stream, and zero `AIGC`/`C2PA`/`ContentProducer` tags.

---

## 9. Decisions to Confirm Before Building
1. **Default Chapter Length:** Is **~1 minute per chapter** (so a 5-minute video = 5 chapters of 6–10 shots each) the right default rhythm?
2. **Order of Execution:** Would you prefer to first **commit & open PR #2** for the completed OpenArt UX × Kling UI overhaul on `feat/openart-ux-kling-ui-overhaul`, and then implement this Long-Video Chapter Director on a clean follow-up branch—or build it right on top before opening the PR?
