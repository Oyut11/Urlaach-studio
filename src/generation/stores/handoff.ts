"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { AgentUsage } from "@/generation/agent-cache";
import type { ModelProposal } from "@/generation/catalog/agent-models";
import {
  hasSubstantiveDirectorFeed,
  pruneEmptyDirectorSessions,
  type DirectorFeedItem,
} from "@/urlaach/director/director-helpers";
import type { ContentFormat } from "./projects";
import { browserStorage } from "./browser-storage";

export type DirectorHandoffProposal = {
  reasonMn: string;
  reasonEn: string;
  briefSummary: string;
  suggestedDurationSec: number;
  suggestedFormat?: ContentFormat;
};

export type PersistedChatMsg = {
  role: "user" | "assistant";
  content: string;
  modelProposal?: ModelProposal | null;
  directorHandoff?: DirectorHandoffProposal | null;
  usage?: AgentUsage;
  modelLabel?: string;
  fallbackUsed?: boolean;
};

export type PersistedChatSession = {
  id: string;
  title: string;
  messages: PersistedChatMsg[];
  updatedAt: number;
};

export type PersistedDirectorSession = {
  id: string;
  projectId: string;
  title: string;
  feed: DirectorFeedItem[];
  updatedAt: number;
};

export type DirectorMemoryContext = {
  fromSessionId: string;
  sessionTitle: string;
  briefSummary: string;
  suggestedDurationSec: number;
  suggestedFormat?: ContentFormat;
  transcript: Array<{ role: "user" | "assistant"; content: string }>;
  handedOffAt: number;
};

export type PendingChatLaunch = {
  id: string;
  prompt: string;
  attachmentName?: string;
  attachmentText?: string;
};

export type PendingDirectorLaunch = {
  id: string;
  prompt: string;
  format?: ContentFormat;
  targetDuration?: number;
  uploadedScript?: string;
};

const MAX_SESSIONS = 50;
const DEFAULT_MAX_MEMORY_CHARS = 32_000;

/**
 * Formats chat conversation memory for Director Mode within a strict total character
 * budget (default 32,000 chars) so neither briefSummary nor the newest turns are ever
 * silently truncated downstream.
 */
export function formatMemoryForDirector(
  memory: DirectorMemoryContext | null,
  maxTotalChars = DEFAULT_MAX_MEMORY_CHARS,
): string {
  if (!memory) return "";
  const budget = Math.max(2_000, maxTotalChars);
  const briefRaw = memory.briefSummary.trim();
  const briefSection = briefRaw
    ? `Agreed Creative Brief (from Chat Assistant):\n${briefRaw.slice(0, Math.min(4_000, Math.floor(budget * 0.25)))}`
    : "";

  const remainingForTranscript = Math.max(
    1_200,
    budget - (briefSection ? briefSection.length + 2 : 0),
  );

  const sections: string[] = [];
  if (briefSection) sections.push(briefSection);

  if (memory.transcript.length > 0) {
    const formatted = memory.transcript.map(
      (m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.trim()}`,
    );
    const header = `Conversation Memory (${memory.transcript.length} turns):`;
    const fullBlock = `${header}\n${formatted.join("\n\n")}`;
    if (fullBlock.length <= remainingForTranscript) {
      sections.push(fullBlock);
    } else {
      const head = formatted.slice(0, 2);
      const compactHeader = `Conversation Memory (${memory.transcript.length} turns; middle compacted to preserve opening goal + latest context):`;
      const markerReserve = 80;
      const headBudget = Math.floor(remainingForTranscript * 0.3);
      const clampedHead = head.map((h) => h.slice(0, Math.max(300, Math.floor(headBudget / head.length))));
      const usedByHead =
        compactHeader.length + 2 + clampedHead.reduce((acc, s) => acc + s.length + 2, 0) + markerReserve;
      const tailBudget = Math.max(600, remainingForTranscript - usedByHead);

      const tail: string[] = [];
      let tailChars = 0;
      for (let i = formatted.length - 1; i >= head.length; i--) {
        const line = formatted[i]!;
        if (tail.length > 0 && tailChars + line.length + 2 > tailBudget) break;
        tail.unshift(line.length > tailBudget ? line.slice(-tailBudget) : line);
        tailChars += Math.min(line.length, tailBudget) + 2;
      }
      const omitted = Math.max(0, formatted.length - clampedHead.length - tail.length);
      sections.push(
        [
          compactHeader,
          ...clampedHead,
          omitted > 0 ? `[... ${omitted} earlier middle turns compacted ...]` : "",
          ...tail,
        ]
          .filter(Boolean)
          .join("\n\n"),
      );
    }
  }
  return sections.join("\n\n").trim();
}

type AgentHandoffState = {
  chatSessions: PersistedChatSession[];
  activeChatId: string;
  directorSessions: PersistedDirectorSession[];
  activeDirectorSessionId: string | null;
  directorMemory: DirectorMemoryContext | null;
  pendingChatLaunch: PendingChatLaunch | null;
  pendingDirectorLaunch: PendingDirectorLaunch | null;
  setActiveChatId: (id: string) => void;
  createChatSession: (title: string) => PersistedChatSession;
  updateChatSession: (
    id: string,
    updater: (prev: PersistedChatSession) => PersistedChatSession,
  ) => void;
  renameChatSession: (id: string, title: string) => void;
  deleteChatSession: (id: string) => void;
  hydrateChatSessions: (sessions: PersistedChatSession[], activeId?: string) => void;
  setActiveDirectorSessionId: (id: string | null) => void;
  createDirectorSession: (
    projectId: string,
    title: string,
    initialFeed?: DirectorFeedItem[],
  ) => PersistedDirectorSession;
  updateDirectorSession: (
    id: string,
    updater: (prev: PersistedDirectorSession) => PersistedDirectorSession,
  ) => void;
  renameDirectorSession: (id: string, title: string) => void;
  deleteDirectorSession: (id: string) => void;
  deleteProjectDirectorSessions: (projectId: string) => void;
  hydrateDirectorSessions: (
    sessions: PersistedDirectorSession[],
    activeId?: string | null,
  ) => void;
  commitDirectorHandoff: (memory: DirectorMemoryContext) => void;
  clearDirectorMemory: () => void;
  queueChatLaunch: (launch: Omit<PendingChatLaunch, "id">) => PendingChatLaunch;
  consumeChatLaunch: (id?: string) => PendingChatLaunch | null;
  queueDirectorLaunch: (launch: Omit<PendingDirectorLaunch, "id">) => PendingDirectorLaunch;
  consumeDirectorLaunch: (id?: string) => PendingDirectorLaunch | null;
};

const INITIAL_SESSION: PersistedChatSession = {
  id: "chat-1",
  title: "Шинэ ярилцлага",
  messages: [],
  updatedAt: 1,
};

export const useAgentHandoff = create<AgentHandoffState>()(
  persist(
    (set, get) => ({
      chatSessions: [INITIAL_SESSION],
      activeChatId: INITIAL_SESSION.id,
      directorSessions: [],
      activeDirectorSessionId: null,
      directorMemory: null,
      pendingChatLaunch: null,
      pendingDirectorLaunch: null,

      setActiveChatId: (activeChatId) =>
        set((s) => ({
          chatSessions: s.chatSessions.filter(
            (sess) => sess.id === activeChatId || sess.messages.length > 0,
          ),
          activeChatId,
        })),

      createChatSession: (title) => {
        const cleanTitle = title.trim() || "Шинэ ярилцлага";
        const existingEmpty = get().chatSessions.find(
          (sess) => sess.messages.length === 0,
        );
        if (existingEmpty) {
          set((s) => ({
            chatSessions: s.chatSessions.filter(
              (sess) => sess.id === existingEmpty.id || sess.messages.length > 0,
            ),
            activeChatId: existingEmpty.id,
          }));
          return existingEmpty;
        }
        const created: PersistedChatSession = {
          id: `chat-${Date.now().toString(36)}`,
          title: cleanTitle,
          messages: [],
          updatedAt: Date.now(),
        };
        set((s) => ({
          chatSessions: [
            created,
            ...s.chatSessions.filter((sess) => sess.messages.length > 0),
          ].slice(0, MAX_SESSIONS),
          activeChatId: created.id,
        }));
        return created;
      },

      updateChatSession: (id, updater) =>
        set((s) => ({
          chatSessions: s.chatSessions.map((sess) =>
            sess.id === id ? { ...updater(sess), updatedAt: Date.now() } : sess,
          ),
        })),

      renameChatSession: (id, title) => {
        const clean = title.trim();
        if (!clean) return;
        set((s) => ({
          chatSessions: s.chatSessions.map((sess) =>
            sess.id === id ? { ...sess, title: clean.slice(0, 80), updatedAt: Date.now() } : sess,
          ),
        }));
      },

      deleteChatSession: (id) =>
        set((s) => {
          const remaining = s.chatSessions.filter((sess) => sess.id !== id);
          if (remaining.length === 0) {
            const fresh: PersistedChatSession = {
              id: `chat-${Date.now().toString(36)}`,
              title: "Шинэ ярилцлага",
              messages: [],
              updatedAt: Date.now(),
            };
            return { chatSessions: [fresh], activeChatId: fresh.id };
          }
          const nextActive =
            s.activeChatId === id ? remaining[0]!.id : s.activeChatId;
          return { chatSessions: remaining, activeChatId: nextActive };
        }),

      hydrateChatSessions: (sessions, activeId) =>
        set((s) => {
          if (!Array.isArray(sessions) || sessions.length === 0) return s;
          // Merge by id, preferring the session with more messages or newer updatedAt
          const map = new Map<string, PersistedChatSession>();
          for (const item of sessions) {
            if (item && typeof item.id === "string" && Array.isArray(item.messages)) {
              map.set(item.id, item);
            }
          }
          for (const local of s.chatSessions) {
            const prev = map.get(local.id);
            if (
              !prev ||
              local.messages.length > prev.messages.length ||
              local.updatedAt > prev.updatedAt
            ) {
              map.set(local.id, local);
            }
          }
          const merged = Array.from(map.values())
            .filter((sess) => sess.messages.length > 0)
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, MAX_SESSIONS);
          if (merged.length === 0) return s;
          const nextActive =
            activeId && merged.some((m) => m.id === activeId)
              ? activeId
              : merged.some((m) => m.id === s.activeChatId)
                ? s.activeChatId
                : merged[0]!.id;
          return { chatSessions: merged, activeChatId: nextActive };
        }),

      setActiveDirectorSessionId: (activeDirectorSessionId) => set({ activeDirectorSessionId }),

      createDirectorSession: (projectId, title, initialFeed = []) => {
        const created: PersistedDirectorSession = {
          id: `dir-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          projectId,
          title: title.trim().slice(0, 80) || "Шинэ найруулга",
          feed: initialFeed,
          updatedAt: Date.now(),
        };
        set((s) => ({
          directorSessions: [created, ...s.directorSessions].slice(0, MAX_SESSIONS),
          activeDirectorSessionId: created.id,
        }));
        return created;
      },

      updateDirectorSession: (id, updater) =>
        set((s) => ({
          directorSessions: s.directorSessions.map((sess) =>
            sess.id === id ? { ...updater(sess), updatedAt: Date.now() } : sess,
          ),
        })),

      renameDirectorSession: (id, title) => {
        const clean = title.trim();
        if (!clean) return;
        set((s) => ({
          directorSessions: s.directorSessions.map((sess) =>
            sess.id === id ? { ...sess, title: clean.slice(0, 80), updatedAt: Date.now() } : sess,
          ),
        }));
      },

      deleteDirectorSession: (id) =>
        set((s) => {
          const remaining = s.directorSessions.filter((sess) => sess.id !== id);
          const nextActive =
            s.activeDirectorSessionId === id ? (remaining[0]?.id ?? null) : s.activeDirectorSessionId;
          return { directorSessions: remaining, activeDirectorSessionId: nextActive };
        }),

      deleteProjectDirectorSessions: (projectId) =>
        set((s) => {
          const remaining = s.directorSessions.filter((sess) => sess.projectId !== projectId);
          const activeStillExists =
            s.activeDirectorSessionId &&
            remaining.some((sess) => sess.id === s.activeDirectorSessionId);
          return {
            directorSessions: remaining,
            activeDirectorSessionId: activeStillExists
              ? s.activeDirectorSessionId
              : (remaining[0]?.id ?? null),
          };
        }),

      hydrateDirectorSessions: (sessions, activeId) =>
        set((s) => {
          if (!Array.isArray(sessions) || sessions.length === 0) return s;
          const map = new Map<string, PersistedDirectorSession>();
          for (const item of sessions) {
            if (item && typeof item.id === "string" && Array.isArray(item.feed)) {
              map.set(item.id, item);
            }
          }
          for (const local of s.directorSessions) {
            const prev = map.get(local.id);
            if (!prev || local.feed.length > prev.feed.length || local.updatedAt > prev.updatedAt) {
              map.set(local.id, local);
            }
          }
          const sorted = Array.from(map.values())
            .sort((a, b) => b.updatedAt - a.updatedAt);
          const merged = pruneEmptyDirectorSessions(sorted).slice(0, MAX_SESSIONS);
          const candidateActive =
            activeId && merged.some((m) => m.id === activeId)
              ? activeId
              : s.activeDirectorSessionId && merged.some((m) => m.id === s.activeDirectorSessionId)
                ? s.activeDirectorSessionId
                : null;
          const activeSession = candidateActive
            ? merged.find((m) => m.id === candidateActive)
            : undefined;
          const nextActive =
            activeSession && hasSubstantiveDirectorFeed(activeSession.feed)
              ? activeSession.id
              : (merged.find((m) => hasSubstantiveDirectorFeed(m.feed))?.id ??
                activeSession?.id ??
                merged[0]?.id ??
                null);
          return { directorSessions: merged, activeDirectorSessionId: nextActive };
        }),

      commitDirectorHandoff: (directorMemory) => set({ directorMemory }),

      clearDirectorMemory: () => set({ directorMemory: null }),

      queueChatLaunch: (launch) => {
        const queued: PendingChatLaunch = {
          id: `chat-launch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          ...launch,
        };
        set({ pendingChatLaunch: queued });
        return queued;
      },

      consumeChatLaunch: (id) => {
        const current = get().pendingChatLaunch;
        if (!current) return null;
        if (id && current.id !== id) return null;
        set({ pendingChatLaunch: null });
        return current;
      },

      queueDirectorLaunch: (launch) => {
        const queued: PendingDirectorLaunch = {
          id: `dir-launch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          ...launch,
        };
        set({ pendingDirectorLaunch: queued });
        return queued;
      },

      consumeDirectorLaunch: (id) => {
        const current = get().pendingDirectorLaunch;
        if (!current) return null;
        if (id && current.id !== id) return null;
        set({ pendingDirectorLaunch: null });
        return current;
      },
    }),
    {
      name: "urlaach-studio.agent-handoff.v1",
      storage: browserStorage(),
      partialize: (state) => ({
        chatSessions: state.chatSessions.filter((sess) => sess.messages.length > 0),
        activeChatId: state.activeChatId,
        directorSessions: state.directorSessions,
        activeDirectorSessionId: state.activeDirectorSessionId,
        directorMemory: state.directorMemory,
      }),
    },
  ),
);
