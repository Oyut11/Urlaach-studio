"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { auditMongolianLine, checkSyllableFit } from "@/audio/mongolian-guard";
import { ACTING_STATES, VOICE_CAST } from "@/audio/voice-cast";
import { estimateGenerationCostUsd, formatUsd } from "@/generation/pricing";
import { useActive } from "@/generation/stores/active";
import { useElements, type ElementKind } from "@/generation/stores/elements";
import { useVideoMedia } from "@/generation/stores/media";
import { useActiveProject, useProjects, type ContentFormat } from "@/generation/stores/projects";
import { useImagePrompt, useVideoPrompt } from "@/generation/stores/prompt";
import { EMPTY_SHOTS, useStoryboard, type StoryboardShot } from "@/generation/stores/storyboard";
import { useWorkspace } from "@/generation/stores/workspace";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

import { saveFile } from "./download";
import type { RunRecord } from "./history";

type StarterTemplate = {
  id: string;
  num: string;
  format: ContentFormat;
  aspectRatio: string;
  titleMn: string;
  titleEn: string;
  metaMn: string;
  metaEn: string;
  segs: number[];
  shots: Array<Pick<StoryboardShot, "title" | "duration" | "prompt" | "subtitle">>;
};

const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "ad",
    num: "I",
    format: "brand_ad",
    aspectRatio: "16:9",
    titleMn: "Богино реклам",
    titleEn: "Short Brand Ad",
    metaMn: "3 үзэгдэл · 00:12",
    metaEn: "3 shots · 00:12",
    segs: [34, 30, 36],
    shots: [
      {
        title: "Эхлэл",
        duration: 4,
        prompt: "Дулаан гэрэлтэй орчинд бүтээгдэхүүн ойрын хүрээнээс тодорч гарна.",
        subtitle: "Шинэ өдрийн тайван эхлэл.",
      },
      {
        title: "Хэрэглээ",
        duration: 4,
        prompt: "Гол дүр инээмсэглэн бүтээгдэхүүнийг ашиглаж буй амьд мөч.",
        subtitle: "Өдөр бүр таньд ойр.",
      },
      {
        title: "Төгсгөл",
        duration: 4,
        prompt: "Цэвэр дэвсгэр дээр брэндийн лого зөөлөн тодорно.",
        subtitle: "Таны сонголт.",
      },
    ],
  },
  {
    id: "anime",
    num: "II",
    format: "short_animation",
    aspectRatio: "16:9",
    titleMn: "Анимэ үзэгдэл",
    titleEn: "Anime Scene",
    metaMn: "2 дүр · Диалог",
    metaEn: "2 cast · Dialogue",
    segs: [48, 52],
    shots: [
      {
        title: "Уулзалт",
        duration: 5,
        prompt: "Нар жаргах цонхны дэргэд хоёр дүр чимээгүй өөд өөдөөсөө харна.",
        subtitle: "Чи энд ирнэ гэж мэдэж байлаа.",
      },
      {
        title: "Хариулт",
        duration: 5,
        prompt: "Ойрын дүрс, салхинд үс нь зөөлөн хөдөлнө, дулаан гэрэл.",
        subtitle: "Би амлалтаа мартдаггүй.",
      },
    ],
  },
  {
    id: "reel",
    num: "III",
    format: "social_content",
    aspectRatio: "9:16",
    titleMn: "Сошиал рийл",
    titleEn: "Social Reel",
    metaMn: "Босоо · 9:16",
    metaEn: "Vertical · 9:16",
    segs: [24, 24, 24, 28],
    shots: [
      {
        title: "Анхаарал татах",
        duration: 3,
        prompt: "Эрч хүчтэй нээлтийн дүрс, босоо хүрээ, цэвэр гэрэлтүүлэг.",
        subtitle: "Энэ аргыг мэдэх үү?",
      },
      {
        title: "Гол санаа",
        duration: 4,
        prompt: "Үндсэн алхмыг тодорхой, ойлгомжтой харуулсан дунд дүрс.",
        subtitle: "Ердөө ганц минутад бэлэн.",
      },
      {
        title: "Дүгнэлт",
        duration: 3,
        prompt: "Эцсийн үр дүнг ойрын хүрээнээс тод харуулж төгсгөнө.",
        subtitle: "Хадгалаад туршаарай.",
      },
    ],
  },
  {
    id: "micro",
    num: "IV",
    format: "microdrama",
    aspectRatio: "9:16",
    titleMn: "Микродрама",
    titleEn: "Microdrama",
    metaMn: "Хадмал · Дуу бэлэн",
    metaEn: "Subtitled · Voiced",
    segs: [38, 30, 32],
    shots: [
      {
        title: "Зөрчил",
        duration: 5,
        prompt: "Оройн хотын гэрэлтэй гудамж, гол дүр гайхширсан харцтай зогсоно.",
        subtitle: "Тэр захиа энд байх ёсгүй байсан.",
      },
      {
        title: "Нууц",
        duration: 4,
        prompt: "Ширээн дээрх хуучин зургийг гараараа зөөлөн эргүүлэн харна.",
        subtitle: "Бүх зүйл одоо ойлгомжтой боллоо.",
      },
      {
        title: "Дараагийн анги",
        duration: 4,
        prompt: "Хаалга аажмаар нээгдэж гэрэл тусах драматик төгсгөл.",
        subtitle: "Маргааш үргэлжилнэ.",
      },
    ],
  },
];

function SvgIcon({ d, size = 13 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const I = {
  plus: "M12 5v14M5 12h14",
  x: "M18 6 6 18M6 6l12 12",
  check: "M20 6 9 17l-5-5",
  left: "m15 18-6-6 6-6",
  right: "m9 18 6-6-6-6",
  upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  spark: "m12 3 1.8 5.6a2 2 0 0 0 1.3 1.3L21 12l-5.9 2a2 2 0 0 0-1.3 1.3L12 21l-1.8-5.7a2 2 0 0 0-1.3-1.3L3 12l5.9-2a2 2 0 0 0 1.3-1.3z",
  film: "M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 4v16M17 4v16",
  lock: "M6 11h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V7a4 4 0 0 1 8 0v4",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  image: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 9h.01M21 16l-5-5-11 9",
};

function Waveform({ active }: { active: boolean }) {
  const heights = [5, 10, 7, 14, 18, 9, 13, 19, 11, 6, 15, 12, 8, 16, 10, 6];
  return (
    <svg viewBox="0 0 96 22" width="76" height="18" aria-hidden="true" className="cm-wave">
      {heights.map((h, i) => (
        <rect
          key={i}
          x={i * 6}
          y={(22 - h) / 2}
          width="2.8"
          height={h}
          rx="1.4"
          fill={active ? "var(--accent-strong)" : "var(--tx4)"}
          fillOpacity={active ? 0.85 : 0.4}
        />
      ))}
    </svg>
  );
}

export function CanvasView({
  history,
  latestMasterUrl,
  assembling,
  onAssemble,
  onExportManifest,
  onScanStatus,
  onOpenGallery,
}: {
  history: RunRecord[];
  latestMasterUrl: string | null;
  assembling: boolean;
  onAssemble: () => void;
  onExportManifest: () => void;
  onScanStatus: (phase: UploadScanPhase) => void;
  onOpenGallery: () => void;
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const project = useActiveProject();
  const updateActiveProject = useProjects((s) => s.updateActiveProject);

  const elements = useElements((s) => s.elements);
  const addElement = useElements((s) => s.addElement);

  const shots = useStoryboard((s) => s.shotsByProject[project.id] ?? EMPTY_SHOTS);
  const addShot = useStoryboard((s) => s.addShot);
  const updateShot = useStoryboard((s) => s.updateShot);
  const removeShot = useStoryboard((s) => s.removeShot);
  const setShots = useStoryboard((s) => s.setShots);

  const advancedMode = useWorkspace((s) => s.advancedMode);
  const canvasView = useWorkspace((s) => s.canvasView);
  const setCanvasView = useWorkspace((s) => s.setCanvasView);
  const nodePositionsByProject = useWorkspace((s) => s.nodePositions);
  const setNodePosition = useWorkspace((s) => s.setNodePosition);
  const setPendingShotLink = useWorkspace((s) => s.setPendingShotLink);
  const setCopilotTab = useWorkspace((s) => s.setCopilotTab);

  const projectNodePos = useMemo(
    () => nodePositionsByProject[project.id] ?? {},
    [nodePositionsByProject, project.id],
  );
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const nodeDragRef = useRef<{
    nodeId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const surface = useActive((s) => s.surface);
  const setModel = useActive((s) => s.setModel);
  const setImagePrompt = useImagePrompt((s) => s.setText);
  const imgPrompt = useImagePrompt((s) => s.text);
  const setVideoPrompt = useVideoPrompt((s) => s.setText);
  const vidPrompt = useVideoPrompt((s) => s.text);
  const addVideoMedia = useVideoMedia((s) => s.add);

  const [selectedHandle, setSelectedHandle] = useState<string | null>(null);
  const [addingElement, setAddingElement] = useState(false);
  const [elKind, setElKind] = useState<ElementKind>("character");
  const [elName, setElName] = useState("");
  const [elHandle, setElHandle] = useState("");
  const [elDesc, setElDesc] = useState("");
  const [elImg, setElImg] = useState<string | undefined>(undefined);

  const [deletedShot, setDeletedShot] = useState<{ shot: StoryboardShot; index: number } | null>(null);
  const [unboundOpen, setUnboundOpen] = useState(false);

  const [ttsShotId, setTtsShotId] = useState<string | null>(null);
  const [ttsStatus, setTtsStatus] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [recordingShotId, setRecordingShotId] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Pan / Wire measurement refs
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const panStateRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const [spaceDown, setSpaceDown] = useState(false);
  const [wirePaths, setWirePaths] = useState<Array<{ d: string; tone: "idle" | "active" | "master" }>>([]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") setSpaceDown(true);
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.code === "Space") setSpaceDown(false);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const recomputeWires = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || shots.length === 0) {
      setWirePaths([]);
      return;
    }
    const stageRect = stage.getBoundingClientRect();
    const scale = canvasView.zoom || 1;

    const portCenter = (selector: string): { x: number; y: number } | null => {
      const node = stage.querySelector<HTMLElement>(selector);
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return {
        x: (r.left - stageRect.left + r.width / 2) / scale,
        y: (r.top - stageRect.top + r.height / 2) / scale,
      };
    };

    const next: Array<{ d: string; tone: "idle" | "active" | "master" }> = [];

    for (const el of elements) {
      const p1 = portCenter(`[data-port-el-out="${el.id}"]`);
      if (!p1) continue;
      const isActive = selectedHandle === el.handle;
      for (const sh of shots) {
        if (!sh.prompt.toLowerCase().includes(`@${el.handle.toLowerCase()}`)) continue;
        const p2 = portCenter(`[data-port-shot-in="${sh.id}"]`);
        if (!p2) continue;
        const dx = Math.max(36, Math.abs(p2.x - p1.x) * 0.5);
        next.push({
          d: `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`,
          tone: isActive ? "active" : "idle",
        });
      }
    }

    for (let i = 0; i < shots.length - 1; i++) {
      const p1 = portCenter(`[data-port-shot-out="${shots[i]!.id}"]`);
      const p2 = portCenter(`[data-port-shot-in="${shots[i + 1]!.id}"]`);
      if (!p1 || !p2) continue;
      const dx = Math.max(24, Math.abs(p2.x - p1.x) * 0.5);
      next.push({
        d: `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`,
        tone: "idle",
      });
    }

    const lastShot = shots[shots.length - 1];
    if (lastShot) {
      const p1 = portCenter(`[data-port-shot-out="${lastShot.id}"]`);
      const p2 = portCenter(`[data-port-master-in="master"]`);
      if (p1 && p2) {
        const dx = Math.max(28, Math.abs(p2.x - p1.x) * 0.5);
        next.push({
          d: `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`,
          tone: shots.some((s) => Boolean(s.videoUrl)) ? "master" : "idle",
        });
      }
    }

    setWirePaths(next);
  }, [canvasView.zoom, elements, selectedHandle, shots]);

  useLayoutEffect(() => {
    recomputeWires();
    const raf = window.requestAnimationFrame(recomputeWires);
    const timer = window.setTimeout(recomputeWires, 220);
    window.addEventListener("resize", recomputeWires);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener("resize", recomputeWires);
    };
  }, [recomputeWires, advancedMode, projectNodePos]);

  function startNodeDrag(nodeId: string, e: React.PointerEvent<HTMLElement>) {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "BUTTON" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.button !== 0) return;
    e.stopPropagation();
    const cur = projectNodePos[nodeId] ?? { x: 0, y: 0 };
    nodeDragRef.current = {
      nodeId,
      startX: e.clientX,
      startY: e.clientY,
      origX: cur.x,
      origY: cur.y,
    };
    setDraggingNodeId(nodeId);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moveNodeDrag(e: React.PointerEvent<HTMLElement>) {
    const drag = nodeDragRef.current;
    if (!drag) return;
    const scale = canvasView.zoom || 1;
    const dx = (e.clientX - drag.startX) / scale;
    const dy = (e.clientY - drag.startY) / scale;
    setNodePosition(project.id, drag.nodeId, {
      x: drag.origX + dx,
      y: drag.origY + dy,
    });
  }

  function endNodeDrag() {
    nodeDragRef.current = null;
    setDraggingNodeId(null);
  }

  function onPointerDownViewport(e: React.PointerEvent<HTMLDivElement>) {
    if (!(spaceDown || e.button === 1)) return;
    e.preventDefault();
    panStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: canvasView.panX,
      origY: canvasView.panY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMoveViewport(e: React.PointerEvent<HTMLDivElement>) {
    if (!panStateRef.current.active) return;
    const dx = e.clientX - panStateRef.current.startX;
    const dy = e.clientY - panStateRef.current.startY;
    setCanvasView({
      panX: panStateRef.current.origX + dx,
      panY: panStateRef.current.origY + dy,
    });
  }

  function onPointerUpViewport() {
    panStateRef.current.active = false;
  }

  function applyStarterTemplate(tpl: StarterTemplate) {
    updateActiveProject({ format: tpl.format, aspectRatio: tpl.aspectRatio });
    const built: StoryboardShot[] = tpl.shots.map((s, idx) => ({
      id: `shot-${Date.now().toString(36)}-${idx + 1}`,
      title: s.title,
      duration: s.duration,
      prompt: s.prompt,
      subtitle: s.subtitle,
      modelId: "veo-3.1-lite",
      keyframeApproved: false,
      voiceActorId: VOICE_CAST[0]?.id,
      actingStateId: ACTING_STATES[0]?.id,
    }));
    setShots(project.id, built);
  }

  function insertHandle(handle: string) {
    setSelectedHandle(handle);
    const token = `@${handle}`;
    if (surface === "image") {
      if (!imgPrompt.includes(token)) setImagePrompt(`${imgPrompt.trim()} ${token}`.trim());
    } else {
      if (!vidPrompt.includes(token)) setVideoPrompt(`${vidPrompt.trim()} ${token}`.trim());
    }
  }

  function handleSaveElement(e: React.FormEvent) {
    e.preventDefault();
    if (!elName.trim()) return;
    addElement({
      kind: elKind,
      name: elName.trim(),
      handle: elHandle.trim() || elName.trim(),
      description: elDesc.trim(),
      imageUrl: elImg,
    });
    setElName("");
    setElHandle("");
    setElDesc("");
    setElImg(undefined);
    setAddingElement(false);
  }

  async function uploadSafe(file: File): Promise<string | null> {
    try {
      const { url } = await uploadMedia(file, { onScanStatus });
      return url;
    } catch {
      return null;
    }
  }

  function launchKeyframeForShot(shot: StoryboardShot) {
    setPendingShotLink({
      projectId: project.id,
      shotId: shot.id,
      shotTitle: shot.title,
      target: "keyframe",
    });
    try {
      setModel("seedream-5.5");
    } catch {
      // keep current image model
    }
    setImagePrompt(shot.prompt);
    const el = document.querySelector<HTMLTextAreaElement>(".us-prompt-input");
    el?.focus();
  }

  function launchVideoForShot(shot: StoryboardShot) {
    if (!shot.keyframeApproved) return;
    setPendingShotLink({
      projectId: project.id,
      shotId: shot.id,
      shotTitle: shot.title,
      target: "video",
    });
    try {
      setModel(shot.modelId || "veo-3.1-lite");
    } catch {
      // keep current video model
    }
    setVideoPrompt(shot.prompt);
    if (shot.keyframeUrl) {
      addVideoMedia({ id: `kf-${shot.id}`, url: shot.keyframeUrl, role: "start" });
    }
    const el = document.querySelector<HTMLTextAreaElement>(".us-prompt-input");
    el?.focus();
  }

  function moveShot(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= shots.length) return;
    const copy = [...shots];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item!);
    setShots(project.id, copy);
  }

  function softDeleteShot(shot: StoryboardShot, idx: number) {
    setDeletedShot({ shot, index: idx });
    removeShot(project.id, shot.id);
  }

  function undoDeleteShot() {
    if (!deletedShot) return;
    const copy = [...shots];
    copy.splice(Math.min(deletedShot.index, copy.length), 0, deletedShot.shot);
    setShots(project.id, copy);
    setDeletedShot(null);
  }

  async function generateVoiceForShot(shot: StoryboardShot) {
    const line = shot.subtitle.trim();
    if (!line) {
      setTtsStatus((prev) => ({
        ...prev,
        [shot.id]: { ok: false, text: t.storyboard.voiceNeedSubtitle },
      }));
      return;
    }
    setTtsShotId(shot.id);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: line,
          voiceActorId: shot.voiceActorId ?? VOICE_CAST[0]!.id,
          actingStateId: shot.actingStateId ?? ACTING_STATES[0]!.id,
        }),
      });
      const data = (await res.json()) as {
        url?: string;
        cached?: boolean;
        voice?: string;
        durationSec?: number | null;
        error?: string;
      };
      if (!res.ok || !data.url) throw new Error(data.error || "TTS failed");
      updateShot(project.id, shot.id, { voiceAudioUrl: data.url });
      setTtsStatus((prev) => ({
        ...prev,
        [shot.id]: {
          ok: true,
          text: data.cached ? t.storyboard.voiceCached : `${data.voice ?? "AI"} · ${data.durationSec ?? ""}s`,
        },
      }));
    } catch (caught) {
      setTtsStatus((prev) => ({
        ...prev,
        [shot.id]: {
          ok: false,
          text: caught instanceof Error ? caught.message : "TTS failed",
        },
      }));
    } finally {
      setTtsShotId(null);
    }
  }

  async function toggleMic(shotId: string) {
    if (recordingShotId === shotId && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingShotId(null);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        const ext = blob.type.includes("ogg") ? "ogg" : "webm";
        const file = new File([blob], `voice-${shotId}.${ext}`, { type: blob.type });
        const url = await uploadSafe(file);
        if (url) updateShot(project.id, shotId, { voiceAudioUrl: url });
      };
      recorderRef.current = rec;
      rec.start();
      setRecordingShotId(shotId);
    } catch {
      setRecordingShotId(null);
    }
  }

  const totalSec = useMemo(() => shots.reduce((s, sh) => s + sh.duration, 0), [shots]);
  const readyVideos = useMemo(() => shots.filter((s) => Boolean(s.videoUrl)).length, [shots]);
  const readyVoices = useMemo(() => shots.filter((s) => Boolean(s.voiceAudioUrl)).length, [shots]);
  const targetLufs = project.format === "short_film" || project.format === "microdrama" ? -16 : -14;

  const unboundItems = useMemo(() => {
    const used = new Set<string>();
    for (const s of shots) {
      if (s.keyframeUrl) used.add(s.keyframeUrl);
      if (s.videoUrl) used.add(s.videoUrl);
    }
    return history
      .filter((r) => r.status === "completed" && r.urls[0] && !used.has(r.urls[0]))
      .slice(0, 6);
  }, [history, shots]);

  const anyVid = readyVideos > 0;
  const masterDone = Boolean(latestMasterUrl);

  return (
    <div className="cm-canvas-shell">
      {/* Calm 3-Step Self-Paced Guide Track */}
      <div className="cm-guide-bar">
        <div className="cm-guide-steps">
          <span className="cm-step" data-done={elements.length > 0}>
            <span className="cm-step-dot">
              {elements.length > 0 ? <SvgIcon d={I.check} size={11} /> : "1"}
            </span>
            <span>{t.canvas.stepElements}</span>
          </span>
          <span className="cm-step-sep" aria-hidden="true">
            <SvgIcon d={I.right} size={12} />
          </span>
          <span className="cm-step" data-active={!anyVid} data-done={anyVid}>
            <span className="cm-step-dot">
              {anyVid ? <SvgIcon d={I.check} size={11} /> : "2"}
            </span>
            <span>{t.canvas.stepShots}</span>
          </span>
          <span className="cm-step-sep" aria-hidden="true">
            <SvgIcon d={I.right} size={12} />
          </span>
          <span className="cm-step" data-active={anyVid && !masterDone} data-done={masterDone}>
            <span className="cm-step-dot">
              {masterDone ? <SvgIcon d={I.check} size={11} /> : "3"}
            </span>
            <span>{t.canvas.stepMaster}</span>
          </span>
        </div>
        <span className="cm-guide-hint">
          {advancedMode ? t.canvas.advancedHint : t.canvas.calmHint}
        </span>
      </div>

      {/* Undo Bar */}
      {deletedShot && (
        <div className="cm-undo-bar" role="status" aria-live="polite">
          <span>{t.canvas.undoRemoved}</span>
          <button type="button" className="cm-btn-accent-soft" onClick={undoDeleteShot}>
            {t.canvas.undoBtn}
          </button>
          <button
            type="button"
            className="cm-icon-btn"
            aria-label={t.canvas.cancel}
            onClick={() => setDeletedShot(null)}
          >
            <SvgIcon d={I.x} size={12} />
          </button>
        </div>
      )}

      {/* Main Stage (Film Grain + Matte Charcoal) */}
      <div
        className="cm-stage-viewport"
        data-panning={spaceDown}
        onPointerDown={onPointerDownViewport}
        onPointerMove={onPointerMoveViewport}
        onPointerUp={onPointerUpViewport}
      >
        {shots.length === 0 ? (
          <div className="cm-empty-wrap">
            <h2 className="cm-display-title">{t.canvas.starterTitle}</h2>
            <p className="cm-empty-sub">{t.canvas.starterSubtitle}</p>
            <div className="cm-template-grid">
              {STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className="cm-template-card"
                  onClick={() => applyStarterTemplate(tpl)}
                >
                  <div className="cm-tpl-top">
                    <span className="cm-tpl-num">{tpl.num}</span>
                    <span className="cm-mono">
                      {locale === "mn" ? tpl.metaMn : tpl.metaEn}
                    </span>
                  </div>
                  <div className="cm-tpl-bars" aria-hidden="true">
                    {tpl.segs.map((w, idx) => (
                      <div
                        key={idx}
                        className="cm-tpl-bar"
                        data-first={idx === 0}
                        style={{ width: `${w}%` }}
                      />
                    ))}
                  </div>
                  <div className="cm-tpl-foot">
                    <span className="cm-tpl-name">
                      {locale === "mn" ? tpl.titleMn : tpl.titleEn}
                    </span>
                    <SvgIcon d={I.right} size={14} />
                  </div>
                </button>
              ))}
            </div>
            <div className="cm-empty-actions">
              <button
                type="button"
                className="cm-btn-surface"
                onClick={() => addShot(project.id)}
              >
                <SvgIcon d={I.plus} />
                <span>{t.canvas.addFirstShot}</span>
              </button>
              <button
                type="button"
                className="cm-btn-accent-soft"
                onClick={() => setCopilotTab("director")}
              >
                <SvgIcon d={I.spark} />
                <span>{t.canvas.planWithDirector}</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            ref={stageRef}
            className="cm-stage-transform"
            style={{
              transform: `translate(${canvasView.panX}px, ${canvasView.panY}px) scale(${canvasView.zoom})`,
            }}
          >
            {/* Dynamic SVG Bezier Connectors */}
            <svg ref={svgRef} className="cm-wire-svg" aria-hidden="true">
              {wirePaths.map((w, idx) => (
                <path
                  key={idx}
                  d={w.d}
                  className="cm-wire-path"
                  data-tone={w.tone}
                />
              ))}
            </svg>

            <div className="cm-pipeline">
              {/* Lane 1: @Elements */}
              <section className="cm-lane-elements" aria-label={t.canvas.elementsLane} data-tour="canvas-elements">
                <div className="cm-lane-head">
                  <span>{t.canvas.elementsLane}</span>
                  <span className="cm-mono">{elements.length}</span>
                </div>

                {elements.map((el) => {
                  const active = selectedHandle === el.handle;
                  return (
                    <div
                      key={el.id}
                      className="cm-node cm-el-card"
                      data-active={active}
                    >
                      <button
                        type="button"
                        className="cm-el-hit"
                        onClick={() => insertHandle(el.handle)}
                      >
                        <div className="cm-el-frame">
                          {el.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={el.imageUrl} alt={el.name} width={220} height={124} />
                          ) : (
                            <span className="cm-el-placeholder">
                              <SvgIcon d={I.image} size={18} />
                            </span>
                          )}
                          <span className="cm-plate cm-mono cm-el-handle">@{el.handle}</span>
                        </div>
                        <div className="cm-el-meta">
                          <div className="cm-el-name">{el.name}</div>
                          {el.description && <p className="cm-el-desc">{el.description}</p>}
                        </div>
                      </button>
                      <span
                        data-port-el-out={el.id}
                        className="cm-port cm-port-right"
                        data-active={active}
                        aria-hidden="true"
                      />
                    </div>
                  );
                })}

                {addingElement ? (
                  <form className="cm-node cm-el-form" onSubmit={handleSaveElement}>
                    <select
                      aria-label="Element type"
                      value={elKind}
                      onChange={(e) => setElKind(e.target.value as ElementKind)}
                      className="cm-input"
                    >
                      <option value="character">{t.elements.typeCharacter}</option>
                      <option value="location">{t.elements.typeLocation}</option>
                      <option value="brand">{t.elements.typeBrand}</option>
                    </select>
                    <input
                      className="cm-input"
                      placeholder={t.canvas.elementName}
                      value={elName}
                      onChange={(e) => setElName(e.target.value)}
                      required
                    />
                    <input
                      className="cm-input cm-mono"
                      placeholder={t.canvas.elementHandle}
                      value={elHandle}
                      onChange={(e) => setElHandle(e.target.value)}
                    />
                    <input
                      className="cm-input"
                      placeholder={t.canvas.elementDesc}
                      value={elDesc}
                      onChange={(e) => setElDesc(e.target.value)}
                    />
                    <label className="cm-btn-surface cm-file-btn">
                      <SvgIcon d={I.upload} size={12} />
                      <span>{elImg ? "OK" : t.canvas.uploadKeyframe}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (!f) return;
                          const url = await uploadSafe(f);
                          if (url) setElImg(url);
                        }}
                      />
                    </label>
                    <div className="cm-row-end">
                      <button
                        type="button"
                        className="cm-btn-ghost"
                        onClick={() => setAddingElement(false)}
                      >
                        {t.canvas.cancel}
                      </button>
                      <button type="submit" className="cm-btn-accent">
                        {t.canvas.saveElement}
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="cm-dashed-btn"
                    onClick={() => setAddingElement(true)}
                  >
                    <SvgIcon d={I.plus} size={13} />
                    <span>{t.canvas.addElement}</span>
                  </button>
                )}
              </section>

              {/* Lane 2: Shot Nodes */}
              <section className="cm-lane-shots" aria-label={t.canvas.stepShots} data-tour="canvas-shots">
                {shots.map((shot, idx) => {
                  const stage = !shot.keyframeUrl
                    ? "planned"
                    : !shot.keyframeApproved
                      ? "review"
                      : !shot.videoUrl
                        ? "video"
                        : "done";

                  const estUsd = estimateGenerationCostUsd(shot.modelId, { duration: shot.duration }, 1);
                  const fit = checkSyllableFit(shot.subtitle, shot.duration);
                  const warnings = advancedMode ? auditMongolianLine(shot.subtitle) : [];

                  const offset = projectNodePos[shot.id];
                  const nodeStyle = offset
                    ? { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }
                    : undefined;

                  return (
                    <article
                      key={shot.id}
                      className="cm-node cm-shot-card"
                      data-active={stage === "planned" || stage === "video"}
                      data-done={stage === "done"}
                      data-dragging={draggingNodeId === shot.id}
                      style={nodeStyle}
                    >
                      <span data-port-shot-in={shot.id} className="cm-port cm-port-left" aria-hidden="true" />
                      <span
                        data-port-shot-out={shot.id}
                        className="cm-port cm-port-right"
                        data-active={Boolean(shot.videoUrl)}
                        aria-hidden="true"
                      />

                      <div
                        className="cm-shot-head cm-drag-handle"
                        onPointerDown={(e) => startNodeDrag(shot.id, e)}
                        onPointerMove={moveNodeDrag}
                        onPointerUp={endNodeDrag}
                        onPointerCancel={endNodeDrag}
                      >
                        <div className="cm-shot-title-wrap">
                          <span className="cm-mono cm-shot-index">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <input
                            aria-label={t.storyboard.shotTitle}
                            className="cm-shot-title-input"
                            value={shot.title}
                            onChange={(e) =>
                              updateShot(project.id, shot.id, { title: e.target.value })
                            }
                          />
                        </div>
                        <div className="cm-shot-tools">
                          <button
                            type="button"
                            className="cm-icon-btn"
                            disabled={idx === 0}
                            aria-label="Move shot left"
                            onClick={() => moveShot(idx, -1)}
                          >
                            <SvgIcon d={I.left} size={12} />
                          </button>
                          <button
                            type="button"
                            className="cm-icon-btn"
                            disabled={idx === shots.length - 1}
                            aria-label="Move shot right"
                            onClick={() => moveShot(idx, 1)}
                          >
                            <SvgIcon d={I.right} size={12} />
                          </button>
                          <button
                            type="button"
                            className="cm-icon-btn"
                            aria-label="Remove shot"
                            onClick={() => softDeleteShot(shot, idx)}
                          >
                            <SvgIcon d={I.x} size={12} />
                          </button>
                        </div>
                      </div>

                      <div className="cm-shot-body">
                        {/* Dual Preview Frame */}
                        <div className="cm-shot-frame">
                          {shot.videoUrl ? (
                            <video src={shot.videoUrl} controls playsInline preload="metadata" />
                          ) : shot.keyframeUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={shot.keyframeUrl} alt={shot.title} width={296} height={166} />
                          ) : (
                            <div className="cm-frame-empty">
                              <SvgIcon d={I.image} size={18} />
                              <span>{t.canvas.keyframeEmpty}</span>
                            </div>
                          )}

                          <span className="cm-plate cm-stage-badge" data-stage={stage}>
                            {stage === "done" && <SvgIcon d={I.check} size={11} />}
                            <span>
                              {stage === "planned"
                                ? t.canvas.stagePlanned
                                : stage === "review"
                                  ? t.canvas.stageReview
                                  : stage === "video"
                                    ? t.canvas.stageVideo
                                    : t.canvas.stageDone}
                            </span>
                          </span>
                          <span className="cm-plate cm-mono cm-dur-badge">
                            00:{String(shot.duration).padStart(2, "0")}
                          </span>
                        </div>

                        {/* Prompt & Subtitle */}
                        <textarea
                          rows={2}
                          aria-label={t.canvas.shotPlaceholder}
                          className="cm-textarea"
                          placeholder={t.canvas.shotPlaceholder}
                          value={shot.prompt}
                          onChange={(e) =>
                            updateShot(project.id, shot.id, { prompt: e.target.value })
                          }
                        />

                        <div className="cm-sub-wrap">
                          <input
                            aria-label={t.storyboard.subtitleLine}
                            className="cm-input"
                            placeholder={t.canvas.subtitlePlaceholder}
                            value={shot.subtitle}
                            onChange={(e) =>
                              updateShot(project.id, shot.id, { subtitle: e.target.value })
                            }
                          />
                          {advancedMode && shot.subtitle.trim() && (
                            <div className="cm-sub-meta">
                              <span
                                className="cm-mono"
                                style={{ color: fit.fits ? "var(--sage)" : "var(--danger)" }}
                              >
                                {fit.fits ? "✓" : "!"} ~{fit.estimatedDurationSec.toFixed(1)}s / {shot.duration}s
                              </span>
                              {warnings.length > 0 && (
                                <span
                                  className="cm-warn-tag"
                                  title={warnings.map((w) => (locale === "mn" ? w.messageMn : w.messageEn)).join("\n")}
                                >
                                  {warnings.length} style
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Integrated Duut Lab Voice Strip */}
                        <div className="cm-voice-strip">
                          <Waveform active={Boolean(shot.voiceAudioUrl)} />
                          <div className="cm-voice-actions">
                            <button
                              type="button"
                              className="cm-btn-ghost cm-btn-xs"
                              disabled={ttsShotId === shot.id}
                              onClick={() => void generateVoiceForShot(shot)}
                            >
                              <SvgIcon d={I.spark} size={11} />
                              <span>
                                {ttsShotId === shot.id
                                  ? t.canvas.voiceMaking
                                  : shot.voiceAudioUrl
                                    ? t.canvas.voiceReady
                                    : t.canvas.voiceAdd}
                              </span>
                            </button>
                            <button
                              type="button"
                              className="cm-icon-btn"
                              aria-label={recordingShotId === shot.id ? t.canvas.stopRecord : t.canvas.recordVoice}
                              onClick={() => void toggleMic(shot.id)}
                            >
                              <SvgIcon d={I.mic} size={12} />
                            </button>
                            <label className="cm-icon-btn cm-file-icon" aria-label={t.canvas.uploadAudio}>
                              <SvgIcon d={I.upload} size={12} />
                              <input
                                type="file"
                                accept="audio/wav,audio/mpeg,audio/mp4,audio/ogg,audio/webm"
                                hidden
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = "";
                                  if (!f) return;
                                  const url = await uploadSafe(f);
                                  if (url) updateShot(project.id, shot.id, { voiceAudioUrl: url });
                                }}
                              />
                            </label>
                          </div>
                        </div>

                        {shot.voiceAudioUrl && (
                          <audio className="cm-audio" controls preload="none" src={shot.voiceAudioUrl} />
                        )}
                        {ttsStatus[shot.id] && (
                          <div
                            className="cm-tts-note"
                            data-ok={ttsStatus[shot.id]!.ok}
                            role="status"
                            aria-live="polite"
                          >
                            {ttsStatus[shot.id]!.text}
                          </div>
                        )}

                        {advancedMode && (
                          <div className="cm-adv-row">
                            <select
                              aria-label="Voice actor"
                              className="cm-input cm-input-sm"
                              value={shot.voiceActorId ?? VOICE_CAST[0]!.id}
                              onChange={(e) =>
                                updateShot(project.id, shot.id, { voiceActorId: e.target.value })
                              }
                            >
                              {VOICE_CAST.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {locale === "mn" ? a.labelMn : a.labelEn}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="Acting state"
                              className="cm-input cm-input-sm"
                              value={shot.actingStateId ?? ACTING_STATES[0]!.id}
                              onChange={(e) =>
                                updateShot(project.id, shot.id, { actingStateId: e.target.value })
                              }
                            >
                              {ACTING_STATES.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {locale === "mn" ? st.labelMn : st.labelEn}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {/* Progressive 1-Step Primary Action + Strict Approval Gate */}
                        <div className="cm-shot-actions">
                          {stage === "planned" ? (
                            <>
                              <div className="cm-btn-row">
                                <button
                                  type="button"
                                  className="cm-btn-accent cm-grow"
                                  onClick={() => launchKeyframeForShot(shot)}
                                >
                                  <SvgIcon d={I.spark} size={12} />
                                  <span>{t.canvas.createKeyframe}</span>
                                </button>
                                <label className="cm-btn-surface cm-file-btn" title={t.canvas.uploadKeyframe}>
                                  <SvgIcon d={I.upload} size={12} />
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    hidden
                                    onChange={async (e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = "";
                                      if (!f) return;
                                      const url = await uploadSafe(f);
                                      if (url)
                                        updateShot(project.id, shot.id, {
                                          keyframeUrl: url,
                                          keyframeApproved: false,
                                        });
                                    }}
                                  />
                                </label>
                              </div>
                              <div className="cm-lock-note">
                                <SvgIcon d={I.lock} size={11} />
                                <span>{t.canvas.videoLocked}</span>
                              </div>
                            </>
                          ) : stage === "review" ? (
                            <>
                              <button
                                type="button"
                                className="cm-btn-sage cm-full"
                                onClick={() =>
                                  updateShot(project.id, shot.id, { keyframeApproved: true })
                                }
                              >
                                <SvgIcon d={I.check} size={12} />
                                <span>{t.canvas.approveKeyframe}</span>
                              </button>
                              <div className="cm-lock-note">
                                <SvgIcon d={I.lock} size={11} />
                                <span>{t.canvas.videoLocked}</span>
                              </div>
                            </>
                          ) : (
                            <div className="cm-btn-row">
                              <button
                                type="button"
                                className={stage === "video" ? "cm-btn-accent cm-grow" : "cm-btn-surface cm-grow"}
                                onClick={() => launchVideoForShot(shot)}
                              >
                                <SvgIcon d={stage === "video" ? I.film : I.check} size={12} />
                                <span>
                                  {stage === "video" ? t.canvas.createVideo : t.canvas.rerenderVideo}
                                </span>
                              </button>
                              <button
                                type="button"
                                className="cm-btn-ghost cm-btn-xs"
                                title={t.canvas.unapprove}
                                onClick={() =>
                                  updateShot(project.id, shot.id, { keyframeApproved: false })
                                }
                              >
                                {t.canvas.unapprove}
                              </button>
                            </div>
                          )}
                        </div>

                        {advancedMode && (
                          <div className="cm-shot-foot cm-mono">
                            <span>{shot.modelId}</span>
                            <span>{estUsd !== null ? formatUsd(estUsd) : "—"}</span>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}

                <button
                  type="button"
                  className="cm-add-shot-slot"
                  onClick={() => addShot(project.id)}
                >
                  <SvgIcon d={I.plus} size={16} />
                  <span>{t.canvas.addShot}</span>
                </button>
              </section>

              {/* Lane 3: Final Master Card */}
              <section className="cm-lane-master" aria-label={t.canvas.masterTitle} data-tour="canvas-master">
                <div className="cm-lane-head">
                  <span>{t.canvas.masterTitle}</span>
                  {advancedMode && <span className="cm-mono">{targetLufs} LUFS</span>}
                </div>

                <div
                  className="cm-node cm-master-card"
                  data-active={readyVideos > 0}
                  data-dragging={draggingNodeId === "master"}
                  style={
                    projectNodePos["master"]
                      ? {
                          transform: `translate3d(${projectNodePos["master"].x}px, ${projectNodePos["master"].y}px, 0)`,
                        }
                      : undefined
                  }
                >
                  <span
                    data-port-master-in="master"
                    className="cm-port cm-port-left"
                    data-active={readyVideos > 0}
                    aria-hidden="true"
                  />
                  <div
                    className="cm-master-head cm-drag-handle"
                    onPointerDown={(e) => startNodeDrag("master", e)}
                    onPointerMove={moveNodeDrag}
                    onPointerUp={endNodeDrag}
                    onPointerCancel={endNodeDrag}
                  >
                    <h2 className="cm-display-sub">{t.canvas.masterTitle}</h2>
                    <span className="cm-mono cm-master-dur">
                      00:{String(totalSec).padStart(2, "0")}
                    </span>
                  </div>

                  {/* Proportional Filmstrip Sequence Bar */}
                  <div className="cm-filmstrip-wrap">
                    <div className="cm-filmstrip">
                      {shots.map((sh, i) => {
                        const pct = Math.max(14, Math.round((sh.duration / Math.max(1, totalSec)) * 100));
                        return (
                          <div
                            key={sh.id}
                            className="cm-filmstrip-seg"
                            data-ready={Boolean(sh.videoUrl)}
                            style={{ width: `${pct}%` }}
                            title={sh.title}
                          >
                            <span className="cm-mono">{String(i + 1).padStart(2, "0")}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="cm-mono cm-filmstrip-meta">
                      <span>00:00</span>
                      <span>
                        {readyVideos}/{shots.length} video · {readyVoices}/{shots.length} vo
                      </span>
                    </div>
                  </div>

                  {latestMasterUrl && (
                    <video
                      className="cm-master-video"
                      src={latestMasterUrl}
                      controls
                      playsInline
                      preload="metadata"
                    />
                  )}

                  <button
                    type="button"
                    className="cm-btn-accent cm-full"
                    disabled={assembling || readyVideos === 0}
                    onClick={onAssemble}
                  >
                    <SvgIcon d={I.film} size={13} />
                    <span>{assembling ? t.canvas.assemblingBtn : t.canvas.assembleBtn}</span>
                  </button>

                  {latestMasterUrl && (
                    <button
                      type="button"
                      className="cm-btn-sage cm-full"
                      onClick={() => void saveFile(latestMasterUrl, `${project.name}-master.mp4`)}
                    >
                      <SvgIcon d={I.download} size={13} />
                      <span>{t.canvas.downloadMp4}</span>
                    </button>
                  )}

                  <p className="cm-master-note">
                    {latestMasterUrl
                      ? t.canvas.masterReadyNote
                      : readyVideos > 0
                        ? t.canvas.masterWaitNote
                        : t.canvas.masterNeedVideo}
                  </p>

                  {advancedMode && (
                    <button type="button" className="cm-btn-surface cm-full" onClick={onExportManifest}>
                      <SvgIcon d={I.download} size={12} />
                      <span>{t.canvas.davinciManifest}</span>
                    </button>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Recent Unbound Strip */}
      {unboundItems.length > 0 && (
        <div className="cm-unbound-strip">
          <button
            type="button"
            className="cm-btn-ghost cm-btn-xs"
            onClick={() => setUnboundOpen((v) => !v)}
          >
            <span>
              {t.canvas.recentUnbound} ({unboundItems.length})
            </span>
          </button>
          {unboundOpen && (
            <div className="cm-unbound-list">
              {unboundItems.map((rec) => (
                <div key={rec.id} className="cm-unbound-chip">
                  <span className="cm-unbound-name">{rec.prompt || rec.modelLabel}</span>
                  {shots[0] && (
                    <button
                      type="button"
                      className="cm-btn-accent-soft cm-btn-xs"
                      onClick={() => {
                        const url = rec.urls[0]!;
                        const target = shots[0]!;
                        if (rec.surface === "video") {
                          updateShot(project.id, target.id, { videoUrl: url });
                        } else {
                          updateShot(project.id, target.id, {
                            keyframeUrl: url,
                            keyframeApproved: false,
                          });
                        }
                      }}
                    >
                      {t.canvas.assignToShot} 01
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          <button type="button" className="cm-btn-ghost cm-btn-xs" onClick={onOpenGallery}>
            {t.canvas.openGallery}
          </button>
        </div>
      )}
    </div>
  );
}
