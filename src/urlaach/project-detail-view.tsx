"use client";

import { useMemo, useState } from "react";

import {
  DEFAULT_WORLD_LOCK,
  EMPTY_CHAPTERS,
  deriveChapterStatus,
  useChapters,
} from "@/generation/stores/chapters";
import { useElements } from "@/generation/stores/elements";
import type { StudioProject } from "@/generation/stores/projects";
import { EMPTY_SHOTS, useStoryboard } from "@/generation/stores/storyboard";
import { useLocale } from "@/i18n";

import { formatClock } from "./director/director-helpers";
import { saveFile } from "./download";
import { ImageIcon, VideoIcon } from "./icons";

const ASPECT_OPTIONS = ["16:9", "9:16", "1:1", "4:5"] as const;
const DURATION_OPTIONS = [
  { sec: 15, mn: "15с", en: "15s" },
  { sec: 30, mn: "30с", en: "30s" },
  { sec: 60, mn: "1 мин", en: "1 min" },
  { sec: 180, mn: "3 мин", en: "3 min" },
  { sec: 300, mn: "5 мин", en: "5 min" },
  { sec: 600, mn: "10 мин", en: "10 min" },
] as const;

export function ProjectDetailView(props: {
  project: StudioProject;
  isActive: boolean;
  onBack: () => void;
  onOpenInDirector: () => void;
  onUpdate: (patch: Partial<Omit<StudioProject, "id" | "folders">>) => void;
  onDelete: () => void;
}) {
  const { project, isActive, onBack, onOpenInDirector, onUpdate, onDelete } = props;
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";

  const shots = useStoryboard((s) => s.shotsByProject[project.id] ?? EMPTY_SHOTS);
  const chapters = useChapters((s) => s.chaptersByProject[project.id] ?? EMPTY_CHAPTERS);
  const worldLock = useChapters((s) => s.worldLockByProject[project.id] ?? DEFAULT_WORLD_LOCK);
  const masterUrl = useChapters((s) => s.masterSettingsByProject[project.id]?.masterVideoUrl);
  const allElements = useElements((s) => s.elements);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(project.name);
  const [editConcept, setEditConcept] = useState(project.concept || "");
  const [editAspect, setEditAspect] = useState(project.aspectRatio || "16:9");
  const [editDuration, setEditDuration] = useState(project.targetDuration || 60);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const projectElements = useMemo(() => {
    const worldSet = new Set(worldLock.elementIds);
    return allElements.filter((el) => el.projectId === project.id || worldSet.has(el.id));
  }, [allElements, project.id, worldLock.elementIds]);

  const orderedShots = useMemo(() => {
    if (chapters.length === 0) return shots;
    const chIds = new Set(chapters.map((c) => c.id));
    const grouped = chapters.flatMap((ch) => shots.filter((s) => s.chapterId === ch.id));
    const ungrouped = shots.filter((s) => !s.chapterId || !chIds.has(s.chapterId));
    return ungrouped.length > 0 ? [...grouped, ...ungrouped] : grouped;
  }, [chapters, shots]);

  const renderedClips = useMemo(
    () => orderedShots.filter((s) => Boolean(s.videoUrl)),
    [orderedShots],
  );
  const keyframes = useMemo(
    () => orderedShots.filter((s) => Boolean(s.keyframeUrl)),
    [orderedShots],
  );
  const voices = useMemo(
    () => orderedShots.filter((s) => Boolean(s.voiceAudioUrl)),
    [orderedShots],
  );

  const totalSec =
    orderedShots.reduce((acc, s) => acc + (s.duration || 6), 0) || project.targetDuration || 0;

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const clean = editName.trim();
    if (!clean) return;
    onUpdate({
      name: clean,
      concept: editConcept.trim(),
      aspectRatio: editAspect,
      targetDuration: editDuration,
    });
    setEditing(false);
  }

  return (
    <div className="proj-detail">
      <div className="proj-detail-top">
        <button type="button" className="proj-back-btn" onClick={onBack}>
          ← {mn ? "Төслүүд рүү буцах" : "Back to Projects"}
        </button>

        <div className="proj-detail-actions">
          <button type="button" className="proj-new-btn" onClick={onOpenInDirector}>
            {mn ? "Найруулагч горимд нээх" : "Open in Director Studio"}
          </button>
          <button
            type="button"
            className="proj-act-btn"
            onClick={() => {
              setConfirmDelete(false);
              setEditName(project.name);
              setEditConcept(project.concept || "");
              setEditAspect(project.aspectRatio || "16:9");
              setEditDuration(project.targetDuration || 60);
              setEditing((v) => !v);
            }}
          >
            {mn ? "Засах" : "Edit"}
          </button>
          <button
            type="button"
            className="proj-act-btn proj-act-danger-ghost"
            onClick={() => {
              setEditing(false);
              setConfirmDelete((v) => !v);
            }}
          >
            {mn ? "Устгах" : "Delete"}
          </button>
        </div>
      </div>

      {confirmDelete && (
        <div className="proj-delete-confirm">
          <span>
            {mn
              ? `"${project.name}" төсөл болон доторх бүх үзэгдлийг устгах уу?`
              : `Delete "${project.name}" and all its scenes?`}
          </span>
          <div className="proj-delete-btns">
            <button type="button" className="proj-act-btn proj-act-danger" onClick={onDelete}>
              {mn ? "Тийм, устгах" : "Yes, Delete"}
            </button>
            <button
              type="button"
              className="proj-act-btn"
              onClick={() => setConfirmDelete(false)}
            >
              {mn ? "Болих" : "Cancel"}
            </button>
          </div>
        </div>
      )}

      {editing ? (
        <form className="proj-detail-edit-card" onSubmit={handleSave}>
          <label className="proj-edit-field">
            <span>{mn ? "Төслийн нэр" : "Project Name"}</span>
            <input
              type="text"
              className="proj-edit-input"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              autoFocus
            />
          </label>

          <div className="proj-edit-row">
            <label className="proj-edit-field">
              <span>{mn ? "Харьцаа" : "Aspect Ratio"}</span>
              <select
                className="proj-edit-input"
                value={editAspect}
                onChange={(e) => setEditAspect(e.target.value)}
              >
                {ASPECT_OPTIONS.map((ar) => (
                  <option key={ar} value={ar}>
                    {ar}
                  </option>
                ))}
              </select>
            </label>
            <label className="proj-edit-field">
              <span>{mn ? "Зорилтот урт" : "Target Duration"}</span>
              <select
                className="proj-edit-input"
                value={editDuration}
                onChange={(e) => setEditDuration(Number(e.target.value))}
              >
                {DURATION_OPTIONS.map((d) => (
                  <option key={d.sec} value={d.sec}>
                    {mn ? d.mn : d.en}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="proj-edit-field">
            <span>{mn ? "Ерөнхий санаа" : "Concept"}</span>
            <textarea
              rows={3}
              className="proj-edit-input"
              value={editConcept}
              onChange={(e) => setEditConcept(e.target.value)}
            />
          </label>

          <div className="proj-edit-actions">
            <button type="submit" className="proj-act-btn proj-act-save">
              {mn ? "Хадгалах" : "Save Changes"}
            </button>
            <button type="button" className="proj-act-btn" onClick={() => setEditing(false)}>
              {mn ? "Болих" : "Cancel"}
            </button>
          </div>
        </form>
      ) : (
        <section className="proj-detail-hero">
          <div className="proj-detail-title-row">
            <h1>{project.name}</h1>
            <div className="proj-detail-badges">
              <span className="proj-badge">{project.aspectRatio || "16:9"}</span>
              <span className="proj-badge">{formatClock(totalSec)}</span>
              {isActive && (
                <span className="proj-badge proj-badge-active">
                  {mn ? "Идэвхтэй" : "Active"}
                </span>
              )}
            </div>
          </div>

          {project.concept && <p className="proj-detail-concept">{project.concept}</p>}
          {worldLock.styleNote && (
            <div className="proj-detail-style">
              <strong>{mn ? "Хэв маяг:" : "Visual Style:"}</strong> {worldLock.styleNote}
            </div>
          )}

          <div className="proj-stat-strip">
            <div className="proj-stat-box">
              <strong>{orderedShots.length}</strong>
              <span>{mn ? "Үзэгдэл" : "Scenes"}</span>
            </div>
            <div className="proj-stat-box">
              <strong>{keyframes.length}</strong>
              <span>{mn ? "Гол зураг" : "Keyframes"}</span>
            </div>
            <div className="proj-stat-box">
              <strong>{renderedClips.length}</strong>
              <span>{mn ? "Видео клип" : "Video Clips"}</span>
            </div>
            <div className="proj-stat-box">
              <strong>{voices.length}</strong>
              <span>{mn ? "Дуу хоолой" : "Voiceovers"}</span>
            </div>
            <div className="proj-stat-box">
              <strong>{projectElements.length}</strong>
              <span>{mn ? "Дүр ба орчин" : "Elements"}</span>
            </div>
          </div>
        </section>
      )}

      {/* Final Master Video */}
      {masterUrl && (
        <section className="proj-detail-section">
          <div className="proj-section-head">
            <h2>{mn ? "Бэлэн болсон эцсийн видео" : "Final Assembled Video"}</h2>
            <button
              type="button"
              className="proj-act-btn proj-act-save"
              onClick={() => void saveFile(masterUrl, `${project.name || "urlaach"}-master.mp4`)}
            >
              {mn ? "Татах" : "Download"}
            </button>
          </div>
          <video src={masterUrl} controls playsInline className="proj-detail-master-video" />
        </section>
      )}

      {/* Chapters Overview (when multi-chapter project) */}
      {chapters.length > 0 && (
        <section className="proj-detail-section">
          <div className="proj-section-head">
            <h2>{mn ? `Бүлгүүд (${chapters.length})` : `Chapters (${chapters.length})`}</h2>
          </div>
          <div className="proj-chapters-list">
            {chapters.map((ch) => {
              const chShots = shots.filter((s) => s.chapterId === ch.id);
              const status = deriveChapterStatus(ch, shots);
              return (
                <div key={ch.id} className="proj-chapter-row">
                  <div>
                    <strong>{ch.title}</strong>
                    {ch.summary && <p>{ch.summary}</p>}
                  </div>
                  <span className="proj-badge">
                    {chShots.length} {mn ? "үзэгдэл" : "scenes"} · {status}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Scenes & Rendered Clips */}
      <section className="proj-detail-section">
        <div className="proj-section-head">
          <h2>
            {mn
              ? `Үзэгдлүүд ба видео клипүүд (${orderedShots.length})`
              : `Scenes & Clips (${orderedShots.length})`}
          </h2>
        </div>

        {orderedShots.length === 0 ? (
          <p className="proj-detail-empty">
            {mn
              ? "Одоогоор үзэгдэл үүсээгүй байна. \"Найруулагч горимд нээх\" товчоор хамтран төлөвлөөрэй."
              : "No scenes created yet. Open in Director Studio to plan and generate."}
          </p>
        ) : (
          <div className="proj-clips-grid">
            {orderedShots.map((shot, idx) => (
              <div key={shot.id} className="proj-clip-card">
                <div className="proj-clip-media-wrap">
                  {shot.videoUrl ? (
                    <video
                      src={shot.videoUrl}
                      poster={shot.keyframeUrl}
                      controls
                      playsInline
                      className="proj-clip-media"
                    />
                  ) : shot.keyframeUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={shot.keyframeUrl} alt={shot.title} className="proj-clip-media" />
                  ) : (
                    <div className="proj-clip-empty">
                      <VideoIcon size={22} />
                    </div>
                  )}
                  <span className="proj-clip-num">
                    {String(idx + 1).padStart(2, "0")} · {shot.duration}
                    {mn ? "с" : "s"}
                  </span>
                </div>

                <div className="proj-clip-body">
                  <div className="proj-clip-head">
                    <strong>{shot.title}</strong>
                    {shot.videoUrl && (
                      <button
                        type="button"
                        className="proj-act-btn"
                        onClick={() =>
                          void saveFile(shot.videoUrl!, `${project.name}-clip-${idx + 1}.mp4`)
                        }
                      >
                        {mn ? "Татах" : "Save"}
                      </button>
                    )}
                  </div>
                  {shot.subtitle && <p className="proj-clip-sub">{shot.subtitle}</p>}
                  {shot.voiceAudioUrl && (
                    <audio
                      src={shot.voiceAudioUrl}
                      controls
                      preload="none"
                      className="proj-clip-audio"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Project Elements */}
      {projectElements.length > 0 && (
        <section className="proj-detail-section">
          <div className="proj-section-head">
            <h2>
              {mn
                ? `Дүр ба орчин (${projectElements.length})`
                : `Characters & Elements (${projectElements.length})`}
            </h2>
          </div>
          <div className="proj-el-grid">
            {projectElements.map((el) => (
              <div key={el.id} className="ds-el-card">
                <div className="ds-el-thumb">
                  {el.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={el.imageUrl} alt={el.name} />
                  ) : (
                    <ImageIcon size={16} />
                  )}
                </div>
                <div className="ds-el-info">
                  <div className="ds-el-top">
                    <strong>{el.name}</strong>
                    <span className="ds-el-handle">@{el.handle}</span>
                  </div>
                  {el.description && <p className="ds-el-desc">{el.description}</p>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
