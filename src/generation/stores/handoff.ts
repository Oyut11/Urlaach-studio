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
