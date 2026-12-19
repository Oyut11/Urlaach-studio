"use client";

import { useState } from "react";

import { useActiveProject, useProjects } from "@/generation/stores/projects";
import { useWorkspace } from "@/generation/stores/workspace";
import { useT } from "@/i18n";

function NavIcon({ d, size = 14 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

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

  return (
    <aside className="us-sidebar" data-collapsed={collapsed}>
      {/* Top Brand Header (Option C — Cinema Monograph) */}
      <div className="us-sb-head">
        {!collapsed && (
          <button
            type="button"
            className="us-sb-brand cm-brand-btn"
            onClick={() => setSection("canvas")}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <rect
                width="24"
                height="24"
                rx="5"
                fill="#1c1c1f"
                stroke="#82a3cf"
                strokeOpacity="0.62"
              />
              <path
                d="M8 6.5v6.5a4 4 0 0 0 8 0V6.5"
                fill="none"
                stroke="#82a3cf"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </svg>
            <span className="us-sb-brand-name cm-display-brand">{t.brand}</span>
          </button>
        )}
        <button
          type="button"
          className="us-icon-btn"
          onClick={toggleSidebar}
          title={collapsed ? t.expandSidebar : t.collapseSidebar}
          aria-label={collapsed ? t.expandSidebar : t.collapseSidebar}
        >
          <NavIcon d="M3 4h18v16H3zM9 4v16" size={14} />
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
                aria-label={t.nav.newProject}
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
                aria-label={t.nav.newProject}
              >
                <NavIcon d="M12 5v14M5 12h14" size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Calm Primary Navigation (Duplicate 7-tab stack moved to Canvas + Assistant drawer) */}
      <nav className="us-sb-nav" aria-label="Studio navigation">
        <button
          type="button"
          className="us-nav-item"
          data-active={section === "canvas"}
          onClick={() => setSection("canvas")}
          title={t.canvas.tabCanvas}
        >
          <span className="us-nav-ic">
            <NavIcon d="M3 4h5v16H3zM11 4h10v7H11zM11 13h10v7H11z" />
          </span>
          {!collapsed && <span>{t.canvas.tabCanvas}</span>}
        </button>

        <button
          type="button"
          data-tour="folders"
          className="us-nav-item"
          data-active={section === "assets" && activeFolderId === "all"}
          onClick={() => setActiveFolder("all")}
          title={t.canvas.tabGallery}
        >
          <span className="us-nav-ic">
            <NavIcon d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
          </span>
          {!collapsed && <span>{t.canvas.tabGallery}</span>}
        </button>

        {/* Folders Section */}
        {!collapsed && <div className="us-sb-divider-label">{t.nav.folders}</div>}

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
                className="us-nav-item us-nav-muted"
                onClick={() => setAddingFolder(true)}
              >
                <span className="us-nav-ic">
                  <NavIcon d="M12 5v14M5 12h14" size={13} />
                </span>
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
                <span className="us-nav-ic">
                  <NavIcon d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                </span>
                <span className="us-nav-truncate">{folder.name}</span>
              </button>
            ))}
          </>
        )}
      </nav>

      {/* Bottom Footer: Trash, Settings & Connection Status */}
      <div className="us-sb-foot">
        <button
          type="button"
          className="us-nav-item"
          data-active={section === "settings"}
          onClick={() => setSection("settings")}
          title={t.nav.settings}
        >
          <span className="us-nav-ic">
            <NavIcon d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
          </span>
          {!collapsed && <span>{t.nav.settings}</span>}
        </button>

        <button
          type="button"
          className="us-nav-item"
          data-active={section === "assets" && activeFolderId === "trash"}
          onClick={() => setActiveFolder("trash")}
          title={t.nav.trash}
        >
          <span className="us-nav-ic">
            <NavIcon d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          </span>
          {!collapsed && (
            <>
              <span className="us-nav-grow">{t.nav.trash}</span>
              <span className="us-count cm-mono">{trashCount}</span>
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
          <span className="us-status-dot" aria-hidden="true" />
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
