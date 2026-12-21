"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";
import type { ProjectChapter } from "./chapters";

export type StoryboardShot = {
  id: string;
  chapterId?: string;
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
  /** Atomically replaces shots belonging to one chapter while preserving all other chapters' shots. */
  setChapterShots: (projectId: string, chapterId: string, chapterShots: StoryboardShot[]) => void;
};

export const EMPTY_SHOTS: StoryboardShot[] = [];

export const useStoryboard = create<StoryboardState>()(
  persist(
    (set) => ({
      shotsByProject: {},
      addShot: (projectId, shot) =>
        set((s) => {
          const existing = s.shotsByProject[projectId] ?? [];
          const scopedCount = shot?.chapterId
            ? existing.filter((x) => x.chapterId === shot.chapterId).length
            : existing.length;
          const next: StoryboardShot = {
            id: `shot-${Date.now().toString(36)}-${existing.length + 1}`,
            ...(shot?.chapterId ? { chapterId: shot.chapterId } : {}),
            title: shot?.title ?? `Үзэгдэл ${scopedCount + 1}`,
            duration: shot?.duration ?? 5,
            prompt: shot?.prompt ?? "",
            subtitle: shot?.subtitle ?? "",
            modelId: shot?.modelId ?? "veo-3.1-lite",
            keyframeUrl: shot?.keyframeUrl,
            keyframeApproved: shot?.keyframeApproved ?? false,
            videoUrl: shot?.videoUrl,
            voiceActorId: shot?.voiceActorId,
            actingStateId: shot?.actingStateId,
            voiceAudioUrl: shot?.voiceAudioUrl,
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
      setChapterShots: (projectId, chapterId, chapterShots) =>
        set((s) => {
          const existing = s.shotsByProject[projectId] ?? [];
          const others = existing.filter((sh) => sh.chapterId !== chapterId);
          const tagged = chapterShots.map((sh) => ({ ...sh, chapterId }));
          return {
            shotsByProject: { ...s.shotsByProject, [projectId]: [...others, ...tagged] },
          };
        }),
    }),
    {
      name: "urlaach-studio.storyboard.v1",
      storage: browserStorage(),
    },
  ),
);

/** Exports a DaVinci Resolve-ready JSON manifest (v1 for single-lane, v2 when chapters exist). */
export function buildTimelineManifest(
  projectName: string,
  aspectRatio: string,
  shots: StoryboardShot[],
  chapters?: readonly ProjectChapter[],
) {
  const hasChapters = Boolean(chapters && chapters.length > 0);
  const orderedShots = hasChapters
    ? chapters!.flatMap((ch) => shots.filter((s) => s.chapterId === ch.id))
    : shots;

  let cursor = 0;
  const videoTrack = orderedShots.map((shot, idx) => {
    const start = cursor;
    cursor += shot.duration;
    return {
      index: idx + 1,
      id: shot.id,
      ...(shot.chapterId ? { chapter_id: shot.chapterId } : {}),
      title: shot.title,
      start_sec: start,
      end_sec: cursor,
      duration_sec: shot.duration,
      model_id: shot.modelId,
      keyframe_url: shot.keyframeUrl ?? null,
      video_url: shot.videoUrl ?? null,
      voice_audio_url: shot.voiceAudioUrl ?? null,
      subtitle: shot.subtitle,
      prompt: shot.prompt,
    };
  });

  if (!hasChapters) {
    return {
      schema: "urlaach.timeline.v1",
      davinci_resolve_status: "on_hold_ready_for_import",
      project_name: projectName,
      aspect_ratio: aspectRatio,
      fps: 24,
      exported_at: new Date().toISOString(),
      tracks: {
        video: videoTrack,
      },
    };
  }

  let chCursor = 0;
  const chapterMarkers = chapters!.map((ch) => {
    const chShots = orderedShots.filter((s) => s.chapterId === ch.id);
    const chDur = chShots.reduce((acc, s) => acc + s.duration, 0) || ch.targetDuration;
    const start = chCursor;
    chCursor += chDur;
    return {
      index: ch.index + 1,
      id: ch.id,
      title: ch.title,
      summary: ch.summary,
      status: ch.status,
      start_sec: start,
      end_sec: chCursor,
      duration_sec: chDur,
      chapter_video_url: ch.chapterVideoUrl ?? null,
    };
  });

  return {
    schema: "urlaach.timeline.v2",
    davinci_resolve_status: "on_hold_ready_for_import",
    project_name: projectName,
    aspect_ratio: aspectRatio,
    fps: 24,
    exported_at: new Date().toISOString(),
    chapters: chapterMarkers,
    tracks: {
      video: videoTrack,
    },
  };
}
