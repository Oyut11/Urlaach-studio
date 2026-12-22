"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";
import { EMPTY_CHAPTERS, useChapters } from "./chapters";
import { useProjects, type ContentFormat } from "./projects";
import { EMPTY_SHOTS, useStoryboard } from "./storyboard";

export type WorkHistoryEntry = {
  id: string;
  ts: number;
  kind: "project" | "plan" | "style" | "chat";
  title: string;
  summary: string;
  format?: ContentFormat;
};

export type AgentMemorySnapshot = {
  enabled: boolean;
  talkingStyle: string;
  visualPreferences: string[];
  projectTendencies: Record<string, number>;
  preferredDurations: number[];
  workHistory: WorkHistoryEntry[];
  customNotes: string[];
  updatedAt: number;
};

type AgentMemoryState = AgentMemorySnapshot & {
  setEnabled: (enabled: boolean) => void;
  setTalkingStyle: (style: string) => void;
  recordVisualPreference: (pref: string) => void;
  removeVisualPreference: (pref: string) => void;
  recordProjectActivity: (entry: {
    kind: WorkHistoryEntry["kind"];
    title: string;
    summary: string;
    format?: ContentFormat;
    duration?: number;
    visualStyle?: string;
  }) => void;
  observeUserMessage: (text: string, source: "chat" | "director", topicTitle?: string) => void;
  addCustomNote: (note: string) => void;
  removeCustomNote: (index: number) => void;
  clearMemory: () => void;
  hydrateFromDisk: (snap: Partial<AgentMemorySnapshot>) => void;
};

const MAX_VISUAL_PREFS = 16;
const MAX_WORK_HISTORY = 24;
const MAX_DURATIONS = 16;
const MAX_CUSTOM_NOTES = 20;

const FORMAT_LABELS: Record<string, string> = {
  short_film: "Short Film / Богино кино",
  commercial_ad: "Commercial Ad / Сурталчилгаа",
  brand_ad: "Brand Film / Брэндийн кино",
  explainer: "Explainer Video / Тайлбар видео",
  short_animation: "Animation / Анимэйшн",
  microdrama: "Microdrama / Микродрама",
  ugc: "UGC Creator / Бодит гар утасны бичлэг",
  social_content: "Social Content / Сошиал контент",
};

function dedupePrepend(list: readonly string[], item: string, max: number): string[] {
  const clean = item.trim();
  if (!clean) return [...list];
  const lower = clean.toLowerCase();
  const filtered = list.filter((x) => x.toLowerCase() !== lower);
  return [clean, ...filtered].slice(0, max);
}

/** Lightweight local heuristic for talking style when the user has not set a custom override. */
function detectTalkingSignal(text: string, existing: string): string {
  // Never overwrite a user's manually customized non-auto talking style
  if (existing && !existing.startsWith("Auto:")) return existing;
  const clean = text.trim();
  if (clean.length < 12) return existing;

  const cyrillicCount = (clean.match(/[\u0400-\u04FF]/g) ?? []).length;
  const latinCount = (clean.match(/[a-zA-Z]/g) ?? []).length;
  const langLabel =
    cyrillicCount > latinCount * 2
      ? "Mongolian-first"
      : latinCount > cyrillicCount * 2
        ? "English-first"
        : "Bilingual Mongolian & English";

  const pacingLabel =
    clean.length < 95 ? "concise, direct prompts" : "detailed, narrative prompts";
  return `Auto: ${langLabel}, prefers ${pacingLabel}`;
}

/** Detects explicit user instructions like "Санаарай: ..." or "Remember that ..." */
function extractExplicitRememberCue(text: string): string | null {
  const mnMatch = text.match(
    /(?:намайг\s+санаарай|үүнийг\s+санаарай|санаж\s+яваарай|санах\s+ойд\s+хадгал\p{L}*)\s*[:,-]?\s*(.+)/iu,
  );
  if (mnMatch && mnMatch[1] && mnMatch[1].trim().length >= 5) {
    return mnMatch[1].trim().slice(0, 180);
  }
  const enMatch = text.match(/(?:remember\s+that|save\s+to\s+memory|always\s+remember)\s*[:,-]?\s*(.+)/i);
  if (enMatch && enMatch[1] && enMatch[1].trim().length >= 5) {
    return enMatch[1].trim().slice(0, 180);
  }
  return null;
}

export const useAgentMemory = create<AgentMemoryState>()(
  persist(
    (set, get) => ({
      enabled: true,
      talkingStyle: "",
      visualPreferences: [],
      projectTendencies: {},
      preferredDurations: [],
      workHistory: [],
      customNotes: [],
      updatedAt: 0,

      setEnabled: (enabled) => set({ enabled, updatedAt: Date.now() }),

      setTalkingStyle: (talkingStyle) =>
        set({ talkingStyle: talkingStyle.trim().slice(0, 240), updatedAt: Date.now() }),

      recordVisualPreference: (pref) => {
        if (!get().enabled) return;
        const clean = pref.trim().slice(0, 140);
        if (!clean) return;
        set((s) => ({
          visualPreferences: dedupePrepend(s.visualPreferences, clean, MAX_VISUAL_PREFS),
          updatedAt: Date.now(),
        }));
      },

      removeVisualPreference: (pref) =>
        set((s) => ({
          visualPreferences: s.visualPreferences.filter((x) => x !== pref),
          updatedAt: Date.now(),
        })),

      recordProjectActivity: (entry) => {
        if (!get().enabled) return;
        const cleanTitle = entry.title.trim().slice(0, 90);
        const cleanSummary = entry.summary.trim().slice(0, 220);
        if (!cleanTitle && !cleanSummary) return;

        set((s) => {
          const nextTendencies = { ...s.projectTendencies };
          if (entry.format) {
            nextTendencies[entry.format] = (nextTendencies[entry.format] ?? 0) + 1;
          }
          const nextDurations =
            typeof entry.duration === "number" && entry.duration >= 10
              ? [Math.round(entry.duration), ...s.preferredDurations].slice(0, MAX_DURATIONS)
              : s.preferredDurations;
          const nextPrefs = entry.visualStyle?.trim()
            ? dedupePrepend(s.visualPreferences, entry.visualStyle.trim().slice(0, 140), MAX_VISUAL_PREFS)
            : s.visualPreferences;

          const item: WorkHistoryEntry = {
            id: `wh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            ts: Date.now(),
            kind: entry.kind,
            title: cleanTitle || "Untitled",
            summary: cleanSummary,
            ...(entry.format ? { format: entry.format } : {}),
          };

          // Deduplicate immediately repeated identical events
          const dedupedHistory = s.workHistory.filter(
            (w) => !(w.kind === item.kind && w.title === item.title && w.summary === item.summary),
          );

          return {
            projectTendencies: nextTendencies,
            preferredDurations: nextDurations,
            visualPreferences: nextPrefs,
            workHistory: [item, ...dedupedHistory].slice(0, MAX_WORK_HISTORY),
            updatedAt: Date.now(),
          };
        });
      },

      observeUserMessage: (text, source, topicTitle) => {
        if (!get().enabled) return;
        const clean = text.trim();
        if (!clean) return;
        const explicitNote = extractExplicitRememberCue(clean);
        set((s) => {
          const nextTalking = detectTalkingSignal(clean, s.talkingStyle);
          const nextNotes = explicitNote
            ? dedupePrepend(s.customNotes, explicitNote, MAX_CUSTOM_NOTES)
            : s.customNotes;

          let nextHistory = s.workHistory;
          if (topicTitle && clean.length >= 16) {
            const snippet = clean.replace(/\s+/g, " ").slice(0, 160);
            const alreadyLogged = s.workHistory.some(
              (h) => h.kind === "chat" && h.title === topicTitle.trim(),
            );
            if (!alreadyLogged) {
              const entryKind: WorkHistoryEntry["kind"] = source === "chat" ? "chat" : "plan";
              nextHistory = [
                {
                  id: `wh-${Date.now().toString(36)}`,
                  ts: Date.now(),
                  kind: entryKind,
                  title: topicTitle.trim().slice(0, 80),
                  summary: snippet,
                },
                ...s.workHistory,
              ].slice(0, MAX_WORK_HISTORY);
            }
          }

          return {
            talkingStyle: nextTalking,
            customNotes: nextNotes,
            workHistory: nextHistory,
            updatedAt: Date.now(),
          };
        });
      },

      addCustomNote: (note) => {
        const clean = note.trim().slice(0, 220);
        if (!clean) return;
        set((s) => ({
          customNotes: dedupePrepend(s.customNotes, clean, MAX_CUSTOM_NOTES),
          updatedAt: Date.now(),
        }));
      },

      removeCustomNote: (index) =>
        set((s) => ({
          customNotes: s.customNotes.filter((_, i) => i !== index),
          updatedAt: Date.now(),
        })),

      clearMemory: () =>
        set((s) => ({
          enabled: s.enabled,
          talkingStyle: "",
          visualPreferences: [],
          projectTendencies: {},
          preferredDurations: [],
          workHistory: [],
          customNotes: [],
          updatedAt: Date.now(),
        })),

      hydrateFromDisk: (snap) =>
        set((s) => {
          // Only overwrite if disk snapshot is newer than local store
          if (typeof snap.updatedAt === "number" && s.updatedAt > snap.updatedAt) {
            return s;
          }
          return {
            enabled: typeof snap.enabled === "boolean" ? snap.enabled : s.enabled,
            talkingStyle: typeof snap.talkingStyle === "string" ? snap.talkingStyle : s.talkingStyle,
            visualPreferences: Array.isArray(snap.visualPreferences)
              ? snap.visualPreferences
              : s.visualPreferences,
            projectTendencies:
              snap.projectTendencies && typeof snap.projectTendencies === "object"
                ? snap.projectTendencies
                : s.projectTendencies,
            preferredDurations: Array.isArray(snap.preferredDurations)
              ? snap.preferredDurations
              : s.preferredDurations,
            workHistory: Array.isArray(snap.workHistory) ? snap.workHistory : s.workHistory,
            customNotes: Array.isArray(snap.customNotes) ? snap.customNotes : s.customNotes,
            updatedAt: typeof snap.updatedAt === "number" ? snap.updatedAt : s.updatedAt,
          };
        }),
    }),
    {
      name: "urlaach-studio.agent-memory.v1",
      storage: browserStorage(),
    },
  ),
);

/**
 * Compiles the system-wide Main Agent Memory block for Chat Mode & Director Mode.
 * Returns "" immediately when Memory is turned OFF in Settings.
 */
export function compileAgentMemoryContext(): string {
  const mem = useAgentMemory.getState();
  if (!mem.enabled) return "";

  const projectsState = useProjects.getState();
  const shotsByProject = useStoryboard.getState().shotsByProject;
  const chaptersByProject = useChapters.getState().chaptersByProject;
  const worldLockByProject = useChapters.getState().worldLockByProject;

  const lines: string[] = [];

  if (mem.talkingStyle.trim()) {
    lines.push(`- Talking & Communication Style: ${mem.talkingStyle.replace(/^Auto:\s*/i, "")}`);
  }

  // Combine learned visual preferences + project styleNotes
  const styleNotesFromProjects = Object.values(worldLockByProject)
    .map((wl) => wl?.styleNote?.trim())
    .filter((s): s is string => Boolean(s));
  const mergedVisuals = Array.from(
    new Set([...mem.visualPreferences, ...styleNotesFromProjects]),
  ).slice(0, 8);
  if (mergedVisuals.length > 0) {
    lines.push(`- Preferred Visual Styles: ${mergedVisuals.join("; ")}`);
  }

  // Project tendencies (formats + typical durations)
  const formatCounts: Record<string, number> = { ...mem.projectTendencies };
  for (const p of projectsState.projects) {
    if (p.concept?.trim() || (shotsByProject[p.id]?.length ?? 0) > 0) {
      formatCounts[p.format] = (formatCounts[p.format] ?? 0) + 1;
    }
  }
  const topFormats = Object.entries(formatCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([fmt, cnt]) => `${FORMAT_LABELS[fmt] ?? fmt} (${cnt}x)`);
  if (topFormats.length > 0) {
    lines.push(`- Project Types User Tends to Work On: ${topFormats.join(", ")}`);
  }

  if (mem.preferredDurations.length > 0) {
    const uniqueDurs = Array.from(new Set(mem.preferredDurations.slice(0, 6))).map((s) =>
      s >= 60 ? `${Math.round(s / 60)}m` : `${s}s`,
    );
    lines.push(`- Typical Target Durations: ${uniqueDurs.join(", ")}`);
  }

  // Recent studio projects portfolio
  const meaningfulProjects = projectsState.projects
    .filter(
      (p) =>
        Boolean(p.concept?.trim()) ||
        (shotsByProject[p.id]?.length ?? 0) > 0 ||
        (chaptersByProject[p.id]?.length ?? 0) > 0,
    )
    .slice(0, 6);
  if (meaningfulProjects.length > 0) {
    const projLines = meaningfulProjects.map((p) => {
      const sc = (shotsByProject[p.id] ?? EMPTY_SHOTS).length;
      const ch = (chaptersByProject[p.id] ?? EMPTY_CHAPTERS).length;
      const snippet = p.concept?.trim().replace(/\s+/g, " ").slice(0, 90) || "";
      const meta = [p.format, sc > 0 ? `${sc} scenes` : "", ch > 0 ? `${ch} chapters` : ""]
        .filter(Boolean)
        .join(", ");
      return `  • ${p.name} (${meta})${snippet ? `: ${snippet}` : ""}`;
    });
    lines.push(`- User's Studio Projects:\n${projLines.join("\n")}`);
  }

  if (mem.workHistory.length > 0) {
    const recent = mem.workHistory
      .slice(0, 6)
      .map((w) => `  • [${w.kind}] ${w.title}: ${w.summary.slice(0, 110)}`);
    lines.push(`- Recent Work History:\n${recent.join("\n")}`);
  }

  if (mem.customNotes.length > 0) {
    const notes = mem.customNotes.slice(0, 8).map((n) => `  • ${n}`);
    lines.push(`- User-Pinned Memory Notes:\n${notes.join("\n")}`);
  }

  if (lines.length === 0) return "";
  return [
    "USER LONG-TERM STUDIO MEMORY (use naturally to personalize tone, visual suggestions, and project continuity without awkwardly quoting this block unless asked):",
    ...lines,
  ]
    .join("\n")
    .slice(0, 2600);
}
