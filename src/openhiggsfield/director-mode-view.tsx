"use client";

import { useState } from "react";

import { EMPTY_CHAPTERS, useChapters } from "@/generation/stores/chapters";
import {
  formatMemoryForDirector,
  useAgentHandoff,
} from "@/generation/stores/handoff";
import { useActiveProject, useProjects, type ContentFormat } from "@/generation/stores/projects";
import { EMPTY_SHOTS, useStoryboard } from "@/generation/stores/storyboard";
import { useWorkspace } from "@/generation/stores/workspace";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

import { AgentModelPicker } from "./agent-model-picker";
import { AttachmentMenuButton } from "./attachment-menu-button";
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
    art: "linear-gradient(135deg, #2b241d 0%, #5c3a21 48%, #e39a5c 100%)",
    promptMn: "Бизнесийн үнэ цэнийг тодорхой, итгэлтэй харуулах богино танилцуулга видео найруулъя.",
    promptEn: "Direct a clean modern business showcase video highlighting core value.",
  },
  {
    id: "qs-3d",
    titleMn: "3D анимэйшн түүх",
    titleEn: "3D animated story",
    format: "short_animation" as ContentFormat,
    dur: 60,
    art: "linear-gradient(135deg, #211c1a 0%, #7d4e31 55%, #d6b89e 100%)",
    promptMn: "Хөгжилтэй дүрүүдтэй, дулаан гэрэлтэй 3D анимэйшн богино түүх.",
    promptEn: "Playful stylized 3D animated short story with expressive characters.",
  },
  {
    id: "qs-music",
    titleMn: "Хөгжимт клип",
    titleEn: "Music film visual",
    format: "short_film" as ContentFormat,
    dur: 60,
    art: "linear-gradient(135deg, #161922 0%, #3a4f66 55%, #c98a5b 100%)",
    promptMn: "Өнгөний зохицол сайтай, удаан хэмнэлтэй хөгжмийн клипийн үзэгдэл.",
    promptEn: "Atmospheric music video visual sequence with moody blue and warm copper tones.",
  },
  {
    id: "qs-arch",
    titleMn: "Архитектур ба интерьэр",
    titleEn: "Luxury architecture",
    format: "brand_ad" as ContentFormat,
    dur: 30,
    art: "linear-gradient(135deg, #1b222a 0%, #4d433b 52%, #e8dfd5 100%)",
    promptMn: "Нарны туяанд гялалзах орчин үеийн уран барилга, интерьэрийн тайван дүрс.",
    promptEn: "Serene architectural showcase with golden daylight reflections and smooth dolly moves.",
  },
  {
    id: "qs-product",
    titleMn: "Барааны 360° клип",
    titleEn: "Exploded product showcase",
    format: "commercial_ad" as ContentFormat,
    dur: 30,
    art: "linear-gradient(135deg, #191a1e 0%, #463c35 55%, #f0ebe5 100%)",
    promptMn: "Бүтээгдэхүүний бүтэц, чанарыг студийн цэвэр гэрлээр харуулах клип.",
    promptEn: "Studio macro product showcase highlighting precision materials and clean lighting.",
  },
  {
    id: "qs-ugc",
    titleMn: "Амьд гар утасны бичлэг",
    titleEn: "Authentic creator spot",
    format: "ugc" as ContentFormat,
    dur: 30,
    art: "linear-gradient(135deg, #272220 0%, #6e4f3b 55%, #e6cfc0 100%)",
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

function deriveProjectTitle(rawPrompt: string, mn: boolean): string {
  const oneLine = rawPrompt.replace(/\s+/g, " ").trim();
  if (!oneLine) return mn ? "Шинэ төсөл" : "New Project";
  if (oneLine.length <= 40) return oneLine;
  const cut = oneLine.slice(0, 40).replace(/\s+\S*$/, "").trim();
  return `${cut || oneLine.slice(0, 36)}…`;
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
  const createProject = useProjects((s) => s.createProject);
  const updateActiveProject = useProjects((s) => s.updateActiveProject);
  const runMode = useWorkspace((s) => s.runMode);
  const setRunMode = useWorkspace((s) => s.setRunMode);

  const projectShots = useStoryboard((s) => s.shotsByProject[project.id] ?? EMPTY_SHOTS);
  const projectChapters = useChapters((s) => s.chaptersByProject[project.id] ?? EMPTY_CHAPTERS);
  const [showBriefHero, setShowBriefHero] = useState(false);
  const [forceCanvas, setForceCanvas] = useState(false);
  const [pendingIdea, setPendingIdea] = useState<{
    id: string;
    prompt: string;
    script?: string;
    targetDuration: number;
    conversationMemory?: string;
  } | null>(null);

  const directorMemory = useAgentHandoff((s) => s.directorMemory);

  const [prompt, setPrompt] = useState(
    () => directorMemory?.briefSummary || "",
  );
  const [presetIdx, setPresetIdx] = useState(0);
  const [targetDur, setTargetDur] = useState<number>(
    directorMemory?.suggestedDurationSec ??
      (project.targetDuration >= 15 ? project.targetDuration : 60),
  );
  const [guideOpen, setGuideOpen] = useState(false);
  const [durOpen, setDurOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [attachedScript, setAttachedScript] = useState<{ name: string; text: string } | null>(null);

  const activePresets = DIRECTOR_PRESET_SETS[presetIdx % DIRECTOR_PRESET_SETS.length]!;
  const durLabel =
    DIRECTOR_DURATIONS.find((d) => d.sec === targetDur)?.[mn ? "labelMn" : "labelEn"] ??
    `${targetDur}${mn ? "с" : "s"}`;

  function handleSubmit() {
    const clean =
      prompt.trim() ||
      directorMemory?.briefSummary?.trim() ||
      attachedScript?.text.slice(0, 600).trim() ||
      "";
    if (!clean || directing) return;

    // If the currently active project already has work, automatically create a fresh project
    // so the previous project stays safely saved in the Projects Library (Төслүүд).
    const activeHasWork =
      projectShots.length > 0 ||
      projectChapters.length > 0 ||
      Boolean(project.concept?.trim());
    if (activeHasWork) {
      createProject(deriveProjectTitle(clean, mn));
    } else if (project.name === "Шинэ төсөл" || project.name === "New Project") {
      updateActiveProject({ name: deriveProjectTitle(clean, mn) });
    }

    updateActiveProject({
      targetDuration: targetDur,
      concept: clean,
      ...(directorMemory?.suggestedFormat ? { format: directorMemory.suggestedFormat } : {}),
    });
    const conversationMemory = formatMemoryForDirector(directorMemory) || undefined;
    // Never auto-generate scenes/videos on initial idea submit — enter Conversation -> Plan first!
    setPendingIdea({
      id: `idea-${Date.now().toString(36)}`,
      prompt: clean,
      script: attachedScript?.text || undefined,
      targetDuration: targetDur,
      conversationMemory,
    });
    setPrompt("");
    setAttachedScript(null);
    setForceCanvas(true);
    setShowBriefHero(false);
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

  if ((hasDirectorWorkspace || forceCanvas) && !showBriefHero) {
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
          setShowBriefHero(true);
          setForceCanvas(false);
        }}
      />
    );
  }

  return (
    <div className="oa-dir-page">
      {/* Radiant Atmospheric Hero Panel (matches Image 2, styled in Cognac Bronze & Crisp White) */}
      <section className="oa-dir-hero" aria-label={t.hub.navDirectorMode}>
        <h1 className="oa-dir-title">
          {mn ? (
            <>
              Дараагийн видеогоо <span className="oa-hero-muted">шууд найруул</span>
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
                  if (showBriefHero && hasDirectorWorkspace) {
                    const count = useProjects.getState().projects.length + 1;
                    createProject(mn ? `Шинэ төсөл ${count}` : `New Project ${count}`);
                  }
                  setForceCanvas(true);
                  setShowBriefHero(false);
                }}
              >
                <span>{t.hub.openCanvas}</span>
              </button>
            </div>

            <div className="oa-chat-bar-right">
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
                updateActiveProject({ format: card.format, targetDuration: card.dur });
              }}
            >
              <div className="oa-qs-art" style={{ background: card.art }}>
                {"badgeMn" in card && (
                  <span className="oa-qs-badge">{mn ? card.badgeMn : card.badgeEn}</span>
                )}
                <span className="oa-qs-title">{mn ? card.titleMn : card.titleEn}</span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
