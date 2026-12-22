import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { MediaItem } from "../catalog/types";
import { browserStorage } from "./browser-storage";

type MediaState = {
  items: MediaItem[];
  add: (item: MediaItem) => void;
  remove: (id: string) => void;
};

function createMediaStore(name: string, legacyKey: string) {
  return create<MediaState>()(
    persist(
      (set) => ({
        items: [],
        add: (item) => set((state) => ({ items: [...state.items, item] })),
        remove: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
      }),
      {
        name,
        storage: browserStorage(legacyKey),
        partialize: (state) => ({
          items: state.items.filter((item) => !item.url.startsWith("blob:")),
        }),
      },
    ),
  );
}

export const useImageMedia = createMediaStore("urlaach.imageMedia.v1", "openhiggsfield.imageMedia.v1");
export const useVideoMedia = createMediaStore("urlaach.videoMedia.v1", "openhiggsfield.videoMedia.v1");
