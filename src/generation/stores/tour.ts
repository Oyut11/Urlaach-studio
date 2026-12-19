"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";

type TourState = {
  /** Has the user completed or dismissed the initial format welcome modal? */
  welcomeCompleted: boolean;
  /** Has the user completed or skipped the interactive spotlight tour? */
  tourCompleted: boolean;
  /** Transient runtime UI state (excluded from storage via partialize). */
  welcomeOpen: boolean;
  tourOpen: boolean;
  stepIndex: number;
  openWelcome: () => void;
  closeWelcome: (markDone?: boolean) => void;
  startTour: (fromStep?: number) => void;
  setStep: (index: number) => void;
  closeTour: (markDone?: boolean) => void;
};

export const useTour = create<TourState>()(
  persist(
    (set) => ({
      welcomeCompleted: false,
      tourCompleted: false,
      welcomeOpen: false,
      tourOpen: false,
      stepIndex: 0,
      openWelcome: () => set({ welcomeOpen: true, tourOpen: false }),
      closeWelcome: (markDone = true) =>
        set((s) => ({
          welcomeOpen: false,
          welcomeCompleted: markDone ? true : s.welcomeCompleted,
        })),
      startTour: (fromStep = 0) =>
        set({
          welcomeOpen: false,
          welcomeCompleted: true,
          tourOpen: true,
          stepIndex: fromStep,
        }),
      setStep: (stepIndex) => set({ stepIndex }),
      closeTour: (markDone = true) =>
        set((s) => ({
          tourOpen: false,
          tourCompleted: markDone ? true : s.tourCompleted,
        })),
    }),
    {
      name: "urlaach-studio.tour.v1",
      storage: browserStorage(),
      partialize: (state) => ({
        welcomeCompleted: state.welcomeCompleted,
        tourCompleted: state.tourCompleted,
      }),
    },
  ),
);
