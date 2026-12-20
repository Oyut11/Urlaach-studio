"use client";

import { useMemo, useState } from "react";

import { useChapters } from "@/generation/stores/chapters";
import { useProjects, type StudioProject } from "@/generation/stores/projects";
import { useStoryboard } from "@/generation/stores/storyboard";
import { useWorkspace } from "@/generation/stores/workspace";
import { useLocale } from "@/i18n";

import { formatClock } from "./director/director-helpers";
import { VideoIcon } from "./icons";

export function ProjectsHubView() {
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";

  const projects = useProjects((s) => s.projects);
  const activeProjectId = useProjects((s) => s.activeProjectId);
  const setActiveProject = useProjects((s) => s.setActiveProject);
  const createProject = useProjects((s) => s.createProject);
  const setSection = useWorkspace((s) => s.setSection);

  const shotsByProject = useStoryboard((s) => s.shotsByProject);
  const chaptersByProject = useChapters((s) => s.chaptersByProject);
  const masterByProject = useChapters((s) => s.masterSettingsByProject);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");

  const sortedProjects = useMemo(
    () => [...projects].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    [projects],
  );

  function openProject(proj: StudioProject) {
    setActiveProject(proj.id);
    setSection("director");
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    createProject(clean);
    setNewName("");
    setCreating(false);
    setSection("director");
  }

  return (
    <div className="proj-hub">
      <header className="proj-hub-head">
        <div>
          <h1 className="proj-hub-title">{mn ? "Миний төслүүд" : "My Projects"}</h1>
          <p className="proj-hub-sub">
            {mn
              ? "Ажилласан бүх видео төслүүдээ эндээс сонгоод Найруулагч горимд үргэлжлүүлээрэй."
              : "Pick any project you worked on to continue directly in Director Studio."}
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
              onClick={() => openProject(proj)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openProject(proj);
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

              <div className="proj-card-body">
                <div className="proj-card-top">
                  <h2 className="proj-card-title">{proj.name}</h2>
                  <span className="proj-status" data-ready={Boolean(masterUrl)}>
                    {statusText}
                  </span>
                </div>
                {proj.concept ? (
                  <p className="proj-card-concept">{proj.concept}</p>
                ) : (
                  <p className="proj-card-concept proj-muted">
                    {mn
                      ? "Дарж Найруулагч горимд нээгээд санаагаа эхлүүлнэ үү."
                      : "Click to open in Director Studio and start creating."}
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
