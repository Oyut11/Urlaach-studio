"use client";

import { useEffect, useState } from "react";

import { CaretDownIcon, CheckIcon, CloseIcon } from "../icons";
import {
  formatStepDuration,
  getProcessLabel,
  type AgentProcessKind,
  type AgentProcessStep,
} from "./agent-process";

/**
 * Compact, ordered, process-aware studio activity bar for Director Mode.
 * - Defaults to a single calm live status row so the sidebar never feels cluttered.
 * - Expands on click to reveal the full ordered pipeline timeline with per-step counts,
 *   elapsed durations, and scoped warnings/errors.
 */
export function AgentProcessTray(props: {
  mn: boolean;
  steps: readonly AgentProcessStep[];
  canStop?: boolean;
  onStop?: () => void;
  onDismiss?: () => void;
}) {
  const { mn, steps, canStop = false, onStop, onDismiss } = props;
  const [expanded, setExpanded] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const activeStep = steps.find((s) => s.status === "active") ?? null;
  const hasActive = Boolean(activeStep);
  const hasErrors = steps.some((s) => s.status === "error" || (s.errors?.length ?? 0) > 0);
  const hasWarnings = steps.some((s) => (s.warnings?.length ?? 0) > 0);

  // Tick elapsed timer ONLY while an agent process is actively running
  useEffect(() => {
    if (!hasActive) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasActive]);

  // Auto-expand when an error occurs so failure reasons stay transparent
  useEffect(() => {
    if (hasErrors) setExpanded(true);
  }, [hasErrors]);

  if (steps.length === 0) return null;

  const latestStep = activeStep ?? steps[steps.length - 1]!;
  const doneCount = steps.filter((s) => s.status === "done").length;
  const totalSteps = steps.length;
  const canExpand = totalSteps > 1 || hasErrors || hasWarnings;

  const headline = getProcessLabel(latestStep.kind, latestStep.status, mn);
  const elapsed = formatStepDuration(latestStep.startedAt, latestStep.finishedAt, now, mn);

  const countText =
    typeof latestStep.total === "number" && latestStep.total > 0
      ? `${latestStep.completed ?? 0}/${latestStep.total}`
      : null;

  const metaParts = [latestStep.detail, countText, elapsed].filter(Boolean);
  const progressPct =
    activeStep && typeof activeStep.total === "number" && activeStep.total > 0
      ? Math.min(100, Math.round(((activeStep.completed ?? 0) / activeStep.total) * 100))
      : null;

  const overallState = hasActive
    ? "active"
    : hasErrors
      ? "error"
      : latestStep.status === "cancelled"
        ? "cancelled"
        : "done";

  return (
    <div
      className="ds-proc-tray"
      data-state={overallState}
      role="status"
      aria-live="polite"
      aria-label={mn ? "Агентын гүйцэтгэлийн явц" : "Agent process status"}
    >
      <div className="ds-proc-head">
        <button
          type="button"
          className="ds-proc-summary-btn"
          aria-expanded={canExpand ? expanded : undefined}
          onClick={() => {
            if (canExpand) setExpanded((v) => !v);
          }}
        >
          <span className="ds-proc-dot" data-status={overallState} aria-hidden="true">
            {overallState === "done" && <CheckIcon size={9} />}
            {overallState === "error" && "!"}
          </span>

          <span className="ds-proc-text-col">
            <span className="ds-proc-title">{headline}</span>
            {metaParts.length > 0 && (
              <span className="ds-proc-meta">{metaParts.join(" · ")}</span>
            )}
          </span>
        </button>

        <div className="ds-proc-actions">
          {canExpand && (
            <button
              type="button"
              className="ds-proc-toggle"
              data-open={expanded}
              onClick={() => setExpanded((v) => !v)}
              title={
                expanded
                  ? mn
                    ? "Дарааллыг хураах"
                    : "Collapse steps"
                  : mn
                    ? "Дарааллыг харах"
                    : "Show step timeline"
              }
            >
              <span>
                {doneCount}/{totalSteps}
              </span>
              <span className="ds-proc-caret" data-open={expanded} aria-hidden="true">
                <CaretDownIcon size={10} />
              </span>
            </button>
          )}

          {hasActive && canStop && onStop ? (
            <button type="button" className="ds-stop-btn" onClick={onStop}>
              {mn ? "Зогсоох" : "Stop"}
            </button>
          ) : !hasActive && onDismiss ? (
            <button
              type="button"
              className="ds-ghost-icon"
              onClick={onDismiss}
              aria-label={mn ? "Хаах" : "Dismiss"}
            >
              <CloseIcon size={11} />
            </button>
          ) : null}
        </div>
      </div>

      {/* Ordered Vertical Process Timeline (collapsed by default for a clean sidebar) */}
      {expanded && canExpand && (
        <ol className="ds-proc-list">
          {steps.map((step, idx) => {
            const label = getProcessLabel(step.kind, step.status, mn);
            const dur = formatStepDuration(step.startedAt, step.finishedAt, now, mn);
            const ratio =
              typeof step.total === "number" && step.total > 0
                ? `${step.completed ?? 0}/${step.total}`
                : null;
            const rightTag = [ratio, dur].filter(Boolean).join(" · ");

            return (
              <li
                key={step.id}
                className="ds-proc-item"
                data-status={step.status}
                data-last={idx === steps.length - 1}
              >
                <span className="ds-proc-rail" aria-hidden="true">
                  <span className="ds-proc-node" data-status={step.status}>
                    {step.status === "done" ? (
                      <CheckIcon size={8} />
                    ) : step.status === "error" ? (
                      "!"
                    ) : null}
                  </span>
                </span>

                <div className="ds-proc-item-body">
                  <div className="ds-proc-item-top">
                    <span className="ds-proc-item-label">{label}</span>
                    {rightTag && <span className="ds-proc-item-tag">{rightTag}</span>}
                  </div>
                  {step.detail && (
                    <span className="ds-proc-item-detail">{step.detail}</span>
                  )}
                  {step.warnings?.slice(0, 2).map((w, i) => (
                    <p key={i} className="ds-warn-line">
                      {w}
                    </p>
                  ))}
                  {step.errors?.slice(0, 2).map((e, i) => (
                    <p key={i} className="ds-err-line">
                      {e}
                    </p>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {/* Subtle 2px Progress Hairline */}
      {hasActive && (
        <div className="ds-proc-bar" aria-hidden="true">
          {progressPct !== null ? (
            <div className="ds-proc-bar-fill" style={{ width: `${progressPct}%` }} />
          ) : (
            <div className="ds-proc-bar-indet" />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Minimal single-line process-aware pill for Chat Mode bubbles.
 */
export function AgentProcessInline(props: {
  mn: boolean;
  kind: AgentProcessKind;
  detail?: string;
}) {
  const { mn, kind, detail } = props;
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const label = getProcessLabel(kind, "active", mn);
  const elapsed = formatStepDuration(startedAt, undefined, now, mn);

  return (
    <div className="oa-proc-inline" role="status" aria-live="polite">
      <span className="ds-proc-dot" data-status="active" aria-hidden="true" />
      <span className="oa-proc-inline-label">{label}</span>
      {detail && <span className="oa-proc-inline-detail">· {detail}</span>}
      {elapsed && <span className="oa-proc-inline-time">{elapsed}</span>}
    </div>
  );
}
