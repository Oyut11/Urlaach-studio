"use client";

import { useState } from "react";

import type { ModelProposal } from "@/generation/catalog/agent-models";
import { formatCost } from "@/generation/pricing";
import { useActive } from "@/generation/stores/active";
import { useImagePrompt, useVideoPrompt } from "@/generation/stores/prompt";
import { useSettings } from "@/generation/stores/settings";
import { useWorkspace } from "@/generation/stores/workspace";
import { useLocale } from "@/i18n";

/**
 * Mandatory Subagent Model Permission Card.
 * Before invoking any image or video generation model, the Lead Agent explains each
 * candidate clearly and simply and waits for the user's explicit selection & approval.
 */
export function ModelPermissionCard({
  proposal,
  onApproved,
}: {
  proposal: ModelProposal;
  onApproved?: (modelLabel: string) => void;
}) {
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const setModel = useActive((s) => s.setModel);
  const setSetting = useSettings((s) => s.set);
  const setSection = useWorkspace((s) => s.setSection);

  const defaultChoice =
    proposal.options.find((o) => o.recommended)?.modelId ??
    proposal.options[0]?.modelId ??
    "";
  const [selectedId, setSelectedId] = useState(defaultChoice);
  const [approved, setApproved] = useState(false);

  const isVideo = proposal.kind === "video";
  const selectedOpt =
    proposal.options.find((o) => o.modelId === selectedId) ?? proposal.options[0];

  function handleApprove() {
    if (!selectedOpt) return;
    try {
      setModel(selectedOpt.modelId);
    } catch {
      // Keep active model if unavailable
    }
    if (isVideo && proposal.targetDurationSec) {
      const clamped = selectedOpt.maxDurationSec
        ? Math.min(proposal.targetDurationSec, selectedOpt.maxDurationSec)
        : proposal.targetDurationSec;
      setSetting(selectedOpt.modelId, { duration: clamped });
    }
    if (proposal.promptDraft) {
      if (isVideo) useVideoPrompt.getState().setText(proposal.promptDraft);
      else useImagePrompt.getState().setText(proposal.promptDraft);
    }
    setApproved(true);
    onApproved?.(selectedOpt.label);
    setSection(isVideo ? "video" : "image");
  }

  return (
    <div className="oa-perm-card" role="region" aria-label={mn ? "Загвар сонгох зөвшөөрөл" : "Model Permission"}>
      <div className="oa-perm-head">
        <span className="oa-perm-badge">
          {isVideo
            ? mn
              ? "Видео загварын зөвшөөрөл"
              : "Video Model Permission"
            : mn
              ? "Зургийн загварын зөвшөөрөл"
              : "Image Model Permission"}
        </span>
        {isVideo && proposal.targetDurationSec && (
          <span className="cm-mono oa-perm-dur">
            {proposal.targetDurationSec}
            {mn ? " сек" : "s"}
          </span>
        )}
      </div>

      <p className="oa-perm-reason">{mn ? proposal.reasonMn : proposal.reasonEn}</p>

      <div className="oa-perm-grid">
        {proposal.options.map((opt) => {
          const active = opt.modelId === selectedId;
          return (
            <button
              key={opt.modelId}
              type="button"
              className="oa-perm-opt"
              data-active={active}
              onClick={() => setSelectedId(opt.modelId)}
            >
              <div className="oa-perm-opt-top">
                <span className="oa-perm-opt-name">
                  {opt.label}
                  {opt.recommended && (
                    <span className="oa-perm-rec">{mn ? "Санал болгох" : "Recommended"}</span>
                  )}
                </span>
                <span className="cm-mono oa-perm-cost">{formatCost(opt.estCostUsd, locale)}</span>
              </div>
              <p className="oa-perm-opt-desc">{mn ? opt.bestForMn : opt.bestForEn}</p>
              <div className="oa-perm-opt-meta cm-mono">
                <span>{opt.resolution}</span>
                {opt.maxDurationSec && (
                  <span>
                    {mn ? `дээд тал нь ${opt.maxDurationSec}с` : `max ${opt.maxDurationSec}s`}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="oa-perm-foot">
        {approved && selectedOpt ? (
          <span className="oa-perm-done">
            {mn
              ? `✓ Зөвшөөрсөн: ${selectedOpt.label} загвараар нээлээ.`
              : `✓ Approved: opened in ${selectedOpt.label}.`}
          </span>
        ) : (
          <button
            type="button"
            className="kl-generate-cta oa-perm-cta"
            disabled={!selectedOpt}
            onClick={handleApprove}
          >
            <span>
              {mn
                ? `${selectedOpt?.label ?? ""} загвараар үргэлжлүүлэх`
                : `Approve & Open ${selectedOpt?.label ?? ""}`}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
