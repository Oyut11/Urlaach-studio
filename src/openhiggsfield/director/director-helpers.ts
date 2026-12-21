import type { ElementKind } from "@/generation/stores/elements";
import type { StoryboardShot } from "@/generation/stores/storyboard";

export type DirectorWorkflowStage = "conversation" | "plan" | "execution" | "deliver";

export type DirectorPlanProposal = {
  title: string;
  summary: string;
  targetDuration: number;
  sceneCount: number;
  styleNote: string;
  scriptOutline: string;
  briefForGeneration: string;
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
  kind: "image" | "video";
  pendingRun?:
    | { type: "elements" }
    | { type: "keyframes"; shotIds?: string[] }
    | { type: "videos"; shotIds?: string[] };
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
