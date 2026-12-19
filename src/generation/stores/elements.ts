"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";

export type ElementKind = "character" | "location" | "brand";

export type StudioElement = {
  id: string;
  kind: ElementKind;
  name: string;
  handle: string;
  description: string;
  imageUrl?: string;
  voiceActorId?: string;
  createdAt: number;
};

type ElementsState = {
  elements: StudioElement[];
  addElement: (el: Omit<StudioElement, "id" | "createdAt">) => void;
  updateElement: (id: string, patch: Partial<Omit<StudioElement, "id" | "createdAt">>) => void;
  removeElement: (id: string) => void;
};

export const useElements = create<ElementsState>()(
  persist(
    (set) => ({
      elements: [],
      addElement: (el) => {
        const cleanHandle = el.handle
          .trim()
          .replace(/^@+/, "")
          .replace(/\s+/g, "_")
          .toLowerCase();
        const item: StudioElement = {
          ...el,
          id: `el-${Date.now().toString(36)}`,
          handle: cleanHandle || `element_${Date.now().toString(36)}`,
          createdAt: Date.now(),
        };
        set((s) => ({ elements: [item, ...s.elements] }));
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
