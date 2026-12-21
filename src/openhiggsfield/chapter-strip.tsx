"use client";

import {
  deriveChapterStatus,
  type ProjectChapter,
  type ProjectWorldLock,
} from "@/generation/stores/chapters";
import type { StoryboardShot } from "@/generation/stores/storyboard";
import { useT } from "@/i18n";

function fmtMinSec(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export function ChapterStrip({
  chapters,
  shots,
  activeChapterId,
  worldLock,
  worldElementCount,
  worldOpen,
  masterOpen,
  onSelectChapter,
  onToggleWorld,
  onToggleMaster,
  onAddChapter,
}: {
  chapters: readonly ProjectChapter[];
  shots: readonly StoryboardShot[];
  activeChapterId: string | null;
  worldLock: ProjectWorldLock;
  worldElementCount: number;
  worldOpen: boolean;
  masterOpen: boolean;
  onSelectChapter: (chapterId: string) => void;
  onToggleWorld: () => void;
  onToggleMaster: () => void;
  onAddChapter: () => void;
}) {
  const t = useT();

  const totalSec = chapters.reduce((acc, ch) => {
    const chShots = shots.filter((s) => s.chapterId === ch.id);
    const dur = chShots.length > 0 ? chShots.reduce((s, sh) => s + sh.duration, 0) : ch.targetDuration;
    return acc + dur;
  }, 0);

  const assembledCount = chapters.filter((ch) => Boolean(ch.chapterVideoUrl)).length;

  return (
    <div className="ch-strip" role="navigation" aria-label={t.chapters.modeLabel}>
      {/* World Lock Pill */}
      <button
        type="button"
        className="ch-pill ch-pill-world"
        data-active={worldOpen}
        data-locked={worldLock.locked}
        onClick={onToggleWorld}
      >
        <span className="ch-pill-icon" aria-hidden="true">
          {worldLock.locked ? "🔒" : "◎"}
        </span>
        <span>
          {t.chapters.worldLockedPill} ({worldElementCount})
        </span>
      </button>

      <span className="ch-sep" aria-hidden="true" />

      {/* Horizontal Chapter Stepper */}
      <div className="ch-tabs" role="tablist" aria-label={t.chapters.outlineTitle}>
        {chapters.map((ch) => {
          const derived = deriveChapterStatus(ch, shots);
          const active = !worldOpen && !masterOpen && activeChapterId === ch.id;
          const marker =
            derived === "assembled"
              ? "✓"
              : derived === "videos_ready"
                ? "●"
                : derived === "keyframes_approved" || derived === "shots_ready"
                  ? "◐"
                  : "";
          return (
            <button
              key={ch.id}
              type="button"
              role="tab"
              aria-selected={active}
              className="ch-pill ch-tab"
              data-active={active}
              data-status={derived}
              title={ch.title}
              onClick={() => onSelectChapter(ch.id)}
            >
              <span>
                {t.chapters.chapterPrefix} {ch.index + 1}
              </span>
              {marker && (
                <span className="ch-status-dot" data-status={derived} aria-hidden="true">
                  {marker}
                </span>
              )}
            </button>
          );
        })}

        {chapters.length < 10 && (
          <button
            type="button"
            className="ch-pill ch-add-btn"
            title={t.chapters.addChapter}
            aria-label={t.chapters.addChapter}
            onClick={onAddChapter}
          >
            +
          </button>
        )}
      </div>

      <span className="ch-sep" aria-hidden="true" />

      {/* Full Master Stitch Pill */}
      <button
        type="button"
        className="ch-pill ch-pill-master"
        data-active={masterOpen}
        data-ready={assembledCount > 0}
        onClick={onToggleMaster}
      >
        <span>{t.chapters.fullMasterTab}</span>
        <span className="cm-mono ch-master-meta">
          {assembledCount}/{chapters.length} · {fmtMinSec(totalSec)}
        </span>
      </button>
    </div>
  );
}
