# Urlaach Studio — Unified Guided Canvas Plan

> **Status:** v1.2 — Waves 1, 2 & 3 Implemented & Live-Verified (Option C · Mineral Slate-Blue `#82a3cf`; VirusTotal `/api/scan-hash`, freeform node dragging, Duut Lab `/api/tts`, and FFmpeg `/api/assemble` verified live)
> **Companion Docs:** [URLAACH_STUDIO_PRO_UI_PLAN.md](URLAACH_STUDIO_PRO_UI_PLAN.md) · [URLAACH_STUDIO_PRICING_PLAN.md](URLAACH_STUDIO_PRICING_PLAN.md) · [URLAACH_STUDIO_SAAS_ARCHITECTURE.md](URLAACH_STUDIO_SAAS_ARCHITECTURE.md)
> **Goal:** Replace confusing 7-tab hopping (`Brief → Elements → Director → Storyboard → Assets → Viewer → Assemble`) with **one intuitive Guided Visual Canvas** designed for anime, brand ads, short films, microdramas, and social reels — while preserving every existing backend endpoint, Duut Lab TTS integration, `studio-state.v2` disk persistence, and the mandatory **3-stage approval gate**.

---

## 1. Core UX Principle: *Guided Canvas*, Not a Blank Void

A completely empty Figma-style canvas can intimidate first-time creators (*"Where do I click first?"*). Urlaach Studio will use a **Structured Left-to-Right Guided Canvas**:

- Every project opens immediately with a clear visual pipeline from **left to right**:
  1. **`@Elements` Column** (Characters · Locations · Brand/Props)
  2. **Shot Lane (`Үзэгдэл 1 → Үзэгдэл 2 → ...`)** with inline 3-stage gates
  3. **Final Master Card (`Эцсийн видео`)** at the right end of the lane
- **Zero blank-canvas confusion:** Even a brand-new project shows one friendly `+ Эхний үзэгдэл нэмэх` card, a quick `AI Найруулагчаар төлөвлөх` button, and connected visual arrows.
- **Full freedom when needed:** Smooth **pan** (easy trackpad/mouse scroll, plus optional Space/middle-drag), **zoom** (`50%–150%` + large `Бүгдийг харах` Fit button), and one-click **Auto-Arrange** (`Цэгцлэх`).

### Calm, Self-Paced UX for Non-Technical Creators (Core Standard)
Urlaach Studio should feel peaceful, welcoming, and effortless — even for someone using a video studio for the very first time:
1. **One Clear Next Step at a Time (Progressive Disclosure):** Every Shot card gently highlights only the next logical step (`1. Санаа бичих → 2. Гол зураг үүсгэх → 3. Гол зураг батлах → 4. Видео үүсгэх → 5. Хоолой нэмэх`). Later locked controls stay muted with a kind, plain-language hint instead of overwhelming users with dozens of competing buttons.
2. **Everyday Language First, Technical Controls Tucked Away:** Primary labels avoid jargon (`Keyframe`, `Prompt`, `LUFS`, `Render`, `Manifest`). Technical knobs (model picker, resolution, aspect ratio, loudness, syllable math, style guard details, DaVinci export) live neatly inside an optional **`Нарийвчилсан`** (Advanced) toggle with reliable defaults already chosen.
3. **Zero-Pressure Pacing & Safe Mistakes:**
   - Quiet **auto-save** pill (`✓ Хадгаллаа`) — no intimidating Save dialogs.
   - **Soft Undo & Trash safety net:** Deleting a shot or item shows a friendly **`Буцаах`** (Undo) bar or moves assets to Trash (`Хогийн сав`), so users never fear "breaking" their project.
   - **Resume right where you left off:** Every project remembers its stage, open shot, and zoom/scroll spot.
   - **Gentle, skippable guidance:** A calm 3-step progress cue (`Дүрүүд → Үзэгдлүүд → Эцсийн видео`) and optional `?` tour replay — never blocking popups that rush the user.
4. **Cost Peace of Mind & Friendly Error Recovery:** Show estimated cost in plain words before any paid action (e.g., `Ойролцоогоор $0.25 зарцуулна. Үргэлжлүүлэх үү?`). Error messages explain calmly *what happened* and *what to click next* — never raw HTTP codes or technical stack traces.
5. **1-Click Starter Templates (Zero Blank-Page Fear):** New projects offer friendly starter cards (`Богино реклам`, `Анимэ үзэгдэл`, `Сошиал рийл`, `Микродрама`) with example shots a beginner can simply edit at their own pace.
6. **Mouse- & Laptop-Friendly Controls:** Simple scrolling and clear **`+` / `-` / `Бүгдийг харах`** buttons cover everything; keyboard shortcuts remain purely optional bonuses.

### Visual Identity & Design System (Locked — Option C: Cinema Monograph)
Approved to feel serene, gallery-grade, and unmistakably crafted (replacing generic amber/cyan dual-neon):
- **Primary Accent:** **Mineral Slate-Blue `#82a3cf`** (bright `#9db9de`, hover `#94b1d9`, dark button ink `#0b111a`, soft `rgba(130, 163, 207, 0.12)`, hairline `rgba(130, 163, 207, 0.40)`).
- **Verification / Status Accent:** **Mineral Sage `#78b39a`** (strictly for saved, approved, verified-clean, and ready states).
- **Calibrated Matte Charcoal Stack:** `--bg #0f0f10` · `--bg-stage #111112` · `--rail #131315` · `--s1 #161618` · `--s2 #1c1c1f` · `--s3 #242428`, warm-neutral hairlines `rgba(255, 250, 240, 0.065–0.20)`, text `#f0ede7 / #b4b0a8 / #8f8b85`.
- **Stage Background:** Static 3% organic SVG film grain + subtle ambient vignette with faint slate-blue zenith falloff (zero harsh dot-grid or neon glow).
- **Cyrillic-Native Typography (`next/font/google` in `src/app/page.tsx`):**
  - Display headings / project titles / empty state: **`Cormorant Garamond`** (`latin`, `cyrillic`, `cyrillic-ext`, `display: "swap"`).
  - UI body / controls: **`Inter`** (`latin`, `cyrillic`, `cyrillic-ext`, `display: "swap"`, `12px` strict minimum floor).
  - Timecodes / `@handles` / specs / cost: **`IBM Plex Mono`** (`latin`, `cyrillic`, `display: "swap"`, `tabular-nums`).
- **Motion & `/web-design-guidelines` Baseline:**
  - Compositor-only `transform` and `opacity` (zero `transition: all`, zero `width`/`top`/`left`/`height` animations).
  - Single expo-out curve `cubic-bezier(0.16, 1, 0.3, 1)` (`140ms` / `240ms` / `360ms`), press detent `scale(0.985)`, full `@media (prefers-reduced-motion: reduce)` support.
  - Visible `:focus-visible` slate-blue rings (`outline: 2px solid #82a3cf`), `aria-label` on icon buttons, `aria-live="polite"` status toasts, `overscroll-behavior: contain` on scrollable drawers/modals, `text-wrap: balance` on headings, and `lang="mn"` default alignment.

---

## 2. Target Layout (4 Clean Zones → 1 Main Workspace)

```mermaid
flowchart LR
    SB["Slim Left Sidebar: Projects · Folders · Trash · Settings"] --- Main

    subgraph Main["Topbar: Project Breadcrumb | Канвас / Цомог | Zoom · Auto-Arrange | Upload | ? Help | Copilot"]
        direction LR
        E["@Elements Column (Characters · Locations · Brand)"] --> S1["Shot 1 Card (Prompt → Keyframe → Approve ✓ → Video → AI Voice + Subtitle)"]
        E --> S2["Shot 2 Card (Prompt → Keyframe → Approve ✓ → Video → AI Voice + Subtitle)"]
        S1 --> S2
        S2 --> M["Final Master Card (Total Sec · LUFS · FFmpeg Assemble · Export)"]
    end

    Main -. "Collapsible Right Drawer" .-> D["Copilot Drawer: Удирдамж (Brief) · AI Найруулагч · Чат"]
    Main --- C["Floating Bottom Cinema Composer (Image | Video · Model/Res/Ratio/Dur Popovers · Amber ҮҮСГЭХ)"]
```

### Simplified Navigation (7 Tabs → 2 Surfaces + 1 Drawer)
| Control | Purpose | Replaces |
| :--- | :--- | :--- |
| **`Канвас` (Default)** | Unified visual board with `@Elements`, Shots, Connections, and Final Master | `Elements` + `Storyboard` + `Assemble` + manual shot linking |
| **`Цомог` (Toggle)** | Clean masonry/grid gallery archive to browse, filter, favorite, download, or trash all renders | `Assets` gallery tab |
| **`Copilot · Удирдамж` (Right Drawer)** | Collapsible tabs right beside the Canvas: **Удирдамж** (Brief), **AI Найруулагч**, **Чат** | 3 separate full-page tabs (`Brief`, `Director`, `Chat`) |
| **Slim Left Sidebar** | Projects, custom folders, Trash, Settings (`⚙`), OpenRouter key lamp | Cluttered 7-item navigation stack |
| **Topbar `?` Help** | Morphic-style 9-step Mongolian Spotlight Tour replay + Welcome format picker | Onboarding discovery |

*(Nothing is destructively deleted: existing views inside [studio-views.tsx](src/openhiggsfield/studio-views.tsx) are reused cleanly inside the Canvas nodes and right drawer.)*

---

## 3. Canvas Node Design

### A. `@Element` Node (Left Lane)
- Compact card showing thumbnail, `@handle` badge (cyan), kind icon (`Дүр` / `Орчин` / `Брэнд`), short description, and default Mongolian voice actor.
- **Quick actions:**
  - Click **`@`** → inserts `@handle` straight into the Composer or currently selected Shot prompt.
  - Inline **`+ Элемент нэмэх`** card at the bottom of the column.
- **Visual wires:** Faint cyan SVG curves connect an `@Element` to every Shot card whose prompt mentions `@handle` (derived automatically from existing data — zero manual wiring required!).

### B. Shot Node (`Үзэгдэл #`) — Center Pipeline Lane
Every shot card presents the **complete 3-stage pipeline in one place**, styled in Urlaach's calm **Cinema Monograph (Mineral Slate-Blue `#82a3cf` & Matte Charcoal)** theme:
1. **Header:** Shot title, duration (`4–8s`), model badge, live estimated cost (`$0.25`), and stage status badge (`1. Төлөвлөсөн` → `2. Гол зураг бэлэн` → `Батлагдсан` → `3. Видео бэлэн`).
2. **Dual Visual Preview Slot:**
   - Keyframe image slot (`↑ Keyframe` upload or click **`Зураг үүсгэх`** to target the floating Composer straight at this shot).
   - **Explicit Approval Gate Toggle:** **`Гол зураг батлах`** (styled in Mineral Sage `#78b39a` once keyframe is ready; unlocks Video button only when approved — preserving the mandatory rule).
   - Video clip preview slot (inline `<video>` player once rendered).
3. **Prompt + Subtitle + Live Mongolian Guard:**
   - Scene prompt textarea (with `@` mention support).
   - Subtitle/dialogue line with live syllable budget indicator (`✓ ~3.1s / 4s`) and style guard warnings (`-гд-`, `-лт`, `, харин`, `«»`).
4. **Integrated Voice Strip (Duut Lab TTS):**
   - Actor & Acting State dropdowns (`VOICE_CAST`, `ACTING_STATES`).
   - **`🔊 AI хоолой`** (`/api/tts` with SHA-256 cache), **`↑ Дуу`**, **`🎙 Бичих`**, and compact `<audio>` preview.
5. **Reordering & Cleanup:** `← / →` quick reorder buttons and delete (`×`).

### C. Final Master Node (`Эцсийн видео`) — Right End of Pipeline
- Connects automatically from the last Shot node with an amber curve.
- Shows total duration (seconds), count of shots with rendered video, count with voice audio, and target loudness (`-14 LUFS` social / `-16 LUFS` short film & microdrama).
- **Buttons:**
  - Primary Amber **`Нэгтгэн угсрах`** (`/api/assemble` → clean metadata-stripped MP4, appears inline as a playable preview + downloads straight from the node!)
  - Secondary **`DaVinci манифест`** (`timeline_manifest.json` export, kept ready while Resolve MCP is on hold).

### D. Floating Free-Asset Tray (Optional Unbound Renders)
- If a creator generates an image or video directly from the Composer **without** targeting a Shot, it still appears immediately inside **`Цомог`** and in a tiny collapsible **`Сүүлд үүсгэсэн`** strip along the bottom edge of the Canvas — with one-click assignment to any Shot card.

---

## 4. Technical Architecture (Zero Heavy Dependencies)

Keeping strict adherence to the **100-Year Engineering Rule** (§3 Architecture Before Convenience, §10 Dependency Discipline, §17 Reversibility):

- **Pure React + CSS Transform Canvas (no `reactflow` / external bloat required):**
  - Viewport transform: `transform: translate(${pan.x}px, ${pan.y}px) scale(${zoom})` inside an `overflow: hidden` host container.
  - Connectors: Lightweight **SVG Bezier overlay** computed from known column/card layout coordinates (or measured refs on `ResizeObserver`) — crisp at any zoom, zero canvas-blur, zero third-party license/upgrade lock-in.
  - Zoom controls: `50%`, `75%`, `100%`, `125%`, `Fit` (`Тохируулах`), `Auto-Arrange` (`Цэгцлэх`).
- **Reuses 100% of Existing Stores & APIs:**
  - Stores: `useProjects`, `useElements`, `useStoryboard`, `useCinema`, `useWorkspace`, `useTour`, `useLocale`.
  - APIs: `/api/studio-state` (v2 atomic persistence), `/api/tts` (Duut Lab engine), `/api/director`, `/api/chat`, `/api/assemble`, `/api/upload`, `/api/media/[...path]`.
- **Schema Evolution (Backward-Compatible):**
  - Add optional `canvasView?: { zoom: number; panX: number; panY: number }` to `useWorkspace` (and optionally per-project inside `studio-state.v2` — existing `v1`/`v2` files work cleanly without migration!).
- **Selection-Aware Floating Composer:**
  - Clicking **`Зураг үүсгэх`** or **`Видео үүсгэх`** on a Shot node sets `pendingShotLink` (already built!) and opens the glowing cyan **`Auto-linking to shot`** banner right above the Composer prompt.
  - When a render finishes, it automatically updates that Shot node right on the live Canvas!

---

## 5. Planned File Changes (Minimal & Surgical)

| File | Action | Scope |
| :--- | :---: | :--- |
| `src/openhiggsfield/canvas-view.tsx` | **New** | Pure-React pan/zoom Guided Canvas (`@Elements` lane, Shot pipeline nodes, SVG connectors, Final Master node, free-asset strip, Zoom/Fit toolbar). |
| `src/openhiggsfield/copilot-drawer.tsx` | **New** | Collapsible right-side drawer hosting existing `ProjectBriefView`, `DirectorView`, and `ChatView` tabs compactly beside the Canvas. |
| `src/openhiggsfield/sidebar.tsx` | **Edit** | Trim redundant full-page tabs while keeping Projects, Folders, Trash, Settings, and OpenRouter status lamp (plus quick fallback buttons if desired). |
| `src/openhiggsfield/workspace-topbar.tsx` | **Edit** | Add **`Канвас / Цомог`** segmented toggle and **`Copilot`** drawer toggle button. |
| `src/openhiggsfield/urlaach-app.tsx` | **Edit** | Render `CanvasView` as default primary view + `Gallery` when toggled to `Цомог` + `CopilotDrawer` alongside; wire `auto-apply` from AI Director straight onto Canvas shots. |
| `src/openhiggsfield/studio-tour.tsx` | **Edit** | Update tour spotlight targets to walk directly through the unified Canvas (`@Elements → Shot Card → Copilot Drawer → Composer → Final Master`) in fluent Mongolian. |
| `src/openhiggsfield/urlaach-studio.css` | **Edit** | Dot-grid dark cinema canvas surface, SVG wire glow styles, zoom HUD, right drawer transitions. |
| `src/i18n/mn.ts` & `src/i18n/en.ts` | **Edit** | Add natural active Mongolian (and English) labels for Canvas controls, Zoom/Fit, Auto-Arrange, and Copilot drawer tabs. |

---

## 6. Mongolian-First UI Vocabulary (Calm, Everyday Copy)

| Element | Монгол (Үндсэн) | English (Optional) |
| :--- | :--- | :--- |
| **Primary Toggle** | **Канвас** / **Цомог** | Canvas / Gallery |
| **Right Drawer** | **Туслах · Удирдамж** | Copilot · Brief |
| **Canvas Controls** | **Бүгдийг харах** · **Цэгцлэх** | Fit view · Auto-arrange |
| **Empty Shot CTA** | **+ Эхний үзэгдэл нэмэх** | + Add first shot |
| **Shot Action (Img)** | **Гол зураг үүсгэх** | Render keyframe |
| **Shot Action (Vid)** | **Видео үүсгэх** | Render video |
| **Voice Action** | **AI хоолой нэмэх** | AI voice |
| **Advanced Toggle** | **Нарийвчилсан** | Advanced options |
| **Save Indicator** | **✓ Хадгаллаа** | ✓ Saved |
| **Undo Toast** | **Буцаах** | Undo |
| **Master Node** | **Эцсийн видео** · **Нэгтгэн угсрах** | Final master · Assemble |
| **Unbound Tray** | **Тусдаа хадгалсан** | Recent unbound |

---

## 7. Phased Implementation Waves & Verification Gates

1. **Wave 1 — Core Guided Canvas + Right Copilot Drawer**
   - Build `canvas-view.tsx` (structured left-to-right columns + pan/zoom + SVG Bezier wires + `Final Master` node) and `copilot-drawer.tsx` (reusing `Brief`, `Director`, `Chat`).
   - Add `Канвас / Цомог` toggle + `Copilot` drawer trigger to `workspace-topbar.tsx`.
   - **Gate:** `npx tsc --noEmit` + `pnpm bundle` pass cleanly with zero regressions to `/api/tts`, `/api/assemble`, `/api/studio-state`.
2. **Wave 2 — Direct Composer Targeting, Tour Sync & Visual Polish**
   - Ensure clicking any Shot node's `Гол зураг үүсгэх` / `Видео үүсгэх` focuses the bottom Composer with the cyan auto-link chip, and completed renders update the live Canvas node immediately.
   - Add collapsible `Сүүлд үүсгэсэн` unbound-renders strip + update `studio-tour.tsx` spotlight steps to highlight the real Canvas zones.
   - **Gate:** Full browser click-through (or HTTP + build verification) confirming pan/zoom, `@Element` wire highlighting, shot reorder, TTS button, and `studio-state.v2` persistence.
3. **Wave 3 — Optional Freeform Node Dragging *(Only If Requested Later)***
   - Persist custom `{ x, y }` offsets per node if users ask to freely rearrange individual shot positions beyond auto-arranged rows.

---

## 8. Risks & Safeguards
- **Small-screen readability:** Auto-clamp initial zoom/fit so laptops (`1280×720`–`1440×900`) comfortably display `@Elements` + 2–3 Shot cards without cramped text.
- **Stage 2 → Stage 3 protection:** Video generation button on every Shot node remains strictly locked until **`Гол зураг батлах`** is clicked, preventing accidental OpenRouter video spend.
- **Cognitive-load safeguard:** Keep secondary/technical settings collapsed behind **`Нарийвчилсан`** by default so first-time creators see only calm, essential actions.
- **Zero data loss:** Old `studio-state.v2` projects, generated files, and gallery history remain 100% compatible without migration.

---

## 9. Universal File Upload & Browser-Side Safety Scanner

### Supported File Types (Platform-Wide)
Expand `/api/upload`, `src/generation/storage.ts`, and `GET /api/media/[...path]` safely to support:
- **Photos / Images:** `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`
- **Videos:** `.mp4`, `.mov`, `.webm`, `.mkv`
- **Audio:** `.wav`, `.mp3`, `.m4a`, `.ogg`, `.webm`
- **Documents & Script Files:** `.pdf`, `.txt`, `.md`, `.csv`, `.json`, `.srt`, `.vtt`, `.docx`
- **Hard-blocked executable/script types:** `.exe`, `.dll`, `.bat`, `.cmd`, `.ps1`, `.vbs`, `.js`, `.msi`, `.scr`, `.sh`, `.hta`, `.com`, `.jar`, `.svg` *(raw HTML/SVG blocked or sanitized to prevent stored XSS)*

### Browser-Side Pre-Upload Scanner (`src/generation/browser-scan.ts`)
Runs **100% inside the browser** before a file leaves the client (zero local desktop antivirus required):
1. **Extension & double-extension guard:** Rejects blocked extensions and disguised names (e.g., `brief.pdf.exe`).
2. **Magic-byte signature check:** Reads the leading file bytes (`File.slice(0, 64)`) to confirm actual binary type matches extension/MIME (e.g., rejects PE/MZ `4D 5A`, ELF `7F 45 4C 46`, Mach-O, or scripts masquerading as `.pdf`/`.png`/`.mp3`).
3. **PDF active-content inspection:** Scans PDF bytes in-browser for risky auto-execute/exploit markers (`/JavaScript`, `/JS`, `/OpenAction`, `/Launch`, `/EmbeddedFile`, `/AA`). Blocks or flags with an explicit reason before upload.
4. **ZIP / DOCX macro inspection:** Inspects ZIP central-directory filenames inside `.docx` in-browser to reject `vbaProject.bin` macros or embedded executables.
5. **Local SHA-256 hash (`crypto.subtle.digest`):** Computes file hash entirely in-browser. Optional server-side reputation lookup (`/api/scan-hash`) checks **only the SHA-256 hash** (never uploading private file bytes) when `VIRUSTOTAL_API_KEY` is configured.
6. **Transparent UI feedback:** Upload controls show **`Шалгаж байна...`** *(Scanning in browser)* → **`✓ Аюулгүй`** *(Clean)* or **`⚠ Хориглолоо: <шалтгаан>`** *(Blocked with reason)*.

### Defense-in-Depth Honesty & Server Guard
- **Honest limitation:** Pure JavaScript in a browser is **not** a full signature-based antivirus engine and cannot guarantee detection of zero-day exploits or deeply obfuscated malware inside arbitrary binary blobs.
- **Server-side parity (mandatory):** `/api/upload` repeats the exact extension allowlist, size limit, magic-byte validation, and PDF/macro check server-side so direct HTTP calls cannot bypass the browser scanner.
- **Safe file serving:** `GET /api/media/[...path]` serves non-media files (`.pdf`, `.txt`, `.docx`, `.csv`, `.json`) with `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment` (or sandboxed PDF preview) so uploaded files never execute scripts on the studio origin.

---

## 10. Open Questions Before Building
1. **Default Landing Surface:** Should **Канвас** open by default when launching Urlaach Studio (with **`Цомог`** one click away in the topbar)?
2. **Freeform Drag vs. Clean Auto-Layout:** Is a **structured auto-arranged lane** (with pan/zoom + `← / →` reorder) preferred for v1, keeping the layout always tidy and fast?
3. **Sidebar Tabs:** Would you prefer to hide the duplicated `Brief / Elements / Storyboard / Director / Chat` buttons from the left sidebar once they live inside the Canvas + right **Copilot** drawer, keeping the sidebar ultra-clean (Projects · Folders · Trash · Settings)?
4. **Optional Hash Reputation Check:** Would you like to enable optional SHA-256 hash checking via `VIRUSTOTAL_API_KEY` (zero file contents leave the browser), or keep the scanner 100% offline/local-in-browser only for v1?

