"use client";

import { useRef, useState } from "react";

import { ACCEPT_UPLOAD_ATTR } from "@/generation/file-safety";
import { useCanvasState } from "@/generation/stores/canvas";
import { useActiveProject } from "@/generation/stores/projects";
import { useTour } from "@/generation/stores/tour";
import { useWorkspace, type AssetFilter } from "@/generation/stores/workspace";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useT } from "@/i18n";

function Ic({ d, size = 13 }: { d: string; size?: number }) {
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

export function WorkspaceTopbar({
  onUploaded,
  onScanStatus,
  onExportManifest,
  onPublish,
  publishing,
}: {
  onUploaded: (url: string, file: File) => void;
  onScanStatus: (phase: UploadScanPhase) => void;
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
  const [helpOpen, setHelpOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const startTour = useTour((s) => s.startTour);
  const openWelcome = useTour((s) => s.openWelcome);

  const isCanvas = section === "canvas";
  const isGallery = section === "assets";

  const sectionTitle = (() => {
    if (section === "settings") return t.nav.settings;
    if (isGallery && activeFolderId === "trash") return t.nav.trash;
    if (isGallery && activeFolderId !== "all") {
      const f = project.folders.find((item) => item.id === activeFolderId);
      if (f) return `${project.name} / ${f.name}`;
    }
    return project.name;
  })();

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await uploadMedia(file, { onScanStatus });
      onUploaded(url, file);
    } catch {
      // Blocked or error state is surfaced cleanly via onScanStatus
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
    <header className="us-topbar cm-topbar">
      <div className="cm-tb-left">
        <h1 className="cm-tb-title">{sectionTitle}</h1>
        <span className="cm-saved-pill" role="status" aria-live="polite">
          <span className="cm-saved-dot" aria-hidden="true" />
          <span>{t.canvas.saved}</span>
        </span>
      </div>

      {/* Primary 2-Surface Segmented Toggle: Канвас / Цомог */}
      <div className="cm-seg" role="tablist" aria-label="Workspace view" data-tour="view-toggle">
        <button
          type="button"
          role="tab"
          aria-selected={isCanvas}
          className="cm-seg-btn"
          data-active={isCanvas}
          onClick={() => setSection("canvas")}
        >
          <Ic d="M3 4h5v16H3zM11 4h10v7H11zM11 13h10v7H11z" />
          <span>{t.canvas.tabCanvas}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isGallery}
          className="cm-seg-btn"
          data-active={isGallery}
          onClick={() => setSection("assets")}
        >
          <Ic d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
          <span>{t.canvas.tabGallery}</span>
        </button>
      </div>

      <div className="us-tb-actions">
        {/* Zoom HUD (Canvas only) */}
        {isCanvas && (
          <div className="cm-zoom-bar" aria-label="Canvas zoom">
            <button
              type="button"
              className="cm-zoom-btn"
              aria-label="Zoom out"
              onClick={() => setCanvasView({ zoom: Number((canvasView.zoom - 0.1).toFixed(2)) })}
            >
              <Ic d="M5 12h14" size={12} />
            </button>
            <span className="cm-mono cm-zoom-val">{Math.round(canvasView.zoom * 100)}%</span>
            <button
              type="button"
              className="cm-zoom-btn"
              aria-label="Zoom in"
              onClick={() => setCanvasView({ zoom: Number((canvasView.zoom + 0.1).toFixed(2)) })}
            >
              <Ic d="M12 5v14M5 12h14" size={12} />
            </button>
            <span className="cm-zoom-sep" aria-hidden="true" />
            <button type="button" className="cm-zoom-btn cm-zoom-fit" onClick={resetCanvasView}>
              {t.canvas.fitView}
            </button>
            <span className="cm-zoom-sep" aria-hidden="true" />
            <button
              type="button"
              className="cm-zoom-btn cm-zoom-fit"
              onClick={() => {
                resetCanvasView();
                resetNodePositions(project.id);
              }}
            >
              {t.canvas.autoArrange}
            </button>
          </div>
        )}

        {/* Gallery Filter Popover (Gallery only) */}
        {isGallery && (
          <div className="us-pop-wrap">
            <button
              type="button"
              className="us-tb-btn"
              data-active={filter !== "all"}
              onClick={() => {
                setHelpOpen(false);
                setFilterOpen((v) => !v);
              }}
            >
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
        )}

        {/* Calm / Advanced Mode Switch */}
        <button
          type="button"
          className="us-tb-btn"
          data-active={advancedMode}
          onClick={() => setAdvancedMode(!advancedMode)}
          title={advancedMode ? t.canvas.advancedHint : t.canvas.calmHint}
        >
          <Ic d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" size={12} />
          <span>{advancedMode ? t.canvas.advancedMode : t.canvas.calmMode}</span>
        </button>

        {/* Universal Upload with Browser-Side Safety Scan */}
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT_UPLOAD_ATTR}
          hidden
          onChange={(e) => void handleFileChange(e)}
        />
        <button
          type="button"
          className="us-tb-btn"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          <Ic d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" size={12} />
          <span>{uploading ? t.topbar.uploading : t.topbar.upload}</span>
        </button>

        {/* Advanced Export + Publish shortcuts */}
        {advancedMode && (
          <button type="button" className="us-tb-btn" onClick={onExportManifest}>
            <Ic d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" size={12} />
            <span>{t.topbar.export}</span>
          </button>
        )}

        <button
          type="button"
          data-tour="topbar-publish"
          className="cm-tb-publish"
          disabled={publishing}
          onClick={onPublish}
        >
          <span>{publishing ? t.topbar.publishing : t.canvas.assembleBtn}</span>
        </button>

        {/* Assistant / Copilot Right Drawer Trigger */}
        <button
          type="button"
          data-tour="copilot-btn"
          className="us-tb-btn cm-copilot-btn"
          data-active={copilotOpen}
          onClick={toggleCopilot}
          aria-pressed={copilotOpen}
        >
          <Ic d="M3 4h18v16H3zM15 4v16" size={13} />
          <span>{t.canvas.assistantBtn}</span>
        </button>

        {/* Persistent Help (?) Menu */}
        <div className="us-pop-wrap">
          <button
            type="button"
            className="us-tb-btn us-tb-help"
            data-active={helpOpen}
            aria-label={t.tour.helpLabel}
            title={t.tour.helpLabel}
            onClick={() => {
              setFilterOpen(false);
              setHelpOpen((v) => !v);
            }}
          >
            ?
          </button>
          {helpOpen && (
            <div className="us-popover us-popover-right us-help-popover">
              <button
                type="button"
                className="us-pop-item"
                onClick={() => {
                  setHelpOpen(false);
                  startTour(0);
                }}
              >
                <span>{t.tour.giveMeTour}</span>
              </button>
              <button
                type="button"
                className="us-pop-item"
                onClick={() => {
                  setHelpOpen(false);
                  openWelcome();
                }}
              >
                <span>{t.tour.pickFocus}</span>
              </button>
              <div className="us-help-divider" />
              <div className="us-help-meta">
                <div className="us-help-heading">{t.tour.shortcutsTitle}</div>
                <div>{t.tour.shortcutGenerate}</div>
                <div>{t.tour.shortcutClose}</div>
                <div>{t.tour.shortcutArrows}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
