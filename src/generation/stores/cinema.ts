"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";
import type { StudioElement } from "./elements";

export type FilmSetupPreset =
  | "auto"
  | "commercial"
  | "brand"
  | "microdrama"
  | "short_film"
  | "explainer"
  | "animation"
  | "ugc"
  | "social";

export type CameraPreset =
  | "auto"
  | "push_in"
  | "static"
  | "handheld"
  | "tracking"
  | "orbit"
  | "closeup"
  | "wide";

export type ColorPalettePreset =
  | "auto"
  | "warm_luxury"
  | "amber_cyan"
  | "moody_noir"
  | "natural_day"
  | "editorial"
  | "pastel";

export type LightingPreset =
  | "auto"
  | "soft_diffused"
  | "golden_hour"
  | "candlelight"
  | "studio_soft"
  | "dramatic_rim"
  | "neon_night";

export type CinemaPresets = {
  filmSetup: FilmSetupPreset;
  camera: CameraPreset;
  colorPalette: ColorPalettePreset;
  lighting: LightingPreset;
};

type CinemaState = CinemaPresets & {
  setPreset: <K extends keyof CinemaPresets>(key: K, value: CinemaPresets[K]) => void;
  reset: () => void;
};

const FILM_DIRECTIVES: Record<Exclude<FilmSetupPreset, "auto">, string> = {
  commercial: "high-craft commercial advertisement look, crisp product clarity",
  brand: "luxury brand hero film aesthetic, serene refined composition",
  microdrama: "vertical 9:16 dramatic storytelling framing, expressive character focus",
  short_film: "cinematic 35mm narrative short film look, shallow depth of field",
  explainer: "clean modern visual explainer aesthetic, uncluttered composition",
  animation: "polished stylized animated film look, cohesive art direction",
  ugc: "authentic handheld smartphone creator video style, natural candid framing",
  social: "thumb-stopping social reel visual hook, vibrant crisp focus",
};

const CAMERA_DIRECTIVES: Record<Exclude<CameraPreset, "auto">, string> = {
  push_in: "smooth subtle slow camera push-in",
  static: "locked-off stable tripod camera framing",
  handheld: "organic subtle handheld camera movement",
  tracking: "smooth cinematic tracking dolly motion",
  orbit: "graceful slow orbiting camera arc",
  closeup: "intimate medium close-up portrait framing",
  wide: "wide establishing architectural framing",
};

const COLOR_DIRECTIVES: Record<Exclude<ColorPalettePreset, "auto">, string> = {
  warm_luxury: "warm serene luxury color grading with ivory, walnut, and soft gold tones",
  amber_cyan: "cinematic amber and cyan color grade with rich contrast",
  moody_noir: "moody low-key cinema palette with deep shadows",
  natural_day: "true-to-life natural daylight color balance",
  editorial: "clean high-fashion editorial color palette",
  pastel: "soft harmonious pastel color tones",
};

const LIGHTING_DIRECTIVES: Record<Exclude<LightingPreset, "auto">, string> = {
  soft_diffused: "tranquil soft diffused ambient light through sheer curtains",
  golden_hour: "warm golden-hour directional sunlight",
  candlelight: "warm intimate flickering candlelight glow",
  studio_soft: "balanced studio softbox key light with gentle fill",
  dramatic_rim: "sculpted dramatic rim lighting separating subject from background",
  neon_night: "atmospheric nighttime neon reflections and bokeh",
};

export const useCinema = create<CinemaState>()(
  persist(
    (set) => ({
      filmSetup: "auto",
      camera: "auto",
      colorPalette: "auto",
      lighting: "auto",
      setPreset: (key, value) => set({ [key]: value } as Partial<CinemaState>),
      reset: () =>
        set({
          filmSetup: "auto",
          camera: "auto",
          colorPalette: "auto",
          lighting: "auto",
        }),
    }),
    {
      name: "urlaach-studio.cinema.v1",
      storage: browserStorage(),
    },
  ),
);

/** Compiles user prompt + @Elements + active Cinema Presets into an OpenRouter-ready prompt & ref list. */
export function compileCinemaPrompt(
  rawPrompt: string,
  presets: CinemaPresets,
  elements: StudioElement[],
): { compiledPrompt: string; referencedImages: string[] } {
  let text = rawPrompt.trim();
  const referencedImages: string[] = [];

  for (const el of elements) {
    const token = `@${el.handle}`;
    if (text.toLowerCase().includes(token.toLowerCase())) {
      const desc = el.description.trim();
      if (desc) {
        text = text.replace(new RegExp(`@${el.handle}`, "gi"), `${el.name} (${desc})`);
      } else {
        text = text.replace(new RegExp(`@${el.handle}`, "gi"), el.name);
      }
      if (el.imageUrl && !referencedImages.includes(el.imageUrl)) {
        referencedImages.push(el.imageUrl);
      }
    }
  }

  const tags: string[] = [];
  if (presets.filmSetup !== "auto") tags.push(FILM_DIRECTIVES[presets.filmSetup]);
  if (presets.camera !== "auto") tags.push(CAMERA_DIRECTIVES[presets.camera]);
  if (presets.colorPalette !== "auto") tags.push(COLOR_DIRECTIVES[presets.colorPalette]);
  if (presets.lighting !== "auto") tags.push(LIGHTING_DIRECTIVES[presets.lighting]);

  const compiledPrompt = tags.length > 0 ? `${text}. ${tags.join(", ")}.` : text;
  return { compiledPrompt, referencedImages };
}
