"use client";

import { useMemo, useRef, useState } from "react";

import { auditMongolianLine, checkSyllableFit } from "@/audio/mongolian-guard";
import { DEFAULT_TTS_MODEL_ID, TTS_MODELS, getTTSModel } from "@/audio/tts-models";
import { ACTING_STATES, VOICE_CAST } from "@/audio/voice-cast";
import { MODELS, getModel, parseSettings, type Surface } from "@/generation/catalog";
import {
  buildDurationSwitchPatch,
  getVideoDurationChoices,
} from "@/generation/catalog/openrouter-models";
import { estimateGenerationCostUsd, formatUsd } from "@/generation/pricing";
import { useActive } from "@/generation/stores/active";
import {
  useCinema,
  type CameraPreset,
  type ColorPalettePreset,
  type LightingPreset,
} from "@/generation/stores/cinema";
import { useImageMedia, useVideoMedia } from "@/generation/stores/media";
import { useImagePrompt, useVideoPrompt } from "@/generation/stores/prompt";
import { useSettings } from "@/generation/stores/settings";
import { useWorkspace } from "@/generation/stores/workspace";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

import { saveFile } from "./download";
import { ModelPopover } from "./model-popover";
import { ChatView, ElementsView, ProjectBriefView } from "./studio-views";

export function MediaStudioView({
  surface,
  busy,
  onGenerate,
  onScanStatus,
  rightGallery,
}: {
  surface: Surface;
  busy: boolean;
  onGenerate: () => void;
  onScanStatus: (phase: UploadScanPhase) => void;
  rightGallery: React.ReactNode;
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";

  const activeSurface = useActive((s) => s.surface);
  const modelId = useActive((s) => s.model);
  const setModel = useActive((s) => s.setModel);
  const batch = useActive((s) => s.batch);

  const effectiveModelId = useMemo(() => {
    if (activeSurface === surface) return modelId;
    return MODELS.find((m) => m.surface === surface)?.id ?? modelId;
  }, [activeSurface, modelId, surface]);

  const model = getModel(effectiveModelId);
  const rawSettings = useSettings((s) => s.byModel[effectiveModelId]);
  const setSetting = useSettings((s) => s.set);
  const resolved = useMemo(() => parseSettings(model, rawSettings ?? {}), [model, rawSettings]);
  const estCost = useMemo(
    () => estimateGenerationCostUsd(effectiveModelId, resolved, batch),
    [effectiveModelId, resolved, batch],
  );

  const imgPrompt = useImagePrompt((s) => s.text);
  const setImgPrompt = useImagePrompt((s) => s.setText);
  const vidPrompt = useVideoPrompt((s) => s.text);
  const setVidPrompt = useVideoPrompt((s) => s.setText);
  const prompt = surface === "video" ? vidPrompt : imgPrompt;
  const setPrompt = surface === "video" ? setVidPrompt : setImgPrompt;

  const imgMedia = useImageMedia((s) => s.items);
  const addImgMedia = useImageMedia((s) => s.add);
  const removeImgMedia = useImageMedia((s) => s.remove);
  const vidMedia = useVideoMedia((s) => s.items);
  const addVidMedia = useVideoMedia((s) => s.add);
  const removeVidMedia = useVideoMedia((s) => s.remove);

  const camera = useCinema((s) => s.camera);
  const lighting = useCinema((s) => s.lighting);
  const colorPalette = useCinema((s) => s.colorPalette);
  const setPreset = useCinema((s) => s.setPreset);

  const firstRef = useRef<HTMLInputElement>(null);
  const lastRef = useRef<HTMLInputElement>(null);
  const imgUploadRef = useRef<HTMLInputElement>(null);

  const startFrame = vidMedia.find((m) => m.role === "start");
  const endFrame = vidMedia.find((m) => m.role === "end");

  function ensureSurfaceSelected() {
    if (activeSurface !== surface) {
      setModel(effectiveModelId);
    }
  }

  async function uploadFrame(file: File, role: "start" | "end" | "reference") {
    try {
      const { url } = await uploadMedia(file, { onScanStatus });
      if (surface === "video") {
        const prev = vidMedia.find((m) => m.role === role);
        if (prev) removeVidMedia(prev.id);
        addVidMedia({ id: `${role}-${Date.now().toString(36)}`, url, role });
      } else {
        addImgMedia({ id: `ref-${Date.now().toString(36)}`, url, role: "reference" });
      }
    } catch {
      // Surfacing handled by scan banner
    }
  }

  const aspectField = model.settings.aspectRatio;
  const resField = model.settings.resolution;
  const durField = model.settings.duration;
  const audioField = model.settings.generateAudio;

  return (
    <div className="kl-split-studio">
      <div className="kl-studio-form">
        <div className="kl-studio-head">
          <h2 className="kl-studio-title">
            {surface === "video" ? t.hub.modeVideo : t.hub.modeImage}
          </h2>
          <p className="kl-studio-sub">
            {surface === "video" ? t.hub.modeVideoDesc : t.hub.modeImageDesc}
          </p>
        </div>

        {/* Kling Model Selector */}
        <div className="kl-field">
          <span className="kl-field-lbl">{mn ? "Загвар" : "Model"}</span>
          <ModelPopover
            surface={surface}
            modelId={effectiveModelId}
            onSelect={(id) => setModel(id)}
            direction="down"
          />
        </div>

        {/* First / Last Frame or Reference Upload */}
        <div className="kl-field">
          <span className="kl-field-lbl">
            {surface === "video"
              ? `${t.hub.firstFrame} / ${t.hub.lastFrame}`
              : t.composer.references}
          </span>
          {surface === "video" ? (
            <div className="kl-frame-pair">
              <input
                ref={firstRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void uploadFrame(f, "start");
                }}
              />
              <button
                type="button"
                className="kl-frame-slot"
                data-filled={Boolean(startFrame)}
                onClick={() => firstRef.current?.click()}
              >
                {startFrame ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={startFrame.url} alt={t.hub.firstFrame} width={88} height={68} />
                ) : (
                  <span>+ {t.hub.firstFrame}</span>
                )}
              </button>

              <input
                ref={lastRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void uploadFrame(f, "end");
                }}
              />
              <button
                type="button"
                className="kl-frame-slot"
                data-filled={Boolean(endFrame)}
                onClick={() => lastRef.current?.click()}
              >
                {endFrame ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={endFrame.url} alt={t.hub.lastFrame} width={88} height={68} />
                ) : (
                  <span>+ {t.hub.lastFrame}</span>
                )}
              </button>
            </div>
          ) : (
            <div className="kl-ref-row">
              <input
                ref={imgUploadRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void uploadFrame(f, "reference");
                }}
              />
              <button
                type="button"
                className="kl-frame-slot kl-ref-slot"
                onClick={() => imgUploadRef.current?.click()}
              >
                + {t.hub.attachRef}
              </button>
              {imgMedia.map((item) => (
                <div key={item.id} className="kl-ref-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.url} alt="Reference" width={54} height={54} />
                  <button
                    type="button"
                    className="kl-ref-x"
                    aria-label="Remove reference"
                    onClick={() => removeImgMedia(item.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Prompt */}
        <div className="kl-field">
          <label className="kl-field-lbl" htmlFor="kl-studio-prompt">
            {mn ? "Үзэгдлийн тайлбар" : "Scene description"}
          </label>
          <textarea
            id="kl-studio-prompt"
            rows={4}
            className="kl-input-area"
            placeholder={t.hub.promptPlaceholderTool}
            value={prompt}
            onChange={(e) => {
              ensureSurfaceSelected();
              setPrompt(e.target.value);
            }}
          />
        </div>

        {/* Camera / Lighting / Color Palette */}
        <div className="kl-field-grid">
          <label className="kl-field">
            <span className="kl-field-lbl">{t.composer.camera}</span>
            <select
              className="kl-select"
              value={camera}
              onChange={(e) => setPreset("camera", e.target.value as CameraPreset)}
            >
              {(Object.keys(t.presets.camera) as CameraPreset[]).map((k) => (
                <option key={k} value={k}>
                  {t.presets.camera[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="kl-field">
            <span className="kl-field-lbl">{t.composer.lighting}</span>
            <select
              className="kl-select"
              value={lighting}
              onChange={(e) => setPreset("lighting", e.target.value as LightingPreset)}
            >
              {(Object.keys(t.presets.lighting) as LightingPreset[]).map((k) => (
                <option key={k} value={k}>
                  {t.presets.lighting[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="kl-field">
            <span className="kl-field-lbl">{t.composer.colorPalette}</span>
            <select
              className="kl-select"
              value={colorPalette}
              onChange={(e) => setPreset("colorPalette", e.target.value as ColorPalettePreset)}
            >
              {(Object.keys(t.presets.colorPalette) as ColorPalettePreset[]).map((k) => (
                <option key={k} value={k}>
                  {t.presets.colorPalette[k]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Output Settings */}
        <div className="kl-field-grid">
          {aspectField?.type === "enum" && (
            <label className="kl-field">
              <span className="kl-field-lbl">{t.brief.aspectRatio}</span>
              <select
                className="kl-select"
                value={String(resolved.aspectRatio ?? "")}
                onChange={(e) => setSetting(effectiveModelId, { aspectRatio: e.target.value })}
              >
                {aspectField.values.map((val) => (
                  <option key={val} value={val}>
                    {val}
                  </option>
                ))}
              </select>
            </label>
          )}
          {resField?.type === "enum" && (
            <label className="kl-field">
              <span className="kl-field-lbl">{mn ? "Нягтаршил" : "Resolution"}</span>
              <select
                className="kl-select"
                value={String(resolved.resolution ?? "")}
                onChange={(e) => setSetting(effectiveModelId, { resolution: e.target.value })}
              >
                {resField.values.map((val) => (
                  <option key={val} value={val}>
                    {val}
                  </option>
                ))}
              </select>
            </label>
          )}
          {durField?.type === "range" && (
            <label className="kl-field">
              <span className="kl-field-lbl">{t.brief.targetDuration}</span>
              <select
                className="kl-select"
                value={String(resolved.duration ?? durField.min)}
                onChange={(e) => {
                  const sec = Number(e.target.value);
                  const choice = getVideoDurationChoices(effectiveModelId).find(
                    (c) => c.seconds === sec,
                  );
                  if (choice && !choice.supported && choice.switchToModel) {
                    const tid = choice.switchToModel.id;
                    setModel(tid);
                    setSetting(tid, buildDurationSwitchPatch(tid, sec, resolved));
                  } else {
                    setSetting(effectiveModelId, { duration: sec });
                  }
                }}
              >
                {getVideoDurationChoices(effectiveModelId).map((choice) => (
                  <option key={choice.seconds} value={choice.seconds}>
                    {choice.seconds} {mn ? "сек" : "s"}
                    {choice.switchToModel ? ` (${choice.switchToModel.label})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {audioField?.type === "boolean" && (
            <label className="kl-field">
              <span className="kl-field-lbl">{t.hub.navAudio}</span>
              <button
                type="button"
                className="kl-pill-btn"
                data-open={Boolean(resolved.generateAudio)}
                onClick={() =>
                  setSetting(effectiveModelId, { generateAudio: !Boolean(resolved.generateAudio) })
                }
              >
                {resolved.generateAudio ? t.composer.audioOn : t.composer.audioOff}
              </button>
            </label>
          )}
        </div>

        <button
          type="button"
          className="kl-generate-cta kl-cta-full"
          disabled={busy || !prompt.trim()}
          onClick={() => {
            ensureSurfaceSelected();
            onGenerate();
          }}
        >
          {estCost !== null && <span className="kl-cta-cost cm-mono">{formatUsd(estCost)}</span>}
          <span>{busy ? t.composer.generating : t.hub.generateNow}</span>
        </button>
      </div>

      {/* Right Live Gallery Pane */}
      <div className="kl-studio-gallery">
        <div className="kl-gallery-pane-head">{t.hub.gallerySideTitle}</div>
        {rightGallery}
      </div>
    </div>
  );
}

type VoiceTake = {
  id: string;
  url: string;
  text: string;
  actorName: string;
  durationSec: number | null;
  cached: boolean;
};

export function VoiceStudioView() {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";

  const [actorId, setActorId] = useState(VOICE_CAST[0]!.id);
  const [stateId, setStateId] = useState(ACTING_STATES[0]!.id);
  const [ttsModelId, setTtsModelId] = useState(DEFAULT_TTS_MODEL_ID);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [takes, setTakes] = useState<VoiceTake[]>([]);

  const activeTtsModel = useMemo(() => getTTSModel(ttsModelId), [ttsModelId]);

  const fit = useMemo(() => checkSyllableFit(text, 6), [text]);
  const findings = useMemo(() => auditMongolianLine(text), [text]);

  const presets = [
    {
      label: t.hub.voicePresetPodcast,
      text: "Сайн байна уу, өнөөдрийн дугаарт тавтай морил. Бид энэ удаа бүтээлч санааг бодит болгох тухай ярилцана.",
    },
    {
      label: t.hub.voicePresetProduct,
      text: "Өдөр бүрийг илүү хялбар болгох шинэ шийдэлтэй танилцаарай. Ердөө ганц минутад бэлэн.",
    },
    {
      label: t.hub.voicePresetAd,
      text: "Өглөө бүрийн дулаан амт. Таны өдрийг шинэ эрч хүчээр эхлүүлнэ.",
    },
    {
      label: t.hub.voicePresetBrand,
      text: "Бид чанар, итгэл, сэтгэлийн нарийн мэдрэмжийг бүтээл бүртээ шингээдэг.",
    },
  ];

  async function synthesize() {
    const clean = text.trim();
    if (!clean) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: clean,
          voiceActorId: actorId,
          actingStateId: stateId,
          provider: activeTtsModel.provider,
          model: activeTtsModel.id,
        }),
      });
      const data = (await res.json()) as {
        url?: string;
        durationSec?: number | null;
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !data.url) throw new Error(data.error || "TTS synthesis failed");
      const actor = VOICE_CAST.find((a) => a.id === actorId);
      setTakes((prev) => [
        {
          id: `take-${Date.now().toString(36)}`,
          url: data.url!,
          text: clean,
          actorName: `${actor ? (mn ? actor.labelMn : actor.labelEn) : mn ? "Дуу хоолой" : "Voice"} · ${activeTtsModel.label}`,
          durationSec: data.durationSec ?? null,
          cached: Boolean(data.cached),
        },
        ...prev,
      ]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Voice synthesis failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="kl-split-studio">
      <div className="kl-studio-form">
        <div className="kl-studio-head">
          <h2 className="kl-studio-title">{t.hub.voiceStudioTitle}</h2>
          <p className="kl-studio-sub">{t.hub.voiceStudioSub}</p>
        </div>

        <div className="kl-preset-row kl-preset-left">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              className="kl-preset-pill"
              onClick={() => setText(p.text)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="kl-field">
          <div className="kl-field-row-head">
            <span className="kl-field-lbl">{mn ? "Дуу хоолойн загвар" : "Voice Model"}</span>
            <span className="kl-tts-provider-pill">
              {activeTtsModel.provider === "elevenlabs" ? "ElevenLabs" : "OpenRouter / Gemini"}
            </span>
          </div>
          <div className="kl-tts-grid" role="radiogroup" aria-label={mn ? "Дуу хоолойн загвар" : "TTS model"}>
            {TTS_MODELS.map((m) => {
              const selected = m.id === ttsModelId;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className="kl-tts-card"
                  data-selected={selected}
                  onClick={() => setTtsModelId(m.id)}
                >
                  <div className="kl-tts-card-top">
                    <strong className="kl-tts-name">{m.label}</strong>
                    <span className="kl-tts-tag" data-rec={Boolean(m.recommended)}>
                      {mn ? m.tagMn : m.tagEn}
                    </span>
                  </div>
                  <span className="kl-tts-desc">{mn ? m.descMn : m.descEn}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="kl-field-grid">
          <label className="kl-field">
            <span className="kl-field-lbl">{t.hub.voiceActorLabel}</span>
            <select
              className="kl-select"
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
            >
              {VOICE_CAST.map((a) => (
                <option key={a.id} value={a.id}>
                  {mn ? a.labelMn : a.labelEn}
                </option>
              ))}
            </select>
          </label>
          <label className="kl-field">
            <span className="kl-field-lbl">{t.hub.voiceStateLabel}</span>
            <select
              className="kl-select"
              value={stateId}
              onChange={(e) => setStateId(e.target.value)}
            >
              {ACTING_STATES.map((st) => (
                <option key={st.id} value={st.id}>
                  {mn ? st.labelMn : st.labelEn}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="kl-field">
          <div className="kl-field-row-head">
            <label className="kl-field-lbl" htmlFor="kl-voice-text">
              {t.hub.voiceTextLabel}
            </label>
            <span className="cm-mono kl-char-count">
              {text.length}/2400 · ~{fit.estimatedDurationSec.toFixed(1)}
              {mn ? "с" : "s"}
            </span>
          </div>
          <textarea
            id="kl-voice-text"
            rows={5}
            className="kl-input-area"
            placeholder={t.hub.voiceTextPlaceholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {findings.length > 0 && (
            <div className="kl-style-tips">
              {findings.map((f, i) => (
                <div key={i} className="kl-style-tip">
                  {mn ? f.messageMn : f.messageEn}
                </div>
              ))}
            </div>
          )}
        </div>

        {error && (
          <div className="kl-inline-err" role="alert">
            {error}
          </div>
        )}

        <button
          type="button"
          className="kl-generate-cta kl-cta-full"
          disabled={busy || !text.trim()}
          onClick={() => void synthesize()}
        >
          <span>{busy ? t.canvas.voiceMaking : t.canvas.voiceAdd}</span>
        </button>
      </div>

      <div className="kl-studio-gallery">
        <div className="kl-gallery-pane-head">{t.hub.voiceTakesTitle}</div>
        {takes.length === 0 ? (
          <div className="kl-empty-pane">{t.hub.voiceTakesEmpty}</div>
        ) : (
          <div className="kl-takes-list">
            {takes.map((tk) => (
              <div key={tk.id} className="kl-take-card">
                <div className="kl-take-head">
                  <span className="kl-take-actor">{tk.actorName}</span>
                  <span className="cm-mono kl-take-meta">
                    {tk.durationSec ? `${tk.durationSec}s` : ""}
                    {tk.cached ? ` · ${t.storyboard.voiceCached}` : ""}
                  </span>
                </div>
                <p className="kl-take-text">“{tk.text}”</p>
                <audio className="cm-audio" controls preload="metadata" src={tk.url} />
                <div className="kl-take-actions">
                  <button
                    type="button"
                    className="kl-pill-btn"
                    onClick={() => void saveFile(tk.url, `${tk.id}.wav`)}
                  >
                    {t.topbar.export} WAV
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatSplitView({ rightGallery }: { rightGallery: React.ReactNode }) {
  const t = useT();
  return (
    <div className="kl-split-studio">
      <div className="kl-studio-form kl-chat-pane">
        <ChatView />
      </div>
      <div className="kl-studio-gallery">
        <div className="kl-gallery-pane-head">{t.hub.gallerySideTitle}</div>
        {rightGallery}
      </div>
    </div>
  );
}

export function BrandKitView() {
  const t = useT();
  const setSection = useWorkspace((s) => s.setSection);
  return (
    <div className="kl-page-pad">
      <div className="kl-page-head">
        <div>
          <h2 className="kl-studio-title">{t.hub.brandKitTitle}</h2>
          <p className="kl-studio-sub">{t.hub.brandKitSub}</p>
        </div>
        <button
          type="button"
          className="kl-generate-cta"
          onClick={() => setSection("canvas")}
        >
          {t.hub.openCanvas}
        </button>
      </div>
      <ProjectBriefView />
    </div>
  );
}

export function CharactersHubView() {
  return (
    <div className="kl-page-pad">
      <ElementsView />
    </div>
  );
}
