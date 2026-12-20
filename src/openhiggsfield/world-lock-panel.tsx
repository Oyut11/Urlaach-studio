"use client";

import { useState } from "react";

import { VOICE_CAST } from "@/audio/voice-cast";
import type { ProjectChapter, ProjectWorldLock } from "@/generation/stores/chapters";
import { useElements, type ElementKind, type StudioElement } from "@/generation/stores/elements";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

const ELEMENT_KINDS: readonly ElementKind[] = [
  "character",
  "location",
  "prop",
  "style",
  "narrator",
  "brand",
];

function isElementReady(el: StudioElement): boolean {
  if (!el.description.trim() && !el.name.trim()) return false;
  if (el.kind === "narrator") return Boolean(el.voiceActorId);
  if (el.kind === "style") return Boolean(el.description.trim());
  return Boolean(el.imageUrl || (el.referenceImages && el.referenceImages.length > 0) || el.description.trim().length >= 12);
}

export function WorldLockPanel({
  projectId,
  chapters,
  worldLock,
  worldElements,
  onUpdateChapter,
  onReorderChapter,
  onRemoveChapter,
  onAddChapter,
  onUpdateStyleNote,
  onAttachElement,
  onDetachElement,
  onLockAndStart,
  onGenerateRefImage,
  onScanStatus,
}: {
  projectId: string;
  chapters: readonly ProjectChapter[];
  worldLock: ProjectWorldLock;
  worldElements: readonly StudioElement[];
  onUpdateChapter: (chapterId: string, patch: Partial<ProjectChapter>) => void;
  onReorderChapter: (chapterId: string, dir: -1 | 1) => void;
  onRemoveChapter: (chapterId: string) => void;
  onAddChapter: () => void;
  onUpdateStyleNote: (note: string) => void;
  onAttachElement: (elementId: string) => void;
  onDetachElement: (elementId: string) => void;
  onLockAndStart: () => void;
  onGenerateRefImage: (el: StudioElement) => void;
  onScanStatus: (phase: UploadScanPhase) => void;
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const addElement = useElements((s) => s.addElement);
  const updateElement = useElements((s) => s.updateElement);

  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<ElementKind>("character");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [desc, setDesc] = useState("");
  const [startChapterIndex, setStartChapterIndex] = useState<number>(0);
  const [voiceActorId, setVoiceActorId] = useState<string>(VOICE_CAST[0]!.id);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  function kindLabel(k: ElementKind): string {
    switch (k) {
      case "character":
        return t.elements.typeCharacter;
      case "location":
        return t.elements.typeLocation;
      case "prop":
        return t.elements.typeProp;
      case "style":
        return t.elements.typeStyle;
      case "narrator":
        return t.elements.typeNarrator;
      case "brand":
        return t.elements.typeBrand;
    }
  }

  async function uploadElementImage(el: StudioElement, file: File, asExtraAngle: boolean) {
    setUploadingId(el.id);
    try {
      const { url } = await uploadMedia(file, { onScanStatus });
      if (!asExtraAngle || !el.imageUrl) {
        updateElement(el.id, { imageUrl: url });
      } else {
        const prev = el.referenceImages ?? [];
        if (!prev.includes(url)) {
          updateElement(el.id, { referenceImages: [...prev, url].slice(0, 4) });
        }
      }
    } catch {
      // Blocked or scan error surfaced via global banner
    } finally {
      setUploadingId(null);
    }
  }

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const created = addElement({
      kind,
      name: name.trim(),
      handle: handle.trim() || name.trim(),
      description: desc.trim(),
      projectId,
      locked: worldLock.locked,
      ...(startChapterIndex > 0 ? { startChapterIndex } : {}),
      ...(kind === "character" || kind === "narrator" ? { voiceActorId } : {}),
    });
    onAttachElement(created.id);
    setName("");
    setHandle("");
    setDesc("");
    setStartChapterIndex(0);
    setAdding(false);
  }

  const readyCount = worldElements.filter(isElementReady).length;
  const totalSec = chapters.reduce((acc, c) => acc + c.targetDuration, 0);

  return (
    <div className="wl-panel">
      {/* Header + Readiness Meter + Primary Lock CTA */}
      <div className="wl-head">
        <div>
          <div className="wl-eyebrow">
            <span>{t.chapters.modeLabel}</span>
            <span className="cm-mono">
              · {chapters.length} {t.chapters.chapterPrefix} · ~{Math.round(totalSec / 60)}{" "}
              {locale === "mn" ? "мин" : "min"}
            </span>
          </div>
          <h2 className="wl-title">{t.chapters.worldLockTitle}</h2>
          <p className="wl-sub">{t.chapters.worldLockSub}</p>
        </div>

        <div className="wl-head-actions">
          <div className="wl-meter cm-mono" data-ready={readyCount === worldElements.length && worldElements.length > 0}>
            {readyCount} / {worldElements.length} {t.chapters.worldLockReady}
          </div>
          <button
            type="button"
            className="kl-generate-cta wl-lock-cta"
            onClick={onLockAndStart}
          >
            <span>🔒 {t.chapters.lockAndStart}</span>
          </button>
        </div>
      </div>

      {/* Step 1 Review: Editable Chapter Outline */}
      <section className="wl-section" aria-label={t.chapters.outlineTitle}>
        <div className="wl-section-head">
          <div>
            <h3 className="wl-section-title">{t.chapters.outlineTitle}</h3>
            <p className="wl-section-hint">{t.chapters.outlineReadyHint}</p>
          </div>
          {chapters.length < 10 && (
            <button type="button" className="cm-btn-surface" onClick={onAddChapter}>
              + {t.chapters.addChapter}
            </button>
          )}
        </div>

        <div className="wl-outline-grid">
          {chapters.map((ch, idx) => (
            <div key={ch.id} className="wl-ch-card">
              <div className="wl-ch-top">
                <span className="cm-mono wl-ch-num">{String(idx + 1).padStart(2, "0")}</span>
                <input
                  className="wl-ch-title-input"
                  aria-label={`${t.chapters.chapterPrefix} ${idx + 1}`}
                  value={ch.title}
                  onChange={(e) => onUpdateChapter(ch.id, { title: e.target.value })}
                />
                <span className="cm-mono wl-ch-dur">{ch.targetDuration}s</span>
                <div className="wl-ch-controls">
                  <button
                    type="button"
                    className="cm-icon-btn"
                    disabled={idx === 0}
                    aria-label="Move chapter left"
                    onClick={() => onReorderChapter(ch.id, -1)}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    className="cm-icon-btn"
                    disabled={idx === chapters.length - 1}
                    aria-label="Move chapter right"
                    onClick={() => onReorderChapter(ch.id, 1)}
                  >
                    →
                  </button>
                  {chapters.length > 1 && (
                    <button
                      type="button"
                      className="cm-icon-btn"
                      aria-label="Remove chapter"
                      onClick={() => onRemoveChapter(ch.id)}
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
              <textarea
                rows={2}
                className="cm-textarea wl-ch-summary"
                value={ch.summary}
                onChange={(e) => onUpdateChapter(ch.id, { summary: e.target.value })}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Global Visual Style Lock */}
      <section className="wl-section">
        <label className="wl-style-field">
          <span className="wl-section-title">{t.chapters.styleNoteLabel}</span>
          <input
            className="cm-input"
            placeholder={t.chapters.styleNotePlaceholder}
            value={worldLock.styleNote ?? ""}
            onChange={(e) => onUpdateStyleNote(e.target.value)}
          />
        </label>
      </section>

      {/* Step 2: Universal @Elements Continuity Cards */}
      <section className="wl-section" aria-label={t.chapters.worldLockTitle}>
        <div className="wl-section-head">
          <h3 className="wl-section-title">
            {t.chapters.worldLockTitle} (@Elements)
          </h3>
          <button
            type="button"
            className="cm-btn-surface"
            onClick={() => setAdding((v) => !v)}
          >
            + {t.chapters.addWorldElement}
          </button>
        </div>

        {adding && (
          <form className="wl-add-form" onSubmit={handleAddSubmit}>
            <div className="wl-add-row">
              <select
                aria-label="Element kind"
                className="cm-input"
                value={kind}
                onChange={(e) => setKind(e.target.value as ElementKind)}
              >
                {ELEMENT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {kindLabel(k)}
                  </option>
                ))}
              </select>
              <input
                className="cm-input"
                placeholder={t.canvas.elementName}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <input
                className="cm-input cm-mono"
                placeholder={t.canvas.elementHandle}
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
              />
              <select
                aria-label="Chapter scope"
                className="cm-input"
                value={startChapterIndex}
                onChange={(e) => setStartChapterIndex(Number(e.target.value))}
              >
                <option value={0}>{t.chapters.scopeAll}</option>
                {chapters.slice(1).map((ch) => (
                  <option key={ch.id} value={ch.index}>
                    {t.chapters.scopeFrom} {ch.index + 1}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              className="cm-textarea"
              placeholder={t.canvas.elementDesc}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
            {(kind === "character" || kind === "narrator") && (
              <select
                aria-label={t.chapters.voicePicker}
                className="cm-input"
                value={voiceActorId}
                onChange={(e) => setVoiceActorId(e.target.value)}
              >
                {VOICE_CAST.map((a) => (
                  <option key={a.id} value={a.id}>
                    {locale === "mn" ? a.labelMn : a.labelEn}
                  </option>
                ))}
              </select>
            )}
            <div className="cm-row-end">
              <button type="button" className="cm-btn-ghost" onClick={() => setAdding(false)}>
                {t.canvas.cancel}
              </button>
              <button type="submit" className="cm-btn-accent">
                {t.canvas.saveElement}
              </button>
            </div>
          </form>
        )}

        <div className="wl-el-grid">
          {worldElements.map((el) => {
            const extraImgs = el.referenceImages ?? [];
            const showVoice = el.kind === "character" || el.kind === "narrator";
            const ready = isElementReady(el);
            return (
              <article key={el.id} className="wl-el-card" data-ready={ready}>
                <div className="wl-el-head">
                  <span className="wl-kind-badge">{kindLabel(el.kind)}</span>
                  <span className="cm-mono wl-handle-pill">@{el.handle}</span>
                  {typeof el.startChapterIndex === "number" && el.startChapterIndex > 0 && (
                    <span className="wl-scope-pill">
                      {t.chapters.scopeFrom} {el.startChapterIndex + 1}+
                    </span>
                  )}
                  <button
                    type="button"
                    className="cm-icon-btn"
                    style={{ marginLeft: "auto" }}
                    aria-label="Remove from world"
                    onClick={() => onDetachElement(el.id)}
                  >
                    ×
                  </button>
                </div>

                {/* Primary + Multi-angle Reference Strip */}
                {el.kind !== "narrator" && (
                  <div className="wl-ref-strip">
                    <div className="wl-ref-primary">
                      {el.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={el.imageUrl} alt={el.name} width={160} height={96} />
                      ) : (
                        <span className="wl-ref-empty">{kindLabel(el.kind)}</span>
                      )}
                    </div>

                    {extraImgs.length > 0 && (
                      <div className="wl-ref-thumbs">
                        {extraImgs.map((u, idx) => (
                          <div key={u} className="wl-ref-mini">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={u} alt={`${el.name} ${idx + 2}`} width={44} height={44} />
                            <button
                              type="button"
                              className="kl-ref-x"
                              aria-label="Remove angle"
                              onClick={() =>
                                updateElement(el.id, {
                                  referenceImages: extraImgs.filter((x) => x !== u),
                                })
                              }
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="wl-ref-actions">
                      <label className="cm-btn-surface cm-btn-xs cm-file-btn">
                        <span>
                          {uploadingId === el.id
                            ? "…"
                            : el.imageUrl
                              ? `+ ${t.chapters.addAngle}`
                              : `↑ ${t.chapters.uploadRefImage}`}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          hidden
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) void uploadElementImage(el, f, Boolean(el.imageUrl));
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className="cm-btn-ghost cm-btn-xs"
                        onClick={() => onGenerateRefImage(el)}
                      >
                        ✨ {t.chapters.genRefImage}
                      </button>
                    </div>
                  </div>
                )}

                <input
                  className="cm-input"
                  aria-label={t.canvas.elementName}
                  value={el.name}
                  onChange={(e) => updateElement(el.id, { name: e.target.value })}
                />
                <textarea
                  rows={2}
                  className="cm-textarea"
                  aria-label={t.canvas.elementDesc}
                  value={el.description}
                  onChange={(e) => updateElement(el.id, { description: e.target.value })}
                />

                {showVoice && (
                  <label className="wl-voice-row">
                    <span>{t.chapters.voicePicker}</span>
                    <select
                      className="cm-input cm-input-sm"
                      value={el.voiceActorId ?? VOICE_CAST[0]!.id}
                      onChange={(e) => updateElement(el.id, { voiceActorId: e.target.value })}
                    >
                      {VOICE_CAST.map((a) => (
                        <option key={a.id} value={a.id}>
                          {locale === "mn" ? a.labelMn : a.labelEn}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
