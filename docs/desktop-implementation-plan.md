# Urlaach Studio — Cross-Platform Full-Stack Desktop App Plan
**Target Platforms:** macOS (`arm64` + `x64`), Windows (`x64`), Linux (`x64` AppImage + `.deb`)
**Architecture:** Electron + Next.js 16 Standalone (Unified Frontend + Backend Bundle)

---

## 1. Executive Summary

Urlaach Studio is currently a unified Next.js 16 full-stack application (`package.json`) that runs locally on `127.0.0.1:3000` via [`scripts/run-server.mjs`](../scripts/run-server.mjs). By enabling Next.js `output: "standalone"` and wrapping it inside an **Electron** desktop shell, we can ship the entire frontend and backend together in a single native installer for **macOS, Windows, and Linux**—requiring zero Node.js, Python, or FFmpeg installation on the end user's machine while keeping 100% of the existing TypeScript backend and guaranteeing identical Chromium canvas/video rendering across all three operating systems.

---

## 2. Codebase Audit Findings (Verified Gaps to Resolve)

A direct inspection of the repository identified six concrete items that currently assume a Windows developer environment or web-only runtime:

| # | Location | Current Behaviour | Desktop Requirement |
| :--- | :--- | :--- | :--- |
| 1 | [`next.config.ts`](../next.config.ts) | Empty config `{}` (requires full `node_modules` at runtime) | Enable `output: "standalone"` so Next.js traces a minimal self-contained `server.js` + static assets bundle |
| 2 | [`src/generation/media-hygiene.ts`](../src/generation/media-hygiene.ts) & [`scripts/strip_metadata.py`](../scripts/strip_metadata.py) | Spawns system `python` + Pillow (images) and system `ffmpeg` (videos) | Replace with native Node (`sharp` for PNG/JPEG/WebP metadata stripping) + bundled `ffmpeg` |
| 3 | [`src/app/api/assemble/route.ts`](../src/app/api/assemble/route.ts) & [`scripts/assemble_master.py`](../scripts/assemble_master.py) | Spawns system `python` + Pillow, hardcodes `C:\Windows\Fonts`, and calls system `ffmpeg` | Port assembly + subtitle PNG generation to TypeScript (`sharp` SVG overlay with a bundled Cyrillic-capable font + bundled `ffmpeg`) |
| 4 | [`src/audio/tts-engine.ts`](../src/audio/tts-engine.ts) | Calls `ffmpeg` and `ffprobe` directly from system `PATH` | Resolve both `ffmpeg` and `ffprobe` via a centralized runtime binary resolver (bundled binaries in desktop, `PATH` fallback in dev) |
| 5 | [`src/generation/credentials.ts`](../src/generation/credentials.ts) & [`src/generation/device.ts`](../src/generation/device.ts) | Sets `secure: process.env.NODE_ENV === "production"` on cookies | Gate `secure` when running over local desktop loopback (`URLAACH_DESKTOP=1`) so auth/device cookies never silently drop on `http://127.0.0.1` |
| 6 | [`src/generation/storage.ts`](../src/generation/storage.ts) | Defaults to `.urlaach-storage` inside `process.cwd()` (read-only once installed) | Pass OS writable `URLAACH_STORAGE_DIR` (`app.getPath("userData")/storage`) from Electron main process |

---

## 3. Target Desktop Architecture

```mermaid
flowchart TD
    User["User launches Urlaach Studio (.app / .exe / .AppImage)"] --> Main["Electron Main Process (electron/main.ts)"]
    Main --> Keychain["OS Keychain via safeStorage (DPAPI / Keychain / libsecret)"]
    Main --> UserData["OS Writable User Data (URLAACH_STORAGE_DIR)"]
    Main --> Spawn["Spawn Next.js Standalone Server on 127.0.0.1:0 (Electron bundled Node)"]
    Spawn --> Server["Next.js Server (Frontend + API Routes)"]
    Server --> UserData
    Server --> MediaBin["Bundled FFmpeg / FFprobe + Sharp + Bundled Font"]
    Server --> External["OpenRouter / ElevenLabs APIs"]
    Main --> Win["BrowserWindow (Chromium) loads http://127.0.0.1:<port>"]
    Win <--> Preload["Context-Isolated Preload Bridge (Native Dialogs, Reveal in Folder, App Info)"]
    Preload <--> Main
```

### Security & Lifecycle Invariants
1. **Loopback Isolation + Per-Launch Token:** The internal Next.js server binds strictly to `127.0.0.1` on an OS-assigned ephemeral port (`0`). Electron generates a cryptographically random `URLAACH_DESKTOP_TOKEN` per launch, injects it into the server environment and Electron's `BrowserWindow` session headers/cookie, and [`src/proxy.ts`](../src/proxy.ts) rejects any `/api/*` request missing the token when `URLAACH_DESKTOP=1`.
2. **Encrypted Credentials:** API keys (OpenRouter, ElevenLabs) stored on desktop are encrypted using Electron's `safeStorage` API (backed by Windows DPAPI, macOS Keychain, and Linux Secret Service) rather than plaintext `.env` files.
3. **Zero Orphaned Processes:** Electron tracks the Next.js child process (and any spawned FFmpeg jobs) and sends graceful shutdown signals (`SIGTERM` with bounded fallback kill timeout) on `before-quit` / `window-all-closed`.
4. **Web & Desktop Coexistence:** All desktop-only integrations are gated behind `URLAACH_DESKTOP=1` or optional `window.urlaachDesktop` checks so `pnpm dev`, `pnpm build`, and future cloud/SaaS deployments continue to work untouched.

---

## 4. Phased Implementation Plan

### Phase 1 — Self-Contained, Cross-Platform Backend (No Electron Yet)
**Goal:** Eliminate all Python, system `PATH`, and Windows-only assumptions while keeping `pnpm dev` and `pnpm start:bundle` working identically.

1. **Centralized Runtime Path Resolver (`src/lib/runtime-paths.ts`):**
   - Resolve `ffmpeg` and `ffprobe` paths in priority order: `URLAACH_FFMPEG_PATH` / `URLAACH_FFPROBE_PATH` env vars -> bundled `resources/bin/` -> `ffmpeg-static` / `ffprobe-static` -> system `PATH`.
   - Resolve bundled Cyrillic-capable font (`assets/fonts/NotoSans-Bold.ttf`, SIL OFL license) across Windows, macOS, and Linux.
2. **Replace Python Media Hygiene with Native Node (`src/generation/media-hygiene.ts`):**
   - Use `sharp` to strip EXIF, XMP, IPTC, C2PA, and PNG text chunks cleanly from PNG, JPEG, and WebP buffers in-memory (no temp files or Python subprocess).
   - Use the resolved `ffmpeg` binary directly for lossless video metadata stripping (`-map_metadata -1 -map_chapters -1 -c copy -fflags +bitexact -movflags +faststart`), preserving the mandatory AI metadata hygiene verification.
   - Retire `scripts/strip_metadata.py` once verified.
3. **Port Master Reel Assembler to TypeScript (`src/generation/assemble-master.ts`):**
   - Replace `scripts/assemble_master.py` with a TypeScript module called directly by [`src/app/api/assemble/route.ts`](../src/app/api/assemble/route.ts).
   - Render Mongolian/English subtitle overlays as transparent PNGs using `sharp` (SVG text layout with the bundled Noto Sans Bold font) and invoke bundled `ffmpeg` for shot concatenation, per-shot voice acting, BGM ducking, LUFS loudness normalization, subtitle compositing, and metadata stripping.
4. **Update Audio Engine (`src/audio/tts-engine.ts`):**
   - Route `ffmpeg` and `ffprobe` calls through `runtime-paths.ts` instead of bare command names.
5. **Cookie & Standalone Readiness:**
   - Update [`src/generation/credentials.ts`](../src/generation/credentials.ts) and [`src/generation/device.ts`](../src/generation/device.ts) so `secure` is disabled on local loopback desktop mode (`URLAACH_DESKTOP === "1"`).
   - Update [`next.config.ts`](../next.config.ts) with `output: "standalone"` and `serverExternalPackages: ["sharp"]`.

**Phase 1 Verification:**
- Run `pnpm build` and verify `.next/standalone/server.js` boots cleanly and serves UI + `/api/*`.
- Run image & video metadata stripping tests and verify via `ffprobe` + binary scan that zero `AIGC`, `C2PA`, `ContentProducer`, or EXIF/tEXt tags remain.
- Run a multi-shot reel assembly with Mongolian Cyrillic subtitles on a machine without Python in `PATH`.

---

### Phase 2 — Electron Desktop Shell & Native UX Integration
**Goal:** Wrap the Next.js Standalone build in a secure, responsive Electron shell with native desktop capabilities.

1. **Desktop Directory Structure:**
   ```text
   electron/
   ├── main.ts            # App lifecycle, free-port server launcher, BrowserWindow, tray/menu
   ├── preload.ts         # contextBridge exposing safe, typed IPC helpers
   ├── server-manager.ts  # Spawns Next.js standalone via Electron's Node (ELECTRON_RUN_AS_NODE=1), health polling, graceful shutdown
   ├── secure-store.ts    # OS keychain wrapper via Electron safeStorage
   ├── native-dialogs.ts  # Save/Open file dialogs, "Reveal in Finder / Explorer"
   └── tsconfig.json      # Separate TypeScript compilation for main/preload
   ```
2. **Server Boot Sequence (`server-manager.ts`):**
   - Acquire an ephemeral port on `127.0.0.1` via Node `net.createServer().listen(0, "127.0.0.1")`.
   - Generate a 32-byte hex `URLAACH_DESKTOP_TOKEN`.
   - Spawn `process.execPath` with `ELECTRON_RUN_AS_NODE=1` pointing to `resources/server/server.js`, passing:
     - `HOSTNAME=127.0.0.1`, `PORT=<port>`, `NODE_ENV=production`, `URLAACH_DESKTOP=1`
     - `URLAACH_DESKTOP_TOKEN=<token>`
     - `URLAACH_STORAGE_DIR=<userData>/storage`
     - `URLAACH_FFMPEG_PATH`, `URLAACH_FFPROBE_PATH`, `URLAACH_FONT_PATH`
   - Poll `http://127.0.0.1:<port>/api/health` (new lightweight readiness endpoint) with a bounded timeout and display a clean splash/error state if startup fails.
3. **BrowserWindow & Security Hardening (`main.ts` + `preload.ts`):**
   - `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
   - Restrict navigation to `http://127.0.0.1:<port>` and open external links (`https://...`) in the user's default OS browser via `shell.openExternal`.
   - Attach `URLAACH_DESKTOP_TOKEN` automatically to requests targeting `http://127.0.0.1:<port>/api/*` via `session.defaultSession.webRequest.onBeforeSendHeaders`.
   - Persist window size/position across launches and enforce single-instance lock (`app.requestSingleInstanceLock()`).
4. **Native UX Enhancements (Progressive Enhancement in React UI):**
   - Native "Save As..." dialog for exported reels/images.
   - "Reveal in Finder / Explorer / File Manager" button on generated assets.
   - OS-native application menu (macOS App menu + Cmd/Ctrl shortcuts, Edit/View/Window).
   - Encrypted API key storage option via `safeStorage` bridged into the server.

**Phase 2 Verification:**
- `pnpm desktop:dev` runs Next.js dev server + Electron window with HMR.
- `pnpm desktop:preview` builds Next.js standalone + Electron and launches the packaged-like local app without dev server.
- Confirm zero leftover Node/FFmpeg processes after quitting the app.

---

### Phase 3 — Cross-Platform Packaging, CI/CD & Auto-Updates
**Goal:** Produce installable, signed artifacts for macOS, Windows, and Linux automatically.

1. **Packaging Configuration (`electron-builder.yml`):**
   - Copy `.next/standalone`, `.next/static`, `public/`, bundled `ffmpeg`/`ffprobe` binaries, and `assets/fonts/` into `extraResources`.
   - Generate platform icons from existing brand assets (`icon.icns` for macOS, `icon.ico` for Windows, PNG set for Linux).
   - Target formats:
     - **Windows:** NSIS `.exe` installer (`x64`) + optional portable `.exe`
     - **macOS:** `.dmg` + `.zip` (`arm64` Apple Silicon and `x64` Intel, or universal)
     - **Linux:** `.AppImage` (`x64`) + `.deb` (`x64`)
2. **GitHub Actions Release Matrix (`.github/workflows/desktop-release.yml`):**
   - Triggered on version tags (`v*.*.*`) or manual dispatch.
   - Matrix runners: `macos-latest`, `windows-latest`, `ubuntu-latest`.
   - Each OS runner builds Next.js standalone, compiles Electron, packages its native binaries, runs smoke checks, and uploads release artifacts to GitHub Releases.
3. **Code Signing & Notarization (Production Distribution):**
   - **macOS:** Apple Developer ID Application certificate + App Store Connect API key notarization (`notarize: true` in `electron-builder`).
   - **Windows:** Azure Trusted Signing or EV Authenticode certificate in CI secrets.
   - **Linux:** Unsigned `.AppImage` and `.deb` (standard Linux distribution flow).
4. **Auto-Updater (`electron-updater`):**
   - Check for updates in the background on launch, notify the user in-app, download in the background, and install cleanly on restart.

---

## 5. Rollback & Compatibility Guarantees

- **Zero Breaking Changes to Web Mode:** `pnpm dev`, `pnpm build`, and `pnpm start` remain fully functional for browser/cloud usage.
- **Reversible Phases:** Each phase lands as its own clean PR/commit milestone and can be verified independently before moving to the next.
- **Data Portability:** All user projects and media remain plain files and JSON inside `URLAACH_STORAGE_DIR`—never locked into a proprietary database or Electron-only format.

---

## 6. Open Decisions Before Starting Phase 1

1. **Scope of Initial Build:** Would you like to implement **Phase 1 + Phase 2** locally on Windows first (so you can launch and test the real desktop app on your machine right away), followed by **Phase 3** (GitHub Actions matrix for macOS + Linux builds)?
2. **Code Signing:** Do you already have an Apple Developer ID / Windows signing certificate, or should Phase 3 start with **unsigned builds** (easy to enable signing later by adding CI secrets)?
3. **Auto-Updates:** Would you like auto-updates wired to **GitHub Releases** or a custom bucket (e.g., Cloudflare R2)?
