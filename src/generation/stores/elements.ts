"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";

export type ElementKind = "character" | "location" | "prop" | "style" | "narrator" | "brand";

export type StudioElement = {
  id: string;
  kind: ElementKind;
  name: string;
  handle: string;
  description: string;
  imageUrl?: string;
  referenceImages?: string[];
  voiceActorId?: string;
  locked?: boolean;
  /** Optional 0-based chapter index where this element/override activates (undefined or 0 = all chapters). */
  startChapterIndex?: number;
  /** Optional project scoping tag for project-bound elements. */
  projectId?: string;
  /** Snapshot of the exact project name this element belongs to. */
  projectName?: string;
  createdAt: number;
};

type ElementsState = {
  elements: StudioElement[];
  addElement: (el: Omit<StudioElement, "id" | "createdAt">) => StudioElement;
  upsertElementByHandle: (el: Omit<StudioElement, "id" | "createdAt">) => StudioElement;
  updateElement: (id: string, patch: Partial<Omit<StudioElement, "id" | "createdAt">>) => void;
  removeElement: (id: string) => void;
};

function sanitizeHandle(raw: string): string {
  const clean = raw
    .trim()
    .replace(/^@+/, "")
    .replace(/[^a-zA-Z0-9_\u0400-\u04FF-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return clean || `element_${Date.now().toString(36)}`;
}

export const useElements = create<ElementsState>()(
  persist(
    (set, get) => ({
      elements: [],
      addElement: (el) => {
        const item: StudioElement = {
          ...el,
          id: `el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          handle: sanitizeHandle(el.handle || el.name),
          createdAt: Date.now(),
        };
        set((s) => ({ elements: [item, ...s.elements] }));
        return item;
      },
      upsertElementByHandle: (el) => {
        const cleanHandle = sanitizeHandle(el.handle || el.name);
        const existing = get().elements.find(
          (e) =>
            e.handle.toLowerCase() === cleanHandle.toLowerCase() &&
            (e.projectId ?? null) === (el.projectId ?? null) &&
            (e.startChapterIndex ?? 0) === (el.startChapterIndex ?? 0),
        );
        if (existing) {
          const updated: StudioElement = {
            ...existing,
            ...el,
            handle: cleanHandle,
            // Preserve user-uploaded reference assets and voice cast on re-outline
            imageUrl: existing.imageUrl ?? el.imageUrl,
            referenceImages: existing.referenceImages ?? el.referenceImages,
            voiceActorId: existing.voiceActorId ?? el.voiceActorId,
            projectName: el.projectName ?? existing.projectName,
          };
          set((s) => ({
            elements: s.elements.map((e) => (e.id === existing.id ? updated : e)),
          }));
          return updated;
        }
        return get().addElement({ ...el, handle: cleanHandle });
      },
      updateElement: (id, patch) =>
        set((s) => ({
          elements: s.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        })),
      removeElement: (id) =>
        set((s) => ({ elements: s.elements.filter((e) => e.id !== id) })),
    }),
    {
      name: "urlaach-studio.elements.v1",
      storage: browserStorage(),
    },
  ),
);
