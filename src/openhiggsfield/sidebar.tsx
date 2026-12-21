"use client";

import { useState } from "react";

import { useActiveProject, useProjects } from "@/generation/stores/projects";
import { useWorkspace } from "@/generation/stores/workspace";
import { useT } from "@/i18n";

function NavIcon({ d, size = 16 }: { d: string; size?: number }) {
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
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  create: "m12 3 1.8 5.6a2 2 0 0 0 1.3 1.3L21 12l-5.9 2a2 2 0 0 0-1.3 1.3L12 21l-1.8-5.7a2 2 0 0 0-1.3-1.3L3 12l5.9-2a2 2 0 0 0 1.3-1.3z",
  canvas: "M3 4h5v16H3zM11 4h10v7H11zM11 13h10v7H11z",
  assets: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  chat: "M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.8-.3-4-.9L3 21l1.4-5.2A8.5 8.5 0 1 1 21 12z",
  director: "M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 4v16M17 4v16",
  video: "M3 7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM17 10l4-2.5v9L17 14",
  image: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 9h.01M21 16l-5-5-11 9",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0",
  world: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20",
  audio: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  brand: "M4 6h16M4 12h16M4 18h10",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6",
  sliders: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
  railToggle: "M3 4h18v16H3zM9 4v16",
  plus: "M12 5v14M5 12h14",
};

export function Sidebar({
  keyConfigured,
  busy,
  trashCount,
  onOpenKeys,
}: {
  keyConfigured: boolean;
  busy: boolean;
  trashCount: number;
  onOpenKeys: () => void;
}) {
  const t = useT();
  const collapsed = useWorkspace((s) => s.sidebarCollapsed);
  const toggleSidebar = useWorkspace((s) => s.toggleSidebar);
  const section = useWorkspace((s) => s.section);
  const setSection = useWorkspace((s) => s.setSection);
  const activeFolderId = useWorkspace((s) => s.activeFolderId);
  const setActiveFolder = useWorkspace((s) => s.setActiveFolder);

  const project = useActiveProject();
  const projects = useProjects((s) => s.projects);
  const setActiveProject = useProjects((s) => s.setActiveProject);
  const createProject = useProjects((s) => s.createProject);
  const addFolder = useProjects((s) => s.addFolder);

  const [addingFolder, setAddingFolder] = useState(false);
  const [folderDraft, setFolderDraft] = useState("");
  const [addingProject, setAddingProject] = useState(false);
  const [projectDraft, setProjectDraft] = useState("");

  function submitFolder() {
    const clean = folderDraft.trim();
    if (clean) {
      const id = addFolder(clean);
      setActiveFolder(id);
    }
    setFolderDraft("");
    setAddingFolder(false);
  }

  function submitProject() {
    const clean = projectDraft.trim();
    if (clean) createProject(clean);
    setProjectDraft("");
    setAddingProject(false);
  }

  // Kling-style 68px ultra-slim icon-first rail
  if (collapsed) {
    return (
      <aside className="kl-rail" aria-label="Primary rail">
        <div className="kl-rail-top">
          <button
            type="button"
            className="kl-rail-logo"
            onClick={() => setSection("home")}
            aria-label={t.brand}
            title={t.brand}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <rect width="24" height="24" rx="6" fill="#110e13" stroke="rgba(240,76,94,0.55)" />
              <path
                d="M8 6.5v6.5a4 4 0 0 0 8 0V6.5"
                fill="none"
                stroke="#f04c5e"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <circle cx="17.5" cy="6.5" r="1.6" fill="#a78bfa" />
            </svg>
          </button>

          <button
            type="button"
            className="kl-rail-item"
            data-active={section === "home"}
            onClick={() => setSection("home")}
          >
            <NavIcon d={I.home} size={18} />
            <span>{t.hub.railHome}</span>
          </button>

          <button
            type="button"
            className="kl-rail-item"
            data-active={section === "video" || section === "image" || section === "audio"}
            onClick={() => setSection("video")}
          >
            <NavIcon d={I.create} size={18} />
            <span>{t.hub.railCreate}</span>
          </button>

          <button
            type="button"
            className="kl-rail-item"
            data-active={section === "projects"}
            onClick={() => setSection("projects")}
          >
            <NavIcon d={I.canvas} size={18} />
            <span>{t.hub.railCanvas}</span>
          </button>

          <button
            type="button"
            data-tour="folders"
            className="kl-rail-item"
            data-active={section === "assets" || section === "characters" || section === "brand"}
            onClick={() => setActiveFolder("all")}
          >
            <NavIcon d={I.assets} size={18} />
            <span>{t.hub.railAssets}</span>
          </button>
        </div>

        <div className="kl-rail-bottom">
          <button
            type="button"
            className="kl-rail-icon-btn"
            aria-label={t.expandSidebar}
            title={t.expandSidebar}
            onClick={toggleSidebar}
          >
            <NavIcon d={I.railToggle} size={16} />
          </button>
          <button
            type="button"
            className="kl-rail-icon-btn"
            data-active={section === "settings"}
            aria-label={t.nav.settings}
            title={t.nav.settings}
            onClick={() => setSection("settings")}
          >
            <NavIcon d={I.sliders} size={16} />
          </button>
          <button
            type="button"
            className="kl-rail-status"
            data-ready={keyConfigured}
            data-busy={busy}
            aria-label={keyConfigured ? t.nav.openRouterConnected : t.nav.openRouterMissing}
            title={keyConfigured ? t.nav.openRouterConnected : t.nav.openRouterMissing}
            onClick={onOpenKeys}
          >
            <span className="kl-status-dot" aria-hidden="true" />
          </button>
        </div>
      </aside>
    );
  }

  const hideProjectSwitcher =
    section === "home" || section === "chat" || section === "director";

  // OpenArt-style 232px expanded grouped sidebar
  return (
    <aside className="kl-sidebar" aria-label="Studio navigation">
      <div className="kl-sb-head">
        <button type="button" className="kl-sb-brand" onClick={() => setSection("home")}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <rect width="24" height="24" rx="5" fill="#110e13" stroke="rgba(240,76,94,0.55)" />
            <path
              d="M8 6.5v6.5a4 4 0 0 0 8 0V6.5"
              fill="none"
              stroke="#f04c5e"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <circle cx="17.5" cy="6.5" r="1.6" fill="#a78bfa" />
          </svg>
          <span className="kl-sb-brand-name">{t.brand}</span>
        </button>
        <button
          type="button"
          className="kl-rail-icon-btn"
          onClick={toggleSidebar}
          title={t.collapseSidebar}
          aria-label={t.collapseSidebar}
        >
          <NavIcon d={I.railToggle} size={15} />
        </button>
      </div>

      {/* Project Switcher (hidden on Home, Chat, and Director screens) */}
      {!hideProjectSwitcher && (
        <div className="kl-sb-project">
          {addingProject ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitProject();
              }}
            >
              <input
                className="kl-sb-input"
                aria-label={t.nav.newProject}
                placeholder={t.nav.newProject}
                value={projectDraft}
                onChange={(e) => setProjectDraft(e.target.value)}
                onBlur={submitProject}
              />
            </form>
          ) : (
            <div className="kl-sb-project-row">
              <select
                className="kl-sb-select"
                value={project.id}
                onChange={(e) => setActiveProject(e.target.value)}
                aria-label={t.brief.projectName}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="kl-rail-icon-btn"
                onClick={() => setAddingProject(true)}
                aria-label={t.nav.newProject}
                title={t.nav.newProject}
              >
                <NavIcon d={I.plus} size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      <nav className="kl-sb-scroll">
        {/* Home */}
        <button
          type="button"
          className="kl-sb-item kl-sb-home-btn"
          data-active={section === "home"}
          onClick={() => setSection("home")}
        >
          <NavIcon d={I.home} size={15} />
          <span>{t.hub.railHome}</span>
        </button>

        {/* AGENTS Group (OpenArt exact grouping) */}
        <div className="kl-sb-group-lbl">{t.hub.groupAgents}</div>
        <button
          type="button"
          className="kl-sb-card-item"
          data-active={section === "chat"}
          onClick={() => setSection("chat")}
        >
          <NavIcon d={I.chat} size={15} />
          <span>{t.hub.navChatMode}</span>
        </button>
        <button
          type="button"
          className="kl-sb-card-item"
          data-active={section === "director"}
          onClick={() => setSection("director")}
        >
          <NavIcon d={I.director} size={15} />
          <span>{t.hub.navDirectorMode}</span>
        </button>

        {/* TOOLS 2-Column Pill Grid (OpenArt exact layout) */}
        <div className="kl-sb-group-lbl">{t.hub.groupTools}</div>
        <div className="kl-sb-tools-grid">
          <button
            type="button"
            className="kl-sb-tool-pill"
            data-active={section === "video"}
            onClick={() => setSection("video")}
          >
            <NavIcon d={I.video} size={14} />
            <span>{t.hub.navVideo}</span>
          </button>
          <button
            type="button"
            className="kl-sb-tool-pill"
            data-active={section === "image"}
            onClick={() => setSection("image")}
          >
            <NavIcon d={I.image} size={14} />
            <span>{t.hub.navImage}</span>
          </button>
          <button
            type="button"
            className="kl-sb-tool-pill"
            data-active={section === "characters"}
            onClick={() => setSection("characters")}
          >
            <NavIcon d={I.user} size={14} />
            <span>{t.hub.navCharacter}</span>
          </button>
          <button
            type="button"
            className="kl-sb-tool-pill"
            data-active={section === "audio"}
            onClick={() => setSection("audio")}
          >
            <NavIcon d={I.audio} size={14} />
            <span>{t.hub.navAudio}</span>
          </button>
        </div>

        {/* ASSETS Group (OpenArt exact grouping) */}
        <div className="kl-sb-group-lbl">{t.hub.groupAssets}</div>
        <button
          type="button"
          className="kl-sb-item"
          data-active={section === "projects"}
          onClick={() => setSection("projects")}
        >
          <NavIcon d={I.canvas} size={14} />
          <span>{t.hub.navProjects}</span>
        </button>
        <button
          type="button"
          className="kl-sb-item"
          data-active={section === "characters"}
          onClick={() => setSection("characters")}
        >
          <NavIcon d={I.world} size={14} />
          <span>{t.hub.navCharWorld}</span>
        </button>
        <button
          type="button"
          className="kl-sb-item"
          data-active={section === "brand"}
          onClick={() => setSection("brand")}
        >
          <NavIcon d={I.brand} size={14} />
          <span>{t.hub.navBrandKit}</span>
        </button>
        <button
          type="button"
          data-tour="folders"
          className="kl-sb-item"
          data-active={section === "assets" && activeFolderId === "all"}
          onClick={() => setActiveFolder("all")}
        >
          <NavIcon d={I.assets} size={14} />
          <span>{t.hub.navMedia}</span>
        </button>

        {/* Custom Folders */}
        {addingFolder ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitFolder();
            }}
          >
            <input
              className="kl-sb-input"
              aria-label={t.nav.addFolder}
              placeholder={t.nav.folderPlaceholder}
              value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)}
              onBlur={submitFolder}
            />
          </form>
        ) : (
          <button
            type="button"
            className="kl-sb-item kl-sb-muted"
            onClick={() => setAddingFolder(true)}
          >
            <NavIcon d={I.plus} size={13} />
            <span>{t.nav.addFolder}</span>
          </button>
        )}

        {project.folders.map((folder) => (
          <button
            key={folder.id}
            type="button"
            className="kl-sb-item"
            data-active={section === "assets" && activeFolderId === folder.id}
            onClick={() => setActiveFolder(folder.id)}
          >
            <NavIcon d={I.assets} size={13} />
            <span className="kl-truncate">{folder.name}</span>
          </button>
        ))}
      </nav>

      {/* Footer */}
      <div className="kl-sb-foot">
        <button
          type="button"
          className="kl-sb-item"
          data-active={section === "settings"}
          onClick={() => setSection("settings")}
        >
          <NavIcon d={I.sliders} size={14} />
          <span>{t.nav.settings}</span>
        </button>
        <button
          type="button"
          className="kl-sb-item"
          data-active={section === "assets" && activeFolderId === "trash"}
          onClick={() => setActiveFolder("trash")}
        >
          <NavIcon d={I.trash} size={14} />
          <span className="kl-grow">{t.nav.trash}</span>
          <span className="cm-mono kl-count">{trashCount}</span>
        </button>
        <button
          type="button"
          className="kl-key-pill"
          data-ready={keyConfigured}
          data-busy={busy}
          onClick={onOpenKeys}
        >
          <span className="kl-status-dot" aria-hidden="true" />
          <span className="kl-truncate">
            {keyConfigured ? t.nav.openRouterConnected : t.nav.openRouterMissing}
          </span>
        </button>
      </div>
    </aside>
  );
}
