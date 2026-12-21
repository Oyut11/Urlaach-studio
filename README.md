# Urlaach Studio

**Turn an idea into a finished image, ad, explainer, or short film — all in one creative studio on your own computer.**

Urlaach Studio brings the world's leading AI image, video, writing, and voiceover tools into a single workspace built for creators, marketers, filmmakers, and storytellers. It is **Mongolian-first** with full **English** support, and keeps all of your projects, uploads, and finished media stored privately on your computer.

---

## What You Can Create

- **Commercials & Brand Films** — Product launches, brand stories, hero visuals, and ad campaigns.
- **Short Films & Microdramas** — Multi-scene stories broken into chapters with consistent characters and settings.
- **Explainer Videos** — Clear visual storytelling paired with voiceover and styled subtitles.
- **Animated Shorts** — From stylized 2D and 3D concepts to full scene-by-scene sequences.
- **Social Content & UGC** — Vertical reels, quick product clips, and attention-grabbing visual hooks.
- **Voiceovers & Narration** — Expressive Mongolian and English speech with voice casting and acting styles.

---

## Key Features

### 🎬 Director Studio for Multi-Chapter Videos
Plan longer videos without losing track of the story. Break a project into chapters, lock in your **world and character look** so scenes stay consistent, leave comments directly on specific scenes, and watch each creative step unfold in an easy-to-follow log.

### 🎨 60 Ready-Made Visual Styles
Not sure how to describe the look you want? Browse **60 visual style presets** with preview artwork organized into five categories (12 styles each):
- **Film**
- **Commercial**
- **Animation**
- **Explainer**
- **Social**

### 🧭 Guided Canvas
Prefer working visually? Arrange your ideas, connect shots together, drag and zoom around the canvas, and start quickly from built-in starter templates.

### 🏠 Home Hub & Quick Starts
Jump straight into a project with ready-made templates and quick-start cards designed to get you from a blank screen to your first shot in minutes.

### ✨ Top AI Models Under One Roof
No more juggling ten separate subscriptions. Connect once with an **OpenRouter** key and choose the best model for each shot:
- **15 Video Models** — Including Google **Veo 3.1**, ByteDance **Seedance 2.5 / 2.0**, Alibaba **Wan 3.0** & **HappyHorse 1.1**, MiniMax **Hailuo 2.3 / 3 Max**, **FLUX 3.1 Video**, **Grok Video 1.5**, and **Runway Gen-4.5**.
- **9 Image Models** — Including **Seedream 5.5 / 5.0**, **Nano Banana 3**, **FLUX 3.1 / 3**, **MiniMax H3 Image**, **GPT Image 2.6**, **Recraft 4.1**, and **Qwen Image 2.1 Pro**.
- **8 Smart Director Assistants** — High-memory AI assistants (including GPT, Gemini, MiMo, DeepSeek, and Muse Spark) that help write scripts, plan scenes, and revise ideas.

### 🎙️ Natural Voiceovers (Mongolian & English)
Bring scripts to life with **8 voice models** from **Gemini**, **OpenAI Audio**, and **ElevenLabs** (optional). Cast different voice actors, pick acting moods, and take advantage of built-in **Mongolian pronunciation support** (plus optional local **Duut Lab** phonetic rules).

### 🎞️ Built-In Final Video Assembly
Combine your generated clips, voiceover narration, and clean on-screen subtitles into a single finished video right inside the studio.

### 🧹 Clean, Share-Ready Files
Every image and video saved by Urlaach Studio automatically strips hidden generator metadata and tags before saving to your computer, so your final files stay clean and ready to share.

### 💰 Built-In Daily Budget Protection
See your **estimated daily spend** at a glance and rely on an automatic daily safety limit (**$20/day** by default, customizable or turned off anytime) to prevent surprise bills.

### 🔒 Private & Stored on Your Computer
Your uploaded references, generated images, videos, and job history live directly on your computer in a local folder (`.urlaach-storage/`). No separate cloud storage account is required.

---

## How It Works

1. **Start with an idea or template** — Pick a Quick Start, choose a visual style, or describe your story in Mongolian or English.
2. **Design & generate** — Plan chapters in Director Studio or lay out shots on the Guided Canvas, then generate images, video clips, and voiceovers.
3. **Assemble & save** — Stitch your clips, audio, and subtitles together and save clean, ready-to-use files straight to your computer.

---

## Languages

Urlaach Studio opens in **Mongolian** by default and lets you switch to **English** anytime inside the app.

---

## Getting Started

1. **Open the studio folder** in your terminal and install dependencies:
   ```powershell
   pnpm install
   ```
2. **Start Urlaach Studio:**
   ```powershell
   pnpm dev
   ```
3. **Open in your browser:** Go to `http://localhost:3000`.
4. **Connect your OpenRouter key:** Click the **OpenRouter API key** modal inside the app and paste your key (or place it in a `.env.local` file as `OPENROUTER_API_KEY`).

> **Note:** ElevenLabs voice models and VirusTotal file checking are optional extras. You only need an OpenRouter key to create images, videos, scripts, and Gemini/OpenAI voiceovers.

---

<details>
<summary><strong>For the person setting up your computer (requirements & commands)</strong></summary>

- **Requires:** Node.js `22+`, `pnpm`, **Python 3** with `Pillow` (`pip install pillow`), and **FFmpeg / FFprobe** on `PATH` (for metadata stripping and final video assembly).
- **Daily spend cap:** Controlled by `URLAACH_DAILY_SPEND_CAP_USD` in `.env.local` (defaults to `20`; set `0` to disable the cap while still logging estimates).
- **Optional keys in `.env.local`:** `OPENROUTER_API_KEY`, `ELEVENLABS_API_KEY`, `DUUT_LAB_DIR`, `VIRUSTOTAL_API_KEY`, `URLAACH_STORAGE_DIR` (defaults to `.urlaach-storage`).
- **Production launch:** Run `pnpm bundle` then `pnpm start:bundle` (serves locally at `http://127.0.0.1:3000`).
- **Checks:** `node --test tests/*.test.mjs`.

</details>
