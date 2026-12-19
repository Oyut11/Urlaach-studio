# Urlaach Studio — Pro Cinema UI & Full Studio Architecture Plan

> **Location:** `C:\Users\Orgil's OS\Videos\Urlaach studio\`
> **Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Zustand · IndexedDB · OpenRouter REST API · Local Disk Storage (`.urlaach-storage/`)
> **Language Strategy:** **Mongolian-First (`mn` default)** — built natively for Mongolian creators with fluent, natural, living Mongolian copy; **English (`en`)** available as an optional toggle inside **Тохиргоо (Settings)**.
> **Theme Identity:** Near-black cinema studio (`#0a0a0b`) with **Cinema Amber (`#f59e0b`)** primary and **Studio Cyan (`#22d3ee`)** secondary accents — zero lime or pink accents.
> **Deferred Integration:** DaVinci Resolve MCP remains **on hold** behind a clean `timeline_manifest.json` export seam.

---

## 1. Visual Design System (Amber & Cyan)

| Token | Value | Role |
| :--- | :--- | :--- |
| `--bg` | `#0a0a0b` | Primary studio canvas ground |
| `--rail` | `#101112` | Left sidebar & top workspace bar |
| `--s1` / `--s2` / `--s3` | `#151719` / `#1a1d1f` / `#222629` | Elevated cards, composer dock, preset tiles |
| `--line` / `--line-2` | `rgba(255,255,255,0.06)` / `0.11` | Structural hairline dividers |
| `--accent` / `--accent-strong` | `#f59e0b` / `#fbbf24` | Primary CTAs (`GENERATE`, `Publish`), active selection rings, busy pulse |
| `--accent-ink` | `#1a1002` | High-contrast dark ink (>9:1) on amber buttons |
| `--cyan` / `--cyan-strong` | `#22d3ee` / `#67e8f9` | Connected/ready lamp, focus rings, `@Element` chips, active preset badges, in-flight indicator |
| `--tx` / `--tx2` / `--tx3` | `#edefef` / `#a8aeaf` / `#878e90` | Primary, secondary, and metadata typography (`Inter`, tabular numerals) |

---

## 1.5 Mongolian-First Localization & Natural Copy Architecture (`mn` Default / `en` Optional)

Urlaach Studio (**Урлаач Студи**) ships in **fluent, natural Mongolian by default**, designed for Mongolian filmmakers, marketers, and creators — not mechanically translated from English.

### Language Engineering Rules
- **Default Locale:** `mn` (persisted in `urlaach-studio.locale.v1` via Zustand).
- **Optional English Switch:** Inside **Тохиргоо (Settings)** → **Хэл / Language** (`Монгол (Үндсэн)` | `English`), switching updates every UI label, placeholder, tooltip, and cinema preset instantly with zero page reload.
- **Fluent Mongolian Copy Standards:** Avoid stiff bureaucratic nominalizations (`-лт`) and mechanical English passives (`-гд-`). Use concise, living creative-studio phrasing that fits cleanly inside dark-mode pills and buttons with verified Cyrillic glyph rendering (`Ө/ө`, `Ү/ү`).
- **Typography:** Load `Inter` with `cyrillic` + `cyrillic-ext` + `latin` subsets so Mongolian Cyrillic renders with crisp studio kerning.

### Core UI Vocabulary Map (Mongolian Primary → English Optional)

| UI Element | Монгол (Үндсэн / Default) | English (Optional) |
| :--- | :--- | :--- |
| **Brand Name** | **Урлаач Студи** | Urlaach Studio |
| **Sidebar: Project Brief** | Төслийн удирдамж | Project brief |
| **Sidebar: Settings** | Тохиргоо | Settings |
| **Sidebar: Elements (`@`)** | Дүр ба орчин | Elements |
| **Sidebar: Tools** | Хэрэгсэл | Tools |
| **Tool: Canvas / Storyboard** | Зохиолын самбар | Storyboard |
| **Tool: Chat** | Чат | Chat |
| **Tool: AI Director** | AI Найруулагч | AI Director |
| **Folders Section** | Хавтас | Folders |
| **All Assets** | Бүх бүтээл | All assets |
| **+ Add Folder** | Хавтас нэмэх | Add folder |
| **Getting Started** | Эхлэл | Getting Started |
| **Trash** | Хогийн сав | Trash |
| **Topbar: Filter / View / Upload** | Шүүх · Харагдац · Оруулах | Filter · View · Upload |
| **Topbar: Export / Publish** | Татах · Нийтлэх | Export · Publish |
| **Empty State Heading** | Одоогоор бүтээл алга | Nothing here yet |
| **Empty State Subtitle** | Үзэгдлээ бичээд "Үүсгэх" товчийг дарж эхлээрэй | Start by describing a scene and pressing "Generate" |
| **Surface Toggle** | Зураг / Видео | Image / Video |
| **Composer Card 1** | Лавлах зураг (`0/10`) | References (`0/10`) |
| **Composer Card 2** | Төрөл (`Авто`) | Film setup (`Auto`) |
| **Composer Card 3** | Камер (`Авто`) | Camera (`Auto`) |
| **Composer Card 4** | Өнгөний уур амьсгал (`Авто`) | Color palette (`Auto`) |
| **Composer Card 5** | Гэрэлтүүлэг (`Авто`) | Lighting (`Auto`) |
| **Prompt Placeholder** | Үзэгдлээ дүрслэн бичээрэй — `@` ашиглан дүр, орчин оруулна уу | Describe your scene — use `@` to add characters & locations |
| **Primary CTA Button** | **ҮҮСГЭХ** (`~$0.40`) | **GENERATE** (`~$0.40`) |
| **8 Content Formats** | Тайлбар видео · Богино кино · Сурталчилгаа · Брэндийн кино · Богино анимэйшн · Микродрама · UGC контент · Сошиал рийл | Explainer · Short Film · Commercial Ads · Brand Ads · Short Animation · Microdrama · UGC · Social Content |

---

## 2. Four-Zone Pro Studio Layout

```mermaid
flowchart LR
    subgraph Sidebar["Zone 1: Left Sidebar (240px, collapsible)"]
        S1["Urlaach Studio Header + Project Switcher"]
        S2["Project Brief · Settings · Elements (@)"]
        S3["Tools: Storyboard Canvas · AI Director · Chat"]
        S4["Folders: All Assets · + Add Folder · Trash"]
        S5["OpenRouter Key & Local Storage Status"]
    end

    subgraph Workspace["Main Studio Area"]
        Top["Zone 2: Top Action Bar — Breadcrumb | Filter · View · Upload · Export · Publish"]
        Center["Zone 3: Active Surface — Assets Gallery / Project Brief / Elements / Storyboard / AI Director"]
        Dock["Zone 4: Floating Bottom Cinema Composer — [Image|Video] + 5 Cinema Cards + @ Prompt + Model/Settings + Amber GENERATE"]
    end

    Sidebar --- Workspace
```

### Zone 1 — Collapsible Left Studio Sidebar (`240px` expanded / `56px` collapsed)
1. **Header Row:** `< Back` / Urlaach Studio amber+cyan frame mark + sidebar collapse toggle.
2. **Project Header:** Active project selector dropdown (create/rename/switch projects; each project holds its own brief, folders, elements, and storyboard).
3. **Core Project Nav:**
   - **Project Brief:** Configure format (all 8 formats: *Explainer, Short Film, Commercial Ads, Brand Ads, Short Animation, Microdrama, UGC, Social Content*), target length, aspect ratio, voiceover upload, and Mongolian/English subtitle specs.
   - **Settings:** OpenRouter API key modal trigger, default resolution/model, automatic AI metadata stripping toggle, local storage usage info.
   - **Elements (`@`):** Persistent Character Sheets (e.g. `@azi_spa_therapist`) and Clean Location Plates (e.g. `@serene_spa_suite`) with reference thumbnails.
4. **Tools (Expandable Group):**
   - **Canvas / Storyboard:** Visual shot-by-shot storyboard board enforcing Stage 1 (Shot Plan) → Stage 2 (Core Keyframes) → Stage 3 (Approved Video Render).
   - **Chat:** Prompt refinement & creative brainstorming helper.
   - **AI Director:** Turns a Project Brief or voiceover script into structured shot cards with automatic OpenRouter cost estimates.
5. **Folders Section:**
   - Search & sort icons,
   - **All assets** (active cyan/amber pill highlight),
   - **+ Add folder** (inline folder creation, e.g. `Keyframes`, `Raw Shots`, `Final Masters`, `Getting Started`),
   - Custom folder list with drag/assign support,
   - **Trash** with soft-delete item count and restore/empty controls.
6. **Footer:** Clean **OpenRouter Status** bar (Cyan ready dot / Amber busy pulse) — no third-party pricing upsell banners.

### Zone 2 — Top Workspace Action Bar (`56px`)
- **Left:** Active project & folder/section breadcrumb (e.g., `Azi Spa Reel / All assets`).
- **Right Controls:**
  - **Filter** popover (`All`, `Images`, `Videos`, `Favorites`, `By Model`),
  - **View** toggle (`Masonry`, `Uniform Grid`, `Storyboard Strip`),
  - **Upload** button (uploads directly to `/api/upload` → `.urlaach-storage/uploads/`),
  - **Export** button (downloads selected assets or exports `timeline_manifest.json`),
  - **Publish / Assemble** button (primary **Amber** accent button for final FFmpeg reel/master assembly with automatic AI metadata stripping).

### Zone 3 — Central Workspace Surface
Dynamically renders the active sidebar view while keeping the composer smoothly docked on asset/storyboard views:
- **Assets Gallery:** Centered minimal empty state (*"Nothing here yet — Start by describing a scene and pressing Generate"*) or live virtualized masonry/grid gallery with hover actions (Reuse, Favorite, Move to Folder, Move to Trash, Fullscreen Viewer, Bulk Selection Bar).
- **Project Brief View:** Clean 8-format preset cards + voiceover/subtitle/duration form.
- **Elements (`@`) View:** Reusable character & location cards with multi-image reference slots.
- **Storyboard / Canvas View:** Horizontal/grid shot cards showing Shot #, timestamp, camera move, approved keyframe image, video status, and explicit **Approve Core Images → Render Video** gate.
- **AI Director View:** Script-to-shotlist planner with per-shot OpenRouter model & dollar cost breakdown.

### Zone 4 — Floating Bottom Cinema Composer Dock
Positioned floating at the bottom center of the canvas (`max-width: 820px`, frosted `#151719` surface, hairline border, soft studio shadow):
1. **Left Vertical Surface Switcher Pill:**
   - Stacked `Image` and `Video` icon+label buttons (`width: 64px`), active state highlighted in **Cyan/Amber** subtle glow. Switching smoothly selects the last-used Image or Video model from our 24 live OpenRouter models.
2. **Top Cinema Controls Strip (5 Interactive Visual Cards):**
   - **`+ References (0/10)`:** Opens Asset Picker / Upload tray; shows thumbnail badges when references or Start/End frames are attached.
   - **`Film setup` (`Auto`):** `Auto`, `Commercial Ad`, `Brand Film`, `Microdrama`, `Short Film`, `Explainer`, `Short Animation`, `UGC Handheld`, `Social Reel`.
   - **`Camera` (`Auto`):** `Auto`, `Slow Push-In`, `Locked Static`, `Handheld Natural`, `Tracking Dolly`, `Smooth Orbit`, `Close-Up Portrait`, `Wide Establishing`.
   - **`Color palette` (`Auto`):** `Auto`, `Warm Luxury`, `Amber & Cyan`, `Moody Noir`, `Natural Daylight`, `Clean Editorial`, `Pastel Animation`.
   - **`Lighting` (`Auto`):** `Auto`, `Soft Diffused`, `Golden Hour`, `Candlelight Warm`, `Studio Softbox`, `Dramatic Rim`, `Neon Night`.
3. **Prompt Textarea with `@` Element Autocomplete:**
   - Placeholder: `"Describe your scene — use @ to add characters & locations"`
   - Typing `@` opens an inline cyan-accented dropdown of saved **Elements**; selecting an Element inserts `@element_name` and automatically links its reference image(s) to the generation payload.
4. **Bottom Control Rail:**
   - Left quick actions: `+` (Attach Start/End/Reference media), `@` (Insert Element), Frame/Safe-zone icon,
   - **Model Picker Pill:** Searchable live OpenRouter model selector (`Veo 3.1 Lite`, `Veo 3.1 Fast`, `Seedream 5.5`, `Seedance 2.5`, `Wan 3.0 Prime`, `Hailuo 2.3`, `FLUX 3.1`, etc.),
   - **Inline Setting Pills:** Resolution (`1080p` / `2K` / `4K`), Aspect Ratio (`9:16` / `16:9` / `1:1`), Duration (`5s` / `8s`), Audio (`On` / `Off`), Batch stepper (`- 1/4 +`),
   - **Primary `GENERATE` CTA Button:** Warm **Cinema Amber gradient (`#fbbf24 → #f59e0b`)** with dark `#1a1002` text and live estimated OpenRouter cost badge (e.g., `~$0.40`). Switches to **Studio Cyan** pulsing state while rendering.

---

## 3. State, Prompt Compilation & Storage Architecture

### New Modular Zustand Stores (`src/generation/stores/`)
- `workspace.ts` — Active project ID, active sidebar section (`assets`, `brief`, `elements`, `settings`, `storyboard`, `director`, `chat`), active folder ID (`all`, `trash`, or custom folder ID), sidebar collapsed state, view mode (`masonry` | `grid`), filter state.
- `projects.ts` — Project metadata, format preset (`explainer` | `short_film` | `commercial_ad` | `brand_ad` | `short_animation` | `microdrama` | `ugc` | `social_content`), custom folders, soft-deleted trash list (persisted to IndexedDB).
- `elements.ts` — Persistent `@Element` library (Characters & Locations with name, handle, description, and local `/api/media/...` reference image URLs).
- `cinema.ts` — Selected values for the 5 Cinema Preset Cards (`filmSetup`, `camera`, `colorPalette`, `lighting`), plus `compileCinemaPrompt(rawPrompt, presets, elements)` which cleanly appends active cinema directives and auto-attaches referenced `@Element` images before calling OpenRouter.
- `storyboard.ts` — Shot-by-shot list for Stage 1 → Stage 2 → Stage 3 tracking (`planned` → `keyframe_ready` → `keyframe_approved` → `video_rendering` → `video_done`).

### Cost Estimator (`src/generation/pricing.ts`)
- Maps each OpenRouter model in `openrouter-models.ts` to its verified per-second / per-image rate (e.g., `google/veo-3.1-lite` 1080p = `\$0.05/s`, `google/veo-3.1-fast` 1080p = `\$0.10/s`, `alibaba/wan-3.0` 1080p = `\$0.20/s`, `minimax/hailuo-2.3` = `\$0.0817/s`) so the **Amber `GENERATE`** button always shows an honest real-time cost estimate before submission.

---

## 4. Planned File Tree Additions

```text
src/
├── i18n/
│   ├── mn.ts                         # Primary fluent Mongolian UI dictionary (default)
│   ├── en.ts                         # Optional English UI dictionary (Settings toggle)
│   └── index.ts                      # Typed `useT()` hook + locale store (`mn` | `en`)
├── generation/
│   ├── pricing.ts                    # Verified OpenRouter cost estimator per model/res/duration
│   └── stores/
│       ├── workspace.ts              # Sidebar, view mode, filters, active section & folder
│       ├── projects.ts               # Multi-project + custom folders + trash persistence
│       ├── elements.ts               # Persistent @Character & @Location library
│       ├── cinema.ts                 # 5 Cinema Preset cards + prompt compiler
│       └── storyboard.ts             # Stage 1->2->3 shot board state
└── openhiggsfield/                   # (Progressively refactored to Urlaach Studio UI shell)
    ├── studio-shell.tsx              # 4-zone responsive layout wrapper
    ├── sidebar.tsx                   # Collapsible left project/tools/folders sidebar
    ├── workspace-topbar.tsx          # Top breadcrumb + Filter/View/Upload/Export/Publish bar
    ├── cinema-composer.tsx           # Floating bottom dock: [Image|Video] + 5 cards + @ prompt + Amber CTA
    ├── project-brief-view.tsx        # 8-format brief & subtitle configurator
    ├── elements-view.tsx             # @Character & @Location asset manager
    ├── storyboard-view.tsx           # Visual Stage 1->2->3 approval board
    └── director-view.tsx             # Script-to-storyboard planner
```

---

## 5. Phased Implementation Waves

### Wave 1 — Mongolian-First Pro Studio Shell & Floating Cinema Composer (Core Visual Match)
- Build `src/i18n/` (`mn.ts` default fluent Mongolian + `en.ts` optional English + `Inter` with `cyrillic` subset in `page.tsx` + language switcher in Settings).
- Build `studio-shell.tsx`, `sidebar.tsx`, `workspace-topbar.tsx`, and `cinema-composer.tsx`.
- Wire left vertical `Зураг` / `Видео` toggle, the 5 Cinema Preset Cards (`Лавлах зураг`, `Төрөл`, `Камер`, `Өнгөний уур амьсгал`, `Гэрэлтүүлэг`), inline parameter pills, live OpenRouter cost badge on the Amber `ҮҮСГЭХ` button, and clean Mongolian empty state.
- Wire Folders (`Бүх бүтээл`, `Хавтас нэмэх`, `Эхлэл`, `Хогийн сав`) and `Шүүх` / `Харагдац` / `Оруулах` controls directly to existing IndexedDB history & `/api/upload`.
- **Verification:** `pnpm build` passes with zero errors + visual browser check at `http://localhost:3000` in both `mn` (default) and `en` (Settings toggle).

### Wave 2 — Elements (`@`), Project Brief (8 Formats) & Prompt Compiler
- Build `elements-view.tsx` and `@` mention autocomplete inside the composer prompt box.
- Build `project-brief-view.tsx` with presets for all 8 formats (*Explainer, Short Film, Commercial Ads, Brand Ads, Short Animation, Microdrama, UGC, Social Content*).
- Wire `compileCinemaPrompt()` so `@Elements` and Cinema Preset cards automatically enrich OpenRouter image & video calls.

### Wave 3 — Storyboard Canvas, AI Director & FFmpeg Post-Assembly
- Build `storyboard-view.tsx` and `director-view.tsx` enforcing the 3-stage **Storyboard → Core Images → Video** approval gate inside the UI.
- Add local server endpoint `/api/assemble` (FFmpeg + Pillow) for multi-shot assembly, Mongolian/English subtitle rendering, audio sync, and automatic AI metadata stripping (`-map_metadata -1 -map_chapters -1`).

### Wave 4 — DaVinci Resolve Bridge *(On Hold)*
- Export `timeline_manifest.json` from any completed project for one-click import into DaVinci Resolve MCP once you decide to activate it.
