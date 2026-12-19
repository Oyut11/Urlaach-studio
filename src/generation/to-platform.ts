import { getModel } from "./catalog";
import type { GenerationPlane, Surface } from "./catalog/types";
import { resolveMediaUrlForOpenRouter } from "./storage";

export type OpenRouterRequest = {
  surface: Surface;
  body: Record<string, unknown>;
};

export async function toOpenRouterRequest(plane: GenerationPlane): Promise<OpenRouterRequest> {
  const model = getModel(plane.model);

  if (model.surface === "image") {
    const refs = await resolveRoleUrls(plane, "reference");
    const body: Record<string, unknown> = {
      model: model.openrouterId,
      prompt: plane.prompt.text,
      n: 1,
      ...(plane.settings.aspectRatio ? { aspect_ratio: plane.settings.aspectRatio } : {}),
      ...(plane.settings.resolution ? { resolution: plane.settings.resolution } : {}),
      ...(plane.settings.outputFormat ? { output_format: plane.settings.outputFormat } : {}),
    };
    if (refs.length > 0) {
      body.input_references = refs.map((url) => ({
        type: "image_url",
        image_url: { url },
      }));
    }
    return { surface: "image", body };
  }

  // Video model payload for OpenRouter POST /api/v1/videos
  const starts = await resolveRoleUrls(plane, "start");
  const ends = await resolveRoleUrls(plane, "end");
  const refs = await resolveRoleUrls(plane, "reference");

  const body: Record<string, unknown> = {
    model: model.openrouterId,
    prompt: plane.prompt.text,
    ...(plane.settings.aspectRatio ? { aspect_ratio: plane.settings.aspectRatio } : {}),
    ...(plane.settings.resolution ? { resolution: plane.settings.resolution } : {}),
    ...(typeof plane.settings.duration === "number" ? { duration: plane.settings.duration } : {}),
    ...(typeof plane.settings.generateAudio === "boolean"
      ? { generate_audio: plane.settings.generateAudio }
      : {}),
  };

  const frameImages: Array<Record<string, unknown>> = [];
  if (starts[0]) {
    frameImages.push({
      type: "image_url",
      image_url: { url: starts[0] },
      frame_type: "first_frame",
    });
  }
  if (ends[0]) {
    frameImages.push({
      type: "image_url",
      image_url: { url: ends[0] },
      frame_type: "last_frame",
    });
  }
  if (frameImages.length > 0) {
    body.frame_images = frameImages;
  }

  if (refs.length > 0 && frameImages.length === 0) {
    body.input_references = refs.map((url) => ({
      type: "image_url",
      image_url: { url },
    }));
  }

  return { surface: "video", body };
}

async function resolveRoleUrls(
  plane: GenerationPlane,
  role: "start" | "end" | "reference" | "video" | "audio",
): Promise<string[]> {
  const items = plane.media[role] ?? [];
  return Promise.all(items.map((item) => resolveMediaUrlForOpenRouter(item.url)));
}
