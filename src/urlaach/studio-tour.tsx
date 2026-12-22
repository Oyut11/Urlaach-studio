"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";

import { useProjects, type ContentFormat } from "@/generation/stores/projects";
import { useTour } from "@/generation/stores/tour";
import { useWorkspace, type StudioSection } from "@/generation/stores/workspace";
import { useT } from "@/i18n";

type TourStepMeta = {
  target: string | null;
  section?: StudioSection;
  directorCanvas?: boolean;
  expandTools?: boolean;
};

const TOUR_STEPS: readonly TourStepMeta[] = [
  { target: "composer", section: "home" },
  { target: null, section: "chat" },
  { target: null, section: "director", directorCanvas: false },
  { target: null, section: "director", directorCanvas: true },
  { target: null, section: "video" },
  { target: null, section: "projects" },
  { target: null, section: "home" },
];

const FORMAT_OPTIONS: readonly { key: ContentFormat; icon: string }[] = [
  { key: "microdrama", icon: "🎭" },
  { key: "short_film", icon: "🎬" },
  { key: "social_content", icon: "📱" },
  { key: "commercial_ad", icon: "📣" },
  { key: "brand_ad", icon: "💎" },
  { key: "short_animation", icon: "🎨" },
  { key: "explainer", icon: "💡" },
  { key: "ugc", icon: "🎥" },
];

type Rect = { top: number; left: number; width: number; height: number };

const CARD_W = 304;
const CARD_PAD = 18;

export function StudioTour() {
  const t = useT();
  const welcomeCompleted = useTour((s) => s.welcomeCompleted);
  const welcomeOpen = useTour((s) => s.welcomeOpen);
  const tourOpen = useTour((s) => s.tourOpen);
  const stepIndex = useTour((s) => s.stepIndex);
  const openWelcome = useTour((s) => s.openWelcome);
  const closeWelcome = useTour((s) => s.closeWelcome);
  const startTour = useTour((s) => s.startTour);
  const setStep = useTour((s) => s.setStep);
  const closeTour = useTour((s) => s.closeTour);

  const activeProject = useProjects((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0],
  );
  const updateActiveProject = useProjects((s) => s.updateActiveProject);

  const setSection = useWorkspace((s) => s.setSection);
  const openDirectorBrief = useWorkspace((s) => s.openDirectorBrief);
  const openDirectorCanvas = useWorkspace((s) => s.openDirectorCanvas);
  const setActiveFolder = useWorkspace((s) => s.setActiveFolder);
  const setSidebarCollapsed = useWorkspace((s) => s.setSidebarCollapsed);
  const toolsExpanded = useWorkspace((s) => s.toolsExpanded);
  const toggleTools = useWorkspace((s) => s.toggleTools);

  const [selectedFormat, setSelectedFormat] = useState<ContentFormat>(
    activeProject?.format ?? "short_film",
  );
  const [targetRect, setTargetRect] = useState<Rect | null>(null);

  // Show welcome modal once after client hydration for first-time visitors.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const state = useTour.getState();
      if (!state.welcomeCompleted && !state.welcomeOpen && !state.tourOpen) {
        openWelcome();
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [openWelcome, welcomeCompleted]);

  // Sync the workspace view so the spotlight target is always visible and expanded.
  useEffect(() => {
    if (!tourOpen) return;
    const meta = TOUR_STEPS[stepIndex];
    if (!meta) return;

    if (meta.target && (meta.target.startsWith("nav-") || meta.target === "folders")) {
      setSidebarCollapsed(false);
    }
    if (meta.expandTools && !toolsExpanded) {
      toggleTools();
    }
    if (meta.section === "assets") {
      setActiveFolder("all");
    } else if (meta.section === "director") {
      if (meta.directorCanvas) openDirectorCanvas();
      else openDirectorBrief();
    } else if (meta.section === "canvas") {
      setSection("canvas");
    } else if (meta.section) {
      setSection(meta.section);
    }
  }, [
    tourOpen,
    stepIndex,
    setSidebarCollapsed,
    toolsExpanded,
    toggleTools,
    setActiveFolder,
    setSection,
    openDirectorBrief,
    openDirectorCanvas,
  ]);

  const measureTarget = useCallback(() => {
    if (!tourOpen) {
      setTargetRect(null);
      return;
    }
    const meta = TOUR_STEPS[stepIndex];
    if (!meta || !meta.target) {
      setTargetRect(null);
      return;
    }
    const el = document.querySelector<HTMLElement>(`[data-tour="${meta.target}"]`);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      setTargetRect(null);
      return;
    }
    const pad = 6;
    setTargetRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: r.width + pad * 2,
      height: r.height + pad * 2,
    });
  }, [tourOpen, stepIndex]);

  useLayoutEffect(() => {
    if (!tourOpen) return;
    measureTarget();
    const raf = window.requestAnimationFrame(measureTarget);
    const timer = window.setTimeout(measureTarget, 120);
    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [tourOpen, stepIndex, measureTarget]);

  const goNext = useCallback(() => {
    if (stepIndex + 1 >= TOUR_STEPS.length) {
      setSection("home");
      closeTour(true);
    } else {
      setStep(stepIndex + 1);
    }
  }, [stepIndex, setSection, closeTour, setStep]);

  const goBack = useCallback(() => {
    if (stepIndex > 0) setStep(stepIndex - 1);
  }, [stepIndex, setStep]);

  // Keyboard navigation for tour & welcome modal
  useEffect(() => {
    if (!tourOpen && !welcomeOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (tourOpen) closeTour(true);
        else closeWelcome(true);
      } else if (tourOpen && (e.key === "ArrowRight" || e.key === "Enter")) {
        e.preventDefault();
        goNext();
      } else if (tourOpen && e.key === "ArrowLeft") {
        e.preventDefault();
        goBack();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tourOpen, welcomeOpen, closeTour, closeWelcome, goNext, goBack]);

  function applyFormat(fmt: ContentFormat) {
    setSelectedFormat(fmt);
    updateActiveProject({ format: fmt });
  }

  // Compute safe viewport-clamped position for the spotlight tooltip card
  const cardStyle = ((): React.CSSProperties => {
    if (typeof window === "undefined" || !targetRect) {
      return {
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
      };
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const estH = 210;

    // Prefer placing to the right of sidebar targets, above bottom composer, or below topbar
    if (targetRect.left < 280 && targetRect.left + targetRect.width + CARD_PAD + CARD_W < vw - 16) {
      return {
        left: targetRect.left + targetRect.width + CARD_PAD,
        top: Math.min(Math.max(16, targetRect.top), vh - estH - 16),
      };
    }
    if (targetRect.top > vh * 0.55) {
      return {
        left: Math.min(
          Math.max(16, targetRect.left + targetRect.width / 2 - CARD_W / 2),
          vw - CARD_W - 16,
        ),
        top: Math.max(16, targetRect.top - estH - CARD_PAD),
      };
    }
    return {
      left: Math.min(
        Math.max(16, targetRect.left + targetRect.width - CARD_W),
        vw - CARD_W - 16,
      ),
      top: Math.min(targetRect.top + targetRect.height + CARD_PAD, vh - estH - 16),
    };
  })();

  if (welcomeOpen) {
    return (
      <div className="us-tour-backdrop" role="dialog" aria-modal="true" aria-labelledby="us-welcome-title">
        <div className="us-welcome-modal">
          <button
            type="button"
            className="us-icon-btn us-welcome-close"
            onClick={() => closeWelcome(true)}
            aria-label={t.tour.skip}
          >
            ×
          </button>

          <div className="us-welcome-badge">{t.tour.welcomeBadge}</div>
          <h2 id="us-welcome-title" className="us-welcome-title">
            {t.tour.welcomeTitle}
          </h2>
          <p className="us-welcome-sub">{t.tour.welcomeSubtitle}</p>

          <div className="us-welcome-grid">
            {FORMAT_OPTIONS.map((opt) => {
              const info = t.formats[opt.key];
              const active = selectedFormat === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  className="us-welcome-card"
                  data-active={active}
                  onClick={() => applyFormat(opt.key)}
                >
                  <span className="us-welcome-ic">{opt.icon}</span>
                  <span className="us-welcome-card-title">{info.label}</span>
                  <span className="us-welcome-card-desc">{info.desc}</span>
                </button>
              );
            })}
          </div>

          <div className="us-welcome-footer">
            <button type="button" className="us-btn-ghost" onClick={() => closeWelcome(true)}>
              {t.tour.welcomeSkip}
            </button>
            <button
              type="button"
              className="us-btn-amber"
              onClick={() => {
                updateActiveProject({ format: selectedFormat });
                startTour(0);
              }}
            >
              ✦ {t.tour.welcomeStartTour}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!tourOpen) return null;

  const stepCopy = t.tour.steps[stepIndex] ?? t.tour.steps[0]!;
  const isLast = stepIndex + 1 >= TOUR_STEPS.length;

  return (
    <div className="us-tour-layer" role="dialog" aria-modal="true" aria-label={stepCopy.title}>
      {/* Spotlight cutout (or soft full dim if target is off-screen) */}
      {targetRect ? (
        <div
          className="us-tour-spotlight"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
        />
      ) : (
        <div className="us-tour-backdrop-soft" />
      )}

      {/* Morphic-proportioned guided tooltip card */}
      <div
        className="us-tour-card"
        data-centered={!targetRect}
        data-side={
          !targetRect
            ? "center"
            : targetRect.left < 280
              ? "right"
              : targetRect.top > (typeof window !== "undefined" ? window.innerHeight * 0.55 : 420)
                ? "top"
                : "bottom"
        }
        style={cardStyle}
      >
        <button
          type="button"
          className="us-tour-close"
          aria-label={t.tour.skip}
          onClick={() => {
            setActiveFolder("all");
            closeTour(true);
          }}
        >
          ×
        </button>

        <h3 className="us-tour-title">{stepCopy.title}</h3>
        <p className="us-tour-body">{stepCopy.body}</p>

        <div className="us-tour-footer">
          <span className="us-tour-counter">
            {stepIndex + 1} / {TOUR_STEPS.length}
          </span>
          <div className="us-tour-actions">
            {stepIndex > 0 && (
              <button type="button" className="us-tour-pill us-tour-pill-ghost" onClick={goBack}>
                {t.tour.back}
              </button>
            )}
            <button type="button" className="us-tour-pill us-tour-pill-amber" onClick={goNext}>
              {isLast ? t.tour.finish : t.tour.next}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
