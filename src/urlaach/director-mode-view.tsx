"use client";

import { useEffect, useRef, useState } from "react";

import { deriveProjectTitle, hasDirectorProjectWork } from "@/generation/director-project";
import { EMPTY_CHAPTERS, useChapters } from "@/generation/stores/chapters";
import {
  formatMemoryForDirector,
  useAgentHandoff,
  type PersistedDirectorSession,
} from "@/generation/stores/handoff";
import { useAgentMemory } from "@/generation/stores/memory";
import {
  compileLockedStyleDirective,
  useActiveProject,
  useProjects,
  type ContentFormat,
  type LockedVisualStyle,
  type ProjectAspectRatio,
  type ProjectDynamicRange,
  type ProjectResolution,
} from "@/generation/stores/projects";
import { EMPTY_SHOTS, useStoryboard } from "@/generation/stores/storyboard";
import { useWorkspace } from "@/generation/stores/workspace";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

import { AgentModelPicker } from "./agent-model-picker";
import { AttachmentMenuButton } from "./attachment-menu-button";
import { DirectorRenderOptionsButton } from "./director/director-render-options";
import {
  VISUAL_STYLE_CATEGORIES,
  type VisualStyleCategoryId,
  type VisualStyleItem,
} from "./director/visual-styles";
import { DirectorStudioCanvas } from "./director-studio-canvas";

const DIRECTOR_DURATIONS = [
  { sec: 15, labelMn: "15с", labelEn: "15s" },
  { sec: 30, labelMn: "30с", labelEn: "30s" },
  { sec: 60, labelMn: "1 мин", labelEn: "1 min" },
  { sec: 180, labelMn: "3 мин", labelEn: "3 min" },
  { sec: 300, labelMn: "5 мин", labelEn: "5 min" },
  { sec: 600, labelMn: "10 мин", labelEn: "10 min" },
] as const;

const DIRECTOR_PRESET_SETS = [
  [
    {
      labelMn: "Анимэ богино кино",
      labelEn: "Create an anime short film",
      promptMn: "Нар жаргах Улаанбаатарын гудамжинд уулзаж буй хоёр дүрийн анимэ богино кино найруулъя.",
      promptEn: "Direct an anime short film of two characters meeting at sunset in Ulaanbaatar.",
      format: "short_animation" as ContentFormat,
      dur: 60,
    },
    {
      labelMn: "Дэлхийн аваргын реклам",
      labelEn: "Create a sports ad",
      promptMn: "Эхний 2 секундэд анхаарал татах, эрч хүчтэй спортын брэндийн сурталчилгаа найруулъя.",
      promptEn: "Create a high-energy stadium sports brand commercial with dynamic tracking shots.",
      format: "commercial_ad" as ContentFormat,
      dur: 30,
    },
    {
      labelMn: "Түүхэн киноны трэйлэр",
      labelEn: "Create a cinematic trailer",
      promptMn: "Эртний Монголын тал нутгийн баатарлаг уур амьсгалтай богино киноны трэйлэр.",
      promptEn: "Create an epic cinematic trailer set across the misty Mongolian steppe at dawn.",
      format: "short_film" as ContentFormat,
      dur: 60,
    },
  ],
  [
    {
      labelMn: "5 минутын тайлбар видео",
      labelEn: "5-min explainer video",
      promptMn: "Шинэ бүтээгдэхүүн, үйлчилгээг 5 бүлэгт хуваан ойлгомжтой тайлбарлах видео.",
      promptEn: "A structured 5-minute chapter explainer breaking down a modern product clearly.",
      format: "explainer" as ContentFormat,
      dur: 300,
    },
    {
      labelMn: "Микродрама анги",
      labelEn: "Vertical microdrama",
      promptMn: "9:16 босоо хэмжээтэй, гэнэтийн эргэлттэй богино драмын цуврал анги.",
      promptEn: "9:16 vertical microdrama episode with consistent lead cast and emotional twist.",
      format: "microdrama" as ContentFormat,
      dur: 60,
    },
    {
      labelMn: "Барааны тансаг танилцуулга",
      labelEn: "Luxury product film",
      promptMn: "Бүтээгдэхүүний нарийн хийц, гэрэл сүүдрийг тодотгох брэндийн кино.",
      promptEn: "Luxury product hero film with warm diffused lighting and graceful macro shots.",
      format: "brand_ad" as ContentFormat,
      dur: 30,
    },
  ],
] as const;

const QUICK_STARTS = [
  {
    id: "qs-business",
    titleMn: "Бизнесийн танилцуулга",
    titleEn: "Grow your business",
    badgeMn: "Шинэ",
    badgeEn: "New",
    format: "explainer" as ContentFormat,
    dur: 60,
    art: "linear-gradient(135deg, #0d0a0e 0%, #5c1220 52%, #dc263b 100%)",
    image: "/quick-starts/01-business.jpg",
    promptMn: "Бизнесийн үнэ цэнийг тодорхой, итгэлтэй харуулах богино танилцуулга видео найруулъя.",
    promptEn: "Direct a clean modern business showcase video highlighting core value.",
  },
  {
    id: "qs-3d",
    titleMn: "3D анимэйшн түүх",
    titleEn: "3D animated story",
    format: "short_animation" as ContentFormat,
    dur: 60,
    art: "linear-gradient(135deg, #0e0b12 0%, #4d1424 55%, #8b5cf6 100%)",
    image: "/quick-starts/02-3d-story.jpg",
    promptMn: "Хөгжилтэй дүрүүдтэй, дулаан гэрэлтэй 3D анимэйшн богино түүх.",
    promptEn: "Playful stylized 3D animated short story with expressive characters.",
  },
  {
    id: "qs-music",
    titleMn: "Хөгжимт клип",
    titleEn: "Music film visual",
    format: "short_film" as ContentFormat,
    dur: 60,
    art: "linear-gradient(135deg, #0c0a10 0%, #3b1230 55%, #a78bfa 100%)",
    image: "/quick-starts/03-music.jpg",
    promptMn: "Өнгөний зохицол сайтай, удаан хэмнэлтэй хөгжмийн клипийн үзэгдэл.",
    promptEn: "Atmospheric music video visual sequence with moody blue and warm copper tones.",
  },
  {
    id: "qs-arch",
    titleMn: "Архитектур ба интерьэр",
    titleEn: "Luxury architecture",
    format: "brand_ad" as ContentFormat,
    dur: 30,
    art: "linear-gradient(135deg, #100c11 0%, #521322 52%, #f04c5e 100%)",
    image: "/quick-starts/04-architecture.jpg",
    promptMn: "Нарны туяанд гялалзах орчин үеийн уран барилга, интерьэрийн тайван дүрс.",
    promptEn: "Serene architectural showcase with golden daylight reflections and smooth dolly moves.",
  },
  {
    id: "qs-product",
    titleMn: "Барааны 360° клип",
    titleEn: "Exploded product showcase",
    format: "commercial_ad" as ContentFormat,
    dur: 30,
    art: "linear-gradient(135deg, #0b0a0d 0%, #3d101c 56%, #c81e32 100%)",
    image: "/quick-starts/05-product.jpg",
    promptMn: "Бүтээгдэхүүний бүтэц, чанарыг студийн цэвэр гэрлээр харуулах клип.",
    promptEn: "Studio macro product showcase highlighting precision materials and clean lighting.",
  },
  {
    id: "qs-ugc",
    titleMn: "Бодит гар утасны бичлэг",
    titleEn: "Authentic creator spot",
    format: "ugc" as ContentFormat,
    dur: 30,
    art: "linear-gradient(135deg, #120b14 0%, #5b1628 54%, #9333ea 100%)",
    image: "/quick-starts/06-ugc.jpg",
    promptMn: "Энгийн, дотно өнгө аястай гар утасны мэт бүтээгдэхүүн туршсан бичлэг.",
    promptEn: "Warm authentic creator handheld testimonial clip in natural daylight.",
  },
] as const;

function Ic({ d, size = 15 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export function DirectorModeView({
  directing,
  latestMasterUrl = null,
  assembling = false,
  expandingChapterId = null,
  onStartDirector,
  onExpandChapter,
  onAssembleChapter,
  onAssembleFinal,
  onStitchMaster,
  onScanStatus,
}: {
  directing: boolean;
  latestMasterUrl?: string | null;
  assembling?: boolean;
  expandingChapterId?: string | null;
  onStartDirector: (
    prompt: string,
    format?: ContentFormat,
    options?: {
      targetDuration?: number;
      uploadedScript?: string;
      conversationMemory?: string;
      stayInDirector?: boolean;
    },
  ) => Promise<void>;
  onExpandChapter: (chapterId: string) => Promise<void>;
  onAssembleChapter: (chapterId: string) => Promise<void>;
  onAssembleFinal: () => Promise<void>;
  onStitchMaster: () => Promise<void>;
  onScanStatus: (phase: UploadScanPhase) => void;
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const project = useActiveProject();
  const projectsList = useProjects((s) => s.projects);
  const setActiveProject = useProjects((s) => s.setActiveProject);
  const createProject = useProjects((s) => s.createProject);
  const updateActiveProject = useProjects((s) => s.updateActiveProject);
  const runMode = useWorkspace((s) => s.runMode);
  const setRunMode = useWorkspace((s) => s.setRunMode);
  const directorCanvasOpen = useWorkspace((s) => s.directorCanvasOpen);
  const setDirectorCanvasOpen = useWorkspace((s) => s.setDirectorCanvasOpen);

  const directorSessions = useAgentHandoff((s) => s.directorSessions);
  const setActiveDirectorSessionId = useAgentHandoff((s) => s.setActiveDirectorSessionId);
  const deleteDirectorSession = useAgentHandoff((s) => s.deleteDirectorSession);
  const [showAllDirHistory, setShowAllDirHistory] = useState(false);

  const savedDirectorSessions = [...directorSessions]
    .filter((s) => s.feed.some((m) => m.role === "user"))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  function resumeDirectorHistorySession(sess: PersistedDirectorSession) {
    setActiveDirectorSessionId(sess.id);
    if (projectsList.some((p) => p.id === sess.projectId)) {
      setActiveProject(sess.projectId);
    }
    setPendingIdea(null);
    setDirectorCanvasOpen(true);
  }

  const projectShots = useStoryboard((s) => s.shotsByProject[project.id] ?? EMPTY_SHOTS);
  const projectChapters = useChapters((s) => s.chaptersByProject[project.id] ?? EMPTY_CHAPTERS);
  const [pendingIdea, setPendingIdea] = useState<{
    id: string;
    prompt: string;
    script?: string;
    targetDuration: number;
    conversationMemory?: string;
    lockedStyle?: LockedVisualStyle;
  } | null>(null);

  const directorMemory = useAgentHandoff((s) => s.directorMemory);
  const pendingDirectorLaunch = useAgentHandoff((s) => s.pendingDirectorLaunch);
  const consumeDirectorLaunch = useAgentHandoff((s) => s.consumeDirectorLaunch);
  const consumedDirectorLaunchIdRef = useRef<string | null>(null);

  const [prompt, setPrompt] = useState(
    () => directorMemory?.briefSummary || "",
  );
  const [presetIdx, setPresetIdx] = useState(0);
  const [targetDur, setTargetDur] = useState<number>(
    directorMemory?.suggestedDurationSec ??
      (project.targetDuration >= 15 ? project.targetDuration : 60),
  );
  const [userPickedDur, setUserPickedDur] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [durOpen, setDurOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [attachedScript, setAttachedScript] = useState<{ name: string; text: string } | null>(null);
  const [activeStyleCat, setActiveStyleCat] = useState<VisualStyleCategoryId | "all">("all");
  const [selectedStyle, setSelectedStyle] = useState<VisualStyleItem | null>(null);
  const [selectedTemplateFormat, setSelectedTemplateFormat] = useState<ContentFormat | null>(null);
  const heroRef = useRef<HTMLElement>(null);

  const visibleStyleCategories =
    activeStyleCat === "all"
      ? VISUAL_STYLE_CATEGORIES
      : VISUAL_STYLE_CATEGORIES.filter((c) => c.id === activeStyleCat);

  function handleSelectVisualStyle(style: VisualStyleItem) {
    setSelectedStyle(style);
    const locked: LockedVisualStyle = {
      styleId: style.id,
      titleEn: style.titleEn,
      titleMn: style.titleMn,
      directive: style.descEn,
      ...(style.references ? { references: style.references } : {}),
      lockedByUser: true,
    };
    const nextDur = userPickedDur ? targetDur : style.defaultDur;
    if (!userPickedDur) {
      setTargetDur(style.defaultDur);
    }
    updateActiveProject({
      format: style.format,
      targetDuration: nextDur,
      lockedStyle: locked,
    });
    useChapters.getState().patchWorldLock(project.id, {
      styleNote: compileLockedStyleDirective(locked),
    });
    useAgentMemory.getState().recordVisualPreference(style.titleEn);
    setPrompt((prev) => {
      const trimmed = prev.trim();
      const prevWasAutoDirective = VISUAL_STYLE_CATEGORIES.some((cat) =>
        cat.items.some(
          (item) =>
            trimmed === item.promptDirectiveMn || trimmed === item.promptDirectiveEn,
        ),
      );
      if (!trimmed || prevWasAutoDirective) {
        return mn ? style.promptDirectiveMn : style.promptDirectiveEn;
      }
      return prev;
    });
    heroRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const activePresets = DIRECTOR_PRESET_SETS[presetIdx % DIRECTOR_PRESET_SETS.length]!;
  const durLabel =
    DIRECTOR_DURATIONS.find((d) => d.sec === targetDur)?.[mn ? "labelMn" : "labelEn"] ??
    `${targetDur}${mn ? "с" : "s"}`;

  function launchIdeaIntoDirectorCanvas(params: {
    rawPrompt: string;
    scriptText?: string;
    durationSec?: number;
    formatOverride?: ContentFormat;
  }) {
    const rawPrompt = params.rawPrompt.trim();
    if (!rawPrompt || directing) return;

    const effectiveDuration =
      typeof params.durationSec === "number" && params.durationSec >= 15
        ? params.durationSec
        : targetDur;
    const styleTitle = selectedStyle ? (mn ? selectedStyle.titleMn : selectedStyle.titleEn) : "";
    const alreadyMentionsStyle = selectedStyle
      ? rawPrompt.includes(selectedStyle.titleEn) || rawPrompt.includes(styleTitle)
      : true;
    const clean =
      selectedStyle && !alreadyMentionsStyle
        ? `${rawPrompt}\n\n[${mn ? "Дүрслэлийн хэв маяг" : "Visual Style"}: ${styleTitle} — ${mn ? selectedStyle.descMn : selectedStyle.descEn}]`
        : rawPrompt;

    // If the currently active project already has work, automatically create a fresh project
    // so the previous project stays safely saved in the Projects Library (Төслүүд).
    const activeHasWork = hasDirectorProjectWork(project);
    const derivedTitle = deriveProjectTitle(clean, mn);
    const preservedResolution: ProjectResolution = project.resolution ?? "1080p";
    const preservedDynamicRange: ProjectDynamicRange = project.dynamicRange ?? "standard";
    const preservedClipDuration = project.clipDuration ?? 5;
    const preservedAspectRatio = project.aspectRatio || "16:9";
    const resolvedLockedStyle: LockedVisualStyle | undefined = selectedStyle
      ? {
          styleId: selectedStyle.id,
          titleEn: selectedStyle.titleEn,
          titleMn: selectedStyle.titleMn,
          directive: selectedStyle.descEn,
          ...(selectedStyle.references ? { references: selectedStyle.references } : {}),
          lockedByUser: true,
        }
      : project.lockedStyle;
    const resolvedFormat =
      selectedStyle?.format ??
      params.formatOverride ??
      selectedTemplateFormat ??
      directorMemory?.suggestedFormat ??
      project.format;

    if (activeHasWork) {
      createProject(derivedTitle);
    } else if (project.name === "Шинэ төсөл" || project.name === "New Project") {
      updateActiveProject({ name: derivedTitle });
    }

    const mem = useAgentMemory.getState();
    mem.observeUserMessage(rawPrompt, "director", derivedTitle);
    mem.recordProjectActivity({
      kind: "project",
      title: derivedTitle,
      summary: rawPrompt.slice(0, 180),
      format: resolvedFormat,
      duration: effectiveDuration,
      visualStyle: resolvedLockedStyle ? resolvedLockedStyle.titleEn : undefined,
    });

    const nextActiveId = useProjects.getState().activeProjectId;
    updateActiveProject({
      targetDuration: effectiveDuration,
      resolution: preservedResolution,
      dynamicRange: preservedDynamicRange,
      clipDuration: preservedClipDuration,
      aspectRatio: preservedAspectRatio,
      concept: clean,
      ...(selectedStyle
        ? { format: selectedStyle.format }
        : params.formatOverride
          ? { format: params.formatOverride }
          : selectedTemplateFormat
            ? { format: selectedTemplateFormat }
            : directorMemory?.suggestedFormat
              ? { format: directorMemory.suggestedFormat }
              : {}),
      ...(resolvedLockedStyle ? { lockedStyle: resolvedLockedStyle } : {}),
    });
    if (resolvedLockedStyle) {
      useChapters.getState().patchWorldLock(nextActiveId, {
        styleNote: compileLockedStyleDirective(resolvedLockedStyle),
      });
    }
    const conversationMemory = formatMemoryForDirector(directorMemory) || undefined;
    // Never auto-generate scenes/videos on initial idea submit — enter Conversation -> Plan first!
    setPendingIdea({
      id: `idea-${Date.now().toString(36)}`,
      prompt: clean,
      script: params.scriptText || undefined,
      targetDuration: effectiveDuration,
      conversationMemory,
      ...(resolvedLockedStyle ? { lockedStyle: resolvedLockedStyle } : {}),
    });
    setPrompt("");
    setAttachedScript(null);
    setSelectedStyle(null);
    setDirectorCanvasOpen(true);
  }

  useEffect(() => {
    if (!pendingDirectorLaunch) return;
    if (consumedDirectorLaunchIdRef.current === pendingDirectorLaunch.id) return;
    consumedDirectorLaunchIdRef.current = pendingDirectorLaunch.id;
    const launch = consumeDirectorLaunch(pendingDirectorLaunch.id);
    if (!launch) return;
    launchIdeaIntoDirectorCanvas({
      rawPrompt: launch.prompt,
      scriptText: launch.uploadedScript,
      durationSec: launch.targetDuration,
      formatOverride: launch.format,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDirectorLaunch]);

  function handleSubmit() {
    const rawPrompt =
      prompt.trim() ||
      directorMemory?.briefSummary?.trim() ||
      attachedScript?.text.slice(0, 600).trim() ||
      "";
    if (!rawPrompt || directing) return;
    launchIdeaIntoDirectorCanvas({
      rawPrompt,
      scriptText: attachedScript?.text || undefined,
      durationSec: targetDur,
    });
  }

  async function handleAttach(file: File) {
    try {
      const uploaded = await uploadMedia(file, { onScanStatus });
      if (uploaded.category === "document") {
        setAttachedScript({ name: file.name, text: uploaded.extractedText?.trim() || "" });
        if (uploaded.extractedText && !prompt.trim()) {
          setPrompt(uploaded.extractedText.slice(0, 600));
        }
      }
    } catch {
      // Blocked or scan error surfaced via global banner
    }
  }

  function startDictation() {
    type SpeechRecCtor = new () => {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      start: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = mn ? "mn-MN" : "en-US";
      rec.interimResults = false;
      setListening(true);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
      };
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  }

  const hasDirectorWorkspace = projectShots.length > 0 || projectChapters.length > 0;

  if (directorCanvasOpen) {
    return (
      <DirectorStudioCanvas
        key={project.id}
        directing={directing}
        latestMasterUrl={latestMasterUrl}
        assembling={assembling}
        expandingChapterId={expandingChapterId}
        initialIdea={pendingIdea}
        onConsumeInitialIdea={() => setPendingIdea(null)}
        onStartDirector={onStartDirector}
        onExpandChapter={onExpandChapter}
        onAssembleChapter={onAssembleChapter}
        onAssembleFinal={onAssembleFinal}
        onStitchMaster={onStitchMaster}
        onScanStatus={onScanStatus}
        onBackToPrompt={() => {
          setPrompt("");
          setAttachedScript(null);
          setSelectedStyle(null);
          setDirectorCanvasOpen(false);
        }}
      />
    );
  }

  return (
    <div className="oa-dir-page">
      {/* Radiant Atmospheric Hero Panel (60% Obsidian Black / 30% Crimson Red / 10% Royal Purple) */}
      <section ref={heroRef} className="oa-dir-hero" aria-label={t.hub.navDirectorMode}>
        {hasDirectorWorkspace && (
          <button
            type="button"
            className="oa-resume-pill"
            onClick={() => setDirectorCanvasOpen(true)}
          >
            <span className="oa-resume-dot" aria-hidden="true" />
            <span>
              {mn
                ? `Өмнөх төслөө үргэлжлүүлэх: ${project.name} (${projectShots.length > 0 ? `${projectShots.length} үзэгдэл` : `${projectChapters.length} бүлэг`})`
                : `Resume previous project: ${project.name} (${projectShots.length > 0 ? `${projectShots.length} scenes` : `${projectChapters.length} chapters`})`}
            </span>
            <span aria-hidden="true">→</span>
          </button>
        )}
        <h1 className="oa-dir-title">
          {mn ? (
            <>
              Хүссэн бичлэгийг тань <span className="oa-hero-muted">хамтдаа урлъя.</span>
            </>
          ) : (
            <>
              Vibe Direct <span className="oa-hero-muted">Your Next Video</span>
            </>
          )}
        </h1>
        <p className="oa-dir-sub">
          {mn
            ? "Хиймэл оюун ухаант найруулагчтай ярилцаад бүлэг, дүр, үзэгдэл, видео хүртэл бүтээ."
            : "Create videos by chatting with AI."}
        </p>

        {/* Central Deep-Obsidian Composer Box */}
        <div className="oa-dir-composer">
          {selectedStyle && (
            <div className="oa-selected-style-chip">
              <img
                src={selectedStyle.image}
                alt={mn ? selectedStyle.titleMn : selectedStyle.titleEn}
                className="oa-selected-style-thumb"
              />
              <span className="oa-selected-style-lbl">
                {mn ? "Сонгосон хэв маяг:" : "Visual style:"}
              </span>
              <span className="oa-selected-style-name">
                {mn ? selectedStyle.titleMn : selectedStyle.titleEn}
              </span>
              <button
                type="button"
                className="kl-icon-ghost"
                aria-label={mn ? "Хэв маягийг арилгах" : "Clear visual style"}
                onClick={() => {
                  setSelectedStyle(null);
                  updateActiveProject({ lockedStyle: undefined });
                  useChapters.getState().patchWorldLock(project.id, { styleNote: "" });
                }}
              >
                ×
              </button>
            </div>
          )}

          {attachedScript && (
            <div className="kl-script-chip" style={{ marginBottom: 8 }}>
              <span className="kl-script-badge">{t.chapters.scriptAttached}</span>
              <span className="kl-script-name">{attachedScript.name}</span>
              <button
                type="button"
                className="kl-icon-ghost"
                onClick={() => setAttachedScript(null)}
              >
                ×
              </button>
            </div>
          )}

          <textarea
            rows={3}
            className="oa-dir-textarea"
            aria-label="Director prompt"
            placeholder={
              mn
                ? "Санаагаа энгийн үгээр бичнэ үү… (2+ мин сонговол бүлэглэн төлөвлөнө)"
                : "Describe your video idea or paste a script… (2+ min activates Chapter Mode)"
            }
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSubmit();
              }
            }}
          />

          <div className="oa-dir-bar">
            <div className="oa-chat-bar-left">
              <AttachmentMenuButton
                direction="down"
                align="left"
                onSelectFile={(f) => void handleAttach(f)}
              />

              <button
                type="button"
                className="oa-inline-pill"
                onClick={() => {
                  setDirectorCanvasOpen(true);
                }}
              >
                <span>{t.hub.openCanvas}</span>
              </button>
            </div>

            <div className="oa-chat-bar-right">
              {/* Render Options Button (Resolution · Dynamic Range · Duration · Ratio) */}
              <DirectorRenderOptionsButton
                mn={mn}
                resolution={project.resolution ?? "1080p"}
                dynamicRange={project.dynamicRange ?? "standard"}
                clipDuration={project.clipDuration ?? 5}
                aspectRatio={project.aspectRatio || "16:9"}
                direction="down"
                align="left"
                onChangeResolution={(res: ProjectResolution) =>
                  updateActiveProject({ resolution: res })
                }
                onChangeDynamicRange={(dr: ProjectDynamicRange) =>
                  updateActiveProject({ dynamicRange: dr })
                }
                onChangeClipDuration={(sec: number) =>
                  updateActiveProject({ clipDuration: sec })
                }
                onChangeAspectRatio={(ratio: ProjectAspectRatio) =>
                  updateActiveProject({ aspectRatio: ratio })
                }
              />

              {/* Lead Agent Model Picker (shared across Chat & Director Mode) */}
              <AgentModelPicker direction="down" />

              {/* Duration / Chapter Mode Pill */}
              <div className="kl-pop-wrap">
                <button
                  type="button"
                  className="oa-inline-pill"
                  data-chapter={targetDur >= 120}
                  onClick={() => {
                    setGuideOpen(false);
                    setDurOpen((v) => !v);
                  }}
                >
                  <span className="cm-mono">{durLabel}</span>
                  {targetDur >= 120 && <span className="oa-ch-mini">{t.chapters.modeLabel}</span>}
                  <Ic d="m6 9 6 6 6-6" size={12} />
                </button>
                {durOpen && (
                  <div className="kl-menu-pop kl-settings-pop">
                    <div className="kl-set-group">
                      <span className="kl-set-lbl">{t.chapters.durationLabel}</span>
                      <div className="kl-set-chips">
                        {DIRECTOR_DURATIONS.map((opt) => (
                          <button
                            key={opt.sec}
                            type="button"
                            className="kl-chip"
                            data-active={targetDur === opt.sec}
                            onClick={() => {
                              setUserPickedDur(true);
                              setTargetDur(opt.sec);
                              updateActiveProject({ targetDuration: opt.sec });
                              setDurOpen(false);
                            }}
                          >
                            {mn ? opt.labelMn : opt.labelEn}
                          </button>
                        ))}
                      </div>
                      <span className="kl-menu-desc" style={{ marginTop: 4 }}>
                        {t.chapters.chapterModeHint}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Guide me / Ask first pill */}
              <div className="kl-pop-wrap">
                <button
                  type="button"
                  className="oa-inline-pill"
                  onClick={() => {
                    setDurOpen(false);
                    setGuideOpen((v) => !v);
                  }}
                >
                  <span>{runMode === "ask" ? (mn ? "Намайг хөтөл" : "Guide me") : t.hub.runDirect}</span>
                  <Ic d="m6 9 6 6 6-6" size={12} />
                </button>
                {guideOpen && (
                  <div className="kl-menu-pop kl-menu-wide">
                    <button
                      type="button"
                      className="kl-menu-item kl-menu-stack"
                      data-selected={runMode === "ask"}
                      onClick={() => {
                        setRunMode("ask");
                        setGuideOpen(false);
                      }}
                    >
                      <span className="kl-menu-title">{mn ? "Намайг хөтөл" : "Guide me"}</span>
                      <span className="kl-menu-desc">{t.hub.runAskDesc}</span>
                    </button>
                    <button
                      type="button"
                      className="kl-menu-item kl-menu-stack"
                      data-selected={runMode === "direct"}
                      onClick={() => {
                        setRunMode("direct");
                        setGuideOpen(false);
                      }}
                    >
                      <span className="kl-menu-title">{t.hub.runDirect}</span>
                      <span className="kl-menu-desc">{t.hub.runDirectDesc}</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                className="oa-circle-btn"
                data-listening={listening}
                aria-label={t.hub.voiceInput}
                onClick={startDictation}
              >
                <Ic d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" size={15} />
              </button>

              <button
                type="button"
                className="oa-send-circle oa-send-accent"
                disabled={(!prompt.trim() && !attachedScript?.text) || directing}
                aria-label={t.hub.startDirecting}
                title={directing ? t.hub.planningNow : t.hub.startDirecting}
                onClick={() => void handleSubmit()}
              >
                {directing ? (
                  <span className="cm-mono" style={{ fontSize: 11 }}>…</span>
                ) : (
                  <Ic d="M12 19V5M5 12l7-7 7 7" size={16} />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* 3 Crisp Alabaster-White Preset Pills + Shuffle */}
        <div className="oa-dir-presets">
          {activePresets.map((p) => (
            <button
              key={p.labelEn}
              type="button"
              className="oa-white-pill"
              onClick={() => {
                setPrompt(mn ? p.promptMn : p.promptEn);
                setTargetDur(p.dur);
                updateActiveProject({ format: p.format, targetDuration: p.dur });
              }}
            >
              <span>{mn ? p.labelMn : p.labelEn}</span>
              <span aria-hidden="true">↗</span>
            </button>
          ))}
          <button
            type="button"
            className="oa-white-shuffle"
            title={mn ? "Өөр санаа" : "Shuffle ideas"}
            aria-label={mn ? "Өөр санаа" : "Shuffle ideas"}
            onClick={() => setPresetIdx((i) => i + 1)}
          >
            <Ic d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" size={14} />
          </button>
        </div>

        {/* Resumable Director Chat History Strip */}
        {savedDirectorSessions.length > 0 && (
          <div className="oa-dir-history-strip">
            <div className="oa-dir-history-head">
              <span>
                {mn ? "Найруулагчийн ярилцлагын түүх" : "Director chat history"} (
                {savedDirectorSessions.length})
              </span>
              {savedDirectorSessions.length > 3 && (
                <button
                  type="button"
                  className="oa-recent-all-btn"
                  onClick={() => setShowAllDirHistory((v) => !v)}
                >
                  {showAllDirHistory
                    ? mn
                      ? "Хураах"
                      : "Show less"
                    : mn
                      ? `Бүгдийг харах (${savedDirectorSessions.length})`
                      : `View all (${savedDirectorSessions.length})`}
                </button>
              )}
            </div>
            <div className="oa-dir-history-grid">
              {(showAllDirHistory
                ? savedDirectorSessions.slice(0, 12)
                : savedDirectorSessions.slice(0, 3)
              ).map((sess) => {
                const lastMsg =
                  [...sess.feed].reverse().find((m) => m.id !== "welcome") ??
                  sess.feed[sess.feed.length - 1];
                const projName = projectsList.find((p) => p.id === sess.projectId)?.name;
                return (
                  <div key={sess.id} className="oa-dir-history-card">
                    <button
                      type="button"
                      className="oa-dir-history-card-btn"
                      onClick={() => resumeDirectorHistorySession(sess)}
                    >
                      <div className="oa-dir-history-card-top">
                        <span className="oa-dir-history-card-title">{sess.title}</span>
                        {projName && (
                          <span className="oa-dir-history-proj-tag">{projName}</span>
                        )}
                      </div>
                      {lastMsg && (
                        <p className="oa-dir-history-card-snip">
                          {lastMsg.text.replace(/\s+/g, " ").slice(0, 78)}
                        </p>
                      )}
                      <span className="oa-dir-history-card-cta">
                        {mn ? "Ярилцлагаа үргэлжлүүлэх →" : "Continue conversation →"}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="oa-history-mini-btn oa-history-del-btn oa-dir-history-del"
                      title={mn ? "Устгах" : "Delete"}
                      aria-label={mn ? "Устгах" : "Delete"}
                      onClick={() => deleteDirectorSession(sess.id)}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Quick Starts Visual Row (matches Image 2 bottom) */}
      <section className="oa-qs-section" aria-label={mn ? "Хурдан эхлэл" : "Quick Starts"}>
        <h2 className="oa-qs-heading">{mn ? "Хурдан эхлэл" : "Quick Starts"}</h2>
        <div className="oa-qs-grid">
          {QUICK_STARTS.map((card) => (
            <button
              key={card.id}
              type="button"
              className="oa-qs-card"
              onClick={() => {
                setPrompt(mn ? card.promptMn : card.promptEn);
                setTargetDur(card.dur);
                setSelectedTemplateFormat(card.format);
              }}
            >
              <div className="oa-qs-art" style={{ background: card.art }}>
                <img
                  src={card.image}
                  alt={mn ? card.titleMn : card.titleEn}
                  className="oa-qs-img"
                  loading="lazy"
                  decoding="async"
                />
                <span className="oa-qs-scrim" aria-hidden="true" />
                {"badgeMn" in card && (
                  <span className="oa-qs-badge">{mn ? card.badgeMn : card.badgeEn}</span>
                )}
                <span className="oa-qs-title">{mn ? card.titleMn : card.titleEn}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Categorized Visual Styles Showcase */}
      <section
        className="oa-styles-section"
        aria-label={mn ? "Дүрслэлийн хэв маяг" : "Visual Styles"}
      >
        <div className="oa-styles-head">
          <div className="oa-styles-title-wrap">
            <h2 className="oa-qs-heading">
              {mn ? "Дүрслэлийн хэв маяг" : "Visual Styles"}
            </h2>
            <span className="oa-styles-total-badge">
              {VISUAL_STYLE_CATEGORIES.reduce((acc, c) => acc + c.items.length, 0)}{" "}
              {mn ? "хэв маяг" : "styles"}
            </span>
          </div>
          <p className="oa-styles-sub">
            {mn
              ? "Ангилал бүрээр дүрслэлийн хэв маягаа сонгоод найруулагчийн зохиолдоо шууд ашиглаарай."
              : "Browse curated visual directions by category and apply any style straight to your Director brief."}
          </p>
        </div>

        {/* Category Filter Tabs */}
        <div
          className="oa-styles-tabs"
          role="tablist"
          aria-label={mn ? "Дүрслэлийн ангилал" : "Visual style categories"}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeStyleCat === "all"}
            className="oa-style-tab"
            data-active={activeStyleCat === "all"}
            onClick={() => setActiveStyleCat("all")}
          >
            <span>{mn ? "Бүх ангилал" : "All Categories"}</span>
            <span className="oa-style-tab-count">
              {VISUAL_STYLE_CATEGORIES.reduce((acc, c) => acc + c.items.length, 0)}
            </span>
          </button>
          {VISUAL_STYLE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={activeStyleCat === cat.id}
              className="oa-style-tab"
              data-active={activeStyleCat === cat.id}
              onClick={() => setActiveStyleCat(cat.id)}
            >
              <span>{mn ? cat.labelMn : cat.labelEn}</span>
              <span className="oa-style-tab-count">{cat.items.length}</span>
            </button>
          ))}
        </div>

        {/* Grouped Categories */}
        <div className="oa-styles-groups">
          {visibleStyleCategories.map((cat) => (
            <div key={cat.id} className="oa-style-group">
              <div className="oa-style-group-head">
                <div className="oa-style-group-title-row">
                  <span className="oa-style-group-bar" aria-hidden="true" />
                  <h3 className="oa-style-group-title">
                    {mn ? cat.labelMn : cat.labelEn}
                  </h3>
                  <span className="oa-style-group-count">
                    {cat.items.length} {mn ? "төрөл" : "styles"}
                  </span>
                </div>
                <p className="oa-style-group-sub">
                  {mn ? cat.subtitleMn : cat.subtitleEn}
                </p>
              </div>

              <div className="oa-style-list">
                {cat.items.map((item) => {
                  const isSelected = selectedStyle?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="oa-style-row"
                      data-selected={isSelected}
                      onClick={() => handleSelectVisualStyle(item)}
                    >
                      <div className="oa-style-thumb-wrap">
                        <img
                          src={item.image}
                          alt={mn ? item.titleMn : item.titleEn}
                          className="oa-style-thumb"
                          loading="lazy"
                          decoding="async"
                        />
                        {isSelected && (
                          <span className="oa-style-selected-tag">
                            {mn ? "Сонгосон" : "Selected"}
                          </span>
                        )}
                      </div>

                      <div className="oa-style-body">
                        <div className="oa-style-title-line">
                          <span className="oa-style-num">{item.number}.</span>
                          <span className="oa-style-name">
                            {mn ? item.titleMn : item.titleEn}
                          </span>
                        </div>

                        <p className="oa-style-desc">
                          {mn ? item.descMn : item.descEn}
                        </p>

                        <div className="oa-style-meta">
                          <span className="oa-style-best">
                            <strong>{mn ? "Тохиромжтой:" : "Best for:"}</strong>{" "}
                            {mn ? item.bestForMn : item.bestForEn}
                          </span>
                          {item.references && (
                            <span className="oa-style-ref-pill">
                              {mn ? "Жишиг:" : "Ref:"} {item.references}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
