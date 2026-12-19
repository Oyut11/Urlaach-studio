import { OPENROUTER_MODELS, type OpenRouterModelEntry } from "./openrouter-models";
import { parseSettings } from "./parse-settings";

export const MODELS: readonly OpenRouterModelEntry[] = OPENROUTER_MODELS;

export function getModel(id: string): OpenRouterModelEntry {
  const model = MODELS.find((entry) => entry.id === id);
  if (!model) throw new Error(`Unknown model: ${id}`);
  return model;
}

export type { GenerationPlane, MediaItem, MediaRole, ModelEntry, PlatformPaths, Surface } from "./types";
export type { OpenRouterModelEntry };
export { parseSettings };
