"use client";

import { useCallback, useRef, useState } from "react";

import type {
  AgentProcessKind,
  AgentProcessStatus,
  AgentProcessStep,
} from "./agent-process";

const MAX_TIMELINE_STEPS = 8;

/**
 * Tracks ordered, real-time agent processes without bloating or duplicating steps.
 * Only records actual executing operations — never fabricates completed stages.
 */
export function useAgentProcessLog() {
  const [steps, setSteps] = useState<AgentProcessStep[]>([]);
  const activeByKeyRef = useRef<Record<string, string>>({});

  const beginStep = useCallback((kind: AgentProcessKind, detail?: string): string => {
    const id = `proc-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const now = Date.now();
    setSteps((prev) => {
      // Collapse any older finished entry of the exact same kind if it was the immediately preceding step
      const next: AgentProcessStep = {
        id,
        kind,
        status: "active",
        detail,
        startedAt: now,
      };
      return [...prev.slice(-(MAX_TIMELINE_STEPS - 1)), next];
    });
    return id;
  }, []);

  const updateStep = useCallback(
    (id: string, patch: Partial<Omit<AgentProcessStep, "id" | "kind">>) => {
      setSteps((prev) =>
        prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      );
    },
    [],
  );

  const finishStep = useCallback(
    (
      id: string,
      status: Exclude<AgentProcessStatus, "pending" | "active"> = "done",
      patch?: Partial<Omit<AgentProcessStep, "id" | "kind" | "status">>,
    ) => {
      const finishedAt = Date.now();
      setSteps((prev) =>
        prev.map((s) =>
          s.id === id
            ? { ...s, ...patch, status, finishedAt }
            : s,
        ),
      );
    },
    [],
  );

  /**
   * Synchronizes a boolean/prop-driven external task (such as `directing`, `assembling`,
   * or a `crewStage`) into the ordered timeline cleanly across React renders.
   */
  const syncKeyedStep = useCallback(
    (
      key: string,
      kind: AgentProcessKind,
      active: boolean,
      info?: {
        detail?: string;
        completed?: number;
        total?: number;
        warnings?: string[];
        errors?: string[];
        cancelled?: boolean;
      },
    ) => {
      const existingId = activeByKeyRef.current[key];
      if (active) {
        if (!existingId) {
          const newId = beginStep(kind, info?.detail);
          activeByKeyRef.current[key] = newId;
          if (
            info &&
            (info.completed !== undefined ||
              info.total !== undefined ||
              info.warnings?.length ||
              info.errors?.length)
          ) {
            updateStep(newId, {
              detail: info.detail,
              completed: info.completed,
              total: info.total,
              warnings: info.warnings,
              errors: info.errors,
            });
          }
        } else {
          updateStep(existingId, {
            detail: info?.detail,
            completed: info?.completed,
            total: info?.total,
            warnings: info?.warnings,
            errors: info?.errors,
          });
        }
      } else if (existingId) {
        delete activeByKeyRef.current[key];
        const terminal: "done" | "error" | "cancelled" = info?.cancelled
          ? "cancelled"
          : (info?.errors?.length ?? 0) > 0 && (info?.completed ?? 0) === 0
            ? "error"
            : "done";
        finishStep(existingId, terminal, {
          detail: info?.detail,
          completed: info?.completed,
          total: info?.total,
          warnings: info?.warnings,
          errors: info?.errors,
        });
      }
    },
    [beginStep, finishStep, updateStep],
  );

  const clearSteps = useCallback(() => {
    activeByKeyRef.current = {};
    setSteps([]);
  }, []);

  return {
    steps,
    beginStep,
    updateStep,
    finishStep,
    syncKeyedStep,
    clearSteps,
  };
}
