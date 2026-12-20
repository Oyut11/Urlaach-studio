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
const MAX_TRANSCRIPT_CHARS = 12_000;

export function formatMemoryForDirector(memory: DirectorMemoryContext | null): string {
  if (!memory) return "";
  const lines: string[] = [];
  if (memory.briefSummary.trim()) {
    lines.push(`Agreed Creative Brief (from Chat Assistant):\n${memory.briefSummary.trim()}`);
  }
  if (memory.transcript.length > 0) {
    const joined = memory.transcript
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.trim()}`)
      .join("\n\n");
    lines.push(`Full Chat Conversation Memory:\n${joined.slice(-MAX_TRANSCRIPT_CHARS)}`);
  }
  return lines.join("\n\n").trim();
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
