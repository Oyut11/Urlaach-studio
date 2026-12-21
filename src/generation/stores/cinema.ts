"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";
import type { StudioElement } from "./elements";
import { compileLockedStyleDirective, type LockedVisualStyle } from "./projects";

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

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Resolves the effective element per @handle for a given chapter index.
 * Later-chapter overrides (highest startChapterIndex <= activeChapterIndex) supersede base elements.
 */
export function resolveScopedElements(
  elements: readonly StudioElement[],
  activeChapterIndex?: number,
): StudioElement[] {
  const byHandle = new Map<string, StudioElement>();
  for (const el of elements) {
    const startIdx = typeof el.startChapterIndex === "number" ? el.startChapterIndex : 0;
    if (typeof activeChapterIndex === "number" && startIdx > activeChapterIndex) {
      continue;
    }
    const key = el.handle.toLowerCase();
    const prev = byHandle.get(key);
    const prevStart = prev && typeof prev.startChapterIndex === "number" ? prev.startChapterIndex : 0;
    if (!prev || startIdx >= prevStart) {
      byHandle.set(key, el);
    }
  }
  return Array.from(byHandle.values());
}

/** Compiles user prompt + @Elements (incl. multi-angle refs & chapter scope) + active Cinema Presets + immutable Locked Visual Style into an OpenRouter-ready prompt & ref list. */
export function compileCinemaPrompt(
  rawPrompt: string,
  presets: CinemaPresets,
  elements: StudioElement[],
  options?: {
    activeChapterIndex?: number;
    styleNote?: string;
    lockedStyle?: LockedVisualStyle | null;
  },
): { compiledPrompt: string; referencedImages: string[] } {
  let text = rawPrompt.trim();
  const referencedImages: string[] = [];
  const scoped = resolveScopedElements(elements, options?.activeChapterIndex);

  const pushUniqueImg = (url?: string) => {
    if (url && !referencedImages.includes(url)) referencedImages.push(url);
  };

  for (const el of scoped) {
    const token = `@${el.handle}`;
    if (text.toLowerCase().includes(token.toLowerCase())) {
      const desc = el.description.trim();
      const pattern = new RegExp(`@${escapeRegExp(el.handle)}`, "gi");
      text = text.replace(pattern, desc ? `${el.name} (${desc})` : el.name);
      pushUniqueImg(el.imageUrl);
      if (Array.isArray(el.referenceImages)) {
        for (const refUrl of el.referenceImages) pushUniqueImg(refUrl);
      }
    }
  }

  const authoritativeStyle = compileLockedStyleDirective(
    options?.lockedStyle,
    options?.styleNote,
  );
  const hasExplicitUserStyleLock = Boolean(options?.lockedStyle?.lockedByUser);

  // When a user locked an exact visual style (e.g. from the 60 styles), do NOT let
  // unrelated legacy Cinema Studio presets (like 35mm live-action filmSetup) contradict it.
  const tags: string[] = [];
  if (!hasExplicitUserStyleLock && presets.filmSetup !== "auto") {
    tags.push(FILM_DIRECTIVES[presets.filmSetup]);
  }
  if (presets.camera !== "auto") tags.push(CAMERA_DIRECTIVES[presets.camera]);
  if (!hasExplicitUserStyleLock && presets.colorPalette !== "auto") {
    tags.push(COLOR_DIRECTIVES[presets.colorPalette]);
  }
  if (!hasExplicitUserStyleLock && presets.lighting !== "auto") {
    tags.push(LIGHTING_DIRECTIVES[presets.lighting]);
  }

  const body = tags.length > 0 ? `${text}. ${tags.join(", ")}.` : text;

  // Prepend the exact user-chosen visual style at the front so image/video models
  // prioritize the locked medium, rendering style, and aesthetic without drift.
  if (
    authoritativeStyle &&
    !body.toLowerCase().includes(authoritativeStyle.toLowerCase())
  ) {
    const compiledPrompt = body
      ? `${authoritativeStyle}. ${body}`
      : authoritativeStyle;
    return { compiledPrompt, referencedImages };
  }

  return { compiledPrompt: body, referencedImages };
}
