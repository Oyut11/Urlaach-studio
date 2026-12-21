"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { MODELS, getModel, parseSettings, type Surface } from "@/generation/catalog";
import {
  buildDurationSwitchPatch,
  getVideoDurationChoices,
  type DurationChoice,
} from "@/generation/catalog/openrouter-models";
import { estimateGenerationCostUsd, formatUsd } from "@/generation/pricing";
import { MAX_BATCH, useActive } from "@/generation/stores/active";
import {
  useCinema,
  type CameraPreset,
  type ColorPalettePreset,
  type FilmSetupPreset,
  type LightingPreset,
} from "@/generation/stores/cinema";
import { useElements } from "@/generation/stores/elements";
import { useImageMedia, useVideoMedia } from "@/generation/stores/media";
import { useImagePrompt, useVideoPrompt } from "@/generation/stores/prompt";
import { useSettings } from "@/generation/stores/settings";
import { useWorkspace } from "@/generation/stores/workspace";
import { uploadMedia } from "@/generation/upload";
import { useT } from "@/i18n";

import { ModelIcon } from "./model-icon";

type OpenMenu =
  | null
  | "filmSetup"
  | "camera"
  | "colorPalette"
  | "lighting"
  | "models"
  | "elements"
  | "resolution"
  | "aspectRatio"
  | "duration";

export function CinemaComposer({
  busy,
  onGenerate,
}: {
  busy: boolean;
  onGenerate: () => void;
}) {
  const t = useT();
  const surface = useActive((s) => s.surface);
  const modelId = useActive((s) => s.model);
  const batch = useActive((s) => s.batch);
  const setModel = useActive((s) => s.setModel);
  const setBatch = useActive((s) => s.setBatch);

  const model = getModel(modelId);
  const imgPrompt = useImagePrompt((s) => s.text);
  const setImgPrompt = useImagePrompt((s) => s.setText);
  const vidPrompt = useVideoPrompt((s) => s.text);
  const setVidPrompt = useVideoPrompt((s) => s.setText);
  const promptText = surface === "image" ? imgPrompt : vidPrompt;
  const setPromptText = surface === "image" ? setImgPrompt : setVidPrompt;

  const imgMedia = useImageMedia((s) => s.items);
  const addImgMedia = useImageMedia((s) => s.add);
  const removeImgMedia = useImageMedia((s) => s.remove);
  const vidMedia = useVideoMedia((s) => s.items);
  const addVidMedia = useVideoMedia((s) => s.add);
  const removeVidMedia = useVideoMedia((s) => s.remove);
  const allAttached = surface === "image" ? imgMedia : vidMedia;
  const addMediaItem = surface === "image" ? addImgMedia : addVidMedia;
  const removeMediaItem = surface === "image" ? removeImgMedia : removeVidMedia;

  const rawSettings = useSettings((s) => s.byModel[modelId]);
  const setSetting = useSettings((s) => s.set);
  const pendingShotLink = useWorkspace((s) => s.pendingShotLink);
  const clearPendingShotLink = useWorkspace((s) => s.clearPendingShotLink);
  const resolvedSettings = useMemo(() => parseSettings(model, rawSettings ?? {}), [model, rawSettings]);

  const filmSetup = useCinema((s) => s.filmSetup);
  const camera = useCinema((s) => s.camera);
  const colorPalette = useCinema((s) => s.colorPalette);
  const lighting = useCinema((s) => s.lighting);
  const setPreset = useCinema((s) => s.setPreset);

  const elements = useElements((s) => s.elements);

  const [menu, setMenu] = useState<OpenMenu>(null);
  const [modelSearch, setModelSearch] = useState("");
  const [uploadingRef, setUploadingRef] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    function onPointerDown(e: MouseEvent) {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setMenu(null);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenu(null);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menu]);

  const totalRefs = allAttached.length;
  const maxRefs = model.surface === "image" ? (model.roles.reference ?? 4) : 10;

  const estCost = useMemo(
    () => estimateGenerationCostUsd(modelId, resolvedSettings, batch),
    [modelId, resolvedSettings, batch],
  );

  const surfaceModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return MODELS.filter(
      (m) =>
        m.surface === surface &&
        (!q || m.label.toLowerCase().includes(q) || m.openrouterId.toLowerCase().includes(q)),
    );
  }, [surface, modelSearch]);

  function switchSurface(next: Surface) {
    if (next === surface) return;
    const first = MODELS.find((m) => m.surface === next);
    if (first) setModel(first.id);
    setMenu(null);
  }

  async function onUploadRef(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingRef(true);
    try {
      const { url } = await uploadMedia(file);
      const hasStart = allAttached.some((item) => item.role === "start");
      const role = model.surface === "video" && !hasStart ? "start" : "reference";
      addMediaItem({ id: `ref-${Date.now().toString(36)}`, url, role });
    } finally {
      setUploadingRef(false);
    }
  }

  function insertElementHandle(handle: string) {
    const token = `@${handle}`;
    const next = promptText.trim() ? `${promptText.trim()} ${token} ` : `${token} `;
    setPromptText(next);
    setMenu(null);
  }

  const aspectField = model.settings.aspectRatio;
  const resField = model.settings.resolution;
  const durField = model.settings.duration;
  const audioField = model.settings.generateAudio;

  const durationChoices = useMemo<DurationChoice[]>(() => {
    if (!durField || durField.type !== "range") return [];
    return getVideoDurationChoices(modelId);
  }, [durField, modelId]);

  function selectDuration(choice: DurationChoice) {
    if (choice.supported) {
      setSetting(modelId, { duration: choice.seconds });
    } else if (choice.switchToModel) {
      const targetId = choice.switchToModel.id;
      const patch = buildDurationSwitchPatch(targetId, choice.seconds, resolvedSettings);
      setModel(targetId);
      setSetting(targetId, patch);
    }
    setMenu(null);
  }

  return (
    <div className="us-composer-dock" ref={dockRef} data-tour="composer">
      {/* Left Vertical Surface Toggle Pill */}
      <div className="us-surface-rail" role="tablist" aria-label="Surface">
        <button
          type="button"
          role="tab"
          aria-selected={surface === "image"}
          className="us-surface-btn"
          data-active={surface === "image"}
          onClick={() => switchSurface("image")}
        >
          <span className="us-surface-ic">🖼</span>
          <span>{t.composer.image}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={surface === "video"}
          className="us-surface-btn"
          data-active={surface === "video"}
          onClick={() => switchSurface("video")}
        >
          <span className="us-surface-ic">🎥</span>
          <span>{t.composer.video}</span>
        </button>
      </div>

      {/* Main Floating Cinema Composer Card */}
      <div className="us-composer-card">
        {/* Top Row: 5 Cinema Preset Cards */}
        <div className="us-cinema-strip">
          {/* Card 1: References */}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => void onUploadRef(e)}
          />
          <button
            type="button"
            className="us-cinema-card"
            data-active={totalRefs > 0}
            onClick={() => fileRef.current?.click()}
            disabled={uploadingRef}
          >
            <span className="us-cc-thumb us-cc-plus">+</span>
            <span className="us-cc-text">
              <span className="us-cc-label">{t.composer.references}</span>
              <span className="us-cc-val">
                {totalRefs}/{maxRefs}
              </span>
            </span>
          </button>

          {/* Card 2: Film Setup */}
          <div className="us-pop-wrap">
            <button
              type="button"
              className="us-cinema-card"
              data-active={filmSetup !== "auto"}
              onClick={() => setMenu(menu === "filmSetup" ? null : "filmSetup")}
            >
              <span className="us-cc-thumb us-cc-film">🎞</span>
              <span className="us-cc-text">
                <span className="us-cc-label">{t.composer.filmSetup}</span>
                <span className="us-cc-val">{t.presets.filmSetup[filmSetup]}</span>
              </span>
            </button>
            {menu === "filmSetup" && (
              <div className="us-popover us-popover-up">
                {(Object.keys(t.presets.filmSetup) as FilmSetupPreset[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="us-pop-item"
                    data-selected={filmSetup === k}
                    onClick={() => {
                      setPreset("filmSetup", k);
                      setMenu(null);
                    }}
                  >
                    {t.presets.filmSetup[k]}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Card 3: Camera */}
          <div className="us-pop-wrap">
            <button
              type="button"
              className="us-cinema-card"
              data-active={camera !== "auto"}
              onClick={() => setMenu(menu === "camera" ? null : "camera")}
            >
              <span className="us-cc-thumb us-cc-cam">📷</span>
              <span className="us-cc-text">
                <span className="us-cc-label">{t.composer.camera}</span>
                <span className="us-cc-val">{t.presets.camera[camera]}</span>
              </span>
            </button>
            {menu === "camera" && (
              <div className="us-popover us-popover-up">
                {(Object.keys(t.presets.camera) as CameraPreset[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="us-pop-item"
                    data-selected={camera === k}
                    onClick={() => {
                      setPreset("camera", k);
                      setMenu(null);
                    }}
                  >
                    {t.presets.camera[k]}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Card 4: Color Palette */}
          <div className="us-pop-wrap">
            <button
              type="button"
              className="us-cinema-card"
              data-active={colorPalette !== "auto"}
              onClick={() => setMenu(menu === "colorPalette" ? null : "colorPalette")}
            >
              <span className="us-cc-thumb us-cc-color" />
              <span className="us-cc-text">
                <span className="us-cc-label">{t.composer.colorPalette}</span>
                <span className="us-cc-val">{t.presets.colorPalette[colorPalette]}</span>
              </span>
            </button>
            {menu === "colorPalette" && (
              <div className="us-popover us-popover-up">
                {(Object.keys(t.presets.colorPalette) as ColorPalettePreset[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="us-pop-item"
                    data-selected={colorPalette === k}
                    onClick={() => {
                      setPreset("colorPalette", k);
                      setMenu(null);
                    }}
                  >
                    {t.presets.colorPalette[k]}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Card 5: Lighting */}
          <div className="us-pop-wrap">
            <button
              type="button"
              className="us-cinema-card"
              data-active={lighting !== "auto"}
              onClick={() => setMenu(menu === "lighting" ? null : "lighting")}
            >
              <span className="us-cc-thumb us-cc-light">☀</span>
              <span className="us-cc-text">
                <span className="us-cc-label">{t.composer.lighting}</span>
                <span className="us-cc-val">{t.presets.lighting[lighting]}</span>
              </span>
            </button>
            {menu === "lighting" && (
              <div className="us-popover us-popover-up us-popover-right">
                {(Object.keys(t.presets.lighting) as LightingPreset[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="us-pop-item"
                    data-selected={lighting === k}
                    onClick={() => {
                      setPreset("lighting", k);
                      setMenu(null);
                    }}
                  >
                    {t.presets.lighting[k]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Active Storyboard shot auto-link banner */}
        {pendingShotLink && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: "6px 10px",
              marginBottom: 8,
              borderRadius: 8,
              fontSize: 12,
              background: "var(--purple-08)",
              border: "1px solid var(--purple-32)",
              color: "var(--purple-strong)",
            }}
          >
            <span>
              🔗 {t.storyboard.linkingToShot}: <strong>{pendingShotLink.shotTitle}</strong> (
              {pendingShotLink.target === "video" ? "Video" : "Keyframe"})
            </span>
            <button
              type="button"
              className="us-icon-btn"
              onClick={clearPendingShotLink}
              aria-label="Cancel shot link"
            >
              ×
            </button>
          </div>
        )}

        {/* Attached reference thumbnail strip */}
        {allAttached.length > 0 && (
          <div className="us-ref-strip">
            {allAttached.map((item) => (
              <div key={item.id} className="us-ref-chip">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt={item.role} className="us-ref-img" />
                <span className="us-ref-role">{item.role}</span>
                <button
                  type="button"
                  className="us-ref-del"
                  onClick={() => removeMediaItem(item.id)}
                  aria-label="Remove"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Middle Row: Prompt Input + Primary Amber GENERATE Button */}
        <div className="us-prompt-row">
          <textarea
            className="us-prompt-input"
            rows={2}
            placeholder={t.composer.promptPlaceholder}
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                onGenerate();
              }
            }}
          />

          <button
            type="button"
            className="us-generate-cta"
            data-busy={busy}
            disabled={!promptText.trim()}
            onClick={onGenerate}
          >
            <span className="us-gen-label">{busy ? t.composer.generating : t.composer.generate}</span>
            <span className="us-gen-cost">✦ {formatUsd(estCost)}</span>
          </button>
        </div>

        {/* Bottom Control Rail */}
        <div className="us-control-rail">
          <div className="us-rail-left">
            <button
              type="button"
              className="us-pill-ic"
              title={t.composer.addMedia}
              onClick={() => fileRef.current?.click()}
            >
              +
            </button>

            <div className="us-pop-wrap">
              <button
                type="button"
                className="us-pill-ic us-ic-cyan"
                title={t.composer.insertElement}
                onClick={() => setMenu(menu === "elements" ? null : "elements")}
              >
                @
              </button>
              {menu === "elements" && (
                <div className="us-popover us-popover-up">
                  {elements.length === 0 ? (
                    <div className="us-pop-empty">{t.composer.noElementsYet}</div>
                  ) : (
                    elements.map((el) => (
                      <button
                        key={el.id}
                        type="button"
                        className="us-pop-item"
                        onClick={() => insertElementHandle(el.handle)}
                      >
                        <span className="us-ic-cyan">@{el.handle}</span> — {el.name}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Model Picker Pill */}
            <div className="us-pop-wrap">
              <button
                type="button"
                className="us-model-pill"
                onClick={() => setMenu(menu === "models" ? null : "models")}
              >
                <ModelIcon modelId={model.id} size={14} />
                <span>{model.label}</span>
                <span className="us-pill-arrow">›</span>
              </button>
              {menu === "models" && (
                <div className="us-popover us-popover-up us-model-popover">
                  <input
                    className="us-model-search"
                    placeholder="Search OpenRouter models..."
                    value={modelSearch}
                    onChange={(e) => setModelSearch(e.target.value)}
                    autoFocus
                  />
                  <div className="us-model-list">
                    {surfaceModels.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className="us-pop-item"
                        data-selected={m.id === modelId}
                        onClick={() => {
                          setModel(m.id);
                          setMenu(null);
                          setModelSearch("");
                        }}
                      >
                        <span>{m.label}</span>
                        <span className="us-model-slug">{m.openrouterId}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Resolution Pill Popover */}
            {resField && resField.type === "enum" && (
              <div className="us-pop-wrap">
                <button
                  type="button"
                  className="us-param-pill"
                  data-open={menu === "resolution"}
                  aria-expanded={menu === "resolution"}
                  onClick={() => setMenu(menu === "resolution" ? null : "resolution")}
                >
                  <span>◈</span>
                  <span>{String(resolvedSettings.resolution)}</span>
                </button>
                {menu === "resolution" && (
                  <div className="us-popover us-popover-up us-param-popover">
                    <div className="us-model-list">
                      {resField.values.map((val) => {
                        const active = String(resolvedSettings.resolution) === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            className="us-pop-item"
                            data-selected={active}
                            onClick={() => {
                              setSetting(modelId, { resolution: val });
                              setMenu(null);
                            }}
                          >
                            <span>{val}</span>
                            {active && <span className="us-model-slug">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Aspect Ratio Pill Popover */}
            {aspectField && aspectField.type === "enum" && (
              <div className="us-pop-wrap">
                <button
                  type="button"
                  className="us-param-pill"
                  data-open={menu === "aspectRatio"}
                  aria-expanded={menu === "aspectRatio"}
                  onClick={() => setMenu(menu === "aspectRatio" ? null : "aspectRatio")}
                >
                  <span>▭</span>
                  <span>{String(resolvedSettings.aspectRatio)}</span>
                </button>
                {menu === "aspectRatio" && (
                  <div className="us-popover us-popover-up us-param-popover">
                    <div className="us-model-list">
                      {aspectField.values.map((val) => {
                        const active = String(resolvedSettings.aspectRatio) === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            className="us-pop-item"
                            data-selected={active}
                            onClick={() => {
                              setSetting(modelId, { aspectRatio: val });
                              setMenu(null);
                            }}
                          >
                            <span>{val}</span>
                            {active && <span className="us-model-slug">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Duration Pill Popover */}
            {durField && durField.type === "range" && (
              <div className="us-pop-wrap">
                <button
                  type="button"
                  className="us-param-pill"
                  data-open={menu === "duration"}
                  aria-expanded={menu === "duration"}
                  onClick={() => setMenu(menu === "duration" ? null : "duration")}
                >
                  <span>⏱</span>
                  <span>{String(resolvedSettings.duration)}s</span>
                </button>
                {menu === "duration" && (
                  <div className="us-popover us-popover-up us-param-popover">
                    <div className="us-model-list">
                      {durationChoices.map((choice) => {
                        const active = choice.supported && Number(resolvedSettings.duration) === choice.seconds;
                        const disabled = !choice.supported && !choice.switchToModel;
                        return (
                          <button
                            key={choice.seconds}
                            type="button"
                            className="us-pop-item"
                            data-selected={active}
                            disabled={disabled}
                            title={
                              choice.switchToModel
                                ? `${choice.seconds}s (${choice.switchToModel.label})`
                                : undefined
                            }
                            onClick={() => selectDuration(choice)}
                          >
                            <span>{choice.seconds}s</span>
                            {active ? (
                              <span className="us-model-slug">✓</span>
                            ) : choice.switchToModel ? (
                              <span className="us-model-slug">{choice.switchToModel.label}</span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Audio Toggle Pill */}
            {audioField && audioField.type === "boolean" && (
              <button
                type="button"
                className="us-param-pill"
                data-on={resolvedSettings.generateAudio === true}
                onClick={() =>
                  setSetting(modelId, { generateAudio: !(resolvedSettings.generateAudio === true) })
                }
              >
                <span>{resolvedSettings.generateAudio ? "🔊" : "🔇"}</span>
                <span>{resolvedSettings.generateAudio ? t.composer.audioOn : t.composer.audioOff}</span>
              </button>
            )}

            {/* Batch Counter */}
            <div className="us-batch-pill">
              <button type="button" onClick={() => setBatch(Math.max(1, batch - 1))}>
                −
              </button>
              <span>
                {batch}/{MAX_BATCH}
              </span>
              <button type="button" onClick={() => setBatch(Math.min(MAX_BATCH, batch + 1))}>
                +
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
