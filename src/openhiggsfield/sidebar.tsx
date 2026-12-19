"use client";

import { useState } from "react";

import { useActiveProject, useProjects } from "@/generation/stores/projects";
import { useWorkspace } from "@/generation/stores/workspace";
import { useT } from "@/i18n";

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
  const toolsExpanded = useWorkspace((s) => s.toolsExpanded);
  const toggleTools = useWorkspace((s) => s.toggleTools);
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

  return (
    <aside className="us-sidebar" data-collapsed={collapsed}>
      {/* Top Brand Header */}
      <div className="us-sb-head">
        {!collapsed && (
          <div className="us-sb-brand" onClick={() => setSection("assets")}>
            <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden>
              <rect width="32" height="32" rx="7.5" fill="#151719" stroke="rgba(255,255,255,0.12)" />
              <path
                d="M19.5 6.5H8.9A2.4 2.4 0 0 0 6.5 8.9V17"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M12.5 25.5H23.1a2.4 2.4 0 0 0 2.4-2.4V15"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </svg>
            <span className="us-sb-brand-name">{t.brand}</span>
          </div>
        )}
        <button
          type="button"
          className="us-icon-btn"
          onClick={toggleSidebar}
          title={collapsed ? t.expandSidebar : t.collapseSidebar}
          aria-label={collapsed ? t.expandSidebar : t.collapseSidebar}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="2" y="2.5" width="12" height="11" rx="2" />
            <line x1="6" y1="2.5" x2="6" y2="13.5" />
          </svg>
        </button>
      </div>

      {/* Project Switcher */}
      {!collapsed && (
        <div className="us-sb-project">
          {addingProject ? (
            <form
              className="us-inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                submitProject();
              }}
            >
              <input
                className="us-inline-input"
                autoFocus
                placeholder={t.nav.newProject}
                value={projectDraft}
                onChange={(e) => setProjectDraft(e.target.value)}
                onBlur={submitProject}
              />
            </form>
          ) : (
            <div className="us-sb-project-row">
              <select
                className="us-project-select"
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
                className="us-icon-btn"
                onClick={() => setAddingProject(true)}
                title={t.nav.newProject}
              >
                +
              </button>
            </div>
          )}
        </div>
      )}

      {/* Primary Project Navigation */}
      <nav className="us-sb-nav" aria-label="Studio navigation">
        <button
          type="button"
          className="us-nav-item"
          data-active={section === "brief"}
          onClick={() => setSection("brief")}
          title={t.nav.projectBrief}
        >
          <span className="us-nav-ic">📄</span>
          {!collapsed && <span>{t.nav.projectBrief}</span>}
        </button>

        <button
          type="button"
          className="us-nav-item"
          data-active={section === "settings"}
          onClick={() => setSection("settings")}
          title={t.nav.settings}
        >
          <span className="us-nav-ic">⚙</span>
          {!collapsed && <span>{t.nav.settings}</span>}
        </button>

        <button
          type="button"
          className="us-nav-item"
          data-active={section === "elements"}
          onClick={() => setSection("elements")}
          title={t.nav.elements}
        >
          <span className="us-nav-ic us-nav-at">@</span>
          {!collapsed && <span>{t.nav.elements}</span>}
        </button>

        {/* Expandable Tools Group */}
        <button
          type="button"
          className="us-nav-item us-nav-group"
          onClick={toggleTools}
          title={t.nav.tools}
        >
          <span className="us-nav-ic">🎬</span>
          {!collapsed && (
            <>
              <span className="us-nav-grow">{t.nav.tools}</span>
              <span className="us-chevron" data-open={toolsExpanded}>
                ▾
              </span>
            </>
          )}
        </button>

        {toolsExpanded && !collapsed && (
          <div className="us-nav-sub">
            <button
              type="button"
              className="us-nav-item"
              data-active={section === "storyboard"}
              onClick={() => setSection("storyboard")}
            >
              <span className="us-nav-ic">🎞</span>
              <span>{t.nav.storyboard}</span>
            </button>
            <button
              type="button"
              className="us-nav-item"
              data-active={section === "chat"}
              onClick={() => setSection("chat")}
            >
              <span className="us-nav-ic">💬</span>
              <span>{t.nav.chat}</span>
            </button>
            <button
              type="button"
              className="us-nav-item"
              data-active={section === "director"}
              onClick={() => setSection("director")}
            >
              <span className="us-nav-ic">✨</span>
              <span>{t.nav.director}</span>
            </button>
          </div>
        )}

        {/* Folders Section */}
        {!collapsed && <div className="us-sb-divider-label">{t.nav.folders}</div>}

        <button
          type="button"
          className="us-nav-item"
          data-active={section === "assets" && activeFolderId === "all"}
          onClick={() => setActiveFolder("all")}
          title={t.nav.allAssets}
        >
          <span className="us-nav-ic us-ic-cyan">✦</span>
          {!collapsed && <span>{t.nav.allAssets}</span>}
        </button>

        {!collapsed && (
          <>
            {addingFolder ? (
              <form
                className="us-inline-form us-inline-folder"
                onSubmit={(e) => {
                  e.preventDefault();
                  submitFolder();
                }}
              >
                <input
                  className="us-inline-input"
                  autoFocus
                  placeholder={t.nav.folderPlaceholder}
                  value={folderDraft}
                  onChange={(e) => setFolderDraft(e.target.value)}
                  onBlur={submitFolder}
                />
              </form>
            ) : (
              <button
                type="button"
                className="us-nav-item us-nav-muted"
                onClick={() => setAddingFolder(true)}
              >
                <span className="us-nav-ic">+</span>
                <span>{t.nav.addFolder}</span>
              </button>
            )}

            {project.folders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                className="us-nav-item"
                data-active={section === "assets" && activeFolderId === folder.id}
                onClick={() => setActiveFolder(folder.id)}
              >
                <span className="us-nav-ic us-ic-cyan">📁</span>
                <span className="us-nav-truncate">{folder.name}</span>
              </button>
            ))}
          </>
        )}
      </nav>

      {/* Bottom Footer: Trash & OpenRouter Status */}
      <div className="us-sb-foot">
        <button
          type="button"
          className="us-nav-item"
          data-active={section === "assets" && activeFolderId === "trash"}
          onClick={() => setActiveFolder("trash")}
          title={t.nav.trash}
        >
          <span className="us-nav-ic">🗑</span>
          {!collapsed && (
            <>
              <span className="us-nav-grow">{t.nav.trash}</span>
              <span className="us-count">{trashCount}</span>
            </>
          )}
        </button>

        <button
          type="button"
          className="us-or-status"
          data-ready={keyConfigured}
          data-busy={busy}
          onClick={onOpenKeys}
          title={keyConfigured ? t.nav.openRouterConnected : t.nav.openRouterMissing}
        >
          <span className="us-status-dot" />
          {!collapsed && (
            <span className="us-nav-truncate">
              {keyConfigured ? t.nav.openRouterConnected : t.nav.openRouterMissing}
            </span>
          )}
        </button>
      </div>
    </aside>
  );
}
