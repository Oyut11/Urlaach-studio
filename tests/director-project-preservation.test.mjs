import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";

register(new URL("./ts-ext-loader.mjs", import.meta.url));

const {
  deriveProjectTitle,
  prepareDirectorProject,
  resolveProjectDisplayTitle,
} = await import("../src/generation/director-project.ts");
const { useChapters } = await import("../src/generation/stores/chapters.ts");
const { useElements } = await import("../src/generation/stores/elements.ts");
const { useProjects } = await import("../src/generation/stores/projects.ts");
const { useStoryboard } = await import("../src/generation/stores/storyboard.ts");

function project(overrides = {}) {
  return {
    id: "proj-old",
    name: "Horse film",
    format: "short_animation",
    targetDuration: 15,
    aspectRatio: "9:16",
    resolution: "720p",
    dynamicRange: "standard",
    clipDuration: 5,
    concept: "Two riders crossing the steppe",
    voiceoverScript: "Existing narration",
    folders: [],
    updatedAt: 100,
    ...overrides,
  };
}

function renderedShot() {
  return {
    id: "shot-old-1",
    title: "Existing scene",
    duration: 5,
    prompt: "Existing prompt",
    subtitle: "Existing subtitle",
    modelId: "veo-3.1-lite",
    keyframeUrl: "/api/media/outputs/existing.jpg",
    keyframeApproved: true,
    videoUrl: "/api/media/outputs/existing.mp4",
  };
}

function resetStores(activeProject = project()) {
  useProjects.setState({
    activeProjectId: activeProject.id,
    projects: [activeProject],
    deletedProjectIds: [],
  });
  useStoryboard.setState({ shotsByProject: {} });
  useChapters.setState({ chaptersByProject: {}, masterSettingsByProject: {} });
  useElements.setState({ elements: [] });
}

test("a new Director idea preserves the previous project and its rendered shots", () => {
  const previous = project();
  const existingShots = [renderedShot()];
  resetStores(previous);
  useStoryboard.setState({ shotsByProject: { [previous.id]: existingShots } });

  const prepared = prepareDirectorProject({
    prompt: "A vertical tea advertisement",
    targetDuration: 12,
    mn: false,
  });

  assert.ok(prepared);
  assert.notEqual(prepared.id, previous.id);
  assert.equal(useProjects.getState().activeProjectId, prepared.id);
  assert.equal(useProjects.getState().projects.length, 2);
  assert.equal(prepared.concept, "A vertical tea advertisement");
  assert.equal(prepared.targetDuration, 12);
  assert.equal(prepared.aspectRatio, previous.aspectRatio);
  assert.equal(prepared.resolution, previous.resolution);
  assert.equal(prepared.format, previous.format);

  const preservedPrevious = useProjects.getState().projects.find((p) => p.id === previous.id);
  assert.equal(preservedPrevious.concept, previous.concept);
  assert.equal(preservedPrevious.voiceoverScript, previous.voiceoverScript);
  assert.deepEqual(useStoryboard.getState().shotsByProject[previous.id], existingShots);
  assert.equal(useStoryboard.getState().shotsByProject[prepared.id], undefined);
});

test("approving a plan inside Director reuses the current project", () => {
  const current = project();
  resetStores(current);

  const prepared = prepareDirectorProject({
    prompt: "Approved plan brief",
    stayInDirector: true,
    mn: false,
  });

  assert.ok(prepared);
  assert.equal(prepared.id, current.id);
  assert.equal(useProjects.getState().projects.length, 1);
  assert.equal(prepared.concept, "Approved plan brief");
});

test("an empty active project is reused for the first idea", () => {
  const empty = project({ name: "New Project", concept: "", voiceoverScript: "" });
  resetStores(empty);

  const prepared = prepareDirectorProject({ prompt: "First idea", mn: false });

  assert.ok(prepared);
  assert.equal(prepared.id, empty.id);
  assert.equal(useProjects.getState().projects.length, 1);
  assert.equal(prepared.concept, "First idea");
});

test("master-only work triggers preservation", () => {
  const previous = project({ concept: "", voiceoverScript: "" });
  resetStores(previous);
  useChapters.setState({
    masterSettingsByProject: {
      [previous.id]: { masterVideoUrl: "/api/media/outputs/existing-master.mp4" },
    },
  });

  const prepared = prepareDirectorProject({ prompt: "Different idea", mn: false });

  assert.ok(prepared);
  assert.notEqual(prepared.id, previous.id);
  assert.equal(
    useChapters.getState().masterSettingsByProject[previous.id].masterVideoUrl,
    "/api/media/outputs/existing-master.mp4",
  );
});

test("audio-only work triggers preservation", () => {
  const previous = project({
    concept: "",
    voiceoverScript: "",
    voiceoverAudioUrl: "/api/media/outputs/existing-voice.wav",
  });
  resetStores(previous);

  const prepared = prepareDirectorProject({ prompt: "Different idea", mn: false });

  assert.ok(prepared);
  assert.notEqual(prepared.id, previous.id);
  assert.equal(previous.voiceoverAudioUrl, "/api/media/outputs/existing-voice.wav");
});

test("project-scoped element work also triggers preservation", () => {
  const previous = project({ concept: "", voiceoverScript: "" });
  resetStores(previous);
  useElements.setState({
    elements: [
      {
        id: "el-old",
        kind: "character",
        name: "Existing character",
        handle: "existing",
        description: "",
        projectId: previous.id,
        imageUrl: "/api/media/outputs/character.jpg",
        createdAt: 100,
      },
    ],
  });

  const prepared = prepareDirectorProject({ prompt: "Different idea", mn: false });

  assert.ok(prepared);
  assert.notEqual(prepared.id, previous.id);
  assert.equal(useElements.getState().elements[0].projectId, previous.id);
});

test("a default project title follows current content instead of a stale session", () => {
  const title = resolveProjectDisplayTitle(
    { name: "Шинэ төсөл 4", concept: "Шинэ цайны реклам" },
    "Уламжлалт 2D морин кино",
    true,
  );

  assert.equal(title, "Шинэ цайны реклам");
  assert.equal(
    resolveProjectDisplayTitle(
      { name: "Custom project", concept: "Current concept" },
      "Stale session",
      false,
    ),
    "Custom project",
  );
});

test("derived project titles are single-line and bounded", () => {
  assert.equal(deriveProjectTitle("  A   short\nidea  ", false), "A short idea");
  assert.ok(deriveProjectTitle("x".repeat(100), false).length <= 41);
});
