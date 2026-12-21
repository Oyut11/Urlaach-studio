"use client";

import { useRef, useState } from "react";

import { ACCEPT_UPLOAD_ATTR } from "@/generation/file-safety";
import { useCanvasState } from "@/generation/stores/canvas";
import { useActiveProject } from "@/generation/stores/projects";
import { useTour } from "@/generation/stores/tour";
import { useWorkspace, type AssetFilter } from "@/generation/stores/workspace";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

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
  const locale = useLocale((s) => s.locale);
  const setLocale = useLocale((s) => s.setLocale);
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

  const breadcrumb = (() => {
    if (section === "home") return project.name;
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
    return `${t.hub.railCanvas} · ${project.name}`;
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
      // Surfacing handled via scan status toast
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
    <header className="kl-topbar">
      <div className="kl-tb-left">
        <span className="kl-tb-crumb">{breadcrumb}</span>
        {isCanvas && (
          <span className="kl-saved-pill" role="status" aria-live="polite">
            <span className="kl-saved-dot" aria-hidden="true" />
            <span>{t.canvas.saved}</span>
          </span>
        )}
      </div>

      {/* Center Canvas / Gallery Toggle when in deep production */}
      {(isCanvas || isGallery) && (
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
                setHelpOpen(false);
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

        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT_UPLOAD_ATTR}
          hidden
          onChange={(e) => void handleFileChange(e)}
        />
        <button
          type="button"
          className="kl-tb-btn"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          <Ic d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" size={12} />
          <span>{uploading ? t.topbar.uploading : t.topbar.upload}</span>
        </button>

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

        {/* Quick MN / EN Toggle */}
        <button
          type="button"
          className="kl-tb-btn cm-mono"
          aria-label="Switch language"
          onClick={() => setLocale(locale === "mn" ? "en" : "mn")}
        >
          {locale === "mn" ? "MN" : "EN"}
        </button>

        {/* Help (?) Tour Menu */}
        <div className="kl-pop-wrap">
          <button
            type="button"
            className="kl-tb-btn kl-tb-icon"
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
            <div className="kl-menu-pop kl-menu-right kl-menu-wide">
              <button
                type="button"
                className="kl-menu-item"
                onClick={() => {
                  setHelpOpen(false);
                  startTour(0);
                }}
              >
                {t.tour.giveMeTour}
              </button>
              <button
                type="button"
                className="kl-menu-item"
                onClick={() => {
                  setHelpOpen(false);
                  openWelcome();
                }}
              >
                {t.tour.pickFocus}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
