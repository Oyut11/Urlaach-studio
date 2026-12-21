"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";

import type { AgentUsage } from "@/generation/agent-cache";
import type { ModelProposal } from "@/generation/catalog/agent-models";
import {
  useAgentHandoff,
  type DirectorHandoffProposal,
  type PersistedChatMsg,
} from "@/generation/stores/handoff";
import { useActiveProject, useProjects } from "@/generation/stores/projects";
import { useImagePrompt } from "@/generation/stores/prompt";
import { useWorkspace, type AssetFilter } from "@/generation/stores/workspace";
import { formatProviderError } from "@/generation/error-messages";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

import { AgentModelPicker } from "./agent-model-picker";
import { AttachmentMenuButton } from "./attachment-menu-button";
import { ModelPermissionCard } from "./model-permission-card";

const IDEA_SETS = [
  [
    {
      labelMn: "Барааны сурталчилгаа",
      labelEn: "Create product ads",
      promptMn: "Манай шинэ бүтээгдэхүүнд зориулсан 15 секундийн сошиал сурталчилгааны зохиол бичиж өгөөч.",
      promptEn: "Write a 15-second product ad concept and dialogue script.",
    },
    {
      labelMn: "Киноны постер зураг",
      labelEn: "Design a film poster",
      promptMn: "Богино киноны сэтгэл татам постерын гэрэлтүүлэг, зохиомж, зураг үүсгэх санаа өгөөч.",
      promptEn: "Design a cinematic film poster with lighting and composition ideas.",
    },
    {
      labelMn: "Киноны хөгжмийн санаа",
      labelEn: "Music for my film",
      promptMn: "Дулаан уур амьсгалтай богино кинонд тохирох хөгжмийн хэв маяг, хэмнэл санал болгооч.",
      promptEn: "Suggest music mood, instrumentation, and pacing cues for my short film.",
    },
  ],
  [
    {
      labelMn: "Монгол хадмал зөөллөх",
      labelEn: "Polish Mongolian script",
      promptMn: "Энэ бичвэрийг амьд, байгалийн монгол ярианы өнгө аястай болгож сайжруулж өгөөч.",
      promptEn: "Rewrite this narration to sound natural and conversational.",
    },
    {
      labelMn: "Анимэ гол дүрийн санаа",
      labelEn: "Design anime character",
      promptMn: "Анимэ богино киноны гол дүрийн төрх, хувцас, зан араншингийн дэлгэрэнгүй тайлбар бичээч.",
      promptEn: "Create a cohesive anime lead character sheet description.",
    },
    {
      labelMn: "Эхний 3 секундийн дэгээ",
      labelEn: "Write a 3s reel hook",
      promptMn: "Богино бичлэгт үзэгчийн анхаарал шууд татах эхний 3 секундийн 3 хувилбар санал болгооч.",
      promptEn: "Write three scroll-stopping 3-second opening hooks for a vertical reel.",
    },
  ],
] as const;

function Ic({ d, size = 15 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

/** Safe, dependency-free inline formatter for `**bold**` spans and bullet lines. */
function FormattedMessage({ text }: { text: string }) {
  const renderBold = (line: string, keyPrefix: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) =>
      part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
        <strong key={`${keyPrefix}-${idx}`} className="oa-msg-strong">
          {part.slice(2, -2)}
        </strong>
      ) : (
        <Fragment key={`${keyPrefix}-${idx}`}>{part}</Fragment>
      ),
    );
  };

  const lines = text.split("\n");
  return (
    <div className="oa-msg-rich">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="oa-msg-gap" />;
        const bullet = trimmed.match(/^[-•*]\s+(.+)$/);
        if (bullet && bullet[1]) {
          return (
            <div key={i} className="oa-msg-li">
              <span className="oa-msg-dot" aria-hidden="true">•</span>
              <span>{renderBold(bullet[1], `li-${i}`)}</span>
            </div>
          );
        }
        return <p key={i} className="oa-msg-p">{renderBold(line, `p-${i}`)}</p>;
      })}
    </div>
  );
}

function MetallicChatEmblem() {
  return (
    <svg className="oa-emblem" viewBox="0 0 64 64" width="58" height="58" aria-hidden="true">
      <defs>
        <linearGradient id="oa-bubble-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="48%" stopColor="#c8ccd4" />
          <stop offset="100%" stopColor="#6f7582" />
        </linearGradient>
        <linearGradient id="oa-bubble-accent" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e39a5c" />
          <stop offset="100%" stopColor="#a85d28" />
        </linearGradient>
      </defs>
      <path
        d="M14 14l4 8 8 4-8 4-4 8-4-8-8-4 8-4z"
        fill="url(#oa-bubble-accent)"
        opacity="0.95"
      />
      <path
        d="M35 12c12.2 0 21 8.3 21 18.8 0 10.6-8.8 18.9-21 18.9-2.8 0-5.4-.4-7.8-1.2L17 53l2.2-8.7C16 40.8 14 36.1 14 30.8 14 20.3 22.8 12 35 12z"
        fill="url(#oa-bubble-grad)"
      />
      <rect x="27" y="24" width="5" height="12" rx="2.5" fill="#181a20" transform="rotate(-12 29.5 30)" />
      <rect x="37" y="24" width="5" height="12" rx="2.5" fill="#181a20" transform="rotate(-12 39.5 30)" />
    </svg>
  );
}

function EmptyGalleryEmblem() {
  return (
    <svg className="oa-empty-emblem" viewBox="0 0 72 64" width="66" height="58" aria-hidden="true">
      <defs>
        <linearGradient id="oa-stack-front" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f5f6f8" />
          <stop offset="55%" stopColor="#aeb4bf" />
          <stop offset="100%" stopColor="#5d6470" />
        </linearGradient>
      </defs>
      <path d="M16 6l2.5 5 5 2.5-5 2.5L16 21l-2.5-5-5-2.5 5-2.5z" fill="#e39a5c" />
      <rect
        x="18"
        y="12"
        width="38"
        height="30"
        rx="6"
        transform="rotate(-9 37 27)"
        fill="#262a33"
        stroke="rgba(255,255,255,0.22)"
      />
      <rect
        x="20"
        y="20"
        width="40"
        height="32"
        rx="6"
        transform="rotate(5 40 36)"
        fill="url(#oa-stack-front)"
      />
      <path d="M25 46l9-10 7 7 5-5 8 10z" fill="#1b1e25" opacity="0.72" />
      <circle cx="33" cy="29" r="3" fill="#1b1e25" opacity="0.58" />
    </svg>
  );
}

export function ChatModeView({
  hasAssets,
  rightGallery,
  onScanStatus,
}: {
  hasAssets: boolean;
  rightGallery: React.ReactNode;
  onScanStatus: (phase: UploadScanPhase) => void;
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const project = useActiveProject();
  const updateActiveProject = useProjects((s) => s.updateActiveProject);

  const filter = useWorkspace((s) => s.filter);
  const setFilter = useWorkspace((s) => s.setFilter);
  const viewMode = useWorkspace((s) => s.viewMode);
  const setViewMode = useWorkspace((s) => s.setViewMode);
  const runMode = useWorkspace((s) => s.runMode);
  const setRunMode = useWorkspace((s) => s.setRunMode);
  const setHomeTab = useWorkspace((s) => s.setHomeTab);
  const setSection = useWorkspace((s) => s.setSection);
  const agentModelId = useWorkspace((s) => s.agentModelId);

  const sessions = useAgentHandoff((s) => s.chatSessions);
  const activeId = useAgentHandoff((s) => s.activeChatId);
  const setActiveId = useAgentHandoff((s) => s.setActiveChatId);
  const createChatSession = useAgentHandoff((s) => s.createChatSession);
  const updateChatSession = useAgentHandoff((s) => s.updateChatSession);
  const commitDirectorHandoff = useAgentHandoff((s) => s.commitDirectorHandoff);

  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [runMenuOpen, setRunMenuOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [ideaIdx, setIdeaIdx] = useState(0);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const chatAbortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => {
      chatAbortRef.current?.abort();
    };
  }, []);

  function stopSending() {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
  }
  const [listening, setListening] = useState(false);
  const [attachedName, setAttachedName] = useState<string | null>(null);
  const [attachedText, setAttachedText] = useState<string>("");

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeId) ?? sessions[0]!,
    [activeId, sessions],
  );
  const visibleIdeas = IDEA_SETS[ideaIdx % IDEA_SETS.length]!;

  function createNewChat() {
    createChatSession(mn ? "Шинэ ярилцлага" : "New chat");
    setSessionMenuOpen(false);
  }

  function handleHandoffToDirector(proposal?: DirectorHandoffProposal | null) {
    const transcript = activeSession.messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));
    const fallbackBrief = transcript
      .filter((m) => m.role === "user")
      .map((m) => m.content)
      .slice(-4)
      .join(" / ")
      .slice(0, 600);
    const briefSummary = proposal?.briefSummary?.trim() || fallbackBrief || activeSession.title;
    const suggestedDurationSec = proposal?.suggestedDurationSec ?? project.targetDuration ?? 60;
    const suggestedFormat = proposal?.suggestedFormat ?? project.format;

    commitDirectorHandoff({
      fromSessionId: activeSession.id,
      sessionTitle: activeSession.title,
      briefSummary,
      suggestedDurationSec,
      suggestedFormat,
      transcript,
      handedOffAt: Date.now(),
    });
    updateActiveProject({
      concept: briefSummary,
      targetDuration: suggestedDurationSec,
      format: suggestedFormat,
    });
    setSection("director");
  }

  async function sendMessage(override?: string) {
    const text = (override ?? input).trim();
    if (!text || sending) return;
    const composed = attachedText
      ? `${text}\n\n[Attached: ${attachedName || "file"}]\n${attachedText.slice(0, 6000)}`
      : text;
    const userMsg: PersistedChatMsg = { role: "user", content: composed };
    const nextMessages: PersistedChatMsg[] = [...activeSession.messages, userMsg];
    const nextTitle =
      activeSession.messages.length === 0 ? text.slice(0, 32) : activeSession.title;

    updateChatSession(activeSession.id, (s) => ({
      ...s,
      title: nextTitle,
      messages: nextMessages,
    }));
    setInput("");
    setAttachedName(null);
    setAttachedText("");
    setSending(true);
    const ctrl = new AbortController();
    chatAbortRef.current = ctrl;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
          agentModelId,
          locale,
          projectContext: `${project.name} (${project.format}, ${project.aspectRatio})`,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        model?: string;
        fallbackUsed?: boolean;
        usage?: AgentUsage;
        modelProposal?: ModelProposal | null;
        directorHandoff?: DirectorHandoffProposal | null;
        error?: string;
      };
      const reply =
        res.ok && data.reply
          ? data.reply
          : formatProviderError(
              typeof data.error === "string" && data.error.trim()
                ? data.error
                : mn
                  ? "Хариу өгч чадсангүй."
                  : "Failed to respond",
              locale,
            );
      const assistantMsg: PersistedChatMsg = {
        role: "assistant",
        content: reply,
        modelProposal: res.ok ? (data.modelProposal ?? null) : null,
        directorHandoff: res.ok ? (data.directorHandoff ?? null) : null,
        usage: res.ok ? data.usage : undefined,
        modelLabel: data.model ? data.model.split("/").pop() : undefined,
        fallbackUsed: Boolean(data.fallbackUsed),
      };
      updateChatSession(activeSession.id, (s) => ({
        ...s,
        messages: [...nextMessages, assistantMsg],
      }));
    } catch (caught) {
      const aborted =
        (caught instanceof DOMException && caught.name === "AbortError") ||
        (caught instanceof Error && caught.name === "AbortError");
      updateChatSession(activeSession.id, (s) => ({
        ...s,
        messages: [
          ...nextMessages,
          {
            role: "assistant",
            content: aborted
              ? mn
                ? "Хариу үүсгэх ажил зогслоо."
                : "Response generation cancelled."
              : formatProviderError(
                  caught instanceof Error ? caught.message : "Failed to fetch",
                  locale,
                ),
          },
        ],
      }));
    } finally {
      if (chatAbortRef.current === ctrl) chatAbortRef.current = null;
      setSending(false);
    }
  }

  async function handleAttach(file: File) {
    try {
      const uploaded = await uploadMedia(file, { onScanStatus });
      setAttachedName(file.name);
      if (uploaded.extractedText) {
        setAttachedText(uploaded.extractedText);
      }
    } catch {
      // Blocked or error surfaced via global banner
    }
  }

  function startDictation() {
    type SpeechRecCtor = new () => {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      start: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = mn ? "mn-MN" : "en-US";
      rec.interimResults = false;
      setListening(true);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
        }
      };
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  }

  const filterLabelMap: Record<AssetFilter, string> = {
    all: mn ? "Ангилаагүй" : "Unsorted",
    image: t.topbar.filterImages,
    video: t.topbar.filterVideos,
    favorites: t.topbar.filterFavorites,
  };

  return (
    <div className="oa-chat-shell">
      {/* LEFT PANEL: Creative Assistant Workspace (separate from Director Mode) */}
      <section className="oa-chat-left" aria-label={t.hub.navChatMode}>
        <header className="oa-chat-head">
          <div className="kl-pop-wrap">
            <button
              type="button"
              className="oa-chat-title-btn"
              onClick={() => setSessionMenuOpen((v) => !v)}
            >
              <span>{activeSession.title}</span>
              <Ic d="m6 9 6 6 6-6" size={14} />
            </button>
            {sessionMenuOpen && (
              <div className="kl-menu-pop oa-session-pop">
                {sessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="kl-menu-item"
                    data-selected={s.id === activeSession.id}
                    onClick={() => {
                      setActiveId(s.id);
                      setSessionMenuOpen(false);
                    }}
                  >
                    <span>{s.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="oa-chat-head-right">
            {activeSession.messages.length > 0 && (
              <button
                type="button"
                className="oa-inline-pill oa-handoff-top-btn"
                title={mn ? "Бүтэн санах ойтойгоор Найруулагч горим руу шилжих" : "Switch to Director Mode with full memory"}
                onClick={() => handleHandoffToDirector(null)}
              >
                <span>{mn ? "Найруулагч руу шилжих ↗" : "To Director ↗"}</span>
              </button>
            )}
            <button
              type="button"
              className="oa-icon-btn"
              title={mn ? "Шинэ ярилцлага" : "New chat"}
              aria-label={mn ? "Шинэ ярилцлага" : "New chat"}
              onClick={createNewChat}
            >
              <Ic d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM12 7v6M9 10h6" size={16} />
            </button>
          </div>
        </header>

        <div className="oa-chat-body">
          {activeSession.messages.length === 0 ? (
            <div className="oa-chat-hero">
              <MetallicChatEmblem />
              <h2 className="oa-chat-hero-title">
                {mn ? (
                  <>
                    Хэлээд л <span className="oa-hero-muted">бүтээ</span>
                  </>
                ) : (
                  <>
                    Say it, and it&apos;s <span className="oa-hero-muted">made</span>
                  </>
                )}
              </h2>

              <div className="oa-chat-ideas">
                {visibleIdeas.map((idea) => (
                  <button
                    key={idea.labelEn}
                    type="button"
                    className="oa-idea-pill"
                    onClick={() => void sendMessage(mn ? idea.promptMn : idea.promptEn)}
                  >
                    <Ic d="M12 3l1.8 5.6L19.4 10l-5.6 1.8L12 17.4l-1.8-5.6L4.6 10l5.6-1.4z" size={13} />
                    <span>{mn ? idea.labelMn : idea.labelEn}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="oa-more-ideas-btn"
                onClick={() => setIdeaIdx((i) => i + 1)}
              >
                <Ic d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" size={13} />
                <span>{mn ? "Өөр санаа харах" : "More ideas"}</span>
              </button>
            </div>
          ) : (
            <div className="oa-chat-stream">
              {activeSession.messages.map((msg, i) => {
                const isGreetingOrShort = msg.content.trim().length < 90;
                return (
                  <div key={i} className="oa-msg" data-role={msg.role}>
                    <div className="oa-msg-bubble">
                      {msg.role === "assistant" ? (
                        <FormattedMessage text={msg.content} />
                      ) : (
                        msg.content
                      )}
                    </div>

                    {msg.role === "assistant" && msg.directorHandoff && (
                      <div className="oa-handoff-card" role="region" aria-label={mn ? "Найруулагч горим руу шилжих" : "Switch to Director Mode"}>
                        <div className="oa-handoff-head">
                          <span className="oa-perm-badge">
                            {mn ? "Найруулагч горим руу шилжих үү?" : "Switch to Director Mode?"}
                          </span>
                          <span className="cm-mono oa-perm-dur">
                            {msg.directorHandoff.suggestedDurationSec >= 60
                              ? `${Math.round(msg.directorHandoff.suggestedDurationSec / 60)} ${mn ? "мин" : "min"}`
                              : `${msg.directorHandoff.suggestedDurationSec}${mn ? "с" : "s"}`}
                          </span>
                        </div>
                        <p className="oa-perm-reason">
                          {mn ? msg.directorHandoff.reasonMn : msg.directorHandoff.reasonEn}
                        </p>
                        {msg.directorHandoff.briefSummary && (
                          <div className="oa-handoff-brief">
                            <span className="oa-handoff-brief-lbl">
                              {mn ? "Шилжүүлэх санах ой:" : "Memory carried over:"}
                            </span>
                            <span>{msg.directorHandoff.briefSummary}</span>
                          </div>
                        )}
                        <div className="oa-perm-foot">
                          <button
                            type="button"
                            className="kl-generate-cta oa-perm-cta"
                            onClick={() => handleHandoffToDirector(msg.directorHandoff)}
                          >
                            <span>
                              {mn
                                ? "Тийм, бүрэн санах ойтой шилжих ↗"
                                : "Yes, switch with full memory ↗"}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {msg.role === "assistant" && msg.modelProposal && (
                      <ModelPermissionCard proposal={msg.modelProposal} />
                    )}

                    {msg.role === "assistant" && (
                      <div className="oa-msg-foot">
                        {!msg.modelProposal && !msg.directorHandoff && !isGreetingOrShort && (
                          <button
                            type="button"
                            className="oa-use-prompt-btn"
                            onClick={() => {
                              useImagePrompt.getState().setText(msg.content);
                              setSection("image");
                            }}
                          >
                            {t.chat.useAsPrompt}
                          </button>
                        )}
                        {msg.usage && (
                          <span className="cm-mono oa-usage-note">
                            {msg.usage.cacheHit
                              ? mn
                                ? "Бэлэн кэш · 0 токен"
                                : "Cached · 0 tokens"
                              : mn
                                ? `Кэш: ${msg.usage.cachedTokens} · Шинэ: ${Math.max(0, msg.usage.promptTokens - msg.usage.cachedTokens) + msg.usage.completionTokens}${typeof msg.usage.estCostUsd === "number" && msg.usage.estCostUsd > 0 ? ` · $${msg.usage.estCostUsd.toFixed(4)}` : ""}`
                                : `Cache: ${msg.usage.cachedTokens} · New: ${Math.max(0, msg.usage.promptTokens - msg.usage.cachedTokens) + msg.usage.completionTokens}`}
                            {msg.fallbackUsed && (mn ? " · шууд горим" : " · live")}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {sending && (
                <div className="oa-msg" data-role="assistant">
                  <div className="oa-msg-bubble oa-msg-thinking">
                    {mn ? "Бодож байна…" : "Thinking…"}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Composer Box */}
        <div className="oa-chat-dock">
          <div className="oa-chat-composer">
            {attachedName && (
              <div className="kl-script-chip" style={{ marginBottom: 6 }}>
                <span className="kl-script-name">{attachedName}</span>
                <button
                  type="button"
                  className="kl-icon-ghost"
                  onClick={() => {
                    setAttachedName(null);
                    setAttachedText("");
                  }}
                >
                  ×
                </button>
              </div>
            )}
            <textarea
              rows={2}
              className="oa-chat-textarea"
              placeholder={mn ? "Юу бүтээхийг хүсэж байна вэ?" : "What do you want to create?"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
            />
            <div className="oa-chat-bar">
              <div className="oa-chat-bar-left">
                <AttachmentMenuButton
                  direction="up"
                  align="left"
                  onSelectFile={(f) => void handleAttach(f)}
                />
              </div>

              <div className="oa-chat-bar-right">
                <div className="kl-pop-wrap">
                  <button
                    type="button"
                    className="oa-inline-pill"
                    onClick={() => setRunMenuOpen((v) => !v)}
                  >
                    <span>{runMode === "ask" ? t.hub.runAsk : t.hub.runDirect}</span>
                    <Ic d="m6 9 6 6 6-6" size={12} />
                  </button>
                  {runMenuOpen && (
                    <div className="kl-menu-pop oa-pop-up kl-menu-wide">
                      <button
                        type="button"
                        className="kl-menu-item kl-menu-stack"
                        data-selected={runMode === "ask"}
                        onClick={() => {
                          setRunMode("ask");
                          setRunMenuOpen(false);
                        }}
                      >
                        <span className="kl-menu-title">{t.hub.runAsk}</span>
                        <span className="kl-menu-desc">{t.hub.runAskDesc}</span>
                      </button>
                      <button
                        type="button"
                        className="kl-menu-item kl-menu-stack"
                        data-selected={runMode === "direct"}
                        onClick={() => {
                          setRunMode("direct");
                          setRunMenuOpen(false);
                        }}
                      >
                        <span className="kl-menu-title">{t.hub.runDirect}</span>
                        <span className="kl-menu-desc">{t.hub.runDirectDesc}</span>
                      </button>
                    </div>
                  )}
                </div>

                <AgentModelPicker direction="up" />

                <button
                  type="button"
                  className="oa-circle-btn"
                  data-listening={listening}
                  aria-label={t.hub.voiceInput}
                  onClick={startDictation}
                >
                  <Ic d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" size={15} />
                </button>

                {sending ? (
                  <button
                    type="button"
                    className="oa-send-circle"
                    aria-label={mn ? "Зогсоох" : "Stop"}
                    title={mn ? "Зогсоох" : "Stop"}
                    onClick={stopSending}
                  >
                    <Ic d="M7 7h10v10H7z" size={14} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="oa-send-circle"
                    disabled={!input.trim()}
                    aria-label={t.chat.send}
                    onClick={() => void sendMessage()}
                  >
                    <Ic d="M12 19V5M5 12l7-7 7 7" size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Docked Segmented Switch: Chat (Crisp White) | Tools */}
          <div className="oa-bottom-switch" role="tablist" aria-label="Workspace mode">
            <button
              type="button"
              role="tab"
              aria-selected="true"
              className="oa-switch-tab"
              data-active="true"
            >
              <Ic d="M12 3l1.8 5.6L19.4 10l-5.6 1.8L12 17.4l-1.8-5.6L4.6 10l5.6-1.4z" size={14} />
              <span>{t.nav.chat}</span>
              <span className="oa-new-badge">{mn ? "Шинэ" : "NEW"}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="false"
              className="oa-switch-tab"
              onClick={() => {
                setHomeTab("tools");
                setSection("home");
              }}
            >
              <Ic d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" size={14} />
              <span>{t.hub.tabTools}</span>
            </button>
          </div>
        </div>
      </section>

      {/* RIGHT PANEL: Creations / Unsorted Gallery */}
      <section className="oa-chat-right" aria-label={t.hub.gallerySideTitle}>
        <header className="oa-gal-toolbar">
          <div className="oa-gal-left">
            <div className="kl-pop-wrap">
              <button
                type="button"
                className="oa-unsorted-pill"
                onClick={() => setFilterMenuOpen((v) => !v)}
              >
                <Ic d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" size={13} />
                <span>{filterLabelMap[filter]}</span>
                <Ic d="m6 9 6 6 6-6" size={12} />
              </button>
              {filterMenuOpen && (
                <div className="kl-menu-pop">
                  {(["all", "image", "video", "favorites"] as AssetFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className="kl-menu-item"
                      data-selected={filter === f}
                      onClick={() => {
                        setFilter(f);
                        setFilterMenuOpen(false);
                      }}
                    >
                      <span>{filterLabelMap[f]}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="oa-gal-icons">
            <button
              type="button"
              className="oa-icon-btn"
              data-active={filter === "favorites"}
              aria-label={t.topbar.filterFavorites}
              onClick={() => setFilter(filter === "favorites" ? "all" : "favorites")}
            >
              <Ic d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" size={15} />
            </button>
            <button
              type="button"
              className="oa-icon-btn"
              data-active={viewMode === "grid"}
              aria-label={t.topbar.viewGrid}
              onClick={() => setViewMode(viewMode === "grid" ? "masonry" : "grid")}
            >
              <Ic d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" size={15} />
            </button>
            <button
              type="button"
              className="oa-icon-btn"
              aria-label={t.hub.railAssets}
              onClick={() => setSection("assets")}
            >
              <Ic d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" size={15} />
            </button>
          </div>
        </header>

        <div className="oa-gal-body">
          {hasAssets ? (
            rightGallery
          ) : (
            <div className="oa-gal-empty">
              <EmptyGalleryEmblem />
              <h3 className="oa-gal-empty-title">
                {mn ? "Одоохондоо хоосон" : "Empty, for now"}
              </h3>
              <p className="oa-gal-empty-sub">
                {mn
                  ? "Эхний бүтээлээ хийхэд энд шууд харагдана."
                  : "Your first creation changes that."}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
