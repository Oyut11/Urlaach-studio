"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { ModelProposal, ModelProposalOption } from "@/generation/catalog/agent-models";
import {
  estimateChapterBatchCostUsd,
  type CrewStage,
} from "@/generation/crew-orchestrator";
import { formatUsd } from "@/generation/pricing";
import type { PersistedDirectorSession } from "@/generation/stores/handoff";
import type {
  LockedVisualStyle,
  ProjectAspectRatio,
  ProjectDynamicRange,
  ProjectResolution,
} from "@/generation/stores/projects";
import type { StoryboardShot } from "@/generation/stores/storyboard";

import { AgentModelPicker } from "../agent-model-picker";
import { AttachmentMenuButton } from "../attachment-menu-button";
import { AudioIcon, CheckIcon, CloseIcon, ImageIcon, VideoIcon } from "../icons";
import type { AgentProcessStep } from "./agent-process";
import { AgentProcessTray } from "./agent-process-tray";
import { DirectorRenderOptionsButton } from "./director-render-options";
import type {
  DirectorFeedItem,
  DirectorPlanProposal,
  DirectorWorkflowStage,
  PermissionGate,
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

const DURATION_PRESETS = [
  { sec: 15, mn: "15с", en: "15s" },
  { sec: 30, mn: "30с", en: "30s" },
  { sec: 60, mn: "1 мин", en: "1 min" },
  { sec: 180, mn: "3 мин", en: "3 min" },
  { sec: 300, mn: "5 мин", en: "5 min" },
  { sec: 600, mn: "10 мин", en: "10 min" },
] as const;

export function DirectorAgentPane(props: {
  mn: boolean;
  isBusy: boolean;
  consulting?: boolean;
  onStopConsulting?: () => void;
  workflowStage: DirectorWorkflowStage;
  hasScenes: boolean;
  targetDuration: number;
  onTargetDurationChange: (sec: number) => void;
  resolution: ProjectResolution;
  dynamicRange: ProjectDynamicRange;
  clipDuration: number;
  aspectRatio: string;
  videoModelId: string;
  onResolutionChange: (res: ProjectResolution) => void;
  onDynamicRangeChange: (dr: ProjectDynamicRange) => void;
  onClipDurationChange: (sec: number) => void;
  onAspectRatioChange: (ratio: ProjectAspectRatio) => void;
  onSwitchVideoModel: (modelId: string) => void;
  lockedStyle?: LockedVisualStyle;
  onClearLockedStyle?: () => void;
  onRequestPlanNow: () => void;
  onApprovePlan: (plan: DirectorPlanProposal, feedMsgId?: string) => void;
  crewStage: CrewStage;
  processSteps: readonly AgentProcessStep[];
  onDismissProcess: () => void;
  onStopCrew: () => void;
  imageModelLabel: string;
  videoModelLabel: string;
  ttsModelLabel: string;
  imageConfirmed: boolean;
  videoConfirmed: boolean;
  ttsConfirmed: boolean;
  ttsDisabledByUser: boolean;
  hasBgm: boolean;
  onUploadBgm: (file: File) => void;
  onClearBgm: () => void;
  permissionGate: PermissionGate | null;
  activeProposal: ModelProposal | null;
  onOpenPermission: (gate: PermissionGate | null) => void;
  onConfirmPermission: (opt: ModelProposalOption) => void;
  onSkipTts: () => void;
  visibleShots: readonly StoryboardShot[];
  missingElementCount: number;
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
    consulting,
    onStopConsulting,
    workflowStage,
    hasScenes,
    targetDuration,
    onTargetDurationChange,
    resolution,
    dynamicRange,
    clipDuration,
    aspectRatio,
    videoModelId,
    onResolutionChange,
    onDynamicRangeChange,
    onClipDurationChange,
    onAspectRatioChange,
    onSwitchVideoModel,
    lockedStyle,
    onClearLockedStyle,
    onRequestPlanNow,
    onApprovePlan,
    crewStage,
    processSteps,
    onDismissProcess,
    onStopCrew,
    imageModelLabel,
    videoModelLabel,
    ttsModelLabel,
    imageConfirmed,
    videoConfirmed,
    ttsConfirmed,
    ttsDisabledByUser,
    hasBgm,
    onUploadBgm,
    onClearBgm,
    permissionGate,
    activeProposal,
    onOpenPermission,
    onConfirmPermission,
    onSkipTts,
    visibleShots,
    missingElementCount,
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

      {/* Subagent Crew Compact Controls */}
      <div className="ds-crew-panel">
        <div className="ds-model-row">
          <button
            type="button"
            className="ds-model-chip"
            data-confirmed={imageConfirmed}
            disabled={isBusy}
            onClick={() => onOpenPermission({ kind: "image" })}
          >
            <span>{mn ? "Зураг:" : "Img:"}</span>
            <strong>{imageModelLabel}</strong>
            {imageConfirmed && <CheckIcon size={10} />}
          </button>
          <button
            type="button"
            className="ds-model-chip"
            data-confirmed={videoConfirmed}
            disabled={isBusy}
            onClick={() => onOpenPermission({ kind: "video" })}
          >
            <span>{mn ? "Видео:" : "Vid:"}</span>
            <strong>{videoModelLabel}</strong>
            {videoConfirmed && <CheckIcon size={10} />}
          </button>
        </div>

        <div className="ds-model-row">
          <button
            type="button"
            className="ds-model-chip"
            data-confirmed={ttsConfirmed}
            disabled={isBusy}
            onClick={() => onOpenPermission({ kind: "tts" })}
          >
            <span>{mn ? "Дуу хоолой:" : "TTS:"}</span>
            <strong>{ttsModelLabel}</strong>
            {ttsConfirmed && !ttsDisabledByUser && <CheckIcon size={10} />}
          </button>
          <label
            className="ds-model-chip"
            data-confirmed={hasBgm}
            style={{ cursor: isBusy ? "not-allowed" : "pointer" }}
            onClick={(e) => {
              if (isBusy) {
                e.preventDefault();
                return;
              }
              if (hasBgm) {
                e.preventDefault();
                onClearBgm();
              }
            }}
          >
            <input
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
              style={{ display: "none" }}
              disabled={isBusy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadBgm(f);
                e.target.value = "";
              }}
            />
            <span>{mn ? "Хөгжим:" : "BGM:"}</span>
            <strong>{hasBgm ? (mn ? "Нэмсэн" : "Added") : mn ? "Оруулах" : "Upload"}</strong>
            {hasBgm && <CheckIcon size={10} />}
          </label>
        </div>

        <DirectorRenderOptionsButton
          mn={mn}
          resolution={resolution}
          dynamicRange={dynamicRange}
          clipDuration={clipDuration}
          aspectRatio={aspectRatio}
          sceneCount={visibleShots.length || 1}
          videoModelId={videoModelId}
          disabled={isBusy}
          direction="down"
          align="right"
          fullWidth
          onChangeResolution={onResolutionChange}
          onChangeDynamicRange={onDynamicRangeChange}
          onChangeClipDuration={onClipDurationChange}
          onChangeAspectRatio={onAspectRatioChange}
          onSwitchVideoModel={onSwitchVideoModel}
        />

        {lockedStyle && (
          <div
            className="ds-locked-style-pill"
            title={
              mn
                ? `Түгжсэн хэв маяг (бүх дэд агентад өөрчлөлгүй дамжуулна): ${lockedStyle.titleEn} — ${lockedStyle.directive}`
                : `Locked visual style (passed verbatim to all subagents): ${lockedStyle.titleEn} — ${lockedStyle.directive}`
            }
          >
            <span className="ds-locked-style-badge">
              {mn ? "Түгжсэн хэв маяг" : "Locked Style"}
            </span>
            <strong className="ds-locked-style-name">
              {mn ? lockedStyle.titleMn || lockedStyle.titleEn : lockedStyle.titleEn}
            </strong>
            {onClearLockedStyle && !isBusy && (
              <button
                type="button"
                className="ds-ghost-icon"
                onClick={onClearLockedStyle}
                aria-label={mn ? "Түгжсэн хэв маягийг арилгах" : "Unlock visual style"}
              >
                <CloseIcon size={10} />
              </button>
            )}
          </div>
        )}

        <div className="ds-dur-row" role="group" aria-label={mn ? "Видеоны урт" : "Video duration"}>
          <span className="ds-dur-lbl">{mn ? "Урт:" : "Length:"}</span>
          <div className="ds-dur-pills">
            {DURATION_PRESETS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                className="ds-dur-pill"
                data-active={targetDuration === opt.sec}
                disabled={isBusy}
                onClick={() => onTargetDurationChange(opt.sec)}
              >
                {mn ? opt.mn : opt.en}
              </button>
            ))}
          </div>
        </div>

        {hasScenes ? (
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
        ) : (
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

        {/* Unified Process-Aware Ordered Activity Bar */}
        <AgentProcessTray
          mn={mn}
          steps={processSteps}
          canStop={crewStage !== "idle"}
          onStop={onStopCrew}
          onDismiss={onDismissProcess}
        />

        {/* Inline Model Permission Card */}
        {permissionGate && activeProposal && (
          <div className="ds-perm-box">
            <div className="ds-perm-head">
              <strong>
                {permissionGate.kind === "tts"
                  ? mn
                    ? "Дуу хоолойн загвар (TTS) зөвшөөрөх"
                    : "Approve TTS AI Model"
                  : permissionGate.kind === "image"
                    ? mn
                      ? "Зургийн загвар зөвшөөрөх"
                      : "Approve Image Model"
                    : mn
                      ? "Видео загвар зөвшөөрөх"
                      : "Approve Video Model"}
              </strong>
              <button
                type="button"
                className="ds-ghost-icon"
                onClick={() => onOpenPermission(null)}
              >
                <CloseIcon size={12} />
              </button>
            </div>
            <p className="ds-perm-sub">
              {mn ? activeProposal.reasonMn : activeProposal.reasonEn}
            </p>
            <div className="ds-perm-list">
              {activeProposal.options.map((opt) => {
                const isTts = permissionGate.kind === "tts";
                const pendingVoiceCount = isTts
                  ? visibleShots.filter((s) => s.subtitle.trim().length > 0 && !s.voiceAudioUrl).length
                  : 0;
                const est = isTts
                  ? {
                      count: pendingVoiceCount,
                      totalUsd: Math.round(opt.estCostUsd * pendingVoiceCount * 1000) / 1000,
                    }
                  : estimateChapterBatchCostUsd({
                      kind:
                        permissionGate.pendingRun?.type === "elements"
                          ? "elements"
                          : permissionGate.kind === "image"
                            ? "keyframes"
                            : "videos",
                      modelId: opt.modelId,
                      shots: visibleShots,
                      missingElementCount,
                      resolution,
                    });
                return (
                  <button
                    key={opt.modelId}
                    type="button"
                    className="ds-perm-opt"
                    onClick={() => onConfirmPermission(opt)}
                  >
                    <div className="ds-perm-opt-top">
                      <strong>{opt.label}</strong>
                      <span>
                        {opt.maxDurationSec ? `${opt.maxDurationSec}${mn ? "с" : "s"} · ` : ""}
                        {formatUsd(opt.estCostUsd)}
                      </span>
                    </div>
                    <span className="ds-perm-opt-desc">
                      {mn ? opt.bestForMn : opt.bestForEn}
                    </span>
                    {permissionGate.pendingRun && est.count > 0 && (
                      <span className="ds-perm-opt-cta">
                        {mn
                          ? `Зөвшөөрч эхлүүлэх (${est.count} · ${formatUsd(est.totalUsd)})`
                          : `Approve & Run (${est.count} · ${formatUsd(est.totalUsd)})`}
                      </span>
                    )}
                  </button>
                );
              })}
              {permissionGate.kind === "tts" && (
                <button
                  type="button"
                  className="ds-perm-opt"
                  onClick={onSkipTts}
                >
                  <div className="ds-perm-opt-top">
                    <strong>
                      {mn ? "Дуу хоолой үүсгэхгүй (Алгасах)" : "Skip TTS (No AI Voiceover)"}
                    </strong>
                    <span>$0.00</span>
                  </div>
                  <span className="ds-perm-opt-desc">
                    {mn
                      ? "Ярианы дуу оруулалтгүйгээр эсвэл өөрийн дуу хоолойгоор үргэлжлүүлэх бол үүнийг сонгоно уу."
                      : "Continue without synthesizing AI speech — ideal for visual-only videos or your own narration."}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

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
          {consulting && onStopConsulting ? (
            <button
              type="button"
              className="ds-send-btn"
              onClick={onStopConsulting}
              aria-label={mn ? "Зогсоох" : "Stop"}
              title={mn ? "Зогсоох" : "Stop"}
            >
              ■
            </button>
          ) : (
            <button
              type="button"
              className="ds-send-btn"
              disabled={isBusy || !agentInput.trim()}
              onClick={onSendAgentInput}
              aria-label={mn ? "Илгээх" : "Send"}
            >
              ↑
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
