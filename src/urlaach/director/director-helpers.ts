import type { ElementKind } from "@/generation/stores/elements";
import type { StoryboardShot } from "@/generation/stores/storyboard";

export type DirectorWorkflowStage = "conversation" | "plan" | "execution" | "deliver";

export type DirectorAudioPlan = {
  needsTts: boolean;
  recommendedTtsModel?: string;
  needsBgm: boolean;
  bgmPreference?: "generate" | "upload" | "none" | "undecided";
  bgmMood?: string;
};

export type DirectorPlanElement = {
  kind: ElementKind;
  name: string;
  handle: string;
  description: string;
  voiceActorId?: string;
};

export type DirectorPlanProposal = {
  title: string;
  summary: string;
  targetDuration: number;
  sceneCount: number;
  styleNote: string;
  scriptOutline: string;
  briefForGeneration: string;
  audioPlan?: DirectorAudioPlan;
  elements?: DirectorPlanElement[];
};

export type DirectorFeedItem = {
  id: string;
  role: "agent" | "user";
  text: string;
  shotTitle?: string;
  planProposal?: DirectorPlanProposal | null;
  planApproved?: boolean;
  ts: number;
};

export function deriveDirectorStage(params: {
  hasFinalVideo: boolean;
  hasScenesOrChapters: boolean;
  hasPendingPlan: boolean;
}): DirectorWorkflowStage {
  if (params.hasFinalVideo) return "deliver";
  if (params.hasScenesOrChapters) return "execution";
  if (params.hasPendingPlan) return "plan";
  return "conversation";
}

export type PermissionGate = {
  kind: "image" | "video" | "tts";
  pendingRun?:
    | { type: "elements" }
    | { type: "keyframes"; shotIds?: string[] }
    | { type: "videos"; shotIds?: string[] }
    | { type: "voice"; shotIds?: string[] };
};

export const VISUAL_ELEMENT_KINDS = new Set<ElementKind>([
  "character",
  "location",
  "prop",
  "brand",
]);

export function formatClock(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Computes the exact store patch after a Director `revise_shot` edit, clearing all
 * downstream rendered assets that became stale so old clips/frames never survive
 * a revision or sneak into final assembly.
 */
export function buildShotRevisionPatch(
  target: Pick<StoryboardShot, "title" | "duration" | "prompt" | "subtitle">,
  revised: {
    title?: string;
    duration?: number;
    prompt: string;
    subtitle?: string;
    regenerateTarget?: "keyframe" | "video" | "voice";
  },
): Partial<StoryboardShot> {
  const nextTitle = revised.title ?? target.title;
  const nextDuration = revised.duration ?? target.duration;
  const nextSubtitle = revised.subtitle ?? target.subtitle;
  const subtitleChanged = nextSubtitle.trim() !== target.subtitle.trim();
  const durationChanged = nextDuration !== target.duration;
  const regen = revised.regenerateTarget ?? "keyframe";

  const patch: Partial<StoryboardShot> = {
    title: nextTitle,
    duration: nextDuration,
    prompt: revised.prompt,
    subtitle: nextSubtitle,
  };

  if (regen === "keyframe") {
    patch.keyframeUrl = undefined;
    patch.keyframeApproved = false;
    patch.videoUrl = undefined;
    if (subtitleChanged) patch.voiceAudioUrl = undefined;
  } else if (regen === "video") {
    patch.videoUrl = undefined;
    if (subtitleChanged) patch.voiceAudioUrl = undefined;
  } else if (regen === "voice") {
    patch.voiceAudioUrl = undefined;
    if (durationChanged) patch.videoUrl = undefined;
  }

  return patch;
}

export type DirectorSessionLike = {
  id: string;
  projectId: string;
  feed: readonly DirectorFeedItem[];
  updatedAt: number;
};

/**
 * Returns true when a Director session contains real conversation history
 * (at least one user turn or more than the single welcome greeting).
 */
export function hasSubstantiveDirectorFeed(
  feed: readonly DirectorFeedItem[] | undefined,
): boolean {
  if (!Array.isArray(feed) || feed.length === 0) return false;
  if (feed.some((m) => m.role === "user")) return true;
  return feed.filter((m) => m.id !== "welcome").length > 0;
}

/**
 * Deterministically picks the best Director conversation session to resume for `projectId`.
 * Priority:
 *  1. `activeDirectorSessionId` if it belongs to `projectId` AND has substantive conversation history.
 *  2. Most recently updated substantive session for `projectId` (tie-break: longer feed).
 *  3. `activeDirectorSessionId` if it belongs to `projectId` (even if welcome-only).
 *  4. Most recently updated session for `projectId`, or `null` if none exists.
 */
export function findBestDirectorSession<T extends DirectorSessionLike>(
  sessions: readonly T[],
  projectId: string,
  activeDirectorSessionId?: string | null,
): T | null {
  const forProject = sessions.filter((s) => s.projectId === projectId);
  if (forProject.length === 0) return null;

  if (activeDirectorSessionId) {
    const active = forProject.find((s) => s.id === activeDirectorSessionId);
    if (active && hasSubstantiveDirectorFeed(active.feed)) {
      return active;
    }
  }

  const substantive = forProject
    .filter((s) => hasSubstantiveDirectorFeed(s.feed))
    .sort((a, b) => b.updatedAt - a.updatedAt || b.feed.length - a.feed.length);
  if (substantive.length > 0) {
    return substantive[0]!;
  }

  if (activeDirectorSessionId) {
    const active = forProject.find((s) => s.id === activeDirectorSessionId);
    if (active) return active;
  }

  return [...forProject].sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
}

/**
 * Self-heals persisted Director sessions by removing redundant welcome-only shells
 * for any project that already has a substantive conversation (or duplicate empty shells).
 */
export function pruneEmptyDirectorSessions<T extends DirectorSessionLike>(
  sessions: readonly T[],
): T[] {
  const projectsWithSubstantive = new Set<string>();
  for (const s of sessions) {
    if (hasSubstantiveDirectorFeed(s.feed)) {
      projectsWithSubstantive.add(s.projectId);
    }
  }
  const seenEmptyByProject = new Set<string>();
  const kept: T[] = [];
  for (const s of sessions) {
    if (hasSubstantiveDirectorFeed(s.feed)) {
      kept.push(s);
      continue;
    }
    if (projectsWithSubstantive.has(s.projectId)) {
      continue;
    }
    if (seenEmptyByProject.has(s.projectId)) {
      continue;
    }
    seenEmptyByProject.add(s.projectId);
    kept.push(s);
  }
  return kept;
}
