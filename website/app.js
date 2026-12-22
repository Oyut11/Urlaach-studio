/**
 * Urlaach Studio — Landing Page Interactive Controller
 *
 * Interface & boundary discipline:
 * - Third-party GitHub Releases API responses are treated as untrusted data
 *   and strictly validated (allowlisted HTTPS release origin + bounded timeout).
 * - Pricing rates mirror `src/generation/pricing.ts` (USD -> MNT @ 3,450₮).
 * - Mongolian (`mn`) is the default primary language with full `en` toggle.
 */

(() => {
  "use strict";

  const REPO_SLUG = "Oyut11/Urlaach-studio";
  const RELEASE_FALLBACK_URL = `https://github.com/${REPO_SLUG}/releases/latest`;
  const RELEASE_API_URL = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
  const ALLOWED_DOWNLOAD_PREFIX = `https://github.com/${REPO_SLUG}/releases/`;
  const USD_TO_MNT = 3450;

  const VIDEO_RATES = {
    "veo-3.1-lite": { "720p": 0.03, "1080p": 0.05 },
    "veo-3.1-fast": { "720p": 0.08, "1080p": 0.1 },
    "wan-3": { "720p": 0.1, "1080p": 0.2 },
    "runway-gen-4.5": { "720p": 0.1, "1080p": 0.15 },
  };
  const KEYFRAME_RATE_USD = 0.04; // Seedream 5.5

  const TEMPLATES = [
    {
      cat: "ads",
      ratio: "16:9",
      image: "assets/home-templates/ad-brand.jpg",
      mnTitle: "Брэндийн реклам найруулах",
      enTitle: "Brand Commercial Film",
      mnDesc: "Үндсэн санаанаас эхлээд үзэгдэл, дуу хоолой, эцсийн видео хүртэл.",
      enDesc: "From core concept to timed scenes, narration, and final master.",
    },
    {
      cat: "ads",
      ratio: "9:16",
      image: "assets/home-templates/ad-social.jpg",
      mnTitle: "Сошиал босоо сурталчилгаа",
      enTitle: "Vertical Social Ad",
      mnDesc: "Эхний 2 секундэд анхаарал татах Reels, Shorts, TikTok реклам.",
      enDesc: "High-retention vertical campaigns for Reels, Shorts, and TikTok.",
    },
    {
      cat: "ads",
      ratio: "3:4",
      image: "assets/home-templates/ad-poster.jpg",
      mnTitle: "Кино ба брэндийн постер",
      enTitle: "Film & Campaign Poster",
      mnDesc: "5 давхар уран сайхны найруулга, зөв монгол кирилл бичиглэл.",
      enDesc: "5-layer art direction with verbatim Cyrillic & Latin typography.",
    },
    {
      cat: "anime",
      ratio: "16:9",
      image: "assets/home-templates/anime-short.jpg",
      mnTitle: "Анимэ богино кино",
      enTitle: "Short Anime Film",
      mnDesc: "Дүрээ нэг удаа хадгалаад бүх үзэгдэлд ижил төрхтэй бүтээнэ.",
      enDesc: "Lock character sheets once for consistent multi-scene animation.",
    },
    {
      cat: "anime",
      ratio: "16:9",
      image: "assets/home-templates/anime-char.jpg",
      mnTitle: "Дүрийн хуудас ба орчин",
      enTitle: "Character Sheet & World",
      mnDesc: "Гол дүрийн хувцас, царай, өнгийн уур амьсгалыг түгжиж бэлдэнэ.",
      enDesc: "Build reusable @Character and @Location reference plates.",
    },
    {
      cat: "short",
      ratio: "16:9",
      image: "assets/home-templates/short-film.jpg",
      mnTitle: "Богино уран сайхны кино",
      enTitle: "Short Narrative Film",
      mnDesc: "Бүлэг, үзэгдлийн дарааллаар 1–10 минутын бүрэн бүтээл найруулна.",
      enDesc: "Chapter-based storytelling for 1 to 10 minute short films.",
    },
    {
      cat: "short",
      ratio: "9:16",
      image: "assets/quick-starts/06-ugc.jpg",
      mnTitle: "Бодит гар утасны бичлэг",
      enTitle: "Authentic Mobile UGC",
      mnDesc: "Гар утсаар авсан мэт амьд, байгалийн гэрэлтэй бүтээгдэхүүний бичлэг.",
      enDesc: "Natural handheld-feel product stories with realistic lighting.",
    },
    {
      cat: "product",
      ratio: "16:9",
      image: "assets/home-templates/prod-hero.jpg",
      mnTitle: "Бүтээгдэхүүний студи зураглал",
      enTitle: "Studio Product Showcase",
      mnDesc: "Бүтээгдэхүүний өнгө, хэлбэр, шошгыг тод харуулах кино зураглал.",
      enDesc: "Crisp lighting and macro motion tailored for product launches.",
    },
  ];

  const I18N = {
    mn: {
      pageTitle: "Урлаач Студи — Санаагаа бүтээл болгох амархан боллоо",
      skip: "Үндсэн хэсэг рүү очих",
      brand: "Урлаач Студи",
      navWorkflows: "Боломжууд",
      navTemplates: "Загварууд",
      navBudget: "Төсөв",
      navOpenRouter: "OpenRouter заавар",
      navDownload: "Татах",
      navCta: "Үнэгүй татах",
      heroEyebrow: "Санаагаа бүтээл болгох амархан боллоо",
      heroTitle: "Таны өөрийн компьютер дээрх AI кино ба сурталчилгааны студи",
      heroSub:
        "Ярилцаад төлөвлөж, гол зураг бүрээ баталж, өртгөө төгрөгөөр урьдчилан хараад бэлэн видеогоо нэг дор угсарна. Сар бүр тогтмол хураамжгүй. Таны бүтээл зөвхөн таны компьютерт хадгалагдана.",
      heroSecondary: "4 алхамт заавар үзэх",
      modelStripLabel: "НЭГ Л OPENROUTER ТҮЛХҮҮРЭЭР 15 ВИДЕО + 9 ЗУРГИЙН + 8 ДУУ ХООЛОЙН ЗАГВАР",
      wfKicker: "УРЛААЧ СТУДИЙН ДАВУУ ТАЛ",
      wfTitle: "Бүх бүтээлийн шат нэг дор, таны бүрэн хяналт дор",
      wfSub: "Санаанаас эхлээд эцсийн видео хүртэл алхам бүрийг ойлгомжтой, зөвшөөрөлд суурилсан урсгалаар гүйцэтгэнэ.",
      tabDirector: "Найруулагч горим",
      tabChat: "Чат ба Постер урлал",
      tabCanvas: "3 самбарт Канвас",
      tabTools: "Видео ба Дуу хоолой",
      wfDirTitle: "Ярилцах → Төлөвлөх → Гүйцэтгэх → Хүлээлгэн өгөх",
      wfDirDesc:
        "Найруулагч горим тантай хамтрагч мэт ярилцаж санааг тань тодорхой болгосны дараа л үзэгдэл, дүр, хугацаагаа төлөвлөнө.",
      wfDir1: "Таны зөвшөөрөлгүйгээр зураг, дуу хоолой, видео дур мэдэн эхлүүлэхгүй.",
      wfDir2: "Харааны хэв маяг болон нийт уртаа (5с–10 мин) түгжиж бүх үзэгдэлд жигд барина.",
      wfDir3: "Шинэ санаа эхлүүлэх бүрт өмнөх төсөл, зураглалаа найдвартай хадгалж үлдээнэ.",
      wfChatTitle: "Бүтээлч туслах ба 5 давхар уран сайхны постер",
      wfChatDesc:
        "Зохиол, уриа, сэтгэл хөдлөлөө ярилцаж боловсруулаад, эсвэл кино, сурталчилгааны постерыг зөв кирилл бичиглэлтэйгээр урлаарай.",
      wfChat1: "Монгол кирилл Ү/ү, Ө/ө болон гарчгийн үг бүрийг түгжиж шалгах 5 давхар зарчимтай.",
      wfChat2: "Ярилцсан бүх санаагаа бүрэн санах ойтойгоор Найруулагч горим руу шууд шилжүүлнэ.",
      wfChat3: "Хоосон яриа хадгалж дүүргэхгүй, зөвхөн бодит ярилцлагаа цэгцтэй хадгална.",
      wfCanvasTitle: "3 самбарт Найруулагчийн Канвас",
      wfCanvasDesc:
        "Дүр, орчин, үзэгдэл, найруулагч туслах бүгд нэг дэлгэцэд харагдана. Аль ч үзэгдэл дээр дарж сэтгэгдэл бичээд шууд засаж болно.",
      wfCanvas1: "Зүүн самбарт @Дүр ба @Орчин лавлах зургууд хадгалагдаж үзэгдэл бүрт ижил гарна.",
      wfCanvas2: "Дунд самбарт гол зураг ба видео клипээ харьцуулж баталгаажуулна.",
      wfCanvas3: "Бэлэн клип, дуу хоолой, дэвсгэр хөгжмөө нэг товшилтоор эцсийн видео болгож нэгтгэнэ.",
      wfToolsTitle: "Видео, Зураг, Дүр ба Дуу хоолой студи",
      wfToolsDesc:
        "Шууд нэг зураг эсвэл клип хийх бол тусдаа хэрэгслийн студи руу орж загвар, нягтаршил, эхлэл/төгсгөлийн зургаа нарийн тохируулна.",
      wfTools1: "15 видео загвар (Veo 3.1, Seedance 2.5, Wan 3.0, Runway Gen-4.5) ба 9 зургийн загвар.",
      wfTools2: "Gemini ба ElevenLabs-ийн 8 дуу хоолойн загвар, монгол өгүүлбэрийн хугацаа тохируулагчтай.",
      wfTools3: "Хадгалсан зураг, видео бүрээс AI мета өгөгдлийг автоматаар цэвэрлэнэ.",
      tplKicker: "БЭЛЭН ЗАГВАРУУД",
      tplTitle: "Ямар ч төрлийн бичлэгийг хурдан эхлүүл",
      tplSub:
        "Брэндийн реклам, анимэйшн, богино кино, бүтээгдэхүүний танилцуулга, бодит гар утасны бичлэг бүгд бэлэн бүтэцтэй.",
      catAll: "Бүгд",
      catAds: "Сурталчилгаа",
      catAnime: "Анимэ",
      catShort: "Богино кино",
      catProduct: "Бүтээгдэхүүн",
      budKicker: "ЗАРДЛЫН ИЛ ТОД БАЙДАЛ",
      budTitle: "Үүсгэхээс өмнө төсвөө төгрөгөөр мэд",
      budSub:
        "Санамсаргүй илүү төлбөр гаргахгүй. Урлаач Студи төсөл бүрийн ойролцоо өртгийг эхлэхээс өмнө бодож харуулна.",
      calcTitle: "Жишиг төсөв тооцоолуур (гол зураг + видео клип)",
      calcDurLabel: "Видеоны нийт урт",
      calcResLabel: "Нягтаршил",
      calcModelLabel: "Видеоны загвар",
      calcEstLabel: "Ойролцоо нийт төсөв",
      pil1Title: "Өдрийн зарцуулалтын хязгаар",
      pil1Desc:
        "Тохиргоонд өөрийн өдрийн дээд хязгаарыг тавьснаар хязгаарт хүрэхэд шинэ хүсэлт автоматаар түр зогсоно.",
      pil2Title: "Сар бүр тогтмол хураамжгүй",
      pil2Desc:
        "Зөвхөн хийсэн зураг, бичлэгтээ л тохирсон дүнгээ OpenRouter данснаасаа төлнө. Хэрэглээгүй сардаа тэг зардалтай.",
      pil3Title: "100% таны компьютерт хадгалагдана",
      pil3Desc:
        "Таны төсөл, дүр, зураг, бэлэн видео бусдын үүлэнд түгжигдэхгүй. Бүх гаргасан файл автоматаар метадата цэвэрлэгдэнэ.",
      orKicker: "2 МИНУТАД ХОЛБОХ",
      orTitle: "OpenRouter гэж юу вэ, хэрхэн холбох вэ?",
      orIntro:
        "OpenRouter бол дэлхийн шилдэг зураг, видео, дуу хоолой, бичвэрийн бүх хиймэл оюун ухааны загварыг нэг газарт цуглуулж холбодог найдвартай гүүр юм. Та олон сайт дээр тус бүрд нь бүртгүүлж, өөр өөр данс цэнэглэж төвөг удах хэрэггүй. Нэг л данс, ганцхан түлхүүрээр Урлаач Студийн бүх боломжийг чөлөөтэй ашиглана.",
      orS1Title: "OpenRouter бүртгэл үүсгэх",
      orS1Desc: "openrouter.ai руу орж Google, GitHub эсвэл имэйл хаягаараа 30 секундэд үнэгүй бүртгүүлнэ.",
      orS2Title: "Дансаа цэнэглэх (Credits)",
      orS2Desc: "Credits хэсгээс $5 эсвэл $10-оор цэнэглэхэд анх туршихад хангалттай ($10 ≈ ~34,500₮).",
      orS3Title: "API түлхүүр үүсгэж хуулах",
      orS3Desc: "Keys цэснээс \"Create Key\" дарж \"Urlaach Studio\" нэртэй sk-or-v1-... түлхүүрээ хуулж авна.",
      orS4Title: "Урлаач Студид хадгалах",
      orS4Desc: "Апп доторх Тохиргоо → API түлхүүр хэсэгт буулгаад хадгална. Ногоон гэрэл асмагц бүтээл хийхэд бэлэн!",
      orS4Link: "Апп татах ↓",
      dlKicker: "ШУУД ТАТАХ",
      dlTitle: "Өөрийн үйлдлийн системдээ татаж аваарай",
      dlSub: "Шинэ хувилбар гарах бүрт апп өөрөө автоматаар шинэчлэлт шалгаж мэдэгдэнэ.",
      dlWinDesc: "Windows 10 / 11 (64-bit). Дэлгэц болон Start цэсэнд дүрс үүсгэдэг энгийн суулгагч.",
      dlMacDesc: "macOS 11+ (Apple Silicon M1–M4 болон Intel Mac тусдаа багцтай).",
      dlLinuxDesc: "Ubuntu / Debian (.deb) болон бүх түгээмэл түгээлтэд ажиллах AppImage.",
      footerReleases: "Бүх хувилбарууд",
      footerGuide: "OpenRouter заавар",
    },
    en: {
      pageTitle: "Urlaach Studio — Turn Ideas into Finished Films",
      skip: "Skip to main content",
      brand: "Urlaach Studio",
      navWorkflows: "Capabilities",
      navTemplates: "Templates",
      navBudget: "Budget",
      navOpenRouter: "OpenRouter Guide",
      navDownload: "Download",
      navCta: "Download Free",
      heroEyebrow: "Turning ideas into finished films made effortless",
      heroTitle: "Your Local-First AI Film & Commercial Studio",
      heroSub:
        "Plan collaboratively, approve every keyframe, preview your exact budget in USD or MNT before generating, and assemble finished videos on your own machine—with zero monthly subscription.",
      heroSecondary: "4-Step Setup Guide",
      modelStripLabel: "ONE OPENROUTER KEY UNLOCKS 15 VIDEO + 9 IMAGE + 8 VOICE MODELS",
      wfKicker: "BUILT FOR CREATORS",
      wfTitle: "Every production stage in one place, under your control",
      wfSub: "From initial idea to final master video through a clear, permission-first workflow.",
      tabDirector: "Director Mode",
      tabChat: "Chat & Poster Craft",
      tabCanvas: "3-Panel Canvas",
      tabTools: "Video & Voice Studios",
      wfDirTitle: "Conversation → Plan → Execution → Deliver",
      wfDirDesc:
        "Director Mode collaborates with you first to clarify your vision before structuring scenes, characters, and pacing.",
      wfDir1: "Never spends credits on voice, keyframes, or video without your explicit approval.",
      wfDir2: "Lock visual style and target duration (5s–10 min) consistently across every scene.",
      wfDir3: "Automatically preserves previous projects and rendered media whenever you start a new idea.",
      wfChatTitle: "Creative Assistant & 5-Layer Poster Art Direction",
      wfChatDesc:
        "Brainstorm concepts, co-write scripts, or craft original posters with locked typography and one-click Director handoff.",
      wfChat1: "5-layer poster brief with verbatim Mongolian Cyrillic (Ү/ү, Ө/ө) & Latin script verification.",
      wfChat2: "Transfer your entire conversation memory directly into Director Mode in one click.",
      wfChat3: "Clean history hygiene—empty chats are never saved until you start talking.",
      wfCanvasTitle: "3-Panel Director Studio Canvas",
      wfCanvasDesc:
        "Keep characters, scenes, and your Director Assistant visible together. Click any scene card to comment and revise.",
      wfCanvas1: "Left vault stores @Characters & @Locations so identities stay consistent across every shot.",
      wfCanvas2: "Center canvas lets you review keyframes and video clips side by side before rendering.",
      wfCanvas3: "Assemble clips, voiceovers, and background music into a clean final MP4 in one click.",
      wfToolsTitle: "Direct Video, Image, Character & Voice Studios",
      wfToolsDesc:
        "Jump straight into standalone creation tools with first/last frame uploads, model selectors, and audio controls.",
      wfTools1: "15 video models (Veo 3.1, Seedance 2.5, Wan 3.0, Runway Gen-4.5) and 9 image models.",
      wfTools2: "8 configured Gemini & ElevenLabs TTS models with automatic duration-fit validation.",
      wfTools3: "Every exported image and video is automatically stripped of AI provenance metadata.",
      tplKicker: "READY-MADE TEMPLATES",
      tplTitle: "Start any video format in seconds",
      tplSub: "Brand commercials, anime shorts, microdramas, product showcases, and authentic mobile UGC.",
      catAll: "All",
      catAds: "Ads",
      catAnime: "Anime",
      catShort: "Short Film",
      catProduct: "Product",
      budKicker: "TRANSPARENT PRICING",
      budTitle: "Know your exact budget before generating",
      budSub:
        "Never burn credits blindly. Urlaach Studio estimates full-project cost up front in MNT or USD.",
      calcTitle: "Interactive Budget Estimator (keyframes + video clips)",
      calcDurLabel: "Total Video Duration",
      calcResLabel: "Resolution",
      calcModelLabel: "Video Model",
      calcEstLabel: "Estimated Total Budget",
      pil1Title: "Editable Daily Spend Cap",
      pil1Desc: "Set your own daily ceiling in Settings—new generations pause automatically when you hit it.",
      pil2Title: "Zero Monthly Subscription",
      pil2Desc: "Pay only for the exact images and seconds of video you create through your OpenRouter balance.",
      pil3Title: "100% Stored on Your Computer",
      pil3Desc: "Your projects, assets, and masters stay on local disk—never locked in a third-party cloud.",
      orKicker: "2-MINUTE SETUP",
      orTitle: "What is OpenRouter and how do you connect?",
      orIntro:
        "OpenRouter is a single, reliable bridge connecting you to the world's best image, video, voice, and text models in one place. Instead of paying for dozens of separate subscriptions, one account and one key unlock everything inside Urlaach Studio.",
      orS1Title: "Create an OpenRouter Account",
      orS1Desc: "Visit openrouter.ai and sign up free in 30 seconds using Google, GitHub, or email.",
      orS2Title: "Top Up Credits",
      orS2Desc: "Add $5 or $10 in Credits to get started—plenty to test multiple projects.",
      orS3Title: "Create & Copy API Key",
      orS3Desc: "Open Keys, click \"Create Key\", name it \"Urlaach Studio\", and copy your sk-or-v1-... key.",
      orS4Title: "Save in Urlaach Studio",
      orS4Desc: "Paste it under Settings → API key and click Save. Once the status turns green, you're ready!",
      orS4Link: "Download app ↓",
      dlKicker: "DOWNLOAD",
      dlTitle: "Install Urlaach Studio for your platform",
      dlSub: "Built-in auto-updates check GitHub Releases automatically so you always have the latest version.",
      dlWinDesc: "Windows 10 / 11 (64-bit) standard installer with Desktop & Start Menu shortcuts.",
      dlMacDesc: "macOS 11+ with native builds for both Apple Silicon (M1–M4) and Intel Macs.",
      dlLinuxDesc: "AppImage for any distribution plus native .deb package for Ubuntu & Debian.",
      footerReleases: "All Releases",
      footerGuide: "OpenRouter Guide",
    },
  };

  /** @type {{ lang: "mn"|"en", cat: string, duration: number, resolution: "720p"|"1080p", model: string, os: "win"|"mac"|"linux", release: { version: string, winExe: string, macArm: string, macX64: string, linuxApp: string, linuxDeb: string } }} */
  const state = {
    lang: "mn",
    cat: "all",
    duration: 15,
    resolution: "720p",
    model: "veo-3.1-lite",
    os: detectOs(),
    release: {
      version: "v0.1.4",
      winExe: RELEASE_FALLBACK_URL,
      macArm: RELEASE_FALLBACK_URL,
      macX64: RELEASE_FALLBACK_URL,
      linuxApp: RELEASE_FALLBACK_URL,
      linuxDeb: RELEASE_FALLBACK_URL,
    },
  };

  function detectOs() {
    const ua = (navigator.userAgent || "").toLowerCase();
    if (ua.includes("mac")) return "mac";
    if (ua.includes("linux") && !ua.includes("android")) return "linux";
    return "win";
  }

  function safeReleaseUrl(raw) {
    if (typeof raw !== "string") return RELEASE_FALLBACK_URL;
    return raw.startsWith(ALLOWED_DOWNLOAD_PREFIX) ? raw : RELEASE_FALLBACK_URL;
  }

  function formatMoney(usd) {
    if (state.lang === "mn") {
      return `~${Math.round(usd * USD_TO_MNT).toLocaleString("en-US")}₮`;
    }
    return `$${usd.toFixed(2)}`;
  }

  function renderTemplates() {
    const grid = document.getElementById("template-grid");
    if (!grid) return;
    const list = state.cat === "all" ? TEMPLATES : TEMPLATES.filter((t) => t.cat === state.cat);
    grid.innerHTML = "";
    for (const item of list) {
      const card = document.createElement("article");
      card.className = "template-card";
      const thumb = document.createElement("div");
      thumb.className = "template-thumb";
      const img = document.createElement("img");
      img.src = item.image;
      img.alt = state.lang === "mn" ? item.mnTitle : item.enTitle;
      img.width = 640;
      img.height = 400;
      img.loading = "lazy";
      img.decoding = "async";
      const badge = document.createElement("span");
      badge.className = "ratio-badge mono";
      badge.textContent = item.ratio;
      thumb.append(img, badge);

      const body = document.createElement("div");
      body.className = "template-body";
      const h3 = document.createElement("h3");
      h3.textContent = state.lang === "mn" ? item.mnTitle : item.enTitle;
      const p = document.createElement("p");
      p.textContent = state.lang === "mn" ? item.mnDesc : item.enDesc;
      body.append(h3, p);

      card.append(thumb, body);
      grid.append(card);
    }
  }

  function renderBudget() {
    const shots = Math.max(1, Math.round(state.duration / 5));
    const keyframesUsd = shots * KEYFRAME_RATE_USD;
    const rates = VIDEO_RATES[state.model] || VIDEO_RATES["veo-3.1-lite"];
    const videosUsd = state.duration * rates[state.resolution];
    const totalUsd = keyframesUsd + videosUsd;

    const totalEl = document.getElementById("calc-total");
    const breakEl = document.getElementById("calc-breakdown");
    if (totalEl) totalEl.textContent = formatMoney(totalUsd);
    if (breakEl) {
      breakEl.textContent =
        state.lang === "mn"
          ? `${shots} гол зураг: ${formatMoney(keyframesUsd)} · ${state.duration}с видео (${state.resolution}): ${formatMoney(videosUsd)}`
          : `${shots} keyframes: ${formatMoney(keyframesUsd)} · ${state.duration}s video (${state.resolution}): ${formatMoney(videosUsd)}`;
    }
  }

  function renderDownloads() {
    const r = state.release;
    const pillText = document.getElementById("release-pill-text");
    if (pillText) {
      pillText.textContent =
        state.lang === "mn"
          ? `Шинэ хувилбар ${r.version} бэлэн · Windows · macOS · Linux`
          : `Latest release ${r.version} available · Windows · macOS · Linux`;
    }

    const heroBtn = document.getElementById("hero-primary-download");
    if (heroBtn) {
      if (state.os === "mac") {
        heroBtn.href = r.macArm;
        heroBtn.textContent =
          state.lang === "mn"
            ? `macOS-т үнэгүй татах (${r.version})`
            : `Download for macOS (${r.version})`;
      } else if (state.os === "linux") {
        heroBtn.href = r.linuxApp;
        heroBtn.textContent =
          state.lang === "mn"
            ? `Linux-т үнэгүй татах (${r.version})`
            : `Download for Linux (${r.version})`;
      } else {
        heroBtn.href = r.winExe;
        heroBtn.textContent =
          state.lang === "mn"
            ? `Windows-т үнэгүй татах (${r.version})`
            : `Download for Windows (${r.version})`;
      }
    }

    const map = [
      ["hero-win-link", r.winExe],
      ["hero-mac-arm-link", r.macArm],
      ["hero-mac-x64-link", r.macX64],
      ["hero-linux-link", r.linuxApp],
      ["dl-win-exe", r.winExe],
      ["dl-mac-arm", r.macArm],
      ["dl-mac-x64", r.macX64],
      ["dl-linux-appimage", r.linuxApp],
      ["dl-linux-deb", r.linuxDeb],
    ];
    for (const [id, url] of map) {
      const el = document.getElementById(id);
      if (el) el.setAttribute("href", url);
    }

    document.getElementById("card-win")?.setAttribute("data-recommended", String(state.os === "win"));
    document.getElementById("card-mac")?.setAttribute("data-recommended", String(state.os === "mac"));
    document.getElementById("card-linux")?.setAttribute("data-recommended", String(state.os === "linux"));
  }

  function applyLanguage(lang) {
    state.lang = lang === "en" ? "en" : "mn";
    document.documentElement.lang = state.lang;
    const dict = I18N[state.lang];
    document.title = dict.pageTitle;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key && Object.prototype.hasOwnProperty.call(dict, key)) {
        el.textContent = dict[key];
      }
    });

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.getAttribute("data-lang") === state.lang));
    });

    renderTemplates();
    renderBudget();
    renderDownloads();
  }

  async function fetchLatestRelease() {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(RELEASE_API_URL, {
        headers: { Accept: "application/vnd.github+json" },
        signal: ctrl.signal,
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || typeof data !== "object") return;
      if (typeof data.tag_name === "string" && /^v\d+\.\d+\.\d+/.test(data.tag_name)) {
        state.release.version = data.tag_name;
      }
      if (Array.isArray(data.assets)) {
        for (const asset of data.assets) {
          if (!asset || typeof asset.name !== "string") continue;
          const url = safeReleaseUrl(asset.browser_download_url);
          if (asset.name.endsWith("-x64.exe")) state.release.winExe = url;
          else if (asset.name.endsWith("-arm64.dmg")) state.release.macArm = url;
          else if (asset.name.endsWith("-x64.dmg")) state.release.macX64 = url;
          else if (asset.name.endsWith(".AppImage")) state.release.linuxApp = url;
          else if (asset.name.endsWith(".deb")) state.release.linuxDeb = url;
        }
      }
      renderDownloads();
    } catch {
      // Graceful fallback to canonical /releases/latest links
    } finally {
      window.clearTimeout(timer);
    }
  }

  function wireInteractions() {
    // Language switch
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyLanguage(btn.getAttribute("data-lang") || "mn"));
    });

    // Workflow tabs (with keyboard arrow support)
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    function activateTab(tab) {
      const target = tab.getAttribute("data-tab");
      tabs.forEach((t) => {
        const active = t === tab;
        t.setAttribute("aria-selected", String(active));
        const panel = document.getElementById(`panel-${t.getAttribute("data-tab")}`);
        if (panel) panel.hidden = !active;
      });
      if (target) tab.focus();
    }
    tabs.forEach((tab, idx) => {
      tab.addEventListener("click", () => activateTab(tab));
      tab.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          activateTab(tabs[(idx + 1) % tabs.length]);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          activateTab(tabs[(idx - 1 + tabs.length) % tabs.length]);
        }
      });
    });

    // Template category filters
    const catBtns = Array.from(document.querySelectorAll("[data-cat]"));
    catBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.cat = btn.getAttribute("data-cat") || "all";
        catBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        renderTemplates();
      });
    });

    // Interactive budget calculator
    document.querySelectorAll("[data-calc-group]").forEach((group) => {
      const key = group.getAttribute("data-calc-group");
      const buttons = Array.from(group.querySelectorAll(".choice-chip"));
      buttons.forEach((btn) => {
        btn.addEventListener("click", () => {
          const val = btn.getAttribute("data-val");
          if (key === "duration") state.duration = Number(val) || 15;
          else if (key === "resolution") state.resolution = val === "1080p" ? "1080p" : "720p";
          else if (key === "model" && val && VIDEO_RATES[val]) state.model = val;
          buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
          renderBudget();
        });
      });
    });
  }

  wireInteractions();
  applyLanguage("mn");
  void fetchLatestRelease();
})();
