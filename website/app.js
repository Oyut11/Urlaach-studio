/**
 * Urlaach Studio — Immersive 3D GSAP + ScrollTrigger Landing Controller
 *
 * - Powers 3D perspective hero deck, floating depth-parallax satellite cards,
 *   dual-direction infinite 12-format marquee, 3D card tilt + specular glare,
 *   scroll-triggered cinema reveals, and animated MNT/USD budget tweening.
 * - Strictly validates external GitHub Releases API payloads at the boundary.
 * - Gracefully degrades when `prefers-reduced-motion: reduce` is active.
 */

(() => {
  "use strict";

  const REPO_SLUG = "Oyut11/Urlaach-studio";
  const RELEASE_FALLBACK_URL = `https://github.com/${REPO_SLUG}/releases/latest`;
  const RELEASE_API_URL = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
  const ALLOWED_DOWNLOAD_PREFIX = `https://github.com/${REPO_SLUG}/releases/`;
  const USD_TO_MNT = 3450;

  const REDUCED_MOTION =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const FINE_POINTER =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const VIDEO_RATES = {
    "veo-3.1-lite": { "720p": 0.03, "1080p": 0.05 },
    "veo-3.1-fast": { "720p": 0.08, "1080p": 0.1 },
    "wan-3": { "720p": 0.1, "1080p": 0.2 },
    "runway-gen-4.5": { "720p": 0.1, "1080p": 0.15 },
  };
  const KEYFRAME_RATE_USD = 0.04;

  const FORMATS_ROW_1 = [
    { ratio: "16:9", image: "assets/home-templates/short-film.jpg", mnTitle: "Богино кино", enTitle: "Short Films", mnDesc: "Бүлэг, үзэгдлийн дарааллаар 1–10 мин", enDesc: "Chapter-based 1–10 min narrative films" },
    { ratio: "16:9", image: "assets/home-templates/ad-brand.jpg", mnTitle: "Брэндийн реклам", enTitle: "Brand Ads", mnDesc: "Санаанаас эцсийн сурталчилгаа хүртэл", enDesc: "Concept to broadcast-ready commercial" },
    { ratio: "3:4", image: "assets/home-templates/ad-poster.jpg", mnTitle: "Постер урлал", enTitle: "Posters", mnDesc: "5 давхар уран сайхны найруулга, зөв кирилл", enDesc: "5-layer art direction & verbatim typography" },
    { ratio: "1:1", image: "assets/home-templates/prod-studio.jpg", mnTitle: "Зураг бүтээх", enTitle: "Create Images", mnDesc: "9 шилдэг зургийн загвар нэг дор", enDesc: "9 flagship image models in one studio" },
    { ratio: "9:16", image: "assets/home-templates/ad-social.jpg", mnTitle: "YouTube Shorts", enTitle: "YouTube Shorts", mnDesc: "Эхний 2 секундэд анхаарал татах босоо видео", enDesc: "High-retention vertical short-form video" },
    { ratio: "9:16", image: "assets/home-templates/short-reel.jpg", mnTitle: "Facebook Reels", enTitle: "Facebook Reels", mnDesc: "Сошиалд бэлэн хурдан хэмнэлтэй рийлс", enDesc: "Scroll-stopping social reels" },
  ];

  const FORMATS_ROW_2 = [
    { ratio: "9:16", image: "assets/home-templates/short-ugc.jpg", mnTitle: "TikTok богино бичлэг", enTitle: "TikTok Short Videos", mnDesc: "Бодит гар утасны хэв маягтай богино клип", enDesc: "Authentic handheld-feel TikTok clips" },
    { ratio: "16:9", image: "assets/home-templates/exp-visual.jpg", mnTitle: "YouTube нүүр гаргахгүй бичлэг", enTitle: "YouTube Faceless Videos", mnDesc: "Зохиол + дүрслэл + дуу хоолой бүрэн авто", enDesc: "Script, visuals & narration end-to-end" },
    { ratio: "16:9", image: "assets/home-templates/anime-short.jpg", mnTitle: "Богино анимэйшн", enTitle: "Short Animations", mnDesc: "Дүрээ нэг удаа түгжээд бүх үзэгдэлд ижил", enDesc: "Consistent characters across every scene" },
    { ratio: "TTS", image: "assets/home-templates/ad-voice.jpg", mnTitle: "Монгол дуу хоолой", enTitle: "AI Voiceover & Narration", mnDesc: "Gemini ба ElevenLabs 8 дуу хоолойн загвар", enDesc: "8 Gemini & ElevenLabs voice models" },
    { ratio: "16:9", image: "assets/home-templates/prod-hero.jpg", mnTitle: "Бүтээгдэхүүний видео", enTitle: "Product Videos", mnDesc: "Шошго, хэлбэр, гэрэлтүүлэг тод зураглал", enDesc: "Studio-lit product launch films" },
    { ratio: "9:16", image: "assets/home-templates/short-microdrama.jpg", mnTitle: "Микродрама ба цуврал", enTitle: "Microdramas & Explainers", mnDesc: "Олон ангит босоо цуврал ба тайлбар бичлэг", enDesc: "Multi-episode vertical dramas & explainers" },
  ];

  const STAGES = [
    {
      image: "assets/home-templates/ad-brand.jpg",
      mnTitle: "Хамтран ярилцаж санаагаа тодорхойлох",
      enTitle: "Collaborate & Clarify Your Vision First",
      mnBullets: [
        "Таны зөвшөөрөлгүйгээр зураг, дуу хоолой, видео дур мэдэн эхлүүлэхгүй.",
        "Харааны хэв маяг болон нийт уртаа (5с–10 мин) түгжиж бүх үзэгдэлд жигд барина.",
        "Шинэ санаа эхлүүлэх бүрт өмнөх төсөл, зураглалаа найдвартай хадгалж үлдээнэ.",
      ],
      enBullets: [
        "Never spends credits on voice, keyframes, or video without explicit approval.",
        "Lock visual style and target duration (5s–10 min) consistently across every shot.",
        "Automatically preserves previous projects and rendered media on every new idea.",
      ],
    },
    {
      image: "assets/home-templates/ad-poster.jpg",
      mnTitle: "5 давхар уран сайхны постер ба зохиол",
      enTitle: "5-Layer Poster Art Direction & Script Co-Writing",
      mnBullets: [
        "Монгол кирилл Ү/ү, Ө/ө болон гарчгийн үг бүрийг яг таг түгжих 5 давхар зарчим.",
        "Ярилцсан бүх санаагаа бүрэн санах ойтойгоор Найруулагч горим руу шууд шилжүүлнэ.",
        "Хоосон яриа хадгалж дүүргэхгүй — зөвхөн бодит ярилцлагаа цэгцтэй хадгална.",
      ],
      enBullets: [
        "5-layer poster brief with verbatim Mongolian Cyrillic (Ү/ү, Ө/ө) & Latin script lock.",
        "Transfer your full conversation memory into Director Mode in one click.",
        "Clean history hygiene — empty chats are never saved until you start talking.",
      ],
    },
    {
      image: "assets/home-templates/anime-char.jpg",
      mnTitle: "3 самбарт Канвас: @Дүр, @Орчин ба засвар",
      enTitle: "3-Panel Canvas: @Characters, @Locations & Revisions",
      mnBullets: [
        "Зүүн самбарт @Дүр ба @Орчин лавлах зургууд хадгалагдаж үзэгдэл бүрт ижил гарна.",
        "Дунд самбарт аль ч үзэгдлийн карт дээр дарж сэтгэгдэл бичээд шууд засварлана.",
        "Баруун самбарт Найруулагч туслахтайгаа ярилцаж алхам бүрээ баталгаажуулна.",
      ],
      enBullets: [
        "Left vault stores @Characters & @Locations for cross-shot identity consistency.",
        "Click any scene card in the center canvas to comment and revise surgically.",
        "Work side-by-side with your Director Assistant in the right pane.",
      ],
    },
    {
      image: "assets/home-templates/ad-voice.jpg",
      mnTitle: "Монгол дуу хоолой ба нэг товшилт нэгтгэл",
      enTitle: "AI Voiceover & One-Click Master Assembly",
      mnBullets: [
        "Gemini ба ElevenLabs-ийн 8 дуу хоолойн загвар, өгүүлбэрийн хугацаа тохируулагчтай.",
        "Дэвсгэр хөгжим, дуу хоолой, бүх клипээ нэг товшилтоор эцсийн MP4 болгоно.",
        "Гаргаж авсан бүх зураг, видеоноос AI мета өгөгдлийг автоматаар цэвэрлэнэ.",
      ],
      enBullets: [
        "8 Gemini & ElevenLabs TTS models with automatic duration-fit validation.",
        "Assemble clips, voiceovers, and background music into a final MP4 in one click.",
        "Every exported image and video is automatically stripped of AI provenance metadata.",
      ],
    },
  ];

  const I18N = {
    mn: {
      pageTitle: "Урлаач Студи — Санаагаа бүтээл болгох амархан боллоо",
      skip: "Үндсэн хэсэг рүү очих",
      brand: "Урлаач Студи",
      navShowcase: "Бүтээлүүд",
      navWorkflows: "Ажлын урсгал",
      navBudget: "Төсөв",
      navOpenRouter: "OpenRouter",
      navDownload: "Татах",
      navCta: "Үнэгүй татах",
      heroEyebrow: "Санаагаа бүтээл болгох амархан боллоо",
      heroTitle: "Сурталчилгаа, богино кино, анимэйшн, постер, дуу хоолойг нэг дор урлах таны өөрийн компьютер дээрх бүтээлийн студи.",
      heroSub:
        "Ярилцаад төлөвлөж, гол зураг бүрээ баталж, өртгөө төгрөгөөр урьдчилан хараад бэлэн видеогоо нэг дор угсарна. Сар бүр тогтмол хураамжгүй. Таны бүтээл зөвхөн таны компьютерт хадгалагдана.",
      heroSecondary: "4 алхамт заавар үзэх",
      satPoster: "Постер урлал",
      satAnime: "Анимэйшн",
      satVoice: "Монгол дуу хоолой",
      satBrand: "Брэндийн реклам",
      shKicker: "12+ БҮТЭЭЛИЙН ЧИГЛЭЛ",
      shTitle: "Богино кино, реклам, постер, Shorts, Reels — бүгд нэг дор",
      shSub: "Карт дээр хулганаа аваачаад 3D өнцгөөр харж, ямар ч төрлийн контентыг бэлэн урсгалаар эхлүүлээрэй.",
      modelStripLabel: "НЭГ Л OPENROUTER ТҮЛХҮҮРЭЭР 15 ВИДЕО + 9 ЗУРГИЙН + 8 ДУУ ХООЛОЙН ЗАГВАР",
      wfKicker: "УРЛААЧ СТУДИЙН АЖЛЫН УРСГАЛ",
      wfTitle: "Ярилцах → Төлөвлөх → Гүйцэтгэх → Хүлээлгэн өгөх",
      wfSub: "Алхам бүрийг таны зөвшөөрлөөр гүйцэтгэж, 3 самбарт канвас дээр бүрэн хянана.",
      st0Title: "Хамтран ярилцаж санаагаа тодорхойлох",
      st0Sub: "Харааны хэв маяг, нийт урт (5с–10 мин), өнгө аясаа түгжээд төлөвлөгөөгөө батална.",
      st1Title: "5 давхар уран сайхны постер ба зохиол",
      st1Sub: "Монгол кирилл Ү/ү, Ө/ө зөв бичиглэлтэй постер урлаж, яриагаа Найруулагч руу шилжүүлнэ.",
      st2Title: "@Дүр, @Орчин ба үзэгдлийн засвар",
      st2Sub: "Үзэгдэл бүрийн гол зургийг баталж, аль ч карт дээр дарж сэтгэгдэл бичээд шууд засна.",
      st3Title: "Монгол дуу оруулалт ба нэг товшилт нэгтгэл",
      st3Sub: "8 дуу хоолойн загвар, дэвсгэр хөгжим, метадата цэвэрлэгээтэй эцсийн MP4 гаргана.",
      budKicker: "ЗАРДЛЫН ИЛ ТОД БАЙДАЛ",
      budTitle: "Үүсгэхээс өмнө төсвөө төгрөгөөр мэд",
      budSub: "Санамсаргүй илүү төлбөр гаргахгүй. Урлаач Студи төсөл бүрийн ойролцоо өртгийг эхлэхээс өмнө бодож харуулна.",
      calcTitle: "Жишиг төсөв тооцоолуур (гол зураг + видео клип)",
      calcDurLabel: "Видеоны нийт урт",
      calcResLabel: "Нягтаршил",
      calcModelLabel: "Видеоны загвар",
      calcEstLabel: "Ойролцоо нийт төсөв",
      pil1Title: "Өдрийн зарцуулалтын хязгаар",
      pil1Desc: "Тохиргоонд өөрийн өдрийн дээд хязгаарыг тавьснаар хязгаарт хүрэхэд шинэ хүсэлт автоматаар түр зогсоно.",
      pil2Title: "Сар бүр тогтмол хураамжгүй",
      pil2Desc: "Зөвхөн хийсэн зураг, бичлэгтээ л тохирсон дүнгээ OpenRouter данснаасаа төлнө. Хэрэглээгүй сардаа тэг зардалтай.",
      pil3Title: "100% таны компьютерт хадгалагдана",
      pil3Desc: "Таны төсөл, дүр, зураг, бэлэн видео бусдын үүлэнд түгжигдэхгүй. Бүх гаргасан файл автоматаар метадата цэвэрлэгдэнэ.",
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
      footerFeedbackTitle: "Санал хүсэлт хүлээн авах:",
      footerEmailLabel: "Цахим шуудан:",
      footerFbLabel: "Фейсбүүк хаяг:",
    },
    en: {
      pageTitle: "Urlaach Studio — Turn Ideas into Finished Films",
      skip: "Skip to main content",
      brand: "Urlaach Studio",
      navShowcase: "Formats",
      navWorkflows: "Workflow",
      navBudget: "Budget",
      navOpenRouter: "OpenRouter",
      navDownload: "Download",
      navCta: "Download Free",
      heroEyebrow: "Turning ideas into finished films made effortless",
      heroTitle: "Your Local-First AI Film & Commercial Studio",
      heroSub:
        "Plan collaboratively, approve every keyframe, preview your exact budget in USD or MNT before generating, and assemble finished videos on your own machine—with zero monthly subscription.",
      heroSecondary: "4-Step Setup Guide",
      satPoster: "Poster Craft",
      satAnime: "Animation",
      satVoice: "AI Voiceover",
      satBrand: "Brand Ads",
      shKicker: "12+ CREATIVE FORMATS",
      shTitle: "Short films, ads, posters, Shorts, Reels — all in one studio",
      shSub: "Hover any card for interactive 3D depth and start any format with a guided production flow.",
      modelStripLabel: "ONE OPENROUTER KEY UNLOCKS 15 VIDEO + 9 IMAGE + 8 VOICE MODELS",
      wfKicker: "URLAACH PRODUCTION WORKFLOW",
      wfTitle: "Conversation → Plan → Execution → Deliver",
      wfSub: "Every step runs under your explicit permission inside a 3-panel cinema workspace.",
      st0Title: "Collaborate & Clarify Your Vision First",
      st0Sub: "Lock visual style, pacing, and duration (5s–10 min) before generating a single frame.",
      st1Title: "5-Layer Poster Art Direction & Scripts",
      st1Sub: "Craft original posters with verbatim Cyrillic & Latin typography, then hand off to Director.",
      st2Title: "@Characters, @Locations & Scene Revisions",
      st2Sub: "Approve keyframes and click any scene card on the 3-panel canvas to comment and revise.",
      st3Title: "AI Voiceover & One-Click Master Assembly",
      st3Sub: "8 TTS models, BGM mixing, and automatic AI metadata stripping on every export.",
      budKicker: "TRANSPARENT PRICING",
      budTitle: "Know your exact budget before generating",
      budSub: "Never burn credits blindly. Urlaach Studio estimates full-project cost up front in MNT or USD.",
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
      footerFeedbackTitle: "Feedback & Contact:",
      footerEmailLabel: "Email:",
      footerFbLabel: "Facebook:",
    },
  };

  const state = {
    lang: "mn",
    stage: 0,
    duration: 15,
    resolution: "720p",
    model: "veo-3.1-lite",
    displayedUsd: 0.57,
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

  const marqueeTweens = [];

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

  function buildReelCard(item) {
    const card = document.createElement("article");
    card.className = "reel-card tilt-card";
    const thumb = document.createElement("div");
    thumb.className = "reel-thumb";
    const img = document.createElement("img");
    img.src = item.image;
    img.alt = state.lang === "mn" ? item.mnTitle : item.enTitle;
    img.width = 576;
    img.height = 360;
    img.loading = "lazy";
    img.decoding = "async";
    const badge = document.createElement("span");
    badge.className = "ratio-badge mono";
    badge.textContent = item.ratio;
    thumb.append(img, badge);

    const body = document.createElement("div");
    body.className = "reel-body";
    const h3 = document.createElement("h3");
    h3.textContent = state.lang === "mn" ? item.mnTitle : item.enTitle;
    const p = document.createElement("p");
    p.textContent = state.lang === "mn" ? item.mnDesc : item.enDesc;
    body.append(h3, p);

    card.append(thumb, body);
    return card;
  }

  function renderMarquees() {
    const r1 = document.getElementById("marquee-row-1");
    const r2 = document.getElementById("marquee-row-2");
    if (!r1 || !r2) return;

    while (marqueeTweens.length) {
      marqueeTweens.pop()?.kill();
    }

    r1.innerHTML = "";
    r2.innerHTML = "";
    // Duplicate items twice for seamless 50% infinite loop
    for (let copy = 0; copy < 2; copy++) {
      for (const item of FORMATS_ROW_1) r1.append(buildReelCard(item));
      for (const item of FORMATS_ROW_2) r2.append(buildReelCard(item));
    }

    attachTiltCards(r1);
    attachTiltCards(r2);

    if (!REDUCED_MOTION && window.gsap) {
      const t1 = window.gsap.to(r1, {
        xPercent: -50,
        ease: "none",
        duration: 36,
        repeat: -1,
      });
      const t2 = window.gsap.fromTo(
        r2,
        { xPercent: -50 },
        { xPercent: 0, ease: "none", duration: 40, repeat: -1 },
      );
      marqueeTweens.push(t1, t2);

      r1.onmouseenter = () => window.gsap.to(t1, { timeScale: 0.18, duration: 0.5 });
      r1.onmouseleave = () => window.gsap.to(t1, { timeScale: 1, duration: 0.5 });
      r2.onmouseenter = () => window.gsap.to(t2, { timeScale: 0.18, duration: 0.5 });
      r2.onmouseleave = () => window.gsap.to(t2, { timeScale: 1, duration: 0.5 });
    }
  }

  function renderStage(animate = false) {
    const info = STAGES[state.stage] || STAGES[0];
    const stageEl = document.getElementById("story-stage");
    const imgEl = document.getElementById("story-img");
    const titleEl = document.getElementById("story-stage-title");
    const listEl = document.getElementById("story-stage-bullets");
    if (!imgEl || !titleEl || !listEl) return;

    const applyContent = () => {
      imgEl.src = info.image;
      imgEl.alt = state.lang === "mn" ? info.mnTitle : info.enTitle;
      titleEl.textContent = state.lang === "mn" ? info.mnTitle : info.enTitle;
      listEl.innerHTML = "";
      const bullets = state.lang === "mn" ? info.mnBullets : info.enBullets;
      for (const line of bullets) {
        const li = document.createElement("li");
        const dot = document.createElement("span");
        dot.className = "check-dot";
        dot.setAttribute("aria-hidden", "true");
        dot.textContent = "✓";
        const span = document.createElement("span");
        span.textContent = line;
        li.append(dot, span);
        listEl.append(li);
      }
    };

    if (animate && !REDUCED_MOTION && window.gsap && stageEl) {
      window.gsap.to(stageEl, {
        rotateY: -10,
        opacity: 0.35,
        scale: 0.96,
        duration: 0.18,
        ease: "power2.in",
        onComplete: () => {
          applyContent();
          window.gsap.fromTo(
            stageEl,
            { rotateY: 10, opacity: 0.35, scale: 0.96 },
            { rotateY: 0, opacity: 1, scale: 1, duration: 0.42, ease: "power3.out" },
          );
        },
      });
    } else {
      applyContent();
    }
  }

  function renderBudget(animate = true) {
    const shots = Math.max(1, Math.round(state.duration / 5));
    const keyframesUsd = shots * KEYFRAME_RATE_USD;
    const rates = VIDEO_RATES[state.model] || VIDEO_RATES["veo-3.1-lite"];
    const videosUsd = state.duration * rates[state.resolution];
    const totalUsd = keyframesUsd + videosUsd;

    const totalEl = document.getElementById("calc-total");
    const breakEl = document.getElementById("calc-breakdown");

    if (totalEl) {
      if (animate && !REDUCED_MOTION && window.gsap) {
        const proxy = { val: state.displayedUsd };
        window.gsap.to(proxy, {
          val: totalUsd,
          duration: 0.45,
          ease: "power2.out",
          onUpdate: () => {
            totalEl.textContent = formatMoney(proxy.val);
          },
          onComplete: () => {
            state.displayedUsd = totalUsd;
            totalEl.textContent = formatMoney(totalUsd);
          },
        });
      } else {
        state.displayedUsd = totalUsd;
        totalEl.textContent = formatMoney(totalUsd);
      }
    }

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
          state.lang === "mn" ? `macOS-т үнэгүй татах (${r.version})` : `Download for macOS (${r.version})`;
      } else if (state.os === "linux") {
        heroBtn.href = r.linuxApp;
        heroBtn.textContent =
          state.lang === "mn" ? `Linux-т үнэгүй татах (${r.version})` : `Download for Linux (${r.version})`;
      } else {
        heroBtn.href = r.winExe;
        heroBtn.textContent =
          state.lang === "mn" ? `Windows-т үнэгүй татах (${r.version})` : `Download for Windows (${r.version})`;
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

    renderMarquees();
    renderStage(false);
    renderBudget(false);
    renderDownloads();
  }

  function attachTiltCards(scope = document) {
    if (REDUCED_MOTION || !FINE_POINTER || !window.gsap) return;
    scope.querySelectorAll(".tilt-card").forEach((card) => {
      if (card.dataset.tiltBound === "1") return;
      card.dataset.tiltBound = "1";

      const rx = window.gsap.quickTo(card, "rotateX", { duration: 0.35, ease: "power3.out" });
      const ry = window.gsap.quickTo(card, "rotateY", { duration: 0.35, ease: "power3.out" });

      card.addEventListener("pointermove", (e) => {
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
        rx((0.5 - py) * 9);
        ry((px - 0.5) * 9);
      });

      card.addEventListener("pointerleave", () => {
        rx(0);
        ry(0);
      });
    });
  }

  function initGsap3DExperience() {
    if (REDUCED_MOTION || !window.gsap) return;
    const gsap = window.gsap;
    if (window.ScrollTrigger) {
      gsap.registerPlugin(window.ScrollTrigger);
    }

    // 1. Scroll progress bar
    const progressEl = document.getElementById("scroll-progress");
    if (progressEl && window.ScrollTrigger) {
      gsap.to(progressEl, {
        scaleX: 1,
        ease: "none",
        scrollTrigger: {
          trigger: document.body,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.2,
        },
      });
    }

    // 2. Ambient aurora breathing + interactive cursor spotlight
    gsap.to(".aurora-a", { y: 36, scale: 1.08, duration: 7, repeat: -1, yoyo: true, ease: "sine.inOut" });
    gsap.to(".aurora-b", { x: -40, y: 28, duration: 9, repeat: -1, yoyo: true, ease: "sine.inOut" });
    gsap.to(".aurora-c", { x: 32, y: -32, duration: 8, repeat: -1, yoyo: true, ease: "sine.inOut" });

    const glow = document.getElementById("cursor-glow");
    if (glow) {
      const gx = gsap.quickTo(glow, "x", { duration: 0.55, ease: "power3.out" });
      const gy = gsap.quickTo(glow, "y", { duration: 0.55, ease: "power3.out" });
      window.addEventListener("pointermove", (e) => {
        gx(e.clientX);
        gy(e.clientY);
      });
    }

    // 3. Hero entrance timeline
    gsap.from(".hero-anim", {
      y: 28,
      opacity: 0,
      duration: 0.85,
      stagger: 0.09,
      ease: "power3.out",
    });

    gsap.from("#hero-3d-deck", {
      y: 60,
      rotateX: 14,
      scale: 0.94,
      opacity: 0,
      duration: 1.15,
      delay: 0.22,
      ease: "power3.out",
    });

    // 4. Interactive 3D Hero Deck + Floating Parallax Satellites
    const viewport = document.getElementById("hero-3d-viewport");
    const deck = document.getElementById("hero-3d-deck");
    const stage = document.getElementById("hero-stage");
    const satellites = Array.from(document.querySelectorAll(".sat-card"));

    if (viewport && deck && stage) {
      const deckRx = gsap.quickTo(deck, "rotateX", { duration: 0.5, ease: "power3.out" });
      const deckRy = gsap.quickTo(deck, "rotateY", { duration: 0.5, ease: "power3.out" });
      const satMovers = satellites.map((el) => ({
        depth: Number(el.getAttribute("data-depth")) || 1.4,
        x: gsap.quickTo(el, "x", { duration: 0.6, ease: "power3.out" }),
        y: gsap.quickTo(el, "y", { duration: 0.6, ease: "power3.out" }),
      }));

      viewport.addEventListener("pointermove", (e) => {
        const rect = viewport.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        stage.style.setProperty("--mx", `${((nx + 0.5) * 100).toFixed(1)}%`);
        stage.style.setProperty("--my", `${((ny + 0.5) * 100).toFixed(1)}%`);
        deckRx(-ny * 12);
        deckRy(nx * 14);
        for (const s of satMovers) {
          s.x(nx * 28 * s.depth);
          s.y(ny * 22 * s.depth);
        }
      });

      viewport.addEventListener("pointerleave", () => {
        deckRx(0);
        deckRy(0);
        for (const s of satMovers) {
          s.x(0);
          s.y(0);
        }
      });

      // Scroll-scrubbed 3D parallax spread on the satellites
      if (window.ScrollTrigger) {
        gsap.to(".sat-tl", {
          xPercent: -24,
          yPercent: -30,
          scrollTrigger: { trigger: viewport, start: "top 40%", end: "bottom top", scrub: 1 },
        });
        gsap.to(".sat-tr", {
          xPercent: 24,
          yPercent: -26,
          scrollTrigger: { trigger: viewport, start: "top 40%", end: "bottom top", scrub: 1 },
        });
        gsap.to(".sat-bl", {
          xPercent: -20,
          yPercent: 26,
          scrollTrigger: { trigger: viewport, start: "top 40%", end: "bottom top", scrub: 1 },
        });
        gsap.to(".sat-br", {
          xPercent: 22,
          yPercent: 28,
          scrollTrigger: { trigger: viewport, start: "top 40%", end: "bottom top", scrub: 1 },
        });
      }
    }

    // 5. Scroll-triggered 3D reveals on sections
    if (window.ScrollTrigger) {
      document.querySelectorAll(".reveal").forEach((el) => {
        gsap.from(el, {
          y: 42,
          rotateX: 6,
          opacity: 0,
          duration: 0.85,
          ease: "power3.out",
          transformPerspective: 1000,
          scrollTrigger: {
            trigger: el,
            start: "top 86%",
            once: true,
          },
        });
      });
    }

    attachTiltCards(document);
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
      // Fallback links already point to /releases/latest
    } finally {
      window.clearTimeout(timer);
    }
  }

  function wireInteractions() {
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyLanguage(btn.getAttribute("data-lang") || "mn"));
    });

    const stageBtns = Array.from(document.querySelectorAll(".story-step"));
    function selectStage(idx, focusBtn = false) {
      state.stage = idx;
      stageBtns.forEach((b, i) => b.setAttribute("aria-selected", String(i === idx)));
      if (focusBtn) stageBtns[idx]?.focus();
      renderStage(true);
    }
    stageBtns.forEach((btn, idx) => {
      btn.addEventListener("click", () => selectStage(idx, false));
      btn.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowRight") {
          e.preventDefault();
          selectStage((idx + 1) % stageBtns.length, true);
        } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
          e.preventDefault();
          selectStage((idx - 1 + stageBtns.length) % stageBtns.length, true);
        }
      });
    });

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
          renderBudget(true);
        });
      });
    });
  }

  wireInteractions();
  applyLanguage("mn");
  initGsap3DExperience();
  void fetchLatestRelease();
})();
