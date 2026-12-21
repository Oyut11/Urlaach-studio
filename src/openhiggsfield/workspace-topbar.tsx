"use client";

import { useState } from "react";

import { useCanvasState } from "@/generation/stores/canvas";
import { useActiveProject } from "@/generation/stores/projects";
import { useWorkspace, type AssetFilter } from "@/generation/stores/workspace";
import type { UploadScanPhase } from "@/generation/upload";
import { useT } from "@/i18n";

function Ic({ d, size = 13 }: { d: string; size?: number }) {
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

export function WorkspaceTopbar({
  onExportManifest,
  onPublish,
  publishing,
}: {
  onUploaded?: (url: string, file: File) => void;
  onScanStatus?: (phase: UploadScanPhase) => void;
  onExportManifest: () => void;
  onPublish: () => void;
  publishing: boolean;
}) {
  const t = useT();
  const project = useActiveProject();

  const section = useWorkspace((s) => s.section);
  const setSection = useWorkspace((s) => s.setSection);
  const activeFolderId = useWorkspace((s) => s.activeFolderId);
  const filter = useWorkspace((s) => s.filter);
  const setFilter = useWorkspace((s) => s.setFilter);
  const copilotOpen = useWorkspace((s) => s.copilotOpen);
  const toggleCopilot = useWorkspace((s) => s.toggleCopilot);
  const advancedMode = useWorkspace((s) => s.advancedMode);
  const setAdvancedMode = useWorkspace((s) => s.setAdvancedMode);

  const canvasView = useCanvasState((s) => s.canvasView);
  const setCanvasView = useCanvasState((s) => s.setCanvasView);
  const resetCanvasView = useCanvasState((s) => s.resetCanvasView);
  const resetNodePositions = useCanvasState((s) => s.resetNodePositions);

  const [filterOpen, setFilterOpen] = useState(false);

  const isCanvas = section === "canvas";
  const isGallery = section === "assets";

  if (section === "home" || section === "director") {
    return null;
  }

  const breadcrumb = (() => {
    if (section === "projects") return `${t.hub.navProjects} · ${project.name}`;
    if (section === "video") return `${t.hub.railCreate} · ${t.hub.navVideo}`;
    if (section === "image") return `${t.hub.railCreate} · ${t.hub.navImage}`;
    if (section === "audio") return `${t.hub.railCreate} · ${t.hub.navAudio}`;
    if (section === "chat") return t.hub.navChatMode;
    if (section === "characters") return `${t.hub.railAssets} · ${t.hub.navCharWorld}`;
    if (section === "brand") return `${t.hub.railAssets} · ${t.hub.navBrandKit}`;
    if (section === "settings") return t.nav.settings;
    if (isGallery && activeFolderId === "trash") return t.nav.trash;
    if (isGallery && activeFolderId !== "all") {
      const f = project.folders.find((item) => item.id === activeFolderId);
      if (f) return `${t.hub.navMedia} · ${f.name}`;
    }
    if (isGallery) return `${t.hub.railAssets} · ${t.hub.navMedia}`;
    if (isCanvas) return `${t.hub.railCanvas} · ${project.name}`;
    return null;
  })();

  const filterOptions: Array<{ id: AssetFilter; label: string }> = [
    { id: "all", label: t.topbar.filterAll },
    { id: "image", label: t.topbar.filterImages },
    { id: "video", label: t.topbar.filterVideos },
    { id: "favorites", label: t.topbar.filterFavorites },
  ];

  return (
    <header className="kl-topbar">
      <div className="kl-tb-left">
        {breadcrumb && <span className="kl-tb-crumb">{breadcrumb}</span>}
        {isCanvas && (
          <span className="kl-saved-pill" role="status" aria-live="polite">
            <span className="kl-saved-dot" aria-hidden="true" />
            <span>{t.canvas.saved}</span>
          </span>
        )}
      </div>

      {/* Center Canvas / Gallery Toggle when in deep production */}
      {isCanvas && (
        <div className="kl-seg" role="tablist" aria-label="Workspace view" data-tour="view-toggle">
          <button
            type="button"
            role="tab"
            aria-selected={isCanvas}
            className="kl-seg-btn"
            data-active={isCanvas}
            onClick={() => setSection("canvas")}
          >
            {t.canvas.tabCanvas}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isGallery}
            className="kl-seg-btn"
            data-active={isGallery}
            onClick={() => setSection("assets")}
          >
            {t.canvas.tabGallery}
          </button>
        </div>
      )}

      <div className="kl-tb-right">
        {isCanvas && (
          <div className="kl-zoom-bar" aria-label="Canvas zoom">
            <button
              type="button"
              className="kl-zoom-btn"
              aria-label="Zoom out"
              onClick={() => setCanvasView({ zoom: Number((canvasView.zoom - 0.1).toFixed(2)) })}
            >
              <Ic d="M5 12h14" size={12} />
            </button>
            <span className="cm-mono kl-zoom-val">{Math.round(canvasView.zoom * 100)}%</span>
            <button
              type="button"
              className="kl-zoom-btn"
              aria-label="Zoom in"
              onClick={() => setCanvasView({ zoom: Number((canvasView.zoom + 0.1).toFixed(2)) })}
            >
              <Ic d="M12 5v14M5 12h14" size={12} />
            </button>
            <span className="kl-zoom-sep" aria-hidden="true" />
            <button type="button" className="kl-zoom-btn kl-zoom-txt" onClick={resetCanvasView}>
              {t.canvas.fitView}
            </button>
            <span className="kl-zoom-sep" aria-hidden="true" />
            <button
              type="button"
              className="kl-zoom-btn kl-zoom-txt"
              onClick={() => {
                resetCanvasView();
                resetNodePositions(project.id);
              }}
            >
              {t.canvas.autoArrange}
            </button>
          </div>
        )}

        {isGallery && (
          <div className="kl-pop-wrap">
            <button
              type="button"
              className="kl-tb-btn"
              data-active={filter !== "all"}
              onClick={() => {
                setFilterOpen((v) => !v);
              }}
            >
              {t.topbar.filter}
            </button>
            {filterOpen && (
              <div className="kl-menu-pop kl-menu-right">
                {filterOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="kl-menu-item"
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
        )}

        {isCanvas && (
          <button
            type="button"
            className="kl-tb-btn"
            data-active={advancedMode}
            onClick={() => setAdvancedMode(!advancedMode)}
          >
            {advancedMode ? t.canvas.advancedMode : t.canvas.calmMode}
          </button>
        )}

        {isCanvas && advancedMode && (
          <button type="button" className="kl-tb-btn" onClick={onExportManifest}>
            {t.topbar.export}
          </button>
        )}

        {isCanvas && (
          <>
            <button
              type="button"
              data-tour="topbar-publish"
              className="kl-tb-lime"
              disabled={publishing}
              onClick={onPublish}
            >
              {publishing ? t.topbar.publishing : t.canvas.assembleBtn}
            </button>
            <button
              type="button"
              data-tour="copilot-btn"
              className="kl-tb-btn"
              data-active={copilotOpen}
              onClick={toggleCopilot}
              aria-pressed={copilotOpen}
            >
              {t.canvas.assistantBtn}
            </button>
          </>
        )}

      </div>
    </header>
  );
}
