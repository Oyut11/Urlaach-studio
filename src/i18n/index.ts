"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "@/generation/stores/browser-storage";

import { en } from "./en";
import { mn } from "./mn";

export type Locale = "mn" | "en";

type LocaleState = {
  locale: Locale;
  setLocale: (next: Locale) => void;
};

export const useLocale = create<LocaleState>()(
  persist(
    (set) => ({
      locale: "mn",
      setLocale: (locale) => set({ locale }),
    }),
    {
      name: "urlaach-studio.locale.v1",
      storage: browserStorage(),
    },
  ),
);

export function useT() {
  const locale = useLocale((state) => state.locale);
  return locale === "en" ? en : mn;
}
