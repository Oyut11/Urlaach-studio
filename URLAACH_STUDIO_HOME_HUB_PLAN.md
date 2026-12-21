# Urlaach Studio — Whole-Interface Overhaul Plan (OpenArt UX × Kling AI UI)

> **Status:** v2.1 — Implemented & Build-Verified on branch `feat/openart-ux-kling-ui-overhaul` (live browser visual walkthrough pending)
> **Scope:** Complete visual & UX overhaul across the **entire Urlaach Studio interface** (not just Home) — unifying every screen (`Home`, `Chat Mode`, `Director Mode / Guided Canvas`, `Video Studio`, `Image Studio`, `Duut Lab Voice Studio`, `Assets Hub`, `Gallery`, `Viewer`, `Settings`, `Key Modal`, and `Guided Tour`) into **Kling AI's luminous cinema UI** with **OpenArt's complete non-technical Agent + Tool + Asset UX** in fluent, natural Mongolian first.
> **Design Decision:** No throwaway mockup, no legacy style retention — zero visual seams between screens.

---

## 1. Verified OpenArt UX Inventory × Kling UI Translation

Every function below was verified directly on `https://openart.ai/home` (and `/suite/*`) and mapped 1-to-1 onto Urlaach Studio's real capabilities (zero dead buttons or fake features):

| Area | OpenArt UX (Preserved) | Kling AI UI (Visual Overhaul) | Urlaach Studio Implementation |
| :--- | :--- | :--- | :--- |
| **Left Navigation Rail** | Collapsible `232px ↔ 68px` sidebar grouped into **Home**, **AGENTS** (`Chat Mode`, `Director Mode`), **TOOLS** (2-col grid: `Video`, `Image`, `Character`, `World`, `Audio`), **ASSETS** (`Director Projects`, `Character & World`, `Brand kit`, `Media`). | Ultra-slim **`68px` icon-first rail** by default (`Нүүр · Үүсгэх · Канвас · Сан`) with clean toggle to expand the full `232px` OpenArt grouped sidebar. | One responsive sidebar supporting both Kling's airy `68px` rail and OpenArt's clear grouped sections. |
| **Home Hub (`Agents` vs `Tools`)** | Default **`Agents`**: *"What are we making today?"* + central composer + mode-aware preset pills + horizontal **Direct Your Video** template rail. Switching to **`Tools`**: *"Your studio, your controls"* + 5 creator-focused category tabs (**`Сурталчилгаа`**, **`Анимэ`**, **`Богино бичлэг`**, **`Бараа бүтээгдэхүүн бичлэг`**, **`Тайлбарт бичлэг`**) + 2-column workflow/tool cards. | Deep obsidian `#090a0d` backdrop with soft multi-stop **cinema aurora glow**, editorial italic subhead (`"Та найруулна"`), frosted `20px`-radius composer card, and glossy visual showcase cards with scroll arrows. | `HomeHub` opens by default; every category card and template launches a real working Urlaach Studio flow tailored to that format. |
| **Central Composer** | **`+ Attach file`** (`Upload from local` / `Upload from my assets`), **Mode dropdown** (`Chat Mode` vs `Director Mode`), **Run Mode** (`Ask me first` / `Guide me` vs `Just make it`), **Model picker**, **Mic voice input**, **Send/Generate**, and **Shuffle/Preset pills** (`More ▾`). | **`+ First frame ⇄ + Last frame`** (Video) or **`+ Reference`** (Image/Agents), **Rich Model Picker Popover** with rounded icon badges & plain 1-line descriptions, compact settings pill (`1080p · 5s · 16:9 · 1 ▾`), and **Electric Lime `#84f03c` Generate CTA** with inline cost readout. | Reuses `uploadMedia()` (with browser-side + VirusTotal SHA-256 safety scan) and enforces the **mandatory 3-stage approval gate** (`Эхлээд асуух` locked for Video). |
| **Chat Mode (`/chat`)** | Split workspace: left conversational assistant (`Session title`, `New chat`, suggestion pills, bottom `Chat | Tools` toggle) + right live `Unsorted` media gallery with type/favorites filters. | Frosted dark chat panels, clean hairline dividers, inline media result cards. | Powered by `/api/chat` + live `Gallery` side pane + 1-click "Send to Video/Canvas". |
| **Director Mode & Canvas** | *"Vibe Direct Your Next Video"* + `Guide me` step-by-step approval + structured multi-section prompt presets (`PRODUCTION PARAMETERS`, `CHARACTERS`, `SETTING`, `SCRIPT`) → transitions into structured shot production. | Atmospheric dark header + luminous Electric Lime action highlights + crisp status pills. | Powered by `/api/director` feeding straight into our **Guided Canvas** (`canvas-view.tsx`: `@Elements → Shots → 3-Stage Gate → Duut Lab TTS → FFmpeg Final Master`). |
| **Video & Image Tools** | Split creation workspace: left creation-mode rail (`Video · Image · Audio · Character · World`) + structured form (`Model`, `Describe`, `Visual references`, `Camera`, `Auto Polish`, `Audio On/Off`, `Output: 16:9 / 1080p / 5s`) + right live gallery. | Kling's `+ First frame ⇄ + Last frame`, rich Model Picker popover, compact output pill, Electric Lime `Generate` button with live cost. | Replaces scattered composer popovers with a dedicated, calm split studio workspace powered by OpenRouter. |
| **Audio Tool (`Дуу хоолой`)** | Dedicated Voice-Over studio: Model selector, Prompt (`0/2,400`), 4 preset pills (`Podcast Intro`, `Product Explainer`, `Ad Teaser`, `Brand Story`), Voice selector, and Generate button. | Crisp dark audio card + live waveform preview + download/send-to-shot controls. | Powered by our fixed **Duut Lab Mongolian TTS** (`/api/tts` with `openai/gpt-audio-mini`, 15 Khalkha actors, 10 acting states, SHA-256 cache, and live Mongolian style guard). |
| **Assets (`Сан`)** | `Director Projects`, `Character & World` (filter tabs: `All · Characters · Locations · Brand`), `Brand kit`, and `Media` (`All · Folders · Favorites · Trash`, type filters `Image / Video / Audio`, search). | Clean dark masonry/grid archive with sharp hover actions and glass metadata plates. | Unified `AssetsHub` reusing existing `useProjects`, `useElements`, `Gallery`, and `Viewer`. |

---

## 2. Target Visual Identity (Kling AI Cinema Overhaul)

- **Background & Atmosphere:**
  - Base obsidian `#090a0d`, elevated rail `#0e1014`, frosted composer `#16181e` (`backdrop-filter: blur(22px)`), hairline borders `rgba(255, 255, 255, 0.085)`.
  - Soft overhead **cinema aurora prism gradient** behind the Hero (`radial-gradient` blending deep teal `#0d3b46`, atmospheric indigo `#1d2b53`, and warm dusk `#3d2236` at low opacity `0.28–0.38`) — static, calm, zero distracting motion.
- **Primary Signature Accent:**
  - **Kling Electric Lime (`#84f03c`, hover `#96f556`, ink `#0b1206`)** reserved strictly for the primary **Generate / Create** CTA, active rail indicator, and ready-to-render highlights.
  - Neutral crisp white (`#f4f5f7`) and cool slate (`#9aa1ae`, `#6b7280`) for all chrome, cards, and secondary actions.
- **Typography (Cyrillic-complete, `12px` strict floor):**
  - Clean geometric sans (`Inter` with `cyrillic` / `cyrillic-ext`) + editorial italic accent (`Cormorant Garamond`) on the hero subheadline (`"Та найруулна"`) + `IBM Plex Mono` for timecodes, cost, and resolution specs.
- **Accessibility & Motion (`/web-design-guidelines`):**
  - Compositor-only `transform` / `opacity` (`cubic-bezier(0.16, 1, 0.3, 1)`), visible `:focus-visible` lime ring, `aria-label` on all icon buttons, `overscroll-behavior: contain` on popovers/drawers, and full `@media (prefers-reduced-motion: reduce)` support.

---

## 3. Mongolian-First Copy Standard (Fluent, Natural, Active Voice)

Urlaach Studio defaults strictly to **natural, living Mongolian** across every screen, button, popover, model description, and error state (English stays available as an optional secondary toggle). All Mongolian copy obeys the studio's stylistic invariants (active voice without `-гд-` clutter, native nouns over `-лт` nominalizers, converbs over `бөгөөд`/`тул`, no dashes or semicolons in Mongolian prose, standard `"..."` quotation marks):

| UI Surface | Монгол (Үндсэн) | English (Optional) |
| :--- | :--- | :--- |
| **Hero Headline (`Agents`)** | **Өнөөдөр юу бүтээх вэ?** | What are we making today? |
| **Hero Editorial Subhead** | **Найруулга таны гарт** | You call the shots |
| **Hero Headline (`Tools`)** | **Өөрийн студи, өөрийн хэмнэл** | Your studio, your pace |
| **Center Toggle** | **Туслах** / **Хэрэгсэл** | Agents / Tools |
| **Slim Rail (`68px`)** | **Нүүр · Үүсгэх · Канвас · Сан** | Home · Create · Canvas · Assets |
| **Tools 5 Category Tabs** | **Сурталчилгаа · Анимэ · Богино бичлэг · Бараа бүтээгдэхүүн бичлэг · Тайлбарт бичлэг** | Ads · Anime · Short Videos · Product Videos · Explainer Videos |
| **Frame Drop Slots** | **Эхний зураг** ⇄ **Сүүлийн зураг** / **Лавлах файл** | First frame ⇄ Last frame / Reference |
| **Mode Dropdown** | **Найруулагч горим** / **Чат горим** | Director Mode / Chat Mode |
| **Run Mode (Approval Gate)** | **Эхлээд асуух** (*"Үүсгэхээс өмнө төлөвлөгөө, гол зургийг харуулна"*) | Ask first |
| **Primary CTA** | **Үүсгэх** / **Найруулж эхлэх** | Generate / Start directing |
| **Voice Studio Presets** | **Подкастын эхлэл · Бүтээгдэхүүний танилцуулга · Рекламын богино үг · Брэндийн түүх** | Podcast Intro · Product Explainer · Ad Teaser · Brand Story |

---

## 4. Navigation & Workspace Architecture

```mermaid
flowchart LR
    Rail["68px ↔ 232px Rail: Нүүр · AGENTS (Чат · Найруулагч) · TOOLS (Видео · Зураг · Дүр · Орчин · Дуу хоолой) · ASSETS (Төслүүд · Дүр ба орчин · Брэнд · Медиа)"] --- Main

    subgraph Main["Topbar: Workspace / Breadcrumb · Help (?) · Language (MN/EN) · Key Status"]
        direction TB
        Home["Нүүр (Home Hub): Agents / Tools Toggle · Hero Composer · Preset Pills · Direct Your Video Card Rail"]
        Split["Split Workspaces: Chat Mode | Video Studio | Image Studio | Duut Lab Voice Studio (Left Controls + Right Live Gallery)"]
        Canvas["Director / Guided Canvas (@Elements → Shots → 3-Stage Approval Gate → Final Master)"]
        Assets["Assets Hub: Director Projects · Character & World · Brand Kit · Media Archive"]
    end
```

### Mandatory 3-Stage Approval Gate Preservation
- In **Home Hub** (`Agents → Director Mode`) and **Director Mode**, the Run Mode defaults to **`Эхлээд асуух` / `Алхам бүрээр шалгах`** (*Ask first / Guide me*).
- Submitting a Director prompt generates a timed shot plan via `/api/director` and opens **Guided Canvas** — **never** auto-firing paid OpenRouter video generation before the user inspects and explicitly approves core keyframe images!

---

## 5. Whole-App Surface Coverage (Every Single Screen Restyled & Unified)

No screen will remain on legacy styling; all 9 surfaces share the exact same `theme-kling.css` tokens (`#090a0d` obsidian, frosted glass `#16181e`, `#84f03c` Electric Lime CTA, `12px` text floor, Cyrillic typography, compositor-only motion):

1. **Global Slim ↔ Expanded Rail (`sidebar.tsx`)** — `68px` Kling icon rail expanding cleanly to OpenArt's `232px` grouped sidebar (`Нүүр`, `ТУСЛАХ`, `ХЭРЭГСЭЛ`, `САН`, `Тохиргоо`).
2. **Global Topbar (`workspace-topbar.tsx`)** — Context breadcrumb, Language (`MN / EN`), Upload (`↑ Файл` + browser safety scan), Help (`?` tour), and Canvas zoom/arrange/`Туслах` controls.
3. **Home Hub (`home-hub.tsx`)** — Atmospheric cinema aurora hero + `Туслах / Хэрэгсэл` toggle (`Сурталчилгаа · Анимэ · Богино бичлэг · Бараа бүтээгдэхүүн бичлэг · Тайлбарт бичлэг`), frosted hero composer, rich Model Popover, mode-aware preset pills, and horizontal quick-start rail.
4. **Chat Mode (`ChatSplitView`)** — OpenArt split layout (left conversational assistant + right live gallery).
5. **Director Mode & Guided Canvas (`canvas-view.tsx` + `copilot-drawer.tsx`)** — Full Kling obsidian + Electric Lime overhaul of `@Elements`, Shot cards (3-stage approval gate, `@handle` shot targeting, Wave 3 freeform dragging, Duut Lab TTS), Final Master card, and right Assistant drawer.
6. **Video & Image Studios (`VideoStudioView`, `ImageStudioView`)** — OpenArt split creation layout (left form with `+ Эхний зураг ⇄ + Сүүлийн зураг`, rich Model Popover, camera/lighting/output pills + right live gallery).
7. **Duut Lab Voice Studio (`VoiceStudioView`)** — Dedicated Mongolian voice-over studio (`POST /api/tts`, 15 actors, 10 acting states, live Mongolian style guard & syllable counter, 4 preset pills + right audio takes list).
8. **Assets Hub, Gallery & Viewer (`AssetsHubView`, `gallery.tsx`, `viewer.tsx`)** — Unified `Төслүүд`, `Дүр ба орчин`, `Брэнд сан`, `Медиа сан` (`Ангилаагүй · Хавтас · Дуртай · Хогийн сав`) and fullscreen media viewer in matching dark glass chrome.
9. **Settings, API Key Modal & Spotlight Tour (`studio-views.tsx`, `key-modal.tsx`, `studio-tour.tsx`)** — All dialogs, form inputs, and tour spotlights unified to Kling's obsidian surfaces, Electric Lime highlights, and `:focus-visible` rings.

---

## 6. Planned File Changes (Modular, Zero Bloat)

| File | Action | Scope |
| :--- | :---: | :--- |
| `src/openhiggsfield/theme-kling.css` | **New** | Complete Kling AI visual overhaul (obsidian surfaces, hero cinema aurora, frosted composer, Electric Lime `#84f03c` CTA, `68px ↔ 232px` rail, rich model popover, horizontal card rail, split workspaces, reduced-motion & `:focus-visible`). |
| `src/openhiggsfield/model-popover.tsx` | **New** | Kling-style rich Model Picker popover with rounded icon badges, plain Mongolian/English descriptions, and estimated cost per model. |
| `src/openhiggsfield/home-hub.tsx` | **New** | Full OpenArt Home Hub (`Agents` vs `Tools` toggle with the 5 Mongolian category tabs **`Сурталчилгаа` · `Анимэ` · `Богино бичлэг` · `Бараа бүтээгдэхүүн бичлэг` · `Тайлбарт бичлэг`**, Hero Composer with First/Last frame or Reference upload, Mode/Run-Mode/Model/Settings pills, mode-aware preset pills + `More ▾`, and horizontal `Direct Your Video` template card rail). |
| `src/openhiggsfield/tool-studios.tsx` | **New** | Split-pane creation workspaces matching OpenArt UX: `VideoStudioView`, `ImageStudioView`, `VoiceStudioView` (Duut Lab `/api/tts` with 4 script presets), `ChatSplitView`, and `AssetsHubView` (`Character & World`, `Brand kit`, `Media`). |
| `src/openhiggsfield/sidebar.tsx` | **Edit** | Upgrade to `68px` Kling icon rail ↔ `232px` OpenArt grouped sidebar (`Home`, `AGENTS`, `TOOLS` 2-col grid, `ASSETS`, `Settings`, OpenRouter key status). |
| `src/openhiggsfield/workspace-topbar.tsx` | **Edit** | Clean breadcrumb topbar (`Нүүр`, `Үүсгэх · Видео`, `Канвас`, `Сан · Медиа`), Language (`MN/EN`), Help (`?` tour), Upload, and `Туслах` toggle on Canvas. |
| `src/openhiggsfield/urlaach-app.tsx` | **Edit** | Route cleanly across `home`, `chat`, `director`/`canvas`, `video`, `image`, `audio`, `characters`, `brand-kit`, `assets`, and `settings` while preserving `studio-state.v2`, `Viewer`, `KeyModal`, and `StudioTour`. |
| `src/generation/stores/workspace.ts` | **Edit** | Expand `StudioSection` with `"home" | "video" | "image" | "audio" | "characters" | "brand"` (default `"home"`), add `homeTab: "agents" | "tools"`, `agentMode: "director" | "chat"`, `runMode: "ask" | "direct"`. |
| `src/app/page.tsx` & `src/site.ts` & `src/app/base.css` | **Edit** | Swap `theme-monograph.css` import to `theme-kling.css` and set ground `#090a0d`. |
| `src/i18n/mn.ts` & `src/i18n/en.ts` | **Edit** | Add complete natural Mongolian & English copy for Home Hub, Agents/Tools, Run Modes, Presets, Voice Studio, and Assets Hub. |

---

## 7. Phased Implementation Waves & Verification Gates

1. **Wave 1 — Core Kling Overhaul Theme + Sidebar Rail + Home Hub (`Agents / Tools`) + Rich Model Popover**
   - Build `theme-kling.css`, `model-popover.tsx`, `home-hub.tsx`, upgraded `sidebar.tsx`, and `workspace.ts` / i18n updates.
   - **Gate:** `npx tsc --noEmit` + `pnpm build` pass cleanly.
2. **Wave 2 — Full OpenArt Split Workspaces (`Chat`, `Video`, `Image`, `Duut Lab Voice`, `Assets Hub`) + Director-to-Canvas Handoff**
   - Build `tool-studios.tsx`, wire every sidebar/Home entry in `urlaach-app.tsx` and `workspace-topbar.tsx`, restyle `canvas-view.tsx` seamlessly into the Kling obsidian + Electric Lime system.
   - **Gate:** `npx tsc --noEmit` + `pnpm build` + live local HTTP verification (`/`, `/api/tts`, `/api/upload`, `/api/scan-hash`, `/api/assemble`).
3. **Wave 3 — PR & Independent Review**
   - Create feature branch `feat/openart-ux-kling-ui-overhaul`, verify zero regressions, and open PR for review.

---

## 8. Ready to Execute?
If this v2.0 overhaul plan matches your vision, Sir, just say the word and I will immediately create branch `feat/openart-ux-kling-ui-overhaul` and begin **Wave 1** (no mockup, direct implementation).
