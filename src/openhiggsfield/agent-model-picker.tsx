"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { AGENT_MODELS, getAgentModel } from "@/generation/catalog/agent-models";
import { useWorkspace } from "@/generation/stores/workspace";
import { useLocale } from "@/i18n";

type PopPos = {
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  listMaxHeight: number;
};

/**
 * Shared Lead-Agent model selector rendered via portal with viewport-aware fixed
 * positioning so parent `overflow: auto/hidden` containers can never clip the menu.
 */
export function AgentModelPicker({ direction = "auto" }: { direction?: "up" | "down" | "auto" }) {
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const agentModelId = useWorkspace((s) => s.agentModelId);
  const setAgentModelId = useWorkspace((s) => s.setAgentModelId);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PopPos | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const current = getAgentModel(agentModelId);

  const updatePosition = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 8;
    const popWidth = Math.min(390, vw - margin * 2);

    const spaceBelow = Math.max(0, vh - rect.bottom - margin - gap);
    const spaceAbove = Math.max(0, rect.top - margin - gap);

    const openDown =
      direction === "down"
        ? spaceBelow >= 220 || spaceBelow >= spaceAbove
        : direction === "up"
          ? !(spaceAbove >= 220 || spaceAbove >= spaceBelow)
          : spaceBelow >= 340 || spaceBelow >= spaceAbove;

    const availableH = openDown ? spaceBelow : spaceAbove;
    const maxHeight = Math.max(180, Math.min(540, availableH));
    const listMaxHeight = Math.max(120, maxHeight - 54);
    const left = Math.max(margin, Math.min(rect.left, vw - popWidth - margin));

    if (openDown) {
      setPos({
        left,
        top: Math.round(rect.bottom + gap),
        maxHeight,
        listMaxHeight,
      });
    } else {
      setPos({
        left,
        bottom: Math.round(vh - rect.top + gap),
        maxHeight,
        listMaxHeight,
      });
    }
  }, [direction]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onReposition = () => updatePosition();
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open, updatePosition]);

  return (
    <div className="kl-pop-wrap">
      <button
        ref={btnRef}
        type="button"
        className="oa-inline-pill oa-agent-picker-btn"
        aria-expanded={open}
        aria-haspopup="listbox"
        title={mn ? "Хиймэл оюун ухаант найруулагчийн загвар сонгох" : "Choose Lead Agent model"}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="oa-agent-dot" aria-hidden="true" />
        <span>{current.label}</span>
        {current.isBatch && (
          <span className="oa-batch-mini">{mn ? "Багц" : "batch"}</span>
        )}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open &&
        pos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popRef}
            className="oa-agent-pop oa-agent-portal"
            style={{
              position: "fixed",
              left: pos.left,
              ...(pos.top !== undefined ? { top: pos.top } : {}),
              ...(pos.bottom !== undefined ? { bottom: pos.bottom } : {}),
              maxHeight: pos.maxHeight,
              zIndex: 1200,
            }}
            role="listbox"
            aria-label={mn ? "Удирдагч загварууд" : "Lead Agent models"}
          >
            <div className="oa-agent-pop-head">
              <span>{mn ? "Удирдагч загвар сонгох" : "Choose Lead Agent"}</span>
              <span className="cm-mono oa-agent-pop-sub">
                {mn ? "Кэш хэмнэлт идэвхтэй" : "Token caching active"}
              </span>
            </div>

            <div className="oa-agent-list" style={{ maxHeight: pos.listMaxHeight }}>
              {AGENT_MODELS.map((m) => {
                const selected = m.id === current.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className="oa-agent-option"
                    data-selected={selected}
                    onClick={() => {
                      setAgentModelId(m.id);
                      setOpen(false);
                    }}
                  >
                    <div className="oa-agent-opt-top">
                      <span className="oa-agent-opt-name">
                        {m.label}
                        {selected && <span className="oa-agent-check"> ✓</span>}
                      </span>
                      <span className="oa-agent-tag">{mn ? m.tagMn : m.tagEn}</span>
                    </div>
                    <p className="oa-agent-opt-desc">{mn ? m.descMn : m.descEn}</p>
                    <div className="oa-agent-opt-meta cm-mono">
                      <span className="oa-agent-opt-id">{m.id}</span>
                      <span className="oa-agent-opt-price">
                        ${m.inputPerM.toFixed(2)}/${m.outputPerM.toFixed(2)} ·{" "}
                        {mn ? "кэш" : "cache"} ${m.cacheReadPerM.toFixed(3)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
