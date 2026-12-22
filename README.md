<div align="center">
  <img src="public/icon-512.png" alt="Urlaach Studio" width="88" height="88" />
  <h1>Urlaach Studio · Урлаач Студи</h1>
  <p><strong>Санаагаа бүтээл болгох амархан боллоо</strong></p>
  <p><em>Your local-first AI film, commercial, poster, and animation studio — powered by OpenRouter.</em></p>

  <p>
    <a href="https://github.com/Oyut11/Urlaach-studio/releases/latest">
      <img src="https://img.shields.io/badge/Download_Latest_Release-e11d48?style=for-the-badge&logo=github&logoColor=white" alt="Download Latest Release" />
    </a>
    <a href="https://github.com/Oyut11/Urlaach-studio/releases/latest">
      <img src="https://img.shields.io/github/v/release/Oyut11/Urlaach-studio?style=for-the-badge&color=1f2937&label=Version" alt="Latest Version" />
    </a>
  </p>

  <p>
    <a href="https://github.com/Oyut11/Urlaach-studio/releases/latest">Windows (.exe)</a> ·
    <a href="https://github.com/Oyut11/Urlaach-studio/releases/latest">macOS (.dmg Apple Silicon &amp; Intel)</a> ·
    <a href="https://github.com/Oyut11/Urlaach-studio/releases/latest">Linux (.AppImage &amp; .deb)</a>
  </p>

  <br />
  <img src="public/readme-hero.png" alt="Urlaach Studio Desktop Interface" width="100%" />
</div>

---

## What You Can Create

Urlaach Studio brings scriptwriting, character consistency, poster art direction, AI video generation, Mongolian & English voiceover, and final video assembly into **one private desktop app** — with **no mandatory monthly subscription**.

| Feature | What It Does |
| :--- | :--- |
| **Chat Mode** *(Чат горим)* | Brainstorm ideas, co-write scripts, design original posters with 5-layer art direction, and hand off your full conversation straight to Director Mode. |
| **Director Mode** *(Найруулагч горим)* | Collaborative **Conversation → Plan → Execution → Deliver** workflow. Lock your visual style and duration, approve keyframes first, then render scenes. |
| **3-Panel Studio Canvas** | Keep `@Characters` & `@Locations` on the left, review scene cards with click-to-comment revisions in the center, and work alongside your Director Assistant on the right. |
| **MNT (`₮`) & USD (`$`) Budget Control** | Calculates an estimated full-project budget in **Mongolian tugrugs (`₮`)** or **US dollars (`$`)** *before* you generate, plus an editable daily spend cap in Settings. |
| **Direct Creative Tools** | Dedicated **Video**, **Image**, **Character**, and **Voice** studios with first/last frame control, model pickers, and Mongolian/English narration. |
| **100% Local-First Privacy** | Your projects, characters, images, and finished videos stay on **your own computer** — never locked in a third-party cloud. All exported media is automatically stripped of AI metadata. |

---

## Get Started in 4 Simple Steps

1. **Download Urlaach Studio** from the [**Latest Release**](https://github.com/Oyut11/Urlaach-studio/releases/latest) page (`Windows`, `macOS`, or `Linux`).
2. **Install & Open** — auto-updates keep your desktop app current automatically.
3. **Connect OpenRouter** — open **Settings** inside Urlaach Studio to follow the built-in **4-step illustrated guide (MN / EN)** to create an [OpenRouter](https://openrouter.ai) account, top up only what you need (e.g., `$5–$10`), and paste your API key.
4. **Start Creating** — pick a ready-made template or type your idea in Mongolian or English.

> **Why OpenRouter?**
> OpenRouter connects you to the world's best image, video, voice, and text models through a single account and pay-as-you-go balance — no juggling dozens of separate subscriptions.

---

## Desktop Downloads

Every release is built and smoke-tested automatically for all three operating systems:

- **Windows (x64):** `urlaach-<version>-x64.exe` — standard installer with desktop & Start Menu shortcuts.
- **macOS (Apple Silicon & Intel):** `urlaach-<version>-arm64.dmg` / `urlaach-<version>-x64.dmg`.
- **Linux (x64):** `urlaach-<version>-x86_64.AppImage` and `urlaach-<version>-amd64.deb`.

👉 [**Browse all releases & release notes →**](https://github.com/Oyut11/Urlaach-studio/releases)

---

<details>
<summary><strong>For Developers — Running from Source</strong></summary>

### Prerequisites
- Node.js 22+ & `pnpm` 11+
- Optional `.env.local`:
  ```env
  OPENROUTER_API_BASE_URL=https://openrouter.ai/api/v1
  OPENROUTER_API_KEY=
  URLAACH_STORAGE_DIR=.urlaach-storage
  ```

### Commands
```bash
pnpm install
pnpm dev            # Local web studio at http://localhost:3000
pnpm build          # Production Next.js standalone build
pnpm run desktop:dev # Launch Electron desktop shell locally
node --test tests/*.test.mjs
```

</details>
