"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { formatProviderError } from "@/generation/error-messages";
import {
  DEFAULT_MASTER_SETTINGS,
  DEFAULT_WORLD_LOCK,
  EMPTY_CHAPTERS,
  deriveChapterStatus,
  useChapters,
  type ProjectChapter,
} from "@/generation/stores/chapters";
import { useCinema } from "@/generation/stores/cinema";
import { useElements } from "@/generation/stores/elements";
import {
  useAgentHandoff,
  type PersistedDirectorSession,
} from "@/generation/stores/handoff";
import { compileAgentMemoryContext, useAgentMemory } from "@/generation/stores/memory";
import {
  aspectRatioToCss,
  compileLockedStyleDirective,
  resolveEffectiveAspectRatio,
  useActiveProject,
  useProjects,
  type ContentFormat,
  type LockedVisualStyle,
  type ProjectAspectRatio,
  type ProjectDynamicRange,
  type ProjectResolution,
} from "@/generation/stores/projects";
import { EMPTY_SHOTS, useStoryboard, type StoryboardShot } from "@/generation/stores/storyboard";
import { useWorkspace } from "@/generation/stores/workspace";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale } from "@/i18n";

import { DirectorAgentPane } from "./director/director-agent-pane";
import { DirectorOptionsBar } from "./director/director-options-bar";
import {
  VISUAL_ELEMENT_KINDS,
  buildShotRevisionPatch,
  deriveDirectorStage,
  findBestDirectorSession,
  formatClock,
  hasSubstantiveDirectorFeed,
  type DirectorFeedItem,
  type DirectorPlanProposal,
} from "./director/director-helpers";
import { ProjectVaultPane } from "./director/project-vault-pane";
import { SceneCommentDock } from "./director/scene-comment-dock";
import { useAgentProcessLog } from "./director/use-agent-process-log";
import { useDirectorCrew } from "./director/use-director-crew";
import { saveFile } from "./download";
import { VideoIcon } from "./icons";

export function DirectorStudioCanvas(props: {
  directing: boolean;
  latestMasterUrl: string | null;
  assembling: boolean;
  expandingChapterId: string | null;
  initialIdea?: {
    id: string;
    prompt: string;
    script?: string;
    targetDuration: number;
    conversationMemory?: string;
    lockedStyle?: LockedVisualStyle;
  } | null;
  onConsumeInitialIdea?: () => void;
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
  onBackToPrompt?: () => void;
}) {
  const {
    directing,
    latestMasterUrl,
    assembling,
    expandingChapterId,
    initialIdea,
    onConsumeInitialIdea,
    onStartDirector,
    onExpandChapter,
    onAssembleChapter,
    onAssembleFinal,
    onStitchMaster,
    onScanStatus,
    onBackToPrompt,
  } = props;

  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const project = useActiveProject();
  const projectsList = useProjects((s) => s.projects);
  const setActiveProject = useProjects((s) => s.setActiveProject);
  const updateActiveProject = useProjects((s) => s.updateActiveProject);
  const agentModelId = useWorkspace((s) => s.agentModelId);

  const directorSessions = useAgentHandoff((s) => s.directorSessions);
  const activeDirectorSessionId = useAgentHandoff((s) => s.activeDirectorSessionId);
  const setActiveDirectorSessionId = useAgentHandoff((s) => s.setActiveDirectorSessionId);
  const createDirectorSession = useAgentHandoff((s) => s.createDirectorSession);
  const updateDirectorSession = useAgentHandoff((s) => s.updateDirectorSession);
  const renameDirectorSession = useAgentHandoff((s) => s.renameDirectorSession);
  const deleteDirectorSession = useAgentHandoff((s) => s.deleteDirectorSession);

  const chapters = useChapters((s) => s.chaptersByProject[project.id] ?? EMPTY_CHAPTERS);
  const activeChapterId = useChapters((s) => s.activeChapterByProject[project.id] ?? null);
  const setActiveChapter = useChapters((s) => s.setActiveChapter);
  const worldLock = useChapters((s) => s.worldLockByProject[project.id] ?? DEFAULT_WORLD_LOCK);
  const setWorldLock = useChapters((s) => s.setWorldLock);
  const attachElementToWorld = useChapters((s) => s.attachElementToWorld);
  const masterSettings = useChapters(
    (s) => s.masterSettingsByProject[project.id] ?? DEFAULT_MASTER_SETTINGS,
  );

  const allShots = useStoryboard((s) => s.shotsByProject[project.id] ?? EMPTY_SHOTS);
  const updateShot = useStoryboard((s) => s.updateShot);

  const allElements = useElements((s) => s.elements);
  const addElement = useElements((s) => s.addElement);
  const updateElement = useElements((s) => s.updateElement);

  const filmSetup = useCinema((s) => s.filmSetup);
  const camera = useCinema((s) => s.camera);
  const colorPalette = useCinema((s) => s.colorPalette);
  const lighting = useCinema((s) => s.lighting);
  const presets = useMemo(
    () => ({ filmSetup, camera, colorPalette, lighting }),
    [filmSetup, camera, colorPalette, lighting],
  );

  const isChapterMode = chapters.length > 0;
  const [chapterFilter, setChapterFilter] = useState<string>("all");
  const activeChapter: ProjectChapter | undefined = useMemo(() => {
    if (!isChapterMode) return undefined;
    if (chapterFilter !== "all") {
      return chapters.find((c) => c.id === chapterFilter) ?? chapters[0];
    }
    return chapters.find((c) => c.id === activeChapterId) ?? chapters[0];
  }, [isChapterMode, chapterFilter, chapters, activeChapterId]);

  // Preserve chapter order while never silently dropping unattached shots
  const orderedAllShots = useMemo(() => {
    if (!isChapterMode) return allShots;
    const chapterIds = new Set(chapters.map((c) => c.id));
    const grouped = chapters.flatMap((ch) => allShots.filter((s) => s.chapterId === ch.id));
    const ungrouped = allShots.filter((s) => !s.chapterId || !chapterIds.has(s.chapterId));
    return ungrouped.length > 0 ? [...grouped, ...ungrouped] : grouped;
  }, [isChapterMode, chapters, allShots]);

  const visibleShots = useMemo(() => {
    if (!isChapterMode || chapterFilter === "all") return orderedAllShots;
    return allShots.filter((s) => s.chapterId === chapterFilter);
  }, [isChapterMode, chapterFilter, orderedAllShots, allShots]);

  const projectElements = useMemo(() => {
    const worldSet = new Set(worldLock.elementIds);
    return allElements.filter(
      (el) => !el.projectId || el.projectId === project.id || worldSet.has(el.id),
    );
  }, [allElements, project.id, worldLock.elementIds]);

  const missingVisualElements = useMemo(
    () => projectElements.filter((el) => VISUAL_ELEMENT_KINDS.has(el.kind) && !el.imageUrl),
    [projectElements],
  );

  const totalDurationSec = useMemo(
    () => orderedAllShots.reduce((acc, s) => acc + (s.duration || 6), 0),
    [orderedAllShots],
  );

  const [zoom, setZoom] = useState(100);
  const [vaultPref, setVaultPref] = useState<"auto" | "open" | "closed">("auto");
  const [agentOpen, setAgentOpen] = useState(true);
  const [selectedShotId, setSelectedShotId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [revisingShot, setRevisingShot] = useState(false);
  const [consulting, setConsulting] = useState(false);
  const coworkAbortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => {
      coworkAbortRef.current?.abort();
    };
  }, []);
  const stopCowork = useCallback(() => {
    coworkAbortRef.current?.abort();
    coworkAbortRef.current = null;
  }, []);
  const [agentInput, setAgentInput] = useState("");
  const [attachedFile, setAttachedFile] = useState<{ name: string; text?: string; url?: string } | null>(null);

  function makeWelcomeFeed(): DirectorFeedItem[] {
    const hasLegacyContext =
      Boolean(project.concept?.trim()) || orderedAllShots.length > 0 || chapters.length > 0;
    const conceptPreview = project.concept?.trim().slice(0, 180) || "";
    const text = hasLegacyContext
      ? mn
        ? `"${project.name}" төслийг үргэлжлүүлж байна.${orderedAllShots.length > 0 ? ` Самбарт ${orderedAllShots.length} үзэгдэл хадгалагдсан.` : ""}${conceptPreview ? `\nТөслийн гол санаа: "${conceptPreview}"` : ""}\nГолын самбар дээрх аль ч үзэгдэл дээр дарж засах эсвэл надаас үргэлжлүүлэн зөвлөгөө асуугаарай.`
        : `Resuming "${project.name}".${orderedAllShots.length > 0 ? ` ${orderedAllShots.length} scenes are saved on the canvas.` : ""}${conceptPreview ? `\nSaved brief: "${conceptPreview}"` : ""}\nClick any scene to edit it or continue directing right here.`
      : mn
        ? "Сайн байна уу. Би таны төслийн Хиймэл оюун ухаант найруулагч байна. Голын самбар дээрх аль ч үзэгдэл дээр дарж засварлах сэтгэгдэл бичээрэй — би яг тэр кадрыг өөрчилж шинэчилнэ."
        : "Welcome to Director Studio. Click any scene on the center canvas to leave an edit comment — I will revise and re-render that exact frame or clip.";
    return [
      {
        id: "welcome",
        role: "agent",
        text,
        ts: Date.now(),
      },
    ];
  }

  const [sessionId, setSessionId] = useState<string>(() => {
    if (initialIdea) return "";
    const store = useAgentHandoff.getState();
    const best = findBestDirectorSession(
      store.directorSessions,
      project.id,
      store.activeDirectorSessionId,
    );
    return best?.id ?? "";
  });

  const [feed, setFeed] = useState<DirectorFeedItem[]>(() => {
    if (sessionId) {
      const found = useAgentHandoff.getState().directorSessions.find((s) => s.id === sessionId);
      if (found && found.feed.length > 0) return found.feed;
    }
    return makeWelcomeFeed();
  });

  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;
  const feedRef = useRef(feed);
  feedRef.current = feed;
  const approvingPlanRef = useRef(false);
  const manualFreshSessionRef = useRef(false);

  // Adopt persisted conversation history automatically if /api/studio-state or localStorage
  // finishes hydrating after DirectorStudioCanvas mounted (without creating empty shells).
  useEffect(() => {
    if (initialIdea || manualFreshSessionRef.current) return;
    if (hasSubstantiveDirectorFeed(feedRef.current)) return;
    const best = findBestDirectorSession(
      directorSessions,
      project.id,
      activeDirectorSessionId,
    );
    if (best && hasSubstantiveDirectorFeed(best.feed)) {
      sessionIdRef.current = best.id;
      setSessionId(best.id);
      feedRef.current = best.feed;
      setFeed(best.feed);
      if (activeDirectorSessionId !== best.id) {
        setActiveDirectorSessionId(best.id);
      }
    }
  }, [
    activeDirectorSessionId,
    directorSessions,
    initialIdea,
    project.id,
    setActiveDirectorSessionId,
  ]);

  function syncFeedToSession(nextFeed: DirectorFeedItem[], userTextForTitle?: string) {
    const sid = sessionIdRef.current;
    const exists = sid
      ? useAgentHandoff.getState().directorSessions.some((s) => s.id === sid)
      : false;
    if (!exists) {
      if (!hasSubstantiveDirectorFeed(nextFeed)) return;
      manualFreshSessionRef.current = false;
      const created = createDirectorSession(
        project.id,
        userTextForTitle?.slice(0, 40) || project.name,
        nextFeed,
      );
      setSessionId(created.id);
      sessionIdRef.current = created.id;
      return;
    }
    updateDirectorSession(sid, (prev) => {
      const isGenericTitle =
        !prev.title ||
        prev.title === "Шинэ найруулга" ||
        prev.title === "Шинэ төсөл" ||
        prev.title === "New Project" ||
        prev.title.startsWith("Шинэ төсөл ");
      const nextTitle =
        isGenericTitle && userTextForTitle?.trim()
          ? userTextForTitle.trim().slice(0, 44)
          : prev.title;
      return { ...prev, title: nextTitle, feed: nextFeed };
    });
  }

  function commitFeed(nextFeed: DirectorFeedItem[], userTextForTitle?: string) {
    feedRef.current = nextFeed;
    setFeed(nextFeed);
    syncFeedToSession(nextFeed, userTextForTitle);
  }

  function pushFeed(
    role: "agent" | "user",
    text: string,
    shotTitle?: string,
    planProposal?: DirectorPlanProposal | null,
  ) {
    const next: DirectorFeedItem[] = [
      ...feedRef.current.slice(-39),
      {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        role,
        text,
        shotTitle,
        ...(planProposal ? { planProposal } : {}),
        ts: Date.now(),
      },
    ];
    commitFeed(next, role === "user" ? text : undefined);
  }

  function markPlanApproved(feedMsgId: string | undefined, approved: boolean) {
    if (!feedMsgId) return;
    const next = feedRef.current.map((m) =>
      m.id === feedMsgId ? { ...m, planApproved: approved } : m,
    );
    commitFeed(next);
  }

  function handleResumeDirectorSession(sess: PersistedDirectorSession) {
    const hasTargetProject = projectsList.some((p) => p.id === sess.projectId);
    if (!hasTargetProject) {
      handleStartFreshDirectorChat();
      pushFeed(
        "agent",
        mn
          ? "Энэ ярилцлагын төсөл устсан байгаа тул одоогийн төсөл дээр шинэ ярилцлага эхлүүллээ."
          : "That session's project was deleted, so a fresh conversation was started for the current project.",
      );
      return;
    }
    setActiveDirectorSessionId(sess.id);
    if (sess.projectId !== project.id) {
      setActiveProject(sess.projectId);
      return;
    }
    const nextFeed = sess.feed.length > 0 ? sess.feed : makeWelcomeFeed();
    setSessionId(sess.id);
    sessionIdRef.current = sess.id;
    feedRef.current = nextFeed;
    setFeed(nextFeed);
    setSelectedShotId(null);
  }

  function handleStartFreshDirectorChat() {
    manualFreshSessionRef.current = true;
    const freshFeed = makeWelcomeFeed();
    sessionIdRef.current = "";
    setSessionId("");
    feedRef.current = freshFeed;
    setFeed(freshFeed);
    setSelectedShotId(null);
  }

  function handleDeleteDirectorSession(id: string) {
    deleteDirectorSession(id);
    if (id === sessionIdRef.current) {
      const remaining = useAgentHandoff
        .getState()
        .directorSessions.find((s) => s.projectId === project.id);
      if (remaining) {
        const nextFeed = remaining.feed.length > 0 ? remaining.feed : makeWelcomeFeed();
        setSessionId(remaining.id);
        sessionIdRef.current = remaining.id;
        feedRef.current = nextFeed;
        setFeed(nextFeed);
      } else {
        handleStartFreshDirectorChat();
      }
    }
  }

  const consumedIdeaRef = useRef<string | null>(null);

  const resolution: ProjectResolution = project.resolution ?? "1080p";
  const dynamicRange: ProjectDynamicRange = project.dynamicRange ?? "standard";
  const clipDuration = project.clipDuration ?? 5;
  const effectiveAspectRatio = resolveEffectiveAspectRatio(project.aspectRatio, project.format);
  const frameCssAspectRatio = aspectRatioToCss(project.aspectRatio, project.format);
  const effectiveStyleNote = compileLockedStyleDirective(project.lockedStyle, worldLock.styleNote);

  const proc = useAgentProcessLog();
  const { syncKeyedStep } = proc;

  const crew = useDirectorCrew({
    projectId: project.id,
    projectName: project.name,
    projectConcept: project.concept || "",
    projectTargetDuration: project.targetDuration || 60,
    aspectRatio: effectiveAspectRatio,
    resolution,
    dynamicRange,
    lockedStyle: project.lockedStyle,
    mn,
    chapters,
    activeChapter,
    orderedAllShots,
    visibleShots,
    projectElements,
    missingVisualElements,
    presets,
    worldLock,
    updateShot,
    updateElement,
    pushFeed,
  });

  const selectedShot = useMemo(
    () => orderedAllShots.find((s) => s.id === selectedShotId) ?? null,
    [orderedAllShots, selectedShotId],
  );

  // Synchronize external & subagent crew stages into the ordered process timeline
  useEffect(() => {
    syncKeyedStep("directing", "planning_scenes", directing, {
      detail: project.name,
    });
  }, [directing, project.name, syncKeyedStep]);

  useEffect(() => {
    const chTitle = chapters.find((c) => c.id === expandingChapterId)?.title;
    syncKeyedStep("expanding", "expanding_chapter", Boolean(expandingChapterId), {
      detail: chTitle,
    });
  }, [chapters, expandingChapterId, syncKeyedStep]);

  useEffect(() => {
    const hasBgm = Boolean(project.bgmAudioUrl);
    syncKeyedStep("assembling", "assembling_video", assembling, {
      detail: hasBgm
        ? mn
          ? `Дэвсгэр хөгжим · ${resolution}`
          : `BGM mix · ${resolution}`
        : resolution,
    });
  }, [assembling, mn, project.bgmAudioUrl, resolution, syncKeyedStep]);

  useEffect(() => {
    const p = crew.progress;
    const isVoice = crew.crewStage === "voice";
    const isElements = crew.crewStage === "elements";
    const isKeyframes = crew.crewStage === "keyframes";
    const isVideos = crew.crewStage === "videos";

    syncKeyedStep("crew-voice", "text_to_speech", isVoice, {
      detail: p?.stage === "voice" ? p.currentLabel || undefined : undefined,
      completed: p?.stage === "voice" ? p.completed : undefined,
      total: p?.stage === "voice" ? p.total : undefined,
      warnings: p?.stage === "voice" ? p.warnings : undefined,
      errors: p?.stage === "voice" ? p.errors : undefined,
      cancelled: p?.stage === "voice" ? p.cancelled : undefined,
    });

    syncKeyedStep("crew-elements", "generating_references", isElements, {
      detail:
        p?.stage === "elements"
          ? [p.currentLabel, crew.imageModelLabel].filter(Boolean).join(" · ")
          : undefined,
      completed: p?.stage === "elements" ? p.completed : undefined,
      total: p?.stage === "elements" ? p.total : undefined,
      warnings: p?.stage === "elements" ? p.warnings : undefined,
      errors: p?.stage === "elements" ? p.errors : undefined,
      cancelled: p?.stage === "elements" ? p.cancelled : undefined,
    });

    syncKeyedStep("crew-keyframes", "generating_images", isKeyframes, {
      detail:
        p?.stage === "keyframes"
          ? [p.currentLabel, crew.imageModelLabel].filter(Boolean).join(" · ")
          : undefined,
      completed: p?.stage === "keyframes" ? p.completed : undefined,
      total: p?.stage === "keyframes" ? p.total : undefined,
      warnings: p?.stage === "keyframes" ? p.warnings : undefined,
      errors: p?.stage === "keyframes" ? p.errors : undefined,
      cancelled: p?.stage === "keyframes" ? p.cancelled : undefined,
    });

    syncKeyedStep("crew-videos", "generating_videos", isVideos, {
      detail:
        p?.stage === "videos"
          ? [p.currentLabel, crew.videoModelLabel].filter(Boolean).join(" · ")
          : undefined,
      completed: p?.stage === "videos" ? p.completed : undefined,
      total: p?.stage === "videos" ? p.total : undefined,
      warnings: p?.stage === "videos" ? p.warnings : undefined,
      errors: p?.stage === "videos" ? p.errors : undefined,
      cancelled: p?.stage === "videos" ? p.cancelled : undefined,
    });
  }, [crew.crewStage, crew.imageModelLabel, crew.progress, crew.videoModelLabel, syncKeyedStep]);

  const finalVideoUrl = masterSettings.masterVideoUrl || latestMasterUrl || null;

  const stats = useMemo(() => {
    const withSub = visibleShots.filter((s) => s.subtitle.trim().length > 0);
    const voiced = withSub.filter((s) => Boolean(s.voiceAudioUrl)).length;
    const keyframes = visibleShots.filter((s) => Boolean(s.keyframeUrl)).length;
    const unapproved = visibleShots.filter((s) => Boolean(s.keyframeUrl) && !s.keyframeApproved).length;
    const approvedReady = visibleShots.filter(
      (s) => s.keyframeApproved && Boolean(s.keyframeUrl) && !s.videoUrl,
    ).length;
    const videos = visibleShots.filter((s) => Boolean(s.videoUrl)).length;
    return {
      voiceTotal: withSub.length,
      voiced,
      pendingVoice: withSub.length - voiced,
      keyframes,
      pendingKeyframes: visibleShots.length - keyframes,
      unapproved,
      approvedReady,
      videos,
    };
  }, [visibleShots]);

  async function submitShotComment(target: StoryboardShot, rawComment: string) {
    const clean = rawComment.trim();
    if (!clean || revisingShot) return;
    setRevisingShot(true);
    const stepId = proc.beginStep("revising_shot", target.title);
    pushFeed("user", clean, target.title);
    setCommentText("");

    try {
      const res = await fetch("/api/director", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "revise_shot",
          agentModelId,
          agentMemory: compileAgentMemoryContext() || undefined,
          projectName: project.name,
          styleNote: effectiveStyleNote,
          lockedStyle: project.lockedStyle,
          elements: projectElements.map((e) => ({
            kind: e.kind,
            name: e.name,
            handle: e.handle,
            description: e.description,
          })),
          shot: {
            id: target.id,
            title: target.title,
            duration: target.duration,
            prompt: target.prompt,
            subtitle: target.subtitle,
            modelId: target.modelId,
          },
          comment: clean,
          locale,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        title?: string;
        duration?: number;
        prompt?: string;
        subtitle?: string;
        regenerateTarget?: "keyframe" | "video" | "voice";
        agentReplyMn?: string;
        agentReplyEn?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.prompt) {
        throw new Error(
          data?.error || (mn ? "Үзэгдэл засварлахад алдаа гарлаа." : "Failed to revise scene."),
        );
      }

      const patch = buildShotRevisionPatch(target, {
        title: data.title,
        duration: data.duration,
        prompt: data.prompt,
        subtitle: data.subtitle,
        regenerateTarget: data.regenerateTarget,
      });
      updateShot(project.id, target.id, patch);

      const reply = mn
        ? data.agentReplyMn || "Энэ үзэгдлийн найруулгыг шинэчиллээ."
        : data.agentReplyEn || "Scene direction updated.";
      pushFeed("agent", reply, data.title ?? target.title);
      proc.finishStep(stepId, "done", { detail: data.title ?? target.title });
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : mn ? "Засвар илгээхэд алдаа гарлаа." : "Revision failed.";
      proc.finishStep(stepId, "error", { errors: [errMsg] });
      pushFeed("agent", errMsg, target.title);
    } finally {
      setRevisingShot(false);
    }
  }

  async function handleAttachFile(file: File) {
    const isAudio =
      file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name);
    const stepId = proc.beginStep(isAudio ? "adding_bgm" : "analyzing_file", file.name);
    try {
      const up = await uploadMedia(file, { onScanStatus });
      if (isAudio) {
        updateActiveProject({ bgmAudioUrl: up.url });
        proc.finishStep(stepId, "done", { detail: file.name });
        pushFeed(
          "agent",
          mn
            ? `"${file.name}" аяыг төслийн дэвсгэр хөгжмөөр нэмлээ. Эцсийн видеог нэгтгэхэд ярианы дуутай автоматаар зохицуулан нийлүүлнэ.`
            : `Added "${file.name}" as project background music. It will be auto-ducked beneath dialogue during final assembly.`,
        );
        return;
      }
      setAttachedFile({
        name: file.name,
        text: up.extractedText?.trim() || undefined,
        url: up.url,
      });
      proc.finishStep(stepId, "done", { detail: file.name });
      pushFeed(
        "agent",
        mn
          ? `"${file.name}" файлыг хүлээн авлаа. Түүнтэй холбоотой заавраа бичээрэй.`
          : `Attached "${file.name}". Tell me how you'd like to use it.`,
      );
    } catch (err) {
      proc.finishStep(stepId, "error", {
        errors: [err instanceof Error ? err.message : file.name],
      });
      // Scan or upload error surfaced via global banner
    }
  }

  const sendCoworkTurn = useCallback(
    async (opts: {
      userText: string;
      scriptText?: string;
      conversationMemory?: string;
      targetDurationOverride?: number;
      lockedStyleOverride?: LockedVisualStyle;
      requestPlanNow?: boolean;
    }) => {
      const clean = opts.userText.trim();
      if (!clean) return;
      setConsulting(true);
      const stepId = proc.beginStep(
        opts.requestPlanNow ? "drafting_plan" : "preparing_reply",
      );
      pushFeed("user", clean);
      useAgentMemory.getState().observeUserMessage(clean, "director", project.name);

      const ctrl = new AbortController();
      coworkAbortRef.current = ctrl;
      try {
        const sceneListSummary = orderedAllShots
          .slice(0, 20)
          .map((s, i) => `${i + 1}. ${s.title} (${s.duration}с)`)
          .join(", ");

        const priorTurns = feedRef.current
          .filter((m) => m.id !== "welcome")
          .slice(-10)
          .map((m) => ({
            role: m.role === "user" ? ("user" as const) : ("assistant" as const),
            content: m.text,
          }));

        const res = await fetch("/api/director", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            mode: "cowork",
            agentModelId,
            agentMemory: compileAgentMemoryContext() || undefined,
            locale,
            projectName: project.name,
            format: project.format,
            aspectRatio: effectiveAspectRatio,
            resolution,
            dynamicRange,
            clipDuration,
            targetDuration: opts.targetDurationOverride ?? project.targetDuration,
            styleNote: compileLockedStyleDirective(
              opts.lockedStyleOverride ?? project.lockedStyle,
              worldLock.styleNote,
            ),
            lockedStyle: opts.lockedStyleOverride ?? project.lockedStyle,
            elements: projectElements.map((e) => ({
              kind: e.kind,
              name: e.name,
              handle: e.handle,
              description: e.description,
            })),
            existingScenesSummary: sceneListSummary || undefined,
            conversationMemory:
              opts.conversationMemory ||
              (priorTurns.length <= 1 && project.concept?.trim()
                ? `Saved Project Concept:\n${project.concept.trim()}`
                : undefined),
            script: opts.scriptText,
            requestPlanNow: Boolean(opts.requestPlanNow),
            audioContext: {
              hasBgm: Boolean(project.bgmAudioUrl),
              ttsSelection: crew.ttsModelLabel,
              ttsApproved: crew.ttsConfirmed,
              ttsSkipped: crew.ttsDisabledByUser,
            },
            messages: [...priorTurns, { role: "user" as const, content: clean }],
          }),
        });

        const data = (await res.json().catch(() => null)) as {
          phase?: "conversation" | "plan_ready";
          replyMn?: string;
          replyEn?: string;
          planProposal?: DirectorPlanProposal | null;
          error?: string;
        } | null;

        if (!res.ok || (!data?.replyMn && !data?.replyEn)) {
          throw new Error(
            data?.error || (mn ? "Найруулагч хариу өгч чадсангүй." : "Director Agent could not reply."),
          );
        }

        const reply = mn
          ? data.replyMn || data.replyEn || ""
          : data.replyEn || data.replyMn || "";
        pushFeed("agent", reply, undefined, data.planProposal ?? null);
        proc.finishStep(stepId, "done");
      } catch (err) {
        const aborted =
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError");
        if (aborted) {
          const msg = mn ? "Найруулагчийн хариу зогслоо." : "Director reply cancelled.";
          proc.finishStep(stepId, "cancelled");
          pushFeed("agent", msg);
        } else {
          const rawMsg =
            err instanceof Error ? err.message : mn ? "Холболтын алдаа гарлаа." : "Request failed.";
          const errMsg = formatProviderError(rawMsg, locale);
          proc.finishStep(stepId, "error", { errors: [errMsg] });
          pushFeed("agent", errMsg);
        }
      } finally {
        if (coworkAbortRef.current === ctrl) coworkAbortRef.current = null;
        setConsulting(false);
      }
    },
    [
      agentModelId,
      locale,
      mn,
      orderedAllShots,
      proc,
      effectiveAspectRatio,
      resolution,
      dynamicRange,
      clipDuration,
      project.bgmAudioUrl,
      project.format,
      project.lockedStyle,
      project.name,
      project.targetDuration,
      crew.ttsModelLabel,
      crew.ttsConfirmed,
      crew.ttsDisabledByUser,
      projectElements,
      worldLock.styleNote,
    ],
  );

  useEffect(() => {
    if (!initialIdea || consumedIdeaRef.current === initialIdea.id) return;
    consumedIdeaRef.current = initialIdea.id;
    onConsumeInitialIdea?.();
    void sendCoworkTurn({
      userText: initialIdea.prompt,
      scriptText: initialIdea.script,
      conversationMemory: initialIdea.conversationMemory,
      targetDurationOverride: initialIdea.targetDuration,
      lockedStyleOverride: initialIdea.lockedStyle,
    });
  }, [initialIdea, onConsumeInitialIdea, sendCoworkTurn]);

  /**
   * Explicit user permission gate: ONLY called when the user clicks
   * "Төлөвлөгөөг батлах — Үзэгдэл үүсгэх" on a Plan Proposal card.
   * Builds scenes on the canvas, persists styleNote into World Lock, and immediately
   * launches the Voice & Keyframe subagent crew (or opens the Image Model permission gate).
   */
  async function handleApprovePlan(plan: DirectorPlanProposal, feedMsgId?: string) {
    if (directing || consulting || crew.crewStage !== "idle" || approvingPlanRef.current) return;
    approvingPlanRef.current = true;

    try {
      // Enforce strict user creative sovereignty: NEVER allow a generated plan to overwrite
      // the user's chosen duration or locked visual style.
      const lockedTargetDuration =
        project.targetDuration >= 15 ? project.targetDuration : plan.targetDuration;
      const lockedStyleDirective = compileLockedStyleDirective(
        project.lockedStyle,
        plan.styleNote?.trim() || worldLock.styleNote,
      );

      updateActiveProject({
        targetDuration: lockedTargetDuration,
        concept: plan.briefForGeneration,
      });
      if (lockedStyleDirective) {
        setWorldLock(project.id, {
          ...worldLock,
          styleNote: lockedStyleDirective,
        });
      }

      // Auto-save every approved character, location, object/prop, and brand from the plan
      // directly into Дүр ба орчин under this exact project.
      if (Array.isArray(plan.elements) && plan.elements.length > 0) {
        const upsertEl = useElements.getState().upsertElementByHandle;
        for (const el of plan.elements) {
          if (!el.name?.trim()) continue;
          const saved = upsertEl({
            kind: el.kind,
            name: el.name.trim(),
            handle: el.handle?.trim() || el.name.trim(),
            description: el.description?.trim() || "",
            voiceActorId: el.voiceActorId,
            projectId: project.id,
            projectName: project.name,
            locked: true,
          });
          attachElementToWorld(project.id, saved.id);
        }
      }
      useAgentMemory.getState().recordProjectActivity({
        kind: "plan",
        title: plan.title || project.name,
        summary: plan.summary || plan.briefForGeneration.slice(0, 180),
        format: project.format,
        duration: lockedTargetDuration,
        visualStyle: project.lockedStyle?.titleEn || lockedStyleDirective || undefined,
      });

      const transcriptMemory = feedRef.current
        .filter((m) => m.id !== "welcome")
        .map((m) => `${m.role === "user" ? "User" : "Director"}: ${m.text}`)
        .join("\n");

      pushFeed(
        "agent",
        mn
          ? "Төлөвлөгөө батлагдлаа. Голын самбар дээр үзэгдлүүдийг бэлтгээд дэд агентуудыг шууд эхлүүлж байна..."
          : "Plan approved. Building your scenes on the canvas and launching production subagents...",
      );

      await onStartDirector(plan.briefForGeneration, project.format, {
        targetDuration: lockedTargetDuration,
        uploadedScript: plan.scriptOutline || undefined,
        conversationMemory: transcriptMemory || undefined,
        stayInDirector: true,
      });

      // Read fresh Zustand store state synchronously (avoiding stale React closures)
      const freshChapters = useChapters.getState().chaptersByProject[project.id] ?? EMPTY_CHAPTERS;
      let freshShots = useStoryboard.getState().shotsByProject[project.id] ?? EMPTY_SHOTS;

      // In long-video Chapter Mode (>= 2 min), automatically expand Chapter 1 so subagents can start
      if (freshChapters.length > 0 && freshShots.length === 0) {
        const firstCh = freshChapters[0]!;
        pushFeed(
          "agent",
          mn
            ? `${freshChapters.length} бүлэг төлөвлөгдлөө. "${firstCh.title}" эхний бүлгийн үзэгдлүүдийг задалж байна...`
            : `${freshChapters.length} chapters outlined. Expanding Chapter 1 ("${firstCh.title}") into scenes...`,
        );
        await onExpandChapter(firstCh.id);
        freshShots = useStoryboard.getState().shotsByProject[project.id] ?? EMPTY_SHOTS;
      }

      if (freshShots.length > 0) {
        await crew.runProductionKickoff(freshShots);
      }

      markPlanApproved(feedMsgId, true);
    } catch (err) {
      markPlanApproved(feedMsgId, false);
      const errMsg =
        err instanceof Error
          ? err.message
          : mn
            ? "Үзэгдэл эхлүүлэхэд алдаа гарлаа."
            : "Failed to launch production.";
      pushFeed(
        "agent",
        mn
          ? `${errMsg} Дээрх "Төлөвлөгөөг батлах" товчийг дахин дарж оролдоно уу.`
          : `${errMsg} You can click Approve Plan again to retry.`,
      );
    } finally {
      approvingPlanRef.current = false;
    }
  }

  /**
   * Non-destructive sidebar input:
   * - If a scene is selected, edits ONLY that exact scene via `revise_shot`.
   * - If no scene is selected, brainstorms and plans with the user via `mode: "cowork"`
   *   without ever wiping or auto-generating scenes/videos.
   */
  async function handleAgentSidebarSend() {
    const clean = agentInput.trim();
    if (!clean || consulting || revisingShot) return;
    const scriptText = attachedFile?.text;
    const mediaNote =
      attachedFile && !attachedFile.text
        ? mn
          ? `\n[Хавсаргасан медиа: ${attachedFile.name}]`
          : `\n[Attached media: ${attachedFile.name}]`
        : "";
    setAgentInput("");
    setAttachedFile(null);

    if (selectedShot) {
      const attachmentContext = scriptText
        ? `\n\n[Хавсаргасан файл: ${attachedFile?.name}]\n${scriptText.slice(0, 6000)}`
        : mediaNote;
      await submitShotComment(selectedShot, `${clean}${attachmentContext}`.trim());
      return;
    }

    await sendCoworkTurn({
      userText: `${clean}${mediaNote}`.trim(),
      scriptText,
    });
  }

  const isBusy = crew.crewStage !== "idle" || directing || revisingShot || consulting;
  const isVertical =
    effectiveAspectRatio === "9:16" ||
    effectiveAspectRatio === "3:4" ||
    effectiveAspectRatio === "4:5";
  const isUltrawide = effectiveAspectRatio === "21:9";

  const projectRenderedClips = useMemo(
    () => orderedAllShots.filter((s) => Boolean(s.videoUrl)),
    [orderedAllShots],
  );
  const projectKeyframes = useMemo(
    () => orderedAllShots.filter((s) => Boolean(s.keyframeUrl)),
    [orderedAllShots],
  );
  const projectVoices = useMemo(
    () => orderedAllShots.filter((s) => Boolean(s.voiceAudioUrl)),
    [orderedAllShots],
  );

  const hasVaultContent =
    projectElements.length > 0 || projectRenderedClips.length > 0 || projectKeyframes.length > 0;
  const vaultOpen =
    vaultPref === "open" ? true : vaultPref === "closed" ? false : hasVaultContent;
  const totalVaultCount = projectElements.length + projectRenderedClips.length;

  const hasPendingPlan = useMemo(
    () => feed.some((m) => Boolean(m.planProposal)),
    [feed],
  );
  const hasScenesOrChapters = orderedAllShots.length > 0 || chapters.length > 0;
  const workflowStage = deriveDirectorStage({
    hasFinalVideo: Boolean(finalVideoUrl),
    hasScenesOrChapters,
    hasPendingPlan,
  });

  const canAssemble = isChapterMode
    ? chapters.some((c) => Boolean(c.chapterVideoUrl)) || projectRenderedClips.length > 0
    : projectRenderedClips.length > 0;

  return (
    <div
      className="ds-shell"
      data-vault-open={vaultOpen}
      data-agent-open={agentOpen}
    >
      {vaultOpen && (
        <ProjectVaultPane
          mn={mn}
          projectName={project.name}
          styleNote={effectiveStyleNote}
          isBusy={isBusy}
          projectElements={projectElements}
          missingElementCount={missingVisualElements.length}
          renderedClips={projectRenderedClips}
          keyframes={projectKeyframes}
          voices={projectVoices}
          onAddElement={(el) => {
            const created = addElement({
              kind: el.kind,
              name: el.name,
              handle: el.name,
              description: el.description,
              imageUrl: el.imageUrl,
              projectId: project.id,
              projectName: project.name,
              locked: true,
            });
            attachElementToWorld(project.id, created.id);
          }}
          onGenerateMissingSheets={() => crew.requestGatedRun("image", { type: "elements" })}
          onSelectShot={(shotId) => setSelectedShotId(shotId)}
          onScanStatus={onScanStatus}
          onCollapse={() => setVaultPref("closed")}
        />
      )}

      {/* CENTER: Clean Dot-Grid Visual Canvas */}
      <section className="ds-center-canvas" aria-label={mn ? "Үзэгдлийн самбар" : "Director Canvas"}>
        <header className="ds-canvas-topbar">
          <div className="ds-canvas-title-group">
            <button
              type="button"
              className="ds-panel-toggle"
              data-active={vaultOpen}
              onClick={() => setVaultPref(vaultOpen ? "closed" : "open")}
              title={
                vaultOpen
                  ? mn
                    ? "Дүр ба сангийн самбарыг нуух"
                    : "Hide Elements & Vault"
                  : mn
                    ? "Дүр, орчин ба төслийн санг нээх"
                    : "Open Elements & Vault"
              }
            >
              <span>{mn ? "Дүр ба сан" : "Assets"}</span>
              {totalVaultCount > 0 && <em>{totalVaultCount}</em>}
            </button>
            <strong className="ds-project-name">{project.name}</strong>
            <span className="ds-meta-pill">
              {orderedAllShots.length} {mn ? "үзэгдэл" : "clips"} · {formatClock(totalDurationSec)}
            </span>
            {onBackToPrompt && (
              <button
                type="button"
                className="ds-panel-toggle ds-new-proj-btn"
                onClick={onBackToPrompt}
                title={mn ? "Шинэ төсөл эхлүүлэх" : "Start a new project"}
              >
                <span>+ {mn ? "Шинэ төсөл" : "New Project"}</span>
              </button>
            )}
          </div>

          <div className="ds-canvas-controls">
            <div className="ds-zoom-group">
              <button
                type="button"
                className="ds-zoom-btn"
                onClick={() => setZoom((z) => Math.max(75, z - 15))}
                aria-label={mn ? "Жижигрүүлэх" : "Zoom out"}
              >
                −
              </button>
              <span className="ds-zoom-val">{zoom}%</span>
              <button
                type="button"
                className="ds-zoom-btn"
                onClick={() => setZoom((z) => Math.min(145, z + 15))}
                aria-label={mn ? "Томруулах" : "Zoom in"}
              >
                +
              </button>
            </div>

            <button
              type="button"
              className="ds-assemble-btn"
              disabled={assembling || !canAssemble}
              onClick={() => {
                if (isChapterMode) void onStitchMaster();
                else void onAssembleFinal();
              }}
            >
              {assembling
                ? mn
                  ? "Нэгтгэж байна..."
                  : "Assembling..."
                : mn
                  ? "Эцсийн видеог нэгтгэх"
                  : "Assemble Final Video"}
            </button>

            <button
              type="button"
              className="ds-panel-toggle"
              data-active={agentOpen}
              onClick={() => setAgentOpen((v) => !v)}
              title={
                agentOpen
                  ? mn
                    ? "Найруулагч агентыг нуух"
                    : "Hide Director Agent"
                  : mn
                    ? "Найруулагч агентыг нээх"
                    : "Show Director Agent"
              }
            >
              <span>{mn ? "Найруулагч" : "Director"}</span>
            </button>
          </div>
        </header>

        <DirectorOptionsBar
          mn={mn}
          isBusy={isBusy}
          targetDuration={project.targetDuration}
          onTargetDurationChange={(sec) => updateActiveProject({ targetDuration: sec })}
          resolution={resolution}
          dynamicRange={dynamicRange}
          clipDuration={clipDuration}
          aspectRatio={project.aspectRatio || "16:9"}
          videoModelId={crew.videoModelId}
          onResolutionChange={(res: ProjectResolution) => updateActiveProject({ resolution: res })}
          onDynamicRangeChange={(dr: ProjectDynamicRange) =>
            updateActiveProject({ dynamicRange: dr })
          }
          onClipDurationChange={(sec: number) => {
            updateActiveProject({ clipDuration: sec });
            if (selectedShot && !selectedShot.videoUrl) {
              updateShot(project.id, selectedShot.id, { duration: sec });
            } else {
              for (const sh of visibleShots) {
                if (!sh.videoUrl && !sh.voiceAudioUrl) {
                  updateShot(project.id, sh.id, { duration: sec });
                }
              }
            }
          }}
          onAspectRatioChange={(ratio: ProjectAspectRatio) =>
            updateActiveProject({ aspectRatio: ratio })
          }
          onSwitchVideoModel={(modelId: string) => crew.selectVideoModel(modelId)}
          lockedStyle={project.lockedStyle}
          onClearLockedStyle={() => {
            updateActiveProject({ lockedStyle: undefined });
            setWorldLock(project.id, { ...worldLock, styleNote: "" });
          }}
          imageModelLabel={crew.imageModelLabel}
          videoModelLabel={crew.videoModelLabel}
          ttsModelLabel={crew.ttsModelLabel}
          imageConfirmed={crew.imageConfirmed}
          videoConfirmed={crew.videoConfirmed}
          ttsConfirmed={crew.ttsConfirmed}
          ttsDisabledByUser={crew.ttsDisabledByUser}
          hasBgm={Boolean(project.bgmAudioUrl)}
          onUploadBgm={(f) => void handleAttachFile(f)}
          onClearBgm={() => {
            updateActiveProject({ bgmAudioUrl: undefined });
            pushFeed(
              "agent",
              mn
                ? "Дэвсгэр хөгжмийг төслөөс арилгалаа. Хүсвэл шинэ хөгжим оруулж болно."
                : "Removed background music from this project. You can upload a new track anytime.",
            );
          }}
          permissionGate={crew.permissionGate}
          activeProposal={crew.activeProposal}
          onOpenPermission={crew.setPermissionGate}
          onConfirmPermission={crew.confirmPermission}
          onSkipTts={crew.skipTtsPermission}
          visibleShots={visibleShots}
          missingElementCount={missingVisualElements.length}
        />

        {isChapterMode && (
          <div className="ds-chapter-strip">
            <button
              type="button"
              className="ds-ch-pill"
              data-active={chapterFilter === "all"}
              onClick={() => setChapterFilter("all")}
            >
              {mn ? `Бүх бүлэг (${orderedAllShots.length})` : `All Chapters (${orderedAllShots.length})`}
            </button>
            {chapters.map((ch) => {
              const chShots = allShots.filter((s) => s.chapterId === ch.id);
              const status = deriveChapterStatus(ch, allShots);
              return (
                <button
                  key={ch.id}
                  type="button"
                  className="ds-ch-pill"
                  data-active={chapterFilter === ch.id}
                  data-status={status}
                  onClick={() => {
                    setChapterFilter(ch.id);
                    setActiveChapter(project.id, ch.id);
                  }}
                >
                  <span>{ch.title}</span>
                  <em>{chShots.length}</em>
                </button>
              );
            })}
          </div>
        )}

        <div className="ds-dot-stage">
          {finalVideoUrl && (
            <div className="ds-final-showcase">
              <div className="ds-final-head">
                <div>
                  <span className="ds-final-badge">
                    {mn ? "Бэлэн болсон эцсийн видео" : "Final Assembled Video"}
                  </span>
                  <h3>
                    {project.name} · {formatClock(totalDurationSec)}
                  </h3>
                </div>
                <button
                  type="button"
                  className="ds-download-btn"
                  onClick={() =>
                    void saveFile(finalVideoUrl, `${project.name || "urlaach"}-master.mp4`)
                  }
                >
                  {mn ? "Татах" : "Download"}
                </button>
              </div>
              <video src={finalVideoUrl} controls playsInline className="ds-final-video" />
            </div>
          )}

          {isChapterMode && visibleShots.length === 0 && activeChapter ? (
            <div className="ds-empty-slate">
              <div className="ds-slate-icon">
                <VideoIcon size={28} />
              </div>
              <h3>{activeChapter.title}</h3>
              {activeChapter.summary && <p>{activeChapter.summary}</p>}
              <button
                type="button"
                className="ds-assemble-btn"
                disabled={expandingChapterId === activeChapter.id}
                onClick={() => void onExpandChapter(activeChapter.id)}
              >
                {expandingChapterId === activeChapter.id
                  ? mn
                    ? "Үзэгдлүүдийг боловсруулж байна..."
                    : "Generating scenes..."
                  : mn
                    ? "Энэ бүлгийн үзэгдлүүдийг үүсгэх"
                    : "Generate Chapter Scenes"}
              </button>
            </div>
          ) : visibleShots.length === 0 ? (
            <div className="ds-empty-slate">
              <div className="ds-slate-icon">
                <VideoIcon size={28} />
              </div>
              <h3>
                {workflowStage === "plan"
                  ? mn
                    ? "Төлөвлөгөө бэлэн боллоо — таны зөвшөөрлийг хүлээж байна"
                    : "Plan ready — awaiting your approval"
                  : mn
                    ? "Эхлээд хамтран ярилцаж, төлөвлөе"
                    : "Let's talk and plan together first"}
              </h3>
              <p>
                {workflowStage === "plan"
                  ? mn
                    ? "Баруун талын төлөвлөгөөтэй танилцаад \"Төлөвлөгөөг батлах\" товч дарснаар үзэгдлүүд энд эмх цэгцтэй үүснэ."
                    : "Review the plan on the right and click Approve Plan to organize your scenes here."
                  : mn
                    ? "Баруун талын найруулагчтай дүрслэл, лавлах зураг, зохиолоо хамт ярилцаж тохиролцоно уу. Та зөвшөөрөөгүй байхад ямар ч бичлэг автоматаар үүсэхгүй."
                    : "Brainstorm visuals, reference photos, and script with your Director Co-Worker on the right. Nothing generates until you approve the plan."}
              </p>
            </div>
          ) : (
            <div
              className="ds-scene-grid"
              style={{
                gridTemplateColumns: `repeat(auto-fill, minmax(${Math.round(
                  (isVertical ? 200 : isUltrawide ? 310 : 270) * (zoom / 100),
                )}px, 1fr))`,
              }}
            >
              {visibleShots.map((shot, idx) => {
                const isSelected = shot.id === selectedShotId;
                const statusLabel = shot.videoUrl
                  ? mn
                    ? "Видео бэлэн"
                    : "Clip ready"
                  : shot.keyframeApproved && shot.keyframeUrl
                    ? mn
                      ? "Батлагдсан"
                      : "Approved"
                    : shot.keyframeUrl
                      ? mn
                        ? "Гол зураг"
                        : "Keyframe"
                      : mn
                        ? "Хүлээгдэж байна"
                        : "Pending";

                const statusKind = shot.videoUrl
                  ? "video"
                  : shot.keyframeApproved && shot.keyframeUrl
                    ? "approved"
                    : shot.keyframeUrl
                      ? "keyframe"
                      : "pending";

                return (
                  <article
                    key={shot.id}
                    className="ds-scene-card"
                    data-selected={isSelected}
                    onClick={() => setSelectedShotId(isSelected ? null : shot.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedShotId(isSelected ? null : shot.id);
                      }
                    }}
                  >
                    <div
                      className="ds-scene-frame"
                      data-vertical={isVertical}
                      style={{ aspectRatio: frameCssAspectRatio }}
                    >
                      {shot.videoUrl ? (
                        <video
                          src={shot.videoUrl}
                          poster={shot.keyframeUrl}
                          muted
                          loop
                          playsInline
                          onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})}
                          onMouseLeave={(e) => {
                            e.currentTarget.pause();
                            e.currentTarget.currentTime = 0;
                          }}
                          className="ds-scene-media"
                        />
                      ) : shot.keyframeUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={shot.keyframeUrl} alt={shot.title} className="ds-scene-media" />
                      ) : (
                        <div className="ds-scene-placeholder">
                          <VideoIcon size={26} />
                        </div>
                      )}

                      <div className="ds-scene-badges">
                        <span className="ds-num-badge">{String(idx + 1).padStart(2, "0")}</span>
                        <span className="ds-dur-badge">
                          {shot.duration}
                          {mn ? "с" : "s"}
                        </span>
                        <span className="ds-status-pill" data-kind={statusKind}>
                          {statusLabel}
                        </span>
                      </div>
                    </div>

                    <div className="ds-scene-foot">
                      <strong className="ds-scene-title">{shot.title}</strong>
                      {shot.subtitle && (
                        <p className="ds-scene-sub" title={shot.subtitle}>
                          {shot.subtitle}
                        </p>
                      )}
                      <span className="ds-scene-hint">
                        {mn ? "Дарж сэтгэгдэл бичээд засна" : "Click to comment & edit"}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {isChapterMode && activeChapter && chapterFilter !== "all" && stats.videos > 0 && (
            <div className="ds-chapter-footer">
              <button
                type="button"
                className="ds-step-btn ds-step-primary"
                disabled={assembling}
                onClick={() => void onAssembleChapter(activeChapter.id)}
              >
                {mn
                  ? `"${activeChapter.title}" бүлгийг нэгтгэх`
                  : `Assemble "${activeChapter.title}"`}
              </button>
            </div>
          )}
        </div>

        {selectedShot && (
          <SceneCommentDock
            mn={mn}
            shot={selectedShot}
            commentText={commentText}
            revisingShot={revisingShot}
            isBusy={isBusy}
            onCommentChange={setCommentText}
            onSubmitComment={() => void submitShotComment(selectedShot, commentText)}
            onApproveFrame={() =>
              updateShot(project.id, selectedShot.id, { keyframeApproved: true })
            }
            onRerenderFrame={() =>
              crew.requestGatedRun("image", { type: "keyframes", shotIds: [selectedShot.id] })
            }
            onRenderClip={() =>
              crew.requestGatedRun("video", { type: "videos", shotIds: [selectedShot.id] })
            }
            onClose={() => setSelectedShotId(null)}
          />
        )}
      </section>

      {agentOpen && (
        <DirectorAgentPane
          mn={mn}
          isBusy={isBusy}
          workflowStage={workflowStage}
          hasScenes={hasScenesOrChapters}
          onRequestPlanNow={() =>
            void sendCoworkTurn({
              userText: mn
                ? "Бидний ярилцсан санаануудыг нэгтгээд бүтээлийн тодорхой төлөвлөгөө гаргаж өгнө үү."
                : "Please summarize what we discussed into a concrete production plan.",
              requestPlanNow: true,
            })
          }
          onApprovePlan={(plan, msgId) => void handleApprovePlan(plan, msgId)}
          crewStage={crew.crewStage}
          processSteps={proc.steps}
          onDismissProcess={() => {
            crew.setProgress(null);
            proc.clearSteps();
          }}
          onStopCrew={() => {
            if (consulting) stopCowork();
            else crew.stopCrew();
          }}
          visibleShots={visibleShots}
          stats={stats}
          onRunVoice={() => crew.requestGatedRun("tts", { type: "voice" })}
          onRunKeyframes={() => crew.requestGatedRun("image", { type: "keyframes" })}
          onApproveAllKeyframes={() => {
            for (const sh of visibleShots) {
              if (sh.keyframeUrl && !sh.keyframeApproved) {
                updateShot(project.id, sh.id, { keyframeApproved: true });
              }
            }
            pushFeed(
              "agent",
              mn
                ? `${stats.unapproved} гол зургийг баталлаа. Одоо "3. Видео" товчоор хөдөлгөөнт клипүүдээ үүсгэе.`
                : `Approved ${stats.unapproved} keyframes. Ready to render videos.`,
            );
          }}
          onRunVideos={() => crew.requestGatedRun("video", { type: "videos" })}
          feed={feed}
          selectedShot={selectedShot}
          onClearSelectedShot={() => setSelectedShotId(null)}
          agentInput={agentInput}
          onAgentInputChange={setAgentInput}
          onSendAgentInput={() => void handleAgentSidebarSend()}
          onAttachFile={(f) => void handleAttachFile(f)}
          attachedFileName={attachedFile?.name ?? null}
          onClearAttachedFile={() => setAttachedFile(null)}
          onBackToPrompt={onBackToPrompt}
          directorSessions={directorSessions}
          activeDirectorSessionId={sessionId}
          projectNameById={Object.fromEntries(projectsList.map((p) => [p.id, p.name]))}
          onResumeDirectorSession={handleResumeDirectorSession}
          onNewDirectorSession={handleStartFreshDirectorChat}
          onRenameDirectorSession={renameDirectorSession}
          onDeleteDirectorSession={handleDeleteDirectorSession}
        />
      )}
    </div>
  );
}
