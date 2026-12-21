"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { CrewStage } from "@/generation/crew-orchestrator";
import type { PersistedDirectorSession } from "@/generation/stores/handoff";
import type { StoryboardShot } from "@/generation/stores/storyboard";

import { AgentModelPicker } from "../agent-model-picker";
import { AttachmentMenuButton } from "../attachment-menu-button";
import { AudioIcon, CheckIcon, CloseIcon, ImageIcon, VideoIcon } from "../icons";
import type { AgentProcessStep } from "./agent-process";
import { AgentProcessTray } from "./agent-process-tray";
import type {
  DirectorFeedItem,
  DirectorPlanProposal,
  DirectorWorkflowStage,
} from "./director-helpers";

const STAGE_STEPS: ReadonlyArray<{
  id: DirectorWorkflowStage;
  num: number;
  mn: string;
  en: string;
}> = [
  { id: "conversation", num: 1, mn: "Ярилцлага", en: "Talk" },
  { id: "plan", num: 2, mn: "Төлөвлөгөө", en: "Plan" },
  { id: "execution", num: 3, mn: "Гүйцэтгэл", en: "Execute" },
  { id: "deliver", num: 4, mn: "Хүлээлгэх", en: "Deliver" },
];

export function DirectorAgentPane(props: {
  mn: boolean;
  isBusy: boolean;
  workflowStage: DirectorWorkflowStage;
  hasScenes: boolean;
  onRequestPlanNow: () => void;
  onApprovePlan: (plan: DirectorPlanProposal, feedMsgId?: string) => void;
  crewStage: CrewStage;
  processSteps: readonly AgentProcessStep[];
  onDismissProcess: () => void;
  onStopCrew: () => void;
  visibleShots: readonly StoryboardShot[];
  stats: {
    voiceTotal: number;
    voiced: number;
    pendingVoice: number;
    keyframes: number;
    pendingKeyframes: number;
    unapproved: number;
    approvedReady: number;
    videos: number;
  };
  onRunVoice: () => void;
  onRunKeyframes: () => void;
  onApproveAllKeyframes: () => void;
  onRunVideos: () => void;
  feed: readonly DirectorFeedItem[];
  selectedShot: StoryboardShot | null;
  onClearSelectedShot: () => void;
  agentInput: string;
  onAgentInputChange: (v: string) => void;
  onSendAgentInput: () => void;
  onAttachFile?: (file: File) => void;
  attachedFileName?: string | null;
  onClearAttachedFile?: () => void;
  onBackToPrompt?: () => void;
  directorSessions?: readonly PersistedDirectorSession[];
  activeDirectorSessionId?: string | null;
  projectNameById?: Record<string, string>;
  onResumeDirectorSession?: (sess: PersistedDirectorSession) => void;
  onNewDirectorSession?: () => void;
  onRenameDirectorSession?: (id: string, title: string) => void;
  onDeleteDirectorSession?: (id: string) => void;
}) {
  const {
    mn,
    isBusy,
    workflowStage,
    hasScenes,
    onRequestPlanNow,
    onApprovePlan,
    crewStage,
    processSteps,
    onDismissProcess,
    onStopCrew,
    visibleShots,
    stats,
    onRunVoice,
    onRunKeyframes,
    onApproveAllKeyframes,
    onRunVideos,
    feed,
    selectedShot,
    onClearSelectedShot,
    agentInput,
    onAgentInputChange,
    onSendAgentInput,
    onAttachFile,
    attachedFileName,
    onClearAttachedFile,
    onBackToPrompt,
    directorSessions = [],
    activeDirectorSessionId = null,
    projectNameById = {},
    onResumeDirectorSession,
    onNewDirectorSession,
    onRenameDirectorSession,
    onDeleteDirectorSession,
  } = props;

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");

  const sortedSessions = useMemo(
    () => [...directorSessions].sort((a, b) => b.updatedAt - a.updatedAt),
    [directorSessions],
  );
  const savedCount = useMemo(
    () => sortedSessions.filter((s) => s.feed.some((m) => m.role === "user")).length,
    [sortedSessions],
  );
  const filteredSessions = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return sortedSessions;
    return sortedSessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (projectNameById[s.projectId] ?? "").toLowerCase().includes(q) ||
        s.feed.some((m) => m.text.toLowerCase().includes(q)),
    );
  }, [historySearch, projectNameById, sortedSessions]);

  function formatRelTime(ts: number): string {
    if (!ts || ts <= 1) return mn ? "Шинэ" : "New";
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return mn ? "Саяхан" : "Just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return mn ? `${diffMin} мин` : `${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return mn ? `${diffHr} цаг` : `${diffHr}h`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay === 1) return mn ? "Өчигдөр" : "Yesterday";
    return new Date(ts).toLocaleDateString(mn ? "mn-MN" : "en-US", {
      month: "short",
      day: "numeric",
    });
  }

  const feedEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [feed.length]);

  return (
    <aside className="ds-left-pane" aria-label={mn ? "Найруулагч агент" : "Director Agent"}>
      <div className="ds-pane-head">
        <div className="ds-pane-title-row">
          <span className="ds-agent-dot" />
          <strong>{mn ? "Найруулагч агент" : "Director Agent"}</strong>
        </div>
        <div className="ds-pane-head-right">
          {onResumeDirectorSession && (
            <button
              type="button"
              className="ds-history-btn"
              data-active={historyOpen}
              onClick={() => setHistoryOpen((v) => !v)}
              title={mn ? "Найруулагчийн ярилцлагын түүх" : "Director chat history"}
            >
              <span>{mn ? "Түүх" : "History"}</span>
              {savedCount > 0 && <span className="ds-history-count">{savedCount}</span>}
            </button>
          )}
          <AgentModelPicker direction="down" />
          {onBackToPrompt && (
            <button
              type="button"
              className="ds-ghost-btn"
              onClick={onBackToPrompt}
              title={mn ? "Шинэ санаа эхлүүлэх" : "New brief"}
            >
              {mn ? "Шинэ" : "New"}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Resumable Director Chat History Drawer */}
      {historyOpen && onResumeDirectorSession && (
        <div
          className="ds-history-drawer"
          role="region"
          aria-label={mn ? "Найруулагчийн ярилцлагын түүх" : "Director chat history"}
        >
          <div className="oa-history-top">
            <input
              type="search"
              className="oa-history-search"
              placeholder={mn ? "Найруулгын түүх хайх…" : "Search director chats…"}
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
            />
            {onNewDirectorSession && (
              <button
                type="button"
                className="oa-history-new-btn"
                onClick={() => {
                  onNewDirectorSession();
                  setHistoryOpen(false);
                }}
              >
                + {mn ? "Шинэ" : "New"}
              </button>
            )}
          </div>

          <div className="oa-history-list">
            {filteredSessions.length === 0 ? (
              <p className="oa-history-empty">
                {mn ? "Хадгалсан ярилцлага алга." : "No saved director conversations."}
              </p>
            ) : (
              filteredSessions.map((sess) => {
                const userTurns = sess.feed.filter((m) => m.role === "user");
                const lastMsg = [...sess.feed].reverse().find((m) => m.id !== "welcome") ?? sess.feed[sess.feed.length - 1];
                const isActive = sess.id === activeDirectorSessionId;
                const isEditing = editingId === sess.id;
                const projLabel = projectNameById[sess.projectId];
                return (
                  <div key={sess.id} className="oa-history-item" data-active={isActive}>
                    {isEditing ? (
                      <form
                        className="oa-history-edit-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          onRenameDirectorSession?.(sess.id, editTitle);
                          setEditingId(null);
                        }}
                      >
                        <input
                          className="oa-history-edit-input"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          autoFocus
                        />
                        <button type="submit" className="oa-history-mini-btn">
                          ✓
                        </button>
                        <button
                          type="button"
                          className="oa-history-mini-btn"
                          onClick={() => setEditingId(null)}
                        >
                          ×
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="oa-history-item-main"
                          onClick={() => {
                            onResumeDirectorSession(sess);
                            setHistoryOpen(false);
                          }}
                        >
                          <div className="oa-history-item-head">
                            <span className="oa-history-item-title">{sess.title}</span>
                            <span className="oa-history-item-time">
                              {formatRelTime(sess.updatedAt)}
                            </span>
                          </div>
                          {lastMsg && (
                            <p className="oa-history-item-preview">
                              {lastMsg.text.replace(/\s+/g, " ").slice(0, 88)}
                            </p>
                          )}
                          <span className="oa-history-item-count">
                            {projLabel ? `${projLabel} · ` : ""}
                            {userTurns.length} {mn ? "асуулт" : "turns"}
                            {!isActive ? (mn ? " · Үргэлжлүүлэх →" : " · Continue →") : ""}
                          </span>
                        </button>
                        <div className="oa-history-item-actions">
                          {onRenameDirectorSession && (
                            <button
                              type="button"
                              className="oa-history-mini-btn"
                              title={mn ? "Нэр засах" : "Rename"}
                              aria-label={mn ? "Нэр засах" : "Rename"}
                              onClick={() => {
                                setEditingId(sess.id);
                                setEditTitle(sess.title);
                              }}
                            >
                              ✎
                            </button>
                          )}
                          {onDeleteDirectorSession && (
                            <button
                              type="button"
                              className="oa-history-mini-btn oa-history-del-btn"
                              title={mn ? "Устгах" : "Delete"}
                              aria-label={mn ? "Устгах" : "Delete"}
                              onClick={() => onDeleteDirectorSession(sess.id)}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 4-Stage Co-Working Flow Indicator: Conversation -> Plan -> Execution -> Deliver */}
      <div className="ds-stage-bar" role="status" aria-label={mn ? "Ажлын үе шат" : "Workflow stage"}>
        {STAGE_STEPS.map((st, idx) => {
          const curIdx = STAGE_STEPS.findIndex((x) => x.id === workflowStage);
          const isDone = idx < curIdx;
          const isActive = idx === curIdx;
          return (
            <span
              key={st.id}
              className="ds-stage-step"
              data-active={isActive}
              data-done={isDone}
            >
              <span className="ds-stage-num">{isDone ? "✓" : st.num}</span>
              <span>{mn ? st.mn : st.en}</span>
            </span>
          );
        })}
      </div>

      {/* Execution Crew Controls & Process Status (Options moved to Canvas Studio Options Bar) */}
      {(hasScenes || processSteps.length > 0) && (
        <div className="ds-crew-panel">
          {hasScenes && (
            <div className="ds-crew-btns">
              <button
                type="button"
                className="ds-step-btn"
                disabled={isBusy || stats.pendingVoice === 0}
                onClick={onRunVoice}
              >
                <AudioIcon size={12} />
                <span>
                  {mn ? "1. Дуу хоолой" : "1. Voice"} ({stats.voiced}/{stats.voiceTotal})
                </span>
              </button>

              <button
                type="button"
                className="ds-step-btn"
                disabled={isBusy || stats.pendingKeyframes === 0}
                onClick={onRunKeyframes}
              >
                <ImageIcon size={12} />
                <span>
                  {mn ? "2. Гол зураг" : "2. Keyframes"} ({stats.keyframes}/{visibleShots.length})
                </span>
              </button>

              {stats.unapproved > 0 && (
                <button
                  type="button"
                  className="ds-step-btn ds-step-approve"
                  disabled={isBusy}
                  onClick={onApproveAllKeyframes}
                >
                  <CheckIcon size={12} />
                  <span>
                    {mn ? `Батлах (${stats.unapproved})` : `Approve (${stats.unapproved})`}
                  </span>
                </button>
              )}

              <button
                type="button"
                className="ds-step-btn ds-step-primary"
                disabled={isBusy || stats.approvedReady === 0}
                onClick={onRunVideos}
              >
                <VideoIcon size={12} />
                <span>
                  {mn ? "3. Видео" : "3. Videos"} ({stats.videos}/{visibleShots.length})
                </span>
              </button>
            </div>
          )}

          {/* Unified Process-Aware Ordered Activity Bar */}
          <AgentProcessTray
            mn={mn}
            steps={processSteps}
            canStop={crewStage !== "idle"}
            onStop={onStopCrew}
            onDismiss={onDismissProcess}
          />
        </div>
      )}

      {/* Conversation Feed */}
      <div className="ds-feed">
        {feed.map((msg) => (
          <div key={msg.id} className="ds-msg" data-role={msg.role}>
            {msg.shotTitle && <span className="ds-msg-tag">{msg.shotTitle}</span>}
            <p className="ds-msg-text">{msg.text}</p>
            {msg.planProposal && (
              <div className="ds-plan-card">
                <div className="ds-plan-card-head">
                  <strong>{msg.planProposal.title}</strong>
                  <span className="ds-plan-meta">
                    {msg.planProposal.sceneCount} {mn ? "үзэгдэл" : "scenes"} ·{" "}
                    {msg.planProposal.targetDuration >= 60
                      ? `${Math.round(msg.planProposal.targetDuration / 60)} ${mn ? "мин" : "min"}`
                      : `${msg.planProposal.targetDuration}${mn ? "с" : "s"}`}
                  </span>
                </div>
                {msg.planProposal.summary && (
                  <p className="ds-plan-summary">{msg.planProposal.summary}</p>
                )}
                {msg.planProposal.styleNote && (
                  <p className="ds-plan-detail">
                    <strong>{mn ? "Дүрслэл:" : "Visuals:"}</strong> {msg.planProposal.styleNote}
                  </p>
                )}
                {msg.planProposal.scriptOutline && (
                  <p className="ds-plan-detail">
                    <strong>{mn ? "Зохиол:" : "Script:"}</strong> {msg.planProposal.scriptOutline}
                  </p>
                )}
                {Array.isArray(msg.planProposal.elements) && msg.planProposal.elements.length > 0 && (
                  <div className="ds-plan-detail">
                    <strong>{mn ? "Дүр ба орчин:" : "Elements:"}</strong>{" "}
                    {msg.planProposal.elements.map((el) => `${el.name} (@${el.handle})`).join(" · ")}
                  </div>
                )}
                {msg.planProposal.audioPlan && (
                  <p className="ds-plan-detail">
                    <strong>{mn ? "Дуу & Хөгжим:" : "Audio & BGM:"}</strong>{" "}
                    {msg.planProposal.audioPlan.needsTts
                      ? mn
                        ? `Яриа: ${msg.planProposal.audioPlan.recommendedTtsModel || "Зөвшөөрөл авна"}`
                        : `TTS: ${msg.planProposal.audioPlan.recommendedTtsModel || "Awaiting choice"}`
                      : mn
                        ? "Яриа: Шаардлагагүй"
                        : "TTS: None"}
                    {" · "}
                    {msg.planProposal.audioPlan.needsBgm
                      ? mn
                        ? `Хөгжим: ${
                            msg.planProposal.audioPlan.bgmPreference === "upload"
                              ? "Хэрэглэгч оруулна"
                              : msg.planProposal.audioPlan.bgmPreference === "generate"
                                ? "Төлөвлөнө"
                                : "Тодруулна"
                          }${msg.planProposal.audioPlan.bgmMood ? ` (${msg.planProposal.audioPlan.bgmMood})` : ""}`
                        : `BGM: ${msg.planProposal.audioPlan.bgmPreference || "undecided"}${msg.planProposal.audioPlan.bgmMood ? ` (${msg.planProposal.audioPlan.bgmMood})` : ""}`
                      : mn
                        ? "Хөгжим: Хөгжимгүй"
                        : "BGM: None"}
                  </p>
                )}
                <button
                  type="button"
                  className="ds-plan-approve-btn"
                  data-approved={Boolean(msg.planApproved)}
                  disabled={isBusy || Boolean(msg.planApproved)}
                  onClick={() => onApprovePlan(msg.planProposal!, msg.id)}
                >
                  <CheckIcon size={12} />
                  <span>
                    {msg.planApproved
                      ? mn
                        ? "Төлөвлөгөө батлагдсан"
                        : "Plan Approved"
                      : mn
                        ? "Төлөвлөгөөг батлах — Үзэгдэл үүсгэх"
                        : "Approve Plan — Build Scenes"}
                  </span>
                </button>
              </div>
            )}
          </div>
        ))}
        <div ref={feedEndRef} />
      </div>

      {/* Non-Destructive Director Consultation / Selected-Scene Edit Input */}
      <div className="ds-composer">
        {!hasScenes && (
          <button
            type="button"
            className="ds-step-btn ds-step-plan-cta"
            disabled={isBusy || feed.length < 2}
            onClick={onRequestPlanNow}
          >
            <span>
              {mn ? "Ярилцлагаа нэгтгэж төлөвлөгөө гаргах" : "Draft Production Plan"}
            </span>
          </button>
        )}
        {selectedShot && (
          <div className="ds-selected-pill">
            <span>
              {mn ? "Засах үзэгдэл:" : "Editing:"} <strong>{selectedShot.title}</strong>
            </span>
            <button
              type="button"
              className="ds-ghost-icon"
              onClick={onClearSelectedShot}
              aria-label={mn ? "Цуцлах" : "Clear"}
            >
              <CloseIcon size={11} />
            </button>
          </div>
        )}
        {attachedFileName && (
          <div className="ds-selected-pill">
            <span>{attachedFileName}</span>
            {onClearAttachedFile && (
              <button
                type="button"
                className="ds-ghost-icon"
                onClick={onClearAttachedFile}
                aria-label={mn ? "Арилгах" : "Remove"}
              >
                <CloseIcon size={11} />
              </button>
            )}
          </div>
        )}
        <div className="ds-input-row">
          {onAttachFile && (
            <AttachmentMenuButton
              direction="up"
              align="left"
              size="sm"
              disabled={isBusy}
              onSelectFile={onAttachFile}
            />
          )}
          <textarea
            rows={2}
            className="ds-textarea"
            value={agentInput}
            onChange={(e) => onAgentInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSendAgentInput();
              }
            }}
            placeholder={
              selectedShot
                ? mn
                  ? `"${selectedShot.title}" дээр юу өөрчлөхөө бичнэ үү...`
                  : `Describe what to change in "${selectedShot.title}"...`
                : mn
                  ? "Найруулагчаас зөвлөгөө асуух (үзэгдэл засах бол дээр нь дарна уу)..."
                  : "Ask the Director Agent (click any scene to edit it)..."
            }
          />
          <button
            type="button"
            className="ds-send-btn"
            disabled={isBusy || !agentInput.trim()}
            onClick={onSendAgentInput}
            aria-label={mn ? "Илгээх" : "Send"}
          >
            ↑
          </button>
        </div>
      </div>
    </aside>
  );
}
