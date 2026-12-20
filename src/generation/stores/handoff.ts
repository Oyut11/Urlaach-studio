"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { AgentUsage } from "@/generation/agent-cache";
import type { ModelProposal } from "@/generation/catalog/agent-models";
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

export type DirectorMemoryContext = {
  fromSessionId: string;
  sessionTitle: string;
  briefSummary: string;
  suggestedDurationSec: number;
  suggestedFormat?: ContentFormat;
  transcript: Array<{ role: "user" | "assistant"; content: string }>;
  handedOffAt: number;
};

const MAX_SESSIONS = 20;
const MAX_TRANSCRIPT_CHARS = 32_000;

/**
 * Formats chat conversation memory for Director Mode while guaranteeing we never
 * silently drop the opening vision/requirements: keeps the agreed `briefSummary`,
 * preserves the earliest opening turns plus the newest turns within a generous
 * 32k-char budget (fitting easily in our 1M-context agent models), and inserts an
 * explicit compaction marker if a marathon chat exceeds the budget.
 */
export function formatMemoryForDirector(memory: DirectorMemoryContext | null): string {
  if (!memory) return "";
  const sections: string[] = [];
  if (memory.briefSummary.trim()) {
    sections.push(`Agreed Creative Brief (from Chat Assistant):\n${memory.briefSummary.trim()}`);
  }
  if (memory.transcript.length > 0) {
    const formatted = memory.transcript.map(
      (m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.trim()}`,
    );
    const fullJoined = formatted.join("\n\n");
    if (fullJoined.length <= MAX_TRANSCRIPT_CHARS) {
      sections.push(`Conversation Memory (${memory.transcript.length} turns):\n${fullJoined}`);
    } else {
      const head = formatted.slice(0, 2);
      const headChars = head.reduce((acc, s) => acc + s.length + 2, 0);
      const tailBudget = Math.max(4_000, MAX_TRANSCRIPT_CHARS - headChars - 200);
      const tail: string[] = [];
      let tailChars = 0;
      for (let i = formatted.length - 1; i >= 2; i--) {
        const line = formatted[i]!;
        if (tail.length > 0 && tailChars + line.length + 2 > tailBudget) break;
        tail.unshift(line);
        tailChars += line.length + 2;
      }
      const omitted = Math.max(0, formatted.length - head.length - tail.length);
      sections.push(
        [
          `Conversation Memory (${memory.transcript.length} turns; ${omitted} middle turns compacted to keep opening goal + latest context):`,
          ...head,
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
  directorMemory: DirectorMemoryContext | null;
  setActiveChatId: (id: string) => void;
  createChatSession: (title: string) => PersistedChatSession;
  updateChatSession: (
    id: string,
    updater: (prev: PersistedChatSession) => PersistedChatSession,
  ) => void;
  commitDirectorHandoff: (memory: DirectorMemoryContext) => void;
  clearDirectorMemory: () => void;
};

const INITIAL_SESSION: PersistedChatSession = {
  id: "chat-1",
  title: "Шинэ ярилцлага",
  messages: [],
  updatedAt: 1,
};

export const useAgentHandoff = create<AgentHandoffState>()(
  persist(
    (set) => ({
      chatSessions: [INITIAL_SESSION],
      activeChatId: INITIAL_SESSION.id,
      directorMemory: null,

      setActiveChatId: (activeChatId) => set({ activeChatId }),

      createChatSession: (title) => {
        const created: PersistedChatSession = {
          id: `chat-${Date.now().toString(36)}`,
          title: title.trim() || "Шинэ ярилцлага",
          messages: [],
          updatedAt: Date.now(),
        };
        set((s) => ({
          chatSessions: [created, ...s.chatSessions].slice(0, MAX_SESSIONS),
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

      commitDirectorHandoff: (directorMemory) => set({ directorMemory }),

      clearDirectorMemory: () => set({ directorMemory: null }),
    }),
    {
      name: "urlaach-studio.agent-handoff.v1",
      storage: browserStorage(),
    },
  ),
);
