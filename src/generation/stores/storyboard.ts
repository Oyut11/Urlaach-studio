"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";

export type StoryboardShot = {
  id: string;
  title: string;
  duration: number;
  prompt: string;
  subtitle: string;
  modelId: string;
  keyframeUrl?: string;
  keyframeApproved: boolean;
  videoUrl?: string;
  voiceActorId?: string;
  actingStateId?: string;
  voiceAudioUrl?: string;
};

type StoryboardState = {
  shotsByProject: Record<string, StoryboardShot[]>;
  addShot: (projectId: string, shot?: Partial<StoryboardShot>) => void;
  updateShot: (projectId: string, shotId: string, patch: Partial<StoryboardShot>) => void;
  removeShot: (projectId: string, shotId: string) => void;
  setShots: (projectId: string, shots: StoryboardShot[]) => void;
};

export const EMPTY_SHOTS: StoryboardShot[] = [];

export const useStoryboard = create<StoryboardState>()(
  persist(
    (set) => ({
      shotsByProject: {},
      addShot: (projectId, shot) =>
        set((s) => {
          const existing = s.shotsByProject[projectId] ?? [];
          const next: StoryboardShot = {
            id: `shot-${Date.now().toString(36)}-${existing.length + 1}`,
            title: shot?.title ?? `Үзэгдэл ${existing.length + 1}`,
            duration: shot?.duration ?? 5,
            prompt: shot?.prompt ?? "",
            subtitle: shot?.subtitle ?? "",
            modelId: shot?.modelId ?? "veo-3.1-lite",
            keyframeUrl: shot?.keyframeUrl,
            keyframeApproved: shot?.keyframeApproved ?? false,
            videoUrl: shot?.videoUrl,
          };
          return {
            shotsByProject: { ...s.shotsByProject, [projectId]: [...existing, next] },
          };
        }),
      updateShot: (projectId, shotId, patch) =>
        set((s) => {
          const existing = s.shotsByProject[projectId] ?? [];
          return {
            shotsByProject: {
              ...s.shotsByProject,
              [projectId]: existing.map((sh) => (sh.id === shotId ? { ...sh, ...patch } : sh)),
            },
          };
        }),
      removeShot: (projectId, shotId) =>
        set((s) => {
          const existing = s.shotsByProject[projectId] ?? [];
          return {
            shotsByProject: {
              ...s.shotsByProject,
              [projectId]: existing.filter((sh) => sh.id !== shotId),
            },
          };
        }),
      setShots: (projectId, shots) =>
        set((s) => ({
          shotsByProject: { ...s.shotsByProject, [projectId]: shots },
        })),
    }),
    {
      name: "urlaach-studio.storyboard.v1",
      storage: browserStorage(),
    },
  ),
);

/** Exports a DaVinci Resolve-ready JSON manifest (kept cleanly on hold until Resolve is enabled). */
export function buildTimelineManifest(
  projectName: string,
  aspectRatio: string,
  shots: StoryboardShot[],
) {
  let cursor = 0;
  return {
    schema: "urlaach.timeline.v1",
    davinci_resolve_status: "on_hold_ready_for_import",
    project_name: projectName,
    aspect_ratio: aspectRatio,
    fps: 24,
    exported_at: new Date().toISOString(),
    tracks: {
      video: shots.map((shot, idx) => {
        const start = cursor;
        cursor += shot.duration;
        return {
          index: idx + 1,
          id: shot.id,
          title: shot.title,
          start_sec: start,
          end_sec: cursor,
          duration_sec: shot.duration,
          model_id: shot.modelId,
          keyframe_url: shot.keyframeUrl ?? null,
          video_url: shot.videoUrl ?? null,
          subtitle: shot.subtitle,
          prompt: shot.prompt,
        };
      }),
    },
  };
}
