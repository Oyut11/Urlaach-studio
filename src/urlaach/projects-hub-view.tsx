"use client";

import { useMemo, useState } from "react";

import { hasDirectorProjectWork, resolveProjectDisplayTitle } from "@/generation/director-project";
import { useChapters } from "@/generation/stores/chapters";
import { useElements } from "@/generation/stores/elements";
import { useAgentHandoff } from "@/generation/stores/handoff";
import { useProjects, type StudioProject } from "@/generation/stores/projects";
import { useStoryboard } from "@/generation/stores/storyboard";
import { useWorkspace } from "@/generation/stores/workspace";
import { useLocale } from "@/i18n";

import { findBestDirectorSession, formatClock } from "./director/director-helpers";
import { VideoIcon } from "./icons";
import { ProjectDetailView } from "./project-detail-view";

const ASPECT_OPTIONS = ["16:9", "9:16", "1:1", "4:5"] as const;
const DURATION_OPTIONS = [
  { sec: 15, mn: "15с", en: "15s" },
  { sec: 30, mn: "30с", en: "30s" },
  { sec: 60, mn: "1 мин", en: "1 min" },
  { sec: 180, mn: "3 мин", en: "3 min" },
  { sec: 300, mn: "5 мин", en: "5 min" },
  { sec: 600, mn: "10 мин", en: "10 min" },
] as const;

export function ProjectsHubView() {
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";

  const projects = useProjects((s) => s.projects);
  const activeProjectId = useProjects((s) => s.activeProjectId);
  const setActiveProject = useProjects((s) => s.setActiveProject);
  const createProject = useProjects((s) => s.createProject);
  const updateProject = useProjects((s) => s.updateProject);
  const deleteProject = useProjects((s) => s.deleteProject);
  const openDirectorBrief = useWorkspace((s) => s.openDirectorBrief);
  const openDirectorCanvas = useWorkspace((s) => s.openDirectorCanvas);

  const shotsByProject = useStoryboard((s) => s.shotsByProject);
  const setShots = useStoryboard((s) => s.setShots);
  const chaptersByProject = useChapters((s) => s.chaptersByProject);
  const clearProjectChapters = useChapters((s) => s.clearProjectChapters);
  const masterByProject = useChapters((s) => s.masterSettingsByProject);
  const allElements = useElements((s) => s.elements);
  const removeElement = useElements((s) => s.removeElement);
  const directorSessions = useAgentHandoff((s) => s.directorSessions);
  const setActiveDirectorSessionId = useAgentHandoff((s) => s.setActiveDirectorSessionId);
  const deleteProjectDirectorSessions = useAgentHandoff((s) => s.deleteProjectDirectorSessions);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editConcept, setEditConcept] = useState("");
  const [editAspect, setEditAspect] = useState("16:9");
  const [editDuration, setEditDuration] = useState(60);

  // Inline safe delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  // Selected project for full Project Detail screen
  const [detailProjectId, setDetailProjectId] = useState<string | null>(null);

  const sortedProjects = useMemo(
    () =>
      [...projects]
        .filter((proj) => {
          const hasUserSession = directorSessions.some(
            (s) => s.projectId === proj.id && s.feed.some((m) => m.role === "user"),
          );
          const hasCustomName = !/^(Шинэ төсөл|New Project)(\s+\d+)?$/i.test(proj.name.trim());
          return hasDirectorProjectWork(proj) || hasUserSession || hasCustomName;
        })
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    [projects, directorSessions, shotsByProject, chaptersByProject, masterByProject, allElements],
  );

  const detailProject = useMemo(
    () => (detailProjectId ? projects.find((p) => p.id === detailProjectId) ?? null : null),
    [detailProjectId, projects],
  );

  function openProjectDetail(proj: StudioProject) {
    if (editingId === proj.id || confirmDeleteId === proj.id) return;
    setDetailProjectId(proj.id);
  }

  function openProjectInDirector(projId: string) {
    const handoff = useAgentHandoff.getState();
    const best = findBestDirectorSession(
      handoff.directorSessions,
      projId,
      handoff.activeDirectorSessionId,
    );
    setActiveDirectorSessionId(best?.id ?? null);
    setActiveProject(projId);
    openDirectorCanvas();
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    createProject(clean);
    setNewName("");
    setCreating(false);
    openDirectorBrief();
  }

  function startEdit(proj: StudioProject) {
    setConfirmDeleteId(null);
    setEditingId(proj.id);
    setEditName(proj.name);
    setEditConcept(proj.concept || "");
    setEditAspect(proj.aspectRatio || "16:9");
    setEditDuration(proj.targetDuration || 60);
  }

  function saveEdit(e: React.FormEvent, projId: string) {
    e.preventDefault();
    e.stopPropagation();
    const cleanName = editName.trim();
    if (!cleanName) return;
    updateProject(projId, {
      name: cleanName,
      concept: editConcept.trim(),
      aspectRatio: editAspect,
      targetDuration: editDuration,
    });
    setEditingId(null);
  }

  function executeDelete(projId: string) {
    // Cascade-clean associated shots, chapters, director sessions, and project-scoped elements
    setShots(projId, []);
    clearProjectChapters(projId);
    deleteProjectDirectorSessions(projId);
    for (const el of allElements) {
      if (el.projectId === projId) {
        removeElement(el.id);
      }
    }
    deleteProject(projId);
    setConfirmDeleteId(null);
    if (editingId === projId) setEditingId(null);
    if (detailProjectId === projId) setDetailProjectId(null);
  }

  if (detailProject) {
    return (
      <div className="proj-hub-scroll">
        <ProjectDetailView
          project={detailProject}
          isActive={detailProject.id === activeProjectId}
          onBack={() => setDetailProjectId(null)}
          onOpenInDirector={() => openProjectInDirector(detailProject.id)}
          onUpdate={(patch) => updateProject(detailProject.id, patch)}
          onDelete={() => executeDelete(detailProject.id)}
        />
      </div>
    );
  }

  return (
    <div className="proj-hub-scroll">
      <div className="proj-hub">
      <header className="proj-hub-head">
        <div>
          <h1 className="proj-hub-title">{mn ? "Миний төслүүд" : "My Projects"}</h1>
          <p className="proj-hub-sub">
            {mn
              ? "Ажилласан бүх видео төслүүдээ эндээс сонгох, засах эсвэл устгах боломжтой."
              : "Open, edit, or delete any project you worked on."}
          </p>
        </div>

        <button
          type="button"
          className="proj-new-btn"
          onClick={() => setCreating((v) => !v)}
        >
          + {mn ? "Шинэ төсөл" : "New Project"}
        </button>
      </header>

      {creating && (
        <form className="proj-create-bar" onSubmit={handleCreate}>
          <input
            type="text"
            className="proj-create-input"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={mn ? "Төслийн нэр (ж.нь: Брэндийн 5 минутын кино)" : "Project name..."}
            autoFocus
            required
          />
          <button type="submit" className="proj-new-btn">
            {mn ? "Үүсгэж нээх" : "Create & Open"}
          </button>
          <button
            type="button"
            className="proj-cancel-btn"
            onClick={() => {
              setCreating(false);
              setNewName("");
            }}
          >
            {mn ? "Болих" : "Cancel"}
          </button>
        </form>
      )}

      <div className="proj-grid">
        {sortedProjects.map((proj) => {
          const shots = shotsByProject[proj.id] ?? [];
          const chapters = chaptersByProject[proj.id] ?? [];
          const masterUrl = masterByProject[proj.id]?.masterVideoUrl;
          const renderedClips = shots.filter((s) => Boolean(s.videoUrl));
          const firstKeyframe = shots.find((s) => Boolean(s.keyframeUrl))?.keyframeUrl;
          const firstClip = renderedClips[0]?.videoUrl;
          const totalSec =
            shots.reduce((acc, s) => acc + (s.duration || 6), 0) || proj.targetDuration || 0;
          const isActive = proj.id === activeProjectId;
          const isEditing = editingId === proj.id;
          const isConfirmingDelete = confirmDeleteId === proj.id;
          const isDefaultName = /^(Шинэ төсөл|New Project)(\s+\d+)?$/i.test(proj.name.trim());
          const linkedSession = isDefaultName
            ? directorSessions
                .filter((s) => s.projectId === proj.id && s.title.trim())
                .sort((a, b) => b.updatedAt - a.updatedAt)[0]
            : undefined;
          const displayTitle = resolveProjectDisplayTitle(proj, linkedSession?.title, mn);

          const statusText = masterUrl
            ? mn
              ? "Эцсийн видео бэлэн"
              : "Final video ready"
            : renderedClips.length > 0
              ? mn
                ? `${renderedClips.length}/${shots.length} клип бэлэн`
                : `${renderedClips.length}/${shots.length} clips ready`
              : shots.length > 0
                ? mn
                  ? `${shots.length} үзэгдэл`
                  : `${shots.length} scenes`
                : chapters.length > 0
                  ? mn
                    ? `${chapters.length} бүлэг`
                    : `${chapters.length} chapters`
                  : mn
                    ? "Ноорог"
                    : "Draft";

          return (
            <article
              key={proj.id}
              className="proj-card"
              data-active={isActive}
              data-editing={isEditing}
              onClick={() => openProjectDetail(proj)}
              role="button"
              tabIndex={isEditing ? -1 : 0}
              onKeyDown={(e) => {
                if (!isEditing && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  openProjectDetail(proj);
                }
              }}
            >
              <div className="proj-cover">
                {masterUrl || firstClip ? (
                  <video
                    src={masterUrl || firstClip}
                    poster={firstKeyframe}
                    muted
                    playsInline
                    className="proj-cover-media"
                  />
                ) : firstKeyframe ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={firstKeyframe} alt={proj.name} className="proj-cover-media" />
                ) : (
                  <div className="proj-cover-empty">
                    <VideoIcon size={28} />
                  </div>
                )}

                <div className="proj-cover-badges">
                  <span className="proj-badge">{proj.aspectRatio || "16:9"}</span>
                  {totalSec > 0 && <span className="proj-badge">{formatClock(totalSec)}</span>}
                  {isActive && (
                    <span className="proj-badge proj-badge-active">
                      {mn ? "Идэвхтэй" : "Active"}
                    </span>
                  )}
                </div>
              </div>

              {isEditing ? (
                <form
                  className="proj-edit-form"
                  onClick={(e) => e.stopPropagation()}
                  onSubmit={(e) => saveEdit(e, proj.id)}
                >
                  <label className="proj-edit-field">
                    <span>{mn ? "Төслийн нэр" : "Project name"}</span>
                    <input
                      type="text"
                      className="proj-edit-input"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      autoFocus
                      required
                    />
                  </label>

                  <div className="proj-edit-row">
                    <label className="proj-edit-field">
                      <span>{mn ? "Харьцаа" : "Aspect"}</span>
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
                      <span>{mn ? "Урт" : "Duration"}</span>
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
                      rows={2}
                      className="proj-edit-input"
                      value={editConcept}
                      onChange={(e) => setEditConcept(e.target.value)}
                      placeholder={mn ? "Төслийн товч тайлбар..." : "Short description..."}
                    />
                  </label>

                  <div className="proj-edit-actions">
                    <button type="submit" className="proj-act-btn proj-act-save">
                      {mn ? "Хадгалах" : "Save"}
                    </button>
                    <button
                      type="button"
                      className="proj-act-btn"
                      onClick={() => setEditingId(null)}
                    >
                      {mn ? "Болих" : "Cancel"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="proj-card-body">
                  <div className="proj-card-top">
                    <h2 className="proj-card-title">{displayTitle}</h2>
                    <span className="proj-status" data-ready={Boolean(masterUrl)}>
                      {statusText}
                    </span>
                  </div>
                  {isDefaultName && displayTitle !== proj.name && (
                    <p className="proj-card-concept proj-muted">{proj.name}</p>
                  )}
                  {proj.concept ? (
                    <p className="proj-card-concept">{proj.concept}</p>
                  ) : (
                    <p className="proj-card-concept proj-muted">
                      {mn
                        ? "Дарж Найруулагч горимд нээгээд санаагаа эхлүүлнэ үү."
                        : "Click to open in Director Studio and start creating."}
                    </p>
                  )}

                  {isConfirmingDelete ? (
                    <div
                      className="proj-delete-confirm"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span>{mn ? "Энэ төслийг устгах уу?" : "Delete this project?"}</span>
                      <div className="proj-delete-btns">
                        <button
                          type="button"
                          className="proj-act-btn proj-act-danger"
                          onClick={() => executeDelete(proj.id)}
                        >
                          {mn ? "Тийм, устгах" : "Delete"}
                        </button>
                        <button
                          type="button"
                          className="proj-act-btn"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          {mn ? "Болих" : "Cancel"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="proj-card-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="proj-act-btn proj-act-save"
                        onClick={() => openProjectInDirector(proj.id)}
                      >
                        {mn ? "Нээх" : "Open"}
                      </button>
                      <button
                        type="button"
                        className="proj-act-btn"
                        onClick={() => setDetailProjectId(proj.id)}
                      >
                        {mn ? "Дэлгэрэнгүй" : "Details"}
                      </button>
                      <button
                        type="button"
                        className="proj-act-btn"
                        onClick={() => startEdit(proj)}
                      >
                        {mn ? "Засах" : "Edit"}
                      </button>
                      <button
                        type="button"
                        className="proj-act-btn proj-act-danger-ghost"
                        onClick={() => {
                          setEditingId(null);
                          setConfirmDeleteId(proj.id);
                        }}
                      >
                        {mn ? "Устгах" : "Delete"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
      </div>
    </div>
  );
}
