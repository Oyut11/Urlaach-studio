export type ContentFormat =
  | "explainer"
  | "short_film"
  | "commercial_ad"
  | "brand_ad"
  | "short_animation"
  | "microdrama"
  | "ugc"
  | "social_content";

export type ProjectResolution = "720p" | "1080p" | "4K";

export type ProjectDynamicRange = "standard" | "hdr" | "dolby_vision";

export type ProjectAspectRatio =
  | "auto"
  | "21:9"
  | "16:9"
  | "4:3"
  | "1:1"
  | "3:4"
  | "4:5"
  | "9:16";

/**
 * Immutable user-chosen visual style lock (from the 60 curated styles or user-defined).
 * Neither the Lead Director Agent nor any subagent may alter, soften, or replace it.
 */
export type LockedVisualStyle = {
  /** Optional ID from the 60 curated visual styles (e.g. "anim-04"). */
  styleId?: string;
  /** Exact canonical style title in English. */
  titleEn: string;
  /** Optional Mongolian display title. */
  titleMn?: string;
  /** Exact visual rendering directive passed verbatim to all subagents. */
  directive: string;
  /** Optional visual references (e.g. "Studio Ghibli, Classic Disney"). */
  references?: string;
  /** Optional user-specified tone / direction notes. */
  toneDirection?: string;
  lockedByUser: true;
};

const VERTICAL_FORMATS = new Set<ContentFormat>(["microdrama", "ugc", "social_content"]);

/** Resolves "auto" or missing aspect ratio deterministically from content format. */
export function resolveEffectiveAspectRatio(
  aspectRatio: string | undefined,
  format: ContentFormat,
): string {
  const clean = (aspectRatio ?? "").trim();
  if (!clean || clean === "auto") {
    return VERTICAL_FORMATS.has(format) ? "9:16" : "16:9";
  }
  return clean;
}

/** Converts an aspect ratio token ("16:9", "21:9", "4:5", "auto", etc.) into a CSS aspect-ratio value. */
export function aspectRatioToCss(aspectRatio: string | undefined, format: ContentFormat): string {
  const eff = resolveEffectiveAspectRatio(aspectRatio, format);
  const parts = eff.split(":");
  if (parts.length === 2) {
    const w = Number(parts[0]);
    const h = Number(parts[1]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return `${w} / ${h}`;
    }
  }
  return "16 / 9";
}

/**
 * Single canonical compiler for an authoritative visual style string.
 * Shared across client stores, subagent orchestrator, and server Director API.
 */
export function compileLockedStyleDirective(
  lockedStyle?: (Omit<Partial<LockedVisualStyle>, "lockedByUser"> & { lockedByUser?: boolean }) | null,
  fallbackStyleNote?: string,
): string {
  if (lockedStyle && (lockedStyle.titleEn?.trim() || lockedStyle.directive?.trim())) {
    const parts: string[] = [];
    if (lockedStyle.titleEn?.trim()) {
      parts.push(`Visual Style: ${lockedStyle.titleEn.trim()}`);
    }
    if (lockedStyle.directive?.trim()) {
      parts.push(lockedStyle.directive.trim());
    }
    if (lockedStyle.references?.trim()) {
      parts.push(`Aesthetic references: ${lockedStyle.references.trim()}`);
    }
    if (lockedStyle.toneDirection?.trim()) {
      parts.push(`Tone & Direction: ${lockedStyle.toneDirection.trim()}`);
    }
    return parts.join(". ");
  }
  return (fallbackStyleNote ?? "").trim();
}

const DURATION_TOKEN_RE =
  /(?:^|[^\p{L}\p{N}_])(?:\d+\s*(?:s|sec|secs|second|seconds|с|сек|секунд\p{L}*)|duration|length|урт\p{L}*|хугацаа\p{L}*|богиносго\p{L}*|уртасга\p{L}*)(?=$|[^\p{L}\p{N}_])/iu;

/**
 * Unicode-aware check for whether a user's shot revision comment explicitly asks
 * to change duration (supports both English and Mongolian Cyrillic terms).
 */
export function commentMentionsDuration(comment: string): boolean {
  return DURATION_TOKEN_RE.test(comment);
}

/**
 * Deterministically scales/clamps shot durations so their sum NEVER exceeds `targetDurationSec`.
 * Preserves relative pacing across shots while honoring `minShotSec` (default 3s).
 * If even `shots.length * minShotSec > targetDurationSec`, trims tail shots so the total
 * strictly fits within the user's chosen duration budget.
 */
export function fitShotDurationsToBudget<T extends { duration: number }>(
  shots: readonly T[],
  targetDurationSec: number,
  opts?: { minShotSec?: number; maxShotSec?: number },
): T[] {
  if (shots.length === 0) return [];
  const budget = Math.max(3, Math.round(targetDurationSec));
  const minShot = Math.max(2, Math.min(budget, Math.round(opts?.minShotSec ?? 3)));
  const maxShot = Math.max(minShot, Math.round(opts?.maxShotSec ?? 30));

  // Trim excess shots only if even the minimum shot duration cannot fit in budget
  const maxFitCount = Math.max(1, Math.floor(budget / minShot));
  const kept = shots.slice(0, maxFitCount).map((s) => ({
    ...s,
    duration: Math.max(minShot, Math.min(maxShot, Math.round(s.duration || minShot))),
  }));

  let total = kept.reduce((acc, s) => acc + s.duration, 0);
  if (total <= budget) {
    return kept;
  }

  // Proportionally scale down first, then greedily trim longest shots by 1s until total === budget
  const ratio = budget / total;
  for (const s of kept) {
    s.duration = Math.max(minShot, Math.floor(s.duration * ratio));
  }
  total = kept.reduce((acc, s) => acc + s.duration, 0);

  while (total > budget) {
    let bestIdx = -1;
    let bestDur = minShot;
    for (let i = 0; i < kept.length; i++) {
      if (kept[i]!.duration > bestDur) {
        bestDur = kept[i]!.duration;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    kept[bestIdx]!.duration -= 1;
    total -= 1;
  }

  return kept;
}

export type ContinuityShotRef = {
  id: string;
  keyframeUrl?: string;
};

export type ResolvedContinuityRefs = {
  anchorFrameUrl?: string;
  prevShotFrameUrl?: string;
  /** Deduplicated ordered list of continuity reference image URLs to attach. */
  refs: string[];
  /** True when this shot is the very first shot in the full ordered shot list AND has no other rendered frames to match. */
  isAnchorOrigin: boolean;
};

/**
 * Resolves the true visual-continuity reference frames for `targetShotId` against the FULL
 * ordered project shot list (`allShots`), handling full batches, partial resumes (e.g. shots
 * 1–2 done, 3–5 pending), and targeted single-shot re-renders (e.g. click Shot 2 → comment → re-render).
 */
export function resolveKeyframeContinuityRefs(params: {
  allShots: readonly ContinuityShotRef[];
  targetShotId: string;
  generatedByShotId?: ReadonlyMap<string, string>;
  prevChapterLastFrameUrl?: string;
}): ResolvedContinuityRefs {
  const { allShots, targetShotId, generatedByShotId, prevChapterLastFrameUrl } = params;
  const frameFor = (s: ContinuityShotRef): string | undefined => {
    if (s.id === targetShotId) return undefined;
    const url = generatedByShotId?.get(s.id) ?? s.keyframeUrl;
    return url && url.trim() ? url : undefined;
  };

  const targetIdx = allShots.findIndex((s) => s.id === targetShotId);

  // 1. Anchor frame: earliest rendered frame in the full project (excluding the target shot itself),
  //    falling back to prevChapterLastFrameUrl.
  let anchorFrameUrl: string | undefined;
  for (const s of allShots) {
    const u = frameFor(s);
    if (u) {
      anchorFrameUrl = u;
      break;
    }
  }
  if (!anchorFrameUrl && prevChapterLastFrameUrl) {
    anchorFrameUrl = prevChapterLastFrameUrl;
  }

  // 2. True immediately-preceding frame: walk backward from targetIdx - 1 to 0.
  let prevShotFrameUrl: string | undefined;
  if (targetIdx > 0) {
    for (let i = targetIdx - 1; i >= 0; i--) {
      const u = frameFor(allShots[i]!);
      if (u) {
        prevShotFrameUrl = u;
        break;
      }
    }
  }
  if (!prevShotFrameUrl && targetIdx <= 0 && prevChapterLastFrameUrl) {
    prevShotFrameUrl = prevChapterLastFrameUrl;
  }

  const refs: string[] = [];
  if (anchorFrameUrl) refs.push(anchorFrameUrl);
  if (prevShotFrameUrl && !refs.includes(prevShotFrameUrl)) refs.push(prevShotFrameUrl);

  const isAnchorOrigin = targetIdx <= 0 && refs.length === 0;
  return { anchorFrameUrl, prevShotFrameUrl, refs, isAnchorOrigin };
}
