"use client";

import { useEffect, useRef, useState } from "react";

import { auditMongolianLine, checkSyllableFit } from "@/audio/mongolian-guard";
import { ACTING_STATES, VOICE_CAST } from "@/audio/voice-cast";
import { estimateGenerationCostUsd, formatCost } from "@/generation/pricing";
import { useActive } from "@/generation/stores/active";
import { EMPTY_CHAPTERS, useChapters } from "@/generation/stores/chapters";
import { useElements, type ElementKind } from "@/generation/stores/elements";
import { useVideoMedia } from "@/generation/stores/media";
import { useAgentMemory } from "@/generation/stores/memory";
import {
  useActiveProject,
  useProjects,
  type ContentFormat,
} from "@/generation/stores/projects";
import { useImagePrompt, useVideoPrompt } from "@/generation/stores/prompt";
import { EMPTY_SHOTS, useStoryboard, type StoryboardShot } from "@/generation/stores/storyboard";
import { useWorkspace } from "@/generation/stores/workspace";
import { uploadMedia } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

import { OpenRouterSetupGuide } from "./openrouter-guide";

const FORMAT_KEYS: ContentFormat[] = [
  "explainer",
  "short_film",
  "commercial_ad",
  "brand_ad",
  "short_animation",
  "microdrama",
  "ugc",
  "social_content",
];

/* ---------- 1. Project Brief View (8 Formats) ---------- */
export function ProjectBriefView() {
  const t = useT();
  const project = useActiveProject();
  const updateActiveProject = useProjects((s) => s.updateActiveProject);
  const setSection = useWorkspace((s) => s.setSection);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadingBgm, setUploadingBgm] = useState(false);
  const audioRef = useRef<HTMLInputElement>(null);
  const bgmRef = useRef<HTMLInputElement>(null);

  async function onUploadVoiceover(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingAudio(true);
    try {
      const { url } = await uploadMedia(file);
      updateActiveProject({ voiceoverAudioUrl: url });
    } finally {
      setUploadingAudio(false);
    }
  }

  async function onUploadBgm(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingBgm(true);
    try {
      const { url } = await uploadMedia(file);
      updateActiveProject({ bgmAudioUrl: url });
    } finally {
      setUploadingBgm(false);
    }
  }

  return (
    <div className="us-panel">
      <div className="us-panel-head">
        <div>
          <h2 className="us-panel-title">{t.brief.title}</h2>
          <p className="us-panel-sub">{t.brief.subtitle}</p>
        </div>
        <button type="button" className="us-btn-amber" onClick={() => setSection("storyboard")}>
          {t.brief.goToStoryboard} →
        </button>
      </div>

      <div className="us-card">
        <div className="us-field-grid">
          <label className="us-label">
            <span>{t.brief.projectName}</span>
            <input
              className="us-input"
              value={project.name}
              onChange={(e) => updateActiveProject({ name: e.target.value })}
            />
          </label>
          <label className="us-label">
            <span>{t.brief.targetDuration}</span>
            <input
              className="us-input"
              type="number"
              min={4}
              max={300}
              value={project.targetDuration}
              onChange={(e) =>
                updateActiveProject({ targetDuration: Math.max(4, Number(e.target.value) || 8) })
              }
            />
          </label>
          <label className="us-label">
            <span>{t.brief.aspectRatio}</span>
            <select
              className="us-input"
              value={project.aspectRatio}
              onChange={(e) => updateActiveProject({ aspectRatio: e.target.value })}
            >
              <option value="9:16">9:16 (Reels / Microdrama / UGC)</option>
              <option value="16:9">16:9 (Short Film / Explainer / Brand)</option>
              <option value="1:1">1:1 (Square Social)</option>
            </select>
          </label>
        </div>
      </div>

      <div className="us-card">
        <div className="us-label">{t.brief.formatLabel}</div>
        <div className="us-format-grid">
          {FORMAT_KEYS.map((key) => {
            const info = t.formats[key];
            return (
              <button
                key={key}
                type="button"
                className="us-format-tile"
                data-active={project.format === key}
                onClick={() => updateActiveProject({ format: key })}
              >
                <span className="us-format-name">{info.label}</span>
                <span className="us-format-desc">{info.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="us-card">
        <label className="us-label">
          <span>{t.brief.conceptLabel}</span>
          <textarea
            className="us-textarea"
            rows={4}
            placeholder={t.brief.conceptPlaceholder}
            value={project.concept}
            onChange={(e) => updateActiveProject({ concept: e.target.value })}
          />
        </label>

        <label className="us-label">
          <span>{t.brief.voiceoverLabel}</span>
          <textarea
            className="us-textarea"
            rows={4}
            placeholder={t.brief.voiceoverPlaceholder}
            value={project.voiceoverScript}
            onChange={(e) => updateActiveProject({ voiceoverScript: e.target.value })}
          />
        </label>

        <div className="us-row">
          <input
            ref={audioRef}
            type="file"
            accept="audio/wav,audio/mpeg,audio/mp4,video/mp4"
            hidden
            onChange={(e) => void onUploadVoiceover(e)}
          />
          <button
            type="button"
            className="us-btn-cyan"
            disabled={uploadingAudio}
            onClick={() => audioRef.current?.click()}
          >
            ↑ {uploadingAudio ? "..." : "Дуу хоолой файл оруулах (WAV/MP3/MP4)"}
          </button>
          {project.voiceoverAudioUrl && (
            <>
              <audio src={project.voiceoverAudioUrl} controls style={{ height: 32 }} />
              <button
                type="button"
                className="us-btn-ghost"
                onClick={() => updateActiveProject({ voiceoverAudioUrl: undefined })}
              >
                ×
              </button>
            </>
          )}
        </div>

        <div className="us-row">
          <input
            ref={bgmRef}
            type="file"
            accept="audio/wav,audio/mpeg,audio/mp4,audio/ogg"
            hidden
            onChange={(e) => void onUploadBgm(e)}
          />
          <button
            type="button"
            className="us-btn-ghost"
            disabled={uploadingBgm}
            onClick={() => bgmRef.current?.click()}
          >
            🎵 {uploadingBgm ? "..." : "Арын хөгжим (BGM) оруулах — дуу ярихад автоматаар намсана"}
          </button>
          {project.bgmAudioUrl && (
            <>
              <audio src={project.bgmAudioUrl} controls style={{ height: 32 }} />
              <button
                type="button"
                className="us-btn-ghost"
                onClick={() => updateActiveProject({ bgmAudioUrl: undefined })}
              >
                ×
              </button>
            </>
          )}
        </div>
        <div className="us-panel-sub">✓ {t.brief.savedNote}</div>
      </div>
    </div>
  );
}

/* ---------- 2. Elements (@) View ---------- */
export function ElementsView() {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const activeProject = useActiveProject();
  const projects = useProjects((s) => s.projects);
  const elements = useElements((s) => s.elements);
  const addElement = useElements((s) => s.addElement);
  const removeElement = useElements((s) => s.removeElement);

  const [kind, setKind] = useState<ElementKind>("character");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [voiceActorId, setVoiceActorId] = useState<string>("mn_female_warm_luxury");
  const [uploading, setUploading] = useState(false);
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const fileRef = useRef<HTMLInputElement>(null);

  const projectNameMap = new Map(projects.map((p) => [p.id, p.name]));
  const resolveGroup = (el: { projectId?: string; projectName?: string }) => {
    if (el.projectId) {
      return {
        key: `pid:${el.projectId}`,
        label:
          projectNameMap.get(el.projectId) ??
          el.projectName?.trim() ??
          (mn ? "Нэргүй төсөл" : "Untitled Project"),
      };
    }
    if (el.projectName?.trim()) {
      const clean = el.projectName.trim();
      return { key: `pname:${clean}`, label: clean };
    }
    return { key: "__global__", label: mn ? "Ерөнхий сан" : "Global Library" };
  };

  const groupedByProject = (() => {
    const map = new Map<string, { key: string; label: string; items: typeof elements }>();
    for (const el of elements) {
      const { key, label } = resolveGroup(el);
      const entry = map.get(key) ?? { key, label, items: [] };
      entry.items.push(el);
      map.set(key, entry);
    }
    return Array.from(map.values());
  })();

  const activeFilter =
    projectFilter === "all" || groupedByProject.some((g) => g.key === projectFilter)
      ? projectFilter
      : "all";

  const visibleGroups =
    activeFilter === "all"
      ? groupedByProject
      : groupedByProject.filter((g) => g.key === activeFilter);

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await uploadMedia(file);
      setImageUrl(url);
    } finally {
      setUploading(false);
    }
  }

  function save() {
    if (!name.trim()) return;
    addElement({
      kind,
      name: name.trim(),
      handle: handle.trim() || name.trim().toLowerCase().replace(/\s+/g, "_"),
      description: description.trim(),
      imageUrl,
      projectId: activeProject.id,
      projectName: activeProject.name,
      locked: true,
      ...(kind === "character" ? { voiceActorId } : {}),
    });
    setName("");
    setHandle("");
    setDescription("");
    setImageUrl(undefined);
  }

  return (
    <div className="us-panel">
      <div className="us-panel-head">
        <div>
          <h2 className="us-panel-title">{t.elements.title}</h2>
          <p className="us-panel-sub">{t.elements.subtitle}</p>
        </div>
      </div>

      <div className="us-card">
        <div className="us-row">
          {(["character", "location", "prop", "style", "narrator", "brand"] as ElementKind[]).map((k) => (
            <button
              key={k}
              type="button"
              className="us-lang-btn"
              data-active={kind === k}
              onClick={() => setKind(k)}
            >
              {k === "character"
                ? t.elements.typeCharacter
                : k === "location"
                  ? t.elements.typeLocation
                  : k === "prop"
                    ? t.elements.typeProp
                    : k === "style"
                      ? t.elements.typeStyle
                      : k === "narrator"
                        ? t.elements.typeNarrator
                        : t.elements.typeBrand}
            </button>
          ))}
        </div>

        <div className="us-field-grid">
          <input
            className="us-input"
            placeholder={t.elements.namePlaceholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="us-input"
            placeholder={t.elements.handlePlaceholder}
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
          />
        </div>

        <textarea
          className="us-textarea"
          rows={2}
          placeholder={t.elements.descPlaceholder}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        {kind === "character" && (
          <label className="us-label">
            <span>Хоолойн дүр (Монгол дуу оруулагч)</span>
            <select
              className="us-input"
              value={voiceActorId}
              onChange={(e) => setVoiceActorId(e.target.value)}
            >
              {VOICE_CAST.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.labelMn}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="us-row">
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onUpload(e)} />
          <button
            type="button"
            className="us-btn-ghost"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            ↑ {uploading ? "..." : t.elements.uploadRef}
          </button>
          {imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="Reference" style={{ height: 34, borderRadius: 6 }} />
          )}
          <button
            type="button"
            className="us-btn-amber"
            disabled={!name.trim()}
            onClick={save}
          >
            + {t.elements.saveElement}
          </button>
        </div>
      </div>

      {elements.length === 0 ? (
        <div className="us-card">
          <p className="us-panel-sub">{t.elements.empty}</p>
        </div>
      ) : (
        <>
          {groupedByProject.length > 1 && (
            <div className="us-row" style={{ flexWrap: "wrap", gap: 6 }}>
              <button
                type="button"
                className="us-lang-btn"
                data-active={activeFilter === "all"}
                onClick={() => setProjectFilter("all")}
              >
                {mn ? `Бүгд (${elements.length})` : `All (${elements.length})`}
              </button>
              {groupedByProject.map((group) => (
                <button
                  key={group.key}
                  type="button"
                  className="us-lang-btn"
                  data-active={activeFilter === group.key}
                  onClick={() => setProjectFilter(group.key)}
                >
                  {group.label} ({group.items.length})
                </button>
              ))}
            </div>
          )}

          {visibleGroups.map((group) => (
            <section key={group.key} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="us-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: 13.5, color: "#ffffff" }}>
                  {group.label}{" "}
                  <span style={{ color: "#9ca3af", fontWeight: 500 }}>({group.items.length})</span>
                </strong>
              </div>
              <div className="us-shot-grid">
                {group.items.map((el) => (
                  <div key={el.id} className="us-shot-card">
                    <div className="us-shot-head">
                      <strong className="us-format-name">{el.name}</strong>
                      <span className="us-stage-badge" data-state="approved">
                        @{el.handle}
                      </span>
                    </div>
                    {el.imageUrl && (
                      <div className="us-shot-preview">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={el.imageUrl} alt={el.name} />
                      </div>
                    )}
                    {el.description && <p className="us-panel-sub">{el.description}</p>}
                    <div className="us-row">
                      <button
                        type="button"
                        className="us-btn-ghost"
                        onClick={() => removeElement(el.id)}
                      >
                        {t.elements.deleteElement}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

/* ---------- 3. Storyboard View (3-Stage Approval Gate) ---------- */
export function StoryboardView({
  onAssemble,
  onExportManifest,
  assembling,
}: {
  onAssemble: () => void;
  onExportManifest: () => void;
  assembling: boolean;
}) {
  const t = useT();
  const project = useActiveProject();
  const shots = useStoryboard((s) => s.shotsByProject[project.id] ?? EMPTY_SHOTS);
  const addShot = useStoryboard((s) => s.addShot);
  const updateShot = useStoryboard((s) => s.updateShot);
  const removeShot = useStoryboard((s) => s.removeShot);
  const setShots = useStoryboard((s) => s.setShots);
  const setSection = useWorkspace((s) => s.setSection);
  const setPendingShotLink = useWorkspace((s) => s.setPendingShotLink);
  const setModel = useActive((s) => s.setModel);
  const setImagePrompt = useImagePrompt((s) => s.setText);
  const setVideoPrompt = useVideoPrompt((s) => s.setText);
  const addVideoMedia = useVideoMedia((s) => s.add);
  const locale = useLocale((s) => s.locale);

  const [recordingShotId, setRecordingShotId] = useState<string | null>(null);
  const [ttsShotId, setTtsShotId] = useState<string | null>(null);
  const [ttsStatusByShot, setTtsStatusByShot] = useState<Record<string, { ok: boolean; text: string }>>({});
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  async function generateVoiceForShot(shot: StoryboardShot) {
    const line = shot.subtitle.trim();
    if (!line) {
      setTtsStatusByShot((prev) => ({
        ...prev,
        [shot.id]: { ok: false, text: t.storyboard.voiceNeedSubtitle },
      }));
      return;
    }
    setTtsShotId(shot.id);
    setTtsStatusByShot((prev) => {
      const next = { ...prev };
      delete next[shot.id];
      return next;
    });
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
        phoneticSource?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "TTS synthesis failed");
      }
      updateShot(project.id, shot.id, { voiceAudioUrl: data.url });
      const parts = [
        data.cached ? t.storyboard.voiceCached : data.voice || "TTS",
        data.durationSec ? `${data.durationSec}s` : null,
        data.phoneticSource === "duut-lab" ? "Duut Lab" : null,
      ].filter(Boolean);
      setTtsStatusByShot((prev) => ({
        ...prev,
        [shot.id]: { ok: true, text: `✓ ${parts.join(" · ")}` },
      }));
    } catch (caught) {
      const msg = caught instanceof Error ? caught.message : "TTS failed";
      setTtsStatusByShot((prev) => ({
        ...prev,
        [shot.id]: { ok: false, text: msg },
      }));
    } finally {
      setTtsShotId(null);
    }
  }

  async function toggleMicRecord(shotId: string) {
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
        const { url } = await uploadMedia(file);
        updateShot(project.id, shotId, { voiceAudioUrl: url });
      };
      recorderRef.current = rec;
      rec.start();
      setRecordingShotId(shotId);
    } catch {
      setRecordingShotId(null);
    }
  }

  async function uploadVoiceForShot(shotId: string, file: File) {
    const { url } = await uploadMedia(file);
    updateShot(project.id, shotId, { voiceAudioUrl: url });
  }

  function autoGenerateFromBrief() {
    const lines = project.voiceoverScript
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const chState = useChapters.getState();
    const projectChapters = chState.chaptersByProject[project.id] ?? EMPTY_CHAPTERS;
    const activeChapterId =
      projectChapters.length > 0
        ? (chState.activeChapterByProject[project.id] ?? projectChapters[0]?.id ?? null)
        : null;
    const count = Math.max(1, Math.min(8, lines.length || Math.ceil(project.targetDuration / 5)));
    const durPerShot = Math.max(4, Math.min(8, Math.round(project.targetDuration / count)));
    const next: StoryboardShot[] = Array.from({ length: count }, (_, idx) => ({
      id: `shot-${Date.now().toString(36)}-${idx + 1}`,
      ...(activeChapterId ? { chapterId: activeChapterId } : {}),
      title: `${t.storyboard.shotTitle} ${idx + 1}`,
      duration: durPerShot,
      prompt: project.concept
        ? `${project.concept} — Shot ${idx + 1}`
        : `Shot ${idx + 1}`,
      subtitle: lines[idx] ?? "",
      modelId: "veo-3.1-lite",
      keyframeApproved: false,
    }));
    if (activeChapterId) {
      useStoryboard.getState().setChapterShots(project.id, activeChapterId, next);
    } else {
      setShots(project.id, next);
    }
  }

  async function uploadKeyframeForShot(shotId: string, file: File) {
    const { url } = await uploadMedia(file);
    updateShot(project.id, shotId, { keyframeUrl: url, keyframeApproved: false });
  }

  function loadInImageComposer(shot: StoryboardShot) {
    setModel("seedream-5.5");
    setImagePrompt(shot.prompt);
    setPendingShotLink({
      projectId: project.id,
      shotId: shot.id,
      shotTitle: shot.title,
      target: "keyframe",
    });
    setSection("assets");
  }

  function loadInVideoComposer(shot: StoryboardShot) {
    if (!shot.keyframeApproved) return;
    setModel(shot.modelId || "veo-3.1-lite");
    setVideoPrompt(shot.prompt);
    if (shot.keyframeUrl) {
      addVideoMedia({ id: `kf-${shot.id}`, url: shot.keyframeUrl, role: "start" });
    }
    setPendingShotLink({
      projectId: project.id,
      shotId: shot.id,
      shotTitle: shot.title,
      target: "video",
    });
    setSection("assets");
  }

  return (
    <div className="us-panel">
      <div className="us-panel-head">
        <div>
          <h2 className="us-panel-title">{t.storyboard.title}</h2>
          <p className="us-panel-sub">{t.storyboard.subtitle}</p>
        </div>
        <div className="us-row">
          <button type="button" className="us-btn-ghost" onClick={autoGenerateFromBrief}>
            ✨ {t.storyboard.generateFromBrief}
          </button>
          <button type="button" className="us-btn-cyan" onClick={() => addShot(project.id)}>
            + {t.storyboard.addShot}
          </button>
          <button type="button" className="us-btn-ghost" onClick={onExportManifest}>
            ↗ {t.storyboard.exportTimeline}
          </button>
          <button
            type="button"
            className="us-btn-amber"
            disabled={assembling}
            onClick={onAssemble}
          >
            ▶ {t.storyboard.assembleAll}
          </button>
        </div>
      </div>

      <div className="us-shot-grid">
        {shots.map((shot) => {
          const state = shot.videoUrl
            ? "done"
            : shot.keyframeApproved
              ? "approved"
              : "planned";
          const badgeLabel = shot.videoUrl
            ? t.storyboard.stage3
            : shot.keyframeApproved
              ? t.storyboard.stageApproved
              : shot.keyframeUrl
                ? t.storyboard.stage2
                : t.storyboard.stage1;
          const cost = estimateGenerationCostUsd(shot.modelId, { duration: shot.duration, resolution: "1080p" });
          const actor = VOICE_CAST.find((v) => v.id === shot.voiceActorId) ?? VOICE_CAST[0]!;
          const fit = shot.subtitle.trim()
            ? checkSyllableFit(shot.subtitle, shot.duration, actor.defaultWps)
            : null;
          const styleIssues = shot.subtitle.trim() ? auditMongolianLine(shot.subtitle) : [];

          return (
            <div key={shot.id} className="us-shot-card" data-approved={shot.keyframeApproved}>
              <div className="us-shot-head">
                <strong className="us-format-name">
                  {shot.title} · {shot.duration}
                  {t.storyboard.durationSec} · {formatCost(cost, locale)}
                </strong>
                <span className="us-stage-badge" data-state={state}>
                  {badgeLabel}
                </span>
              </div>

              <div className="us-shot-preview">
                {shot.videoUrl ? (
                  <video src={shot.videoUrl} controls muted playsInline />
                ) : shot.keyframeUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={shot.keyframeUrl} alt={shot.title} />
                ) : (
                  <span>{t.storyboard.stage1}</span>
                )}
              </div>

              <textarea
                className="us-textarea"
                rows={2}
                value={shot.prompt}
                onChange={(e) => updateShot(project.id, shot.id, { prompt: e.target.value })}
              />

              <input
                className="us-input"
                placeholder={t.storyboard.subtitleLine}
                value={shot.subtitle}
                onChange={(e) => updateShot(project.id, shot.id, { subtitle: e.target.value })}
              />

              {/* Live Mongolian Syllable Fit & Style Guard */}
              {(fit || styleIssues.length > 0) && (
                <div className="us-row">
                  {fit && (
                    <span
                      className="us-stage-badge"
                      data-state={fit.fits ? "approved" : "done"}
                    >
                      {fit.fits ? "✓" : "⚠"} ~{fit.estimatedDurationSec}s / {fit.durationSec}s (
                      {fit.estimatedSyllables}/{fit.maxSyllables})
                    </span>
                  )}
                  {styleIssues.map((iss, idx) => (
                    <span
                      key={idx}
                      className="us-stage-badge"
                      data-state="done"
                      title={locale === "en" ? iss.messageEn : iss.messageMn}
                    >
                      ⚠ {iss.excerpt}
                    </span>
                  ))}
                </div>
              )}

              {/* Per-Shot Voice Actor, Acting State, Upload & Mic Recorder */}
              <div className="us-field-grid">
                <select
                  className="us-input"
                  style={{ fontSize: 12, padding: "6px 8px" }}
                  value={shot.voiceActorId ?? VOICE_CAST[0]!.id}
                  onChange={(e) => updateShot(project.id, shot.id, { voiceActorId: e.target.value })}
                >
                  {VOICE_CAST.map((v) => (
                    <option key={v.id} value={v.id}>
                      {locale === "en" ? v.labelEn : v.labelMn}
                    </option>
                  ))}
                </select>
                <select
                  className="us-input"
                  style={{ fontSize: 12, padding: "6px 8px" }}
                  value={shot.actingStateId ?? ACTING_STATES[0]!.id}
                  onChange={(e) => updateShot(project.id, shot.id, { actingStateId: e.target.value })}
                >
                  {ACTING_STATES.map((a) => (
                    <option key={a.id} value={a.id}>
                      {locale === "en" ? a.labelEn : a.labelMn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="us-row">
                <button
                  type="button"
                  className="us-btn-cyan"
                  disabled={ttsShotId === shot.id || !shot.subtitle.trim()}
                  title={shot.subtitle.trim() ? "" : t.storyboard.voiceNeedSubtitle}
                  onClick={() => void generateVoiceForShot(shot)}
                >
                  {ttsShotId === shot.id ? `⏳ ${t.storyboard.generatingVoice}` : `🔊 ${t.storyboard.generateVoice}`}
                </button>
                <label className="us-btn-ghost" style={{ cursor: "pointer" }}>
                  ↑ Дуу оруулах
                  <input
                    type="file"
                    accept="audio/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void uploadVoiceForShot(shot.id, f);
                    }}
                  />
                </label>
                <button
                  type="button"
                  className={recordingShotId === shot.id ? "us-btn-amber" : "us-btn-ghost"}
                  onClick={() => void toggleMicRecord(shot.id)}
                >
                  {recordingShotId === shot.id ? "⏹ Зогсоох" : "🎙 Бичих"}
                </button>
                {shot.voiceAudioUrl && (
                  <audio src={shot.voiceAudioUrl} controls style={{ height: 28, flex: 1 }} />
                )}
              </div>
              {ttsStatusByShot[shot.id] && (
                <div
                  style={{
                    fontSize: 11,
                    color: ttsStatusByShot[shot.id]!.ok ? "var(--cyan)" : "var(--amber)",
                  }}
                >
                  {ttsStatusByShot[shot.id]!.text}
                </div>
              )}

              <div className="us-row">
                <label className="us-btn-ghost" style={{ cursor: "pointer" }}>
                  ↑ Keyframe
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void uploadKeyframeForShot(shot.id, f);
                    }}
                  />
                </label>

                <button
                  type="button"
                  className="us-btn-ghost"
                  onClick={() => loadInImageComposer(shot)}
                >
                  {t.storyboard.sendToImage}
                </button>

                <button
                  type="button"
                  className={shot.keyframeApproved ? "us-btn-cyan" : "us-btn-ghost"}
                  onClick={() =>
                    updateShot(project.id, shot.id, { keyframeApproved: !shot.keyframeApproved })
                  }
                >
                  {shot.keyframeApproved
                    ? `✓ ${t.storyboard.unapproveImage}`
                    : t.storyboard.approveImage}
                </button>

                <button
                  type="button"
                  className="us-btn-amber"
                  disabled={!shot.keyframeApproved}
                  title={shot.keyframeApproved ? "" : t.storyboard.lockedHint}
                  onClick={() => loadInVideoComposer(shot)}
                >
                  {t.storyboard.sendToVideo}
                </button>

                <button
                  type="button"
                  className="us-btn-ghost"
                  onClick={() => removeShot(project.id, shot.id)}
                >
                  ×
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- 4. AI Director View (Wired to OpenRouter LLM /api/director) ---------- */
export function DirectorView() {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const project = useActiveProject();
  const elements = useElements((s) => s.elements);
  const setShots = useStoryboard((s) => s.setShots);
  const setSection = useWorkspace((s) => s.setSection);

  const [script, setScript] = useState(project.voiceoverScript || project.concept);
  const [draft, setDraft] = useState<StoryboardShot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function buildPlan() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/director", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName: project.name,
          format: project.format,
          targetDuration: project.targetDuration,
          aspectRatio: project.aspectRatio,
          concept: project.concept,
          script,
          elements: elements.map((e) => ({
            name: e.name,
            handle: e.handle,
            description: e.description,
          })),
          locale,
        }),
      });
      const data = (await res.json()) as {
        shots?: Array<{
          title?: string;
          duration?: number;
          prompt?: string;
          subtitle?: string;
          modelId?: string;
        }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || `Director error (${res.status})`);
      const list = data.shots ?? [];
      const next: StoryboardShot[] = list.map((item, i) => ({
        id: `dir-${Date.now().toString(36)}-${i + 1}`,
        title: item.title || `${t.storyboard.shotTitle} ${i + 1}`,
        duration: Math.max(4, Math.min(10, Number(item.duration) || 5)),
        prompt: item.prompt || "",
        subtitle: item.subtitle || "",
        modelId: item.modelId || "veo-3.1-lite",
        keyframeApproved: false,
      }));
      setDraft(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(false);
    }
  }

  const totalCost = draft.reduce(
    (sum, sh) =>
      sum + estimateGenerationCostUsd(sh.modelId, { duration: sh.duration, resolution: "1080p" }),
    0,
  );

  return (
    <div className="us-panel">
      <div className="us-panel-head">
        <div>
          <h2 className="us-panel-title">{t.director.title}</h2>
          <p className="us-panel-sub">{t.director.subtitle}</p>
        </div>
      </div>

      <div className="us-card">
        <label className="us-label">
          <span>{t.director.scriptLabel}</span>
          <textarea
            className="us-textarea"
            rows={5}
            placeholder={t.director.scriptPlaceholder}
            value={script}
            onChange={(e) => setScript(e.target.value)}
          />
        </label>
        {error && (
          <div className="ohf-alert" role="alert">
            <span className="ohf-alert-text">{error}</span>
          </div>
        )}
        <div className="us-row">
          <button
            type="button"
            className="us-btn-amber"
            disabled={loading}
            onClick={() => void buildPlan()}
          >
            ✨ {loading ? "..." : t.director.buildPlan}
          </button>
          {draft.length > 0 && (
            <>
              <span className="us-stage-badge" data-state="approved">
                {t.director.totalEst}: {formatCost(totalCost, locale)}
              </span>
              <button
                type="button"
                className="us-btn-cyan"
                onClick={() => {
                  setShots(project.id, draft);
                  setSection("storyboard");
                }}
              >
                {t.director.applyToStoryboard} →
              </button>
            </>
          )}
        </div>
      </div>

      {draft.length > 0 && (
        <div className="us-shot-grid">
          {draft.map((sh) => (
            <div key={sh.id} className="us-shot-card">
              <div className="us-shot-head">
                <strong>
                  {sh.title} ({sh.duration}s)
                </strong>
                <span className="us-stage-badge">{sh.modelId}</span>
              </div>
              <p className="us-panel-sub">{sh.prompt}</p>
              {sh.subtitle && (
                <div className="us-stage-badge" data-state="approved">
                  “{sh.subtitle}”
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- 5. Creative Chat View (Wired to OpenRouter LLM /api/chat) ---------- */
export function ChatView() {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const project = useActiveProject();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setVideoPrompt = useVideoPrompt((s) => s.setText);
  const setSection = useWorkspace((s) => s.setSection);

  async function sendChat() {
    const clean = input.trim();
    if (!clean || loading) return;
    const nextHistory = [...messages, { role: "user" as const, content: clean }];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory,
          locale,
          projectContext: `${project.name} (${project.format}, ${project.targetDuration}s, ${project.aspectRatio}): ${project.concept}`,
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok) throw new Error(data.error || `Chat error (${res.status})`);
      if (data.reply) {
        setMessages((prev) => [...prev, { role: "assistant", content: data.reply! }]);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="us-panel">
      <div className="us-panel-head">
        <div>
          <h2 className="us-panel-title">{t.chat.title}</h2>
          <p className="us-panel-sub">{t.chat.subtitle}</p>
        </div>
      </div>

      <div className="us-card">
        <textarea
          className="us-textarea"
          rows={3}
          placeholder={t.chat.placeholder}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              void sendChat();
            }
          }}
        />
        {error && (
          <div className="ohf-alert" role="alert">
            <span className="ohf-alert-text">{error}</span>
          </div>
        )}
        <div className="us-row">
          <button
            type="button"
            className="us-btn-amber"
            disabled={loading || !input.trim()}
            onClick={() => void sendChat()}
          >
            {loading ? "..." : t.chat.send}
          </button>
        </div>
      </div>

      {messages.map((msg, idx) => (
        <div
          key={idx}
          className="us-card"
          style={{
            borderColor: msg.role === "assistant" ? "var(--cyan-32)" : "var(--line)",
          }}
        >
          <span className="us-stage-badge" data-state={msg.role === "assistant" ? "approved" : undefined}>
            {msg.role === "assistant" ? "Урлаач AI" : "Та"}
          </span>
          <p style={{ fontSize: 13.5, color: "var(--tx)", whiteSpace: "pre-wrap" }}>
            {msg.content}
          </p>
          {msg.role === "assistant" && (
            <div className="us-row">
              <button
                type="button"
                className="us-btn-cyan"
                onClick={() => {
                  setVideoPrompt(msg.content);
                  setSection("assets");
                }}
              >
                {t.chat.useAsPrompt}
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ---------- 6. Settings View (Mongolian Default + Optional English) ---------- */
export function SettingsView({
  keyConfigured,
  onOpenKeys,
}: {
  keyConfigured: boolean;
  onOpenKeys: () => void;
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const setLocale = useLocale((s) => s.setLocale);

  const memoryEnabled = useAgentMemory((s) => s.enabled);
  const setMemoryEnabled = useAgentMemory((s) => s.setEnabled);
  const talkingStyle = useAgentMemory((s) => s.talkingStyle);
  const setTalkingStyle = useAgentMemory((s) => s.setTalkingStyle);
  const visualPreferences = useAgentMemory((s) => s.visualPreferences);
  const removeVisualPreference = useAgentMemory((s) => s.removeVisualPreference);
  const projectTendencies = useAgentMemory((s) => s.projectTendencies);
  const workHistory = useAgentMemory((s) => s.workHistory);
  const customNotes = useAgentMemory((s) => s.customNotes);
  const addCustomNote = useAgentMemory((s) => s.addCustomNote);
  const removeCustomNote = useAgentMemory((s) => s.removeCustomNote);
  const clearMemory = useAgentMemory((s) => s.clearMemory);

  const [styleDraft, setStyleDraft] = useState(talkingStyle);
  const [noteDraft, setNoteDraft] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [spend, setSpend] = useState<{
    day: string;
    totalUsd: number;
    capUsd: number | null;
    capSource?: "settings" | "env" | "default";
    eventCount: number;
  } | null>(null);
  const [capDraft, setCapDraft] = useState("");
  const [capSaving, setCapSaving] = useState(false);
  const [capFeedback, setCapFeedback] = useState<{ kind: "saved" | "error"; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    void fetch("/api/spend")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (live && data && typeof data.totalUsd === "number") {
          setSpend(data);
          setCapDraft(data.capUsd === null ? "0" : String(data.capUsd));
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  async function saveSpendCap() {
    const trimmed = capDraft.trim();
    const parsed = trimmed === "" ? 0 : Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setCapFeedback({
        kind: "error",
        text: mn
          ? "Тэгээс их тоо эсвэл 0 (хязгааргүй) оруулна уу."
          : "Enter a positive amount, or 0 to turn the limit off.",
      });
      return;
    }
    setCapSaving(true);
    setCapFeedback(null);
    try {
      const res = await fetch("/api/spend", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ capUsd: parsed === 0 ? null : parsed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCapFeedback({
          kind: "error",
          text: typeof data?.error === "string" ? data.error : mn ? "Хадгалж чадсангүй." : "Could not save limit.",
        });
        return;
      }
      setSpend(data);
      setCapDraft(data.capUsd === null ? "0" : String(data.capUsd));
      setCapFeedback({ kind: "saved", text: mn ? "Хадгаллаа." : "Saved." });
    } catch {
      setCapFeedback({
        kind: "error",
        text: mn ? "Сүлжээний алдаа гарлаа. Дахин оролдоно уу." : "Network error. Please try again.",
      });
    } finally {
      setCapSaving(false);
    }
  }

  const topTendencies = Object.entries(projectTendencies)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <div className="us-panel">
      <div className="us-panel-head">
        <div>
          <h2 className="us-panel-title">{t.settings.title}</h2>
          <p className="us-panel-sub">{t.settings.subtitle}</p>
        </div>
      </div>

      {/* Language Switcher */}
      <div className="us-card">
        <div className="us-shot-head">
          <div>
            <strong className="us-format-name">{t.settings.languageTitle}</strong>
            <p className="us-panel-sub">{t.settings.languageDesc}</p>
          </div>
          <div className="us-lang-switch">
            <button
              type="button"
              className="us-lang-btn"
              data-active={locale === "mn"}
              onClick={() => setLocale("mn")}
            >
              {t.settings.langMn}
            </button>
            <button
              type="button"
              className="us-lang-btn"
              data-active={locale === "en"}
              onClick={() => setLocale("en")}
            >
              {t.settings.langEn}
            </button>
          </div>
        </div>
      </div>

      {/* Main Agent System-Wide Memory (ON / OFF + Control Center) */}
      <div className="us-card us-memory-card">
        <div className="us-shot-head">
          <div>
            <strong className="us-format-name">
              {mn ? "Үндсэн агентын санах ой" : "Main Agent Memory"}
            </strong>
            <p className="us-panel-sub">
              {mn
                ? "Таны ажлын түүх, төслүүд, дүрслэлийн сонирхол, харилцааны хэв маяг болон ихэвчлэн хийдэг бүтээлийн чиг хандлагыг Чат ба Найруулагч горимд санаж ажиллана."
                : "Helps the main agent remember your work history, projects, visual preferences, talking style, and recurring project tendencies across Chat and Director modes."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={memoryEnabled}
            className="us-mem-switch"
            data-on={memoryEnabled}
            onClick={() => setMemoryEnabled(!memoryEnabled)}
          >
            <span className="us-mem-switch-track">
              <span className="us-mem-switch-thumb" />
            </span>
            <span>
              {memoryEnabled
                ? mn
                  ? "Асаалттай"
                  : "On"
                : mn
                  ? "Унтраалттай"
                  : "Off"}
            </span>
          </button>
        </div>

        <div className="us-mem-grid" data-disabled={!memoryEnabled}>
          {/* Talking Style */}
          <div className="us-mem-block">
            <label className="us-mem-lbl" htmlFor="us-mem-talking">
              {mn ? "Харилцааны хэв маяг" : "Talking & Communication Style"}
            </label>
            <form
              className="us-mem-inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                setTalkingStyle(styleDraft);
              }}
            >
              <input
                id="us-mem-talking"
                className="us-mem-input"
                placeholder={
                  mn
                    ? "Жишээ нь: Товч, шууд, цэвэр монгол хэлээр ярилцдаг"
                    : "e.g. Concise, direct, prefers warm cinematic Mongolian"
                }
                value={styleDraft}
                onChange={(e) => setStyleDraft(e.target.value)}
              />
              <button type="submit" className="us-mem-save-btn">
                {mn ? "Хадгалах" : "Save"}
              </button>
            </form>
          </div>

          {/* Visual Preferences */}
          <div className="us-mem-block">
            <span className="us-mem-lbl">
              {mn ? "Дүрслэлийн сонирхол" : "Visual Style Preferences"} ({visualPreferences.length})
            </span>
            {visualPreferences.length === 0 ? (
              <p className="us-mem-empty">
                {mn
                  ? "Найруулагч горимд дүрслэлийн хэв маяг сонгоход автоматаар хадгалагдана."
                  : "Automatically learned as you select visual styles and approve plans."}
              </p>
            ) : (
              <div className="us-mem-tags">
                {visualPreferences.map((pref) => (
                  <span key={pref} className="us-mem-tag">
                    <span>{pref}</span>
                    <button
                      type="button"
                      aria-label={mn ? "Хасах" : "Remove"}
                      onClick={() => removeVisualPreference(pref)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Project Tendencies & Work History */}
          <div className="us-mem-block">
            <span className="us-mem-lbl">
              {mn ? "Ихэвчлэн хийдэг төслүүд ба ажлын түүх" : "Project Tendencies & Work History"}
            </span>
            <div className="us-mem-stats-row">
              {topTendencies.length > 0 ? (
                topTendencies.map(([fmt, count]) => (
                  <span key={fmt} className="us-mem-tendency-pill">
                    {fmt} · {count}×
                  </span>
                ))
              ) : (
                <span className="us-mem-empty">
                  {mn ? "Төслийн чиг хандлага хуримтлагдаж байна." : "Gathering project tendencies."}
                </span>
              )}
              <span className="us-mem-count-pill">
                {workHistory.length} {mn ? "ажлын тэмдэглэл" : "history items"}
              </span>
            </div>
          </div>

          {/* Pinned Custom Notes */}
          <div className="us-mem-block">
            <label className="us-mem-lbl" htmlFor="us-mem-note">
              {mn ? "Агентад сануулах тусгай тэмдэглэл" : "Pinned Memory Notes"} ({customNotes.length})
            </label>
            <form
              className="us-mem-inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (!noteDraft.trim()) return;
                addCustomNote(noteDraft);
                setNoteDraft("");
              }}
            >
              <input
                id="us-mem-note"
                className="us-mem-input"
                placeholder={
                  mn
                    ? "Жишээ нь: Би голдуу 60 секундийн түүхэн баримтат болон анимэйшн хийдэг"
                    : "e.g. I mostly produce 60s cinematic brand films and stylized animations"
                }
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
              />
              <button type="submit" className="us-mem-save-btn">
                + {mn ? "Нэмэх" : "Add"}
              </button>
            </form>
            {customNotes.length > 0 && (
              <ul className="us-mem-notes-list">
                {customNotes.map((note, idx) => (
                  <li key={`${idx}-${note.slice(0, 12)}`} className="us-mem-note-row">
                    <span>{note}</span>
                    <button
                      type="button"
                      className="us-mem-note-del"
                      aria-label={mn ? "Устгах" : "Delete"}
                      onClick={() => removeCustomNote(idx)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Footer Clear Action */}
          <div className="us-mem-foot">
            <span className="us-mem-hint">
              {memoryEnabled
                ? mn
                  ? "Санах ой Чат ба Найруулагч горимд идэвхтэй ашиглагдаж байна."
                  : "Memory is actively personalizing Chat & Director Mode."
                : mn
                  ? "Санах ой унтарсан — агент өмнөх түүхийг уншихгүй, шинээр бичихгүй."
                  : "Memory is paused — the agent will neither read nor record memory."}
            </span>
            {confirmClear ? (
              <div className="us-mem-confirm-row">
                <button
                  type="button"
                  className="us-mem-danger-btn"
                  onClick={() => {
                    clearMemory();
                    setStyleDraft("");
                    setConfirmClear(false);
                  }}
                >
                  {mn ? "Тийм, бүгдийг устгах" : "Confirm clear"}
                </button>
                <button
                  type="button"
                  className="us-mem-cancel-btn"
                  onClick={() => setConfirmClear(false)}
                >
                  {mn ? "Болих" : "Cancel"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="us-mem-cancel-btn"
                onClick={() => setConfirmClear(true)}
              >
                {mn ? "Санах ойг цэвэрлэх" : "Clear memory"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Daily Spend Guardrail */}
      <div className="us-card">
        <div className="us-shot-head">
          <div>
            <strong className="us-format-name">
              {mn ? "Өдрийн зардлын хяналт" : "Daily Spend Guardrail"}
            </strong>
            <p className="us-panel-sub">
              {mn
                ? "OpenRouter-д өдөрт зарцуулах ойролцоо дүнгээ энд хянаж, санамсаргүй илүү төлбөр гарахаас сэргийлнэ. Тогтоосон хязгаарт хүрвэл шинэ зураг, бичлэг хийхээ түр зогсооно."
                : "Keep track of your estimated daily OpenRouter usage and avoid surprise charges. When you reach the limit you set, new generations pause automatically."}
            </p>
          </div>
          {spend ? (
            <span
              className="us-stage-badge"
              data-state={spend.capUsd !== null && spend.totalUsd >= spend.capUsd ? "planned" : "approved"}
            >
              ${spend.totalUsd.toFixed(2)}
              {spend.capUsd !== null
                ? ` / $${Number.isInteger(spend.capUsd) ? spend.capUsd.toFixed(0) : spend.capUsd.toFixed(2)}`
                : mn
                  ? " · Хязгааргүй"
                  : " · No limit"}
            </span>
          ) : (
            <span className="us-stage-badge">…</span>
          )}
        </div>
        {spend && (
          <div className="us-mem-block">
            <label className="us-mem-lbl" htmlFor="us-spend-cap">
              {mn ? "Өдрийн дээд хязгаар (ам.доллар)" : "Daily limit (USD)"}
            </label>
            <form
              className="us-mem-inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                void saveSpendCap();
              }}
            >
              <input
                id="us-spend-cap"
                type="number"
                min="0"
                step="0.5"
                inputMode="decimal"
                className="us-mem-input"
                placeholder="20"
                value={capDraft}
                onChange={(e) => {
                  setCapDraft(e.target.value);
                  if (capFeedback) setCapFeedback(null);
                }}
              />
              <button type="submit" className="us-mem-save-btn" disabled={capSaving}>
                {capSaving
                  ? mn
                    ? "Хадгалж байна…"
                    : "Saving…"
                  : mn
                    ? "Хадгалах"
                    : "Save"}
              </button>
            </form>
            <p className="us-mem-hint">
              {capFeedback ? (
                capFeedback.text
              ) : mn ? (
                `${spend.day} · Өнөөдөр ${spend.eventCount} удаа ашигласан. 0 гэж хадгалбал хязгааргүй болно.`
              ) : (
                `${spend.day} · ${spend.eventCount} ${spend.eventCount === 1 ? "generation" : "generations"} today. Set to 0 to turn the daily limit off.`
              )}
            </p>
          </div>
        )}
      </div>

      {/* OpenRouter Key */}
      <div className="us-card">
        <div className="us-shot-head">
          <div>
            <strong className="us-format-name">{t.settings.apiKeyTitle}</strong>
            <p className="us-panel-sub">
              {keyConfigured ? t.settings.apiKeyConnected : t.settings.apiKeyMissing}
            </p>
          </div>
          <button type="button" className="us-btn-amber" onClick={onOpenKeys}>
            {t.settings.manageKey}
          </button>
        </div>
      </div>

      {/* Illustrated OpenRouter Setup Manual (MN / EN) */}
      <OpenRouterSetupGuide />

      {/* Mandatory AI Metadata Hygiene */}
      <div className="us-card">
        <div className="us-shot-head">
          <div>
            <strong className="us-format-name">{t.settings.hygieneTitle}</strong>
            <p className="us-panel-sub">{t.settings.hygieneDesc}</p>
          </div>
          <span className="us-stage-badge" data-state="approved">
            ✓ {t.settings.hygieneOn}
          </span>
        </div>
      </div>

      {/* Deferred DaVinci Resolve Seam */}
      <div className="us-card">
        <div className="us-shot-head">
          <div>
            <strong className="us-format-name">{t.settings.resolveTitle}</strong>
            <p className="us-panel-sub">{t.settings.resolveDesc}</p>
          </div>
          <span className="us-stage-badge">{t.settings.resolveHold}</span>
        </div>
      </div>
    </div>
  );
}
