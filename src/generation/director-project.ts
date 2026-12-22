"use client";

import { EMPTY_CHAPTERS, useChapters } from "./stores/chapters";
import { useElements } from "./stores/elements";
import {
  useProjects,
  type ContentFormat,
  type StudioProject,
} from "./stores/projects";
import { EMPTY_SHOTS, useStoryboard } from "./stores/storyboard";

export type DirectorProjectSubmission = {
  prompt: string;
  format?: ContentFormat;
  targetDuration?: number;
  uploadedScript?: string;
  /** Plan approval inside an existing Director workspace must reuse that workspace. */
  stayInDirector?: boolean;
  mn: boolean;
};

export function deriveProjectTitle(rawPrompt: string, mn: boolean): string {
  const oneLine = rawPrompt.replace(/\s+/g, " ").trim();
  if (!oneLine) return mn ? "Шинэ төсөл" : "New Project";
  if (oneLine.length <= 40) return oneLine;
  const cut = oneLine.slice(0, 40).replace(/\s+\S*$/, "").trim();
  return `${cut || oneLine.slice(0, 36)}…`;
}

function isDefaultProjectName(name: string): boolean {
  return /^(Шинэ төсөл|New Project)(\s+\d+)?$/i.test(name.trim());
}

export function resolveProjectDisplayTitle(
  project: Pick<StudioProject, "name" | "concept">,
  sessionTitle: string | undefined,
  mn: boolean,
): string {
  if (!isDefaultProjectName(project.name)) return project.name;
  return deriveProjectTitle(
    project.concept.trim() || sessionTitle?.trim() || project.name,
    mn,
  );
}

export function hasDirectorProjectWork(project: StudioProject): boolean {
  const shots = useStoryboard.getState().shotsByProject[project.id] ?? EMPTY_SHOTS;
  const chapters = useChapters.getState().chaptersByProject[project.id] ?? EMPTY_CHAPTERS;
  const masterUrl =
    useChapters.getState().masterSettingsByProject[project.id]?.masterVideoUrl;
  const hasElements = useElements
    .getState()
    .elements.some((element) => element.projectId === project.id);

  return (
    shots.length > 0 ||
    chapters.length > 0 ||
    Boolean(masterUrl) ||
    hasElements ||
    Boolean(
      project.concept.trim() ||
        project.voiceoverScript.trim() ||
        project.voiceoverAudioUrl ||
        project.bgmAudioUrl,
    )
  );
}

/**
 * Prepares the active project for a Director submission using live store state.
 * A new idea gets a fresh project whenever the active project already contains work;
 * plan approval inside Director explicitly reuses the current workspace.
 */
export function prepareDirectorProject(
  params: DirectorProjectSubmission,
): StudioProject | null {
  const clean = params.prompt.trim();
  if (!clean) return null;

  const initial = useProjects.getState();
  const source =
    initial.projects.find((project) => project.id === initial.activeProjectId) ??
    initial.projects[0];
  if (!source) return null;

  const createFresh = !params.stayInDirector && hasDirectorProjectWork(source);
  if (createFresh) {
    initial.createProject(deriveProjectTitle(clean, params.mn));
  }

  const current = useProjects.getState();
  const activeId = current.activeProjectId;
  const preservedSettings: Partial<Omit<StudioProject, "id" | "folders">> = createFresh
    ? {
        aspectRatio: source.aspectRatio,
        resolution: source.resolution,
        dynamicRange: source.dynamicRange,
        clipDuration: source.clipDuration,
        lockedStyle: source.lockedStyle,
      }
    : {};

  current.updateActiveProject({
    ...preservedSettings,
    format: params.format ?? source.format,
    concept: clean,
    targetDuration: params.targetDuration ?? source.targetDuration,
    ...(params.uploadedScript ? { voiceoverScript: params.uploadedScript } : {}),
  });

  return (
    useProjects.getState().projects.find((project) => project.id === activeId) ?? null
  );
}
