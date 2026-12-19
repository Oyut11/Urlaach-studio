"use client";

import { useRef, useState } from "react";

import { useActiveProject } from "@/generation/stores/projects";
import { useWorkspace, type AssetFilter } from "@/generation/stores/workspace";
import { uploadMedia } from "@/generation/upload";
import { useT } from "@/i18n";

export function WorkspaceTopbar({
  onUploaded,
  onExportManifest,
  onPublish,
  publishing,
}: {
  onUploaded: (url: string, file: File) => void;
  onExportManifest: () => void;
  onPublish: () => void;
  publishing: boolean;
}) {
  const t = useT();
  const project = useActiveProject();
  const section = useWorkspace((s) => s.section);
  const activeFolderId = useWorkspace((s) => s.activeFolderId);
  const filter = useWorkspace((s) => s.filter);
  const setFilter = useWorkspace((s) => s.setFilter);
  const viewMode = useWorkspace((s) => s.viewMode);
  const setViewMode = useWorkspace((s) => s.setViewMode);

  const [filterOpen, setFilterOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const sectionTitle = (() => {
    if (section === "brief") return t.nav.projectBrief;
    if (section === "settings") return t.nav.settings;
    if (section === "elements") return t.nav.elements;
    if (section === "storyboard") return t.nav.storyboard;
    if (section === "director") return t.nav.director;
    if (section === "chat") return t.nav.chat;
    if (activeFolderId === "trash") return t.nav.trash;
    if (activeFolderId === "all") return project.name;
    const f = project.folders.find((item) => item.id === activeFolderId);
    return f ? `${project.name} / ${f.name}` : project.name;
  })();

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await uploadMedia(file);
      onUploaded(url, file);
    } catch {
      // Errors surface via toast/alert in parent if needed
    } finally {
      setUploading(false);
    }
  }

  const filterOptions: Array<{ id: AssetFilter; label: string }> = [
    { id: "all", label: t.topbar.filterAll },
    { id: "image", label: t.topbar.filterImages },
    { id: "video", label: t.topbar.filterVideos },
    { id: "favorites", label: t.topbar.filterFavorites },
  ];

  return (
    <header className="us-topbar">
      <div className="us-tb-title">{sectionTitle}</div>

      <div className="us-tb-actions">
        {/* Filter Popover */}
        <div className="us-pop-wrap">
          <button
            type="button"
            className="us-tb-btn"
            data-active={filter !== "all"}
            onClick={() => setFilterOpen((v) => !v)}
          >
            <span>☰</span>
            <span>{t.topbar.filter}</span>
          </button>
          {filterOpen && (
            <div className="us-popover us-popover-right">
              {filterOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="us-pop-item"
                  data-selected={filter === opt.id}
                  onClick={() => {
                    setFilter(opt.id);
                    setFilterOpen(false);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* View Mode Toggle */}
        <button
          type="button"
          className="us-tb-btn"
          onClick={() => setViewMode(viewMode === "masonry" ? "grid" : "masonry")}
          title={viewMode === "masonry" ? t.topbar.viewGrid : t.topbar.viewMasonry}
        >
          <span>⊞</span>
          <span>{t.topbar.view}</span>
        </button>

        {/* Direct Local Upload */}
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/mp4,audio/wav,audio/mpeg"
          hidden
          onChange={(e) => void handleFileChange(e)}
        />
        <button
          type="button"
          className="us-tb-btn"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          <span>↑</span>
          <span>{uploading ? t.topbar.uploading : t.topbar.upload}</span>
        </button>

        {/* Export DaVinci / Timeline Manifest */}
        <button type="button" className="us-tb-btn us-tb-btn-outline" onClick={onExportManifest}>
          <span>↗</span>
          <span>{t.topbar.export}</span>
        </button>

        {/* Primary Amber Publish / Assemble Button */}
        <button
          type="button"
          className="us-tb-publish"
          disabled={publishing}
          onClick={onPublish}
        >
          <span>▶</span>
          <span>{publishing ? t.topbar.publishing : t.topbar.publish}</span>
        </button>
      </div>
    </header>
  );
}
