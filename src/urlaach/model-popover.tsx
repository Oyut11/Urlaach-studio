"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { MODELS, getModel, parseSettings, type ModelEntry, type Surface } from "@/generation/catalog";
import { estimateGenerationCostUsd, formatUsd } from "@/generation/pricing";
import { useSettings } from "@/generation/stores/settings";
import { useLocale, useT } from "@/i18n";

import { ModelIcon } from "./model-icon";

function describeModel(m: ModelEntry, mn: boolean): string {
  const id = m.id.toLowerCase();
  if (m.surface === "video") {
    if (id.includes("kling")) return mn ? "Киноны дүрс ба жигд хөдөлгөөн" : "Cinematic motion & visuals";
    if (id.includes("veo")) return mn ? "Хурдан, тогтвортой кино клип" : "Fast, steady cinema clips";
    if (id.includes("seedance")) return mn ? "Өндөр хэмнэлтэй сурталчилгаа, рийл" : "Dynamic ads & social reels";
    if (id.includes("wan")) return mn ? "Уран сайхны дүрс, олон өнцөг" : "Expressive cinematic framing";
    if (id.includes("ltx")) return mn ? "Хурдан ноорог ба хэмнэлттэй клип" : "Fast & cost-efficient drafts";
    if (id.includes("minimax") || id.includes("hailuo")) return mn ? "Зөөлөн хөдөлгөөн, дүрийн илэрхийлэл" : "Smooth character motion";
    if (id.includes("pixverse")) return mn ? "Анимэ ба бүтээлч эффект" : "Stylized anime & VFX";
    if (id.includes("grok")) return mn ? "Дуу ба дүрс хосолсон клип" : "Audio-visual sync";
    return mn ? "Хөдөлгөөнт видео үүсгэнэ" : "High-quality video generation";
  }
  if (id.includes("flux")) return mn ? "Бодит мэт гэрэлтүүлэг, нарийн дүрс" : "Photorealistic lighting & detail";
  if (id.includes("ideogram")) return mn ? "Бичиг, постер, логонд төгс" : "Crisp text, posters & logos";
  if (id.includes("recraft")) return mn ? "Брэнд дизайн ба график зураг" : "Brand design & vector art";
  if (id.includes("seedream") || id.includes("soul")) return mn ? "Киноны гол зураг ба дүрийн төрх" : "Cinematic keyframes & portraits";
  if (id.includes("z-image") || id.includes("qwen")) return mn ? "Хурдан, хэмнэлттэй зураг" : "Fast & cost-efficient images";
  return mn ? "Өндөр нарийвчлалтай зураг" : "High-resolution image model";
}

export function ModelPopover({
  surface,
  modelId,
  onSelect,
  direction = "down",
}: {
  surface: Surface;
  modelId: string;
  onSelect: (id: string) => void;
  direction?: "up" | "down";
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const byModel = useSettings((s) => s.byModel);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);

  const current = getModel(modelId);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MODELS.filter(
      (m) =>
        m.surface === surface &&
        (!q || m.label.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)),
    );
  }, [surface, query]);

  return (
    <div className="kl-pop-wrap" ref={wrapRef}>
      <button
        type="button"
        className="kl-pill-btn"
        data-open={open}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="kl-model-dot">
          <ModelIcon modelId={current.id} size={15} />
        </span>
        <span className="kl-pill-label">{current.label}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d={open ? "m18 15-6-6-6 6" : "m6 9 6 6 6-6"} />
        </svg>
      </button>

      {open && (
        <div className={`kl-model-popover kl-pop-${direction}`} role="listbox" aria-label="Models">
          <div className="kl-model-search-wrap">
            <input
              type="text"
              className="kl-model-search"
              placeholder={t.hub.modelSearchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="kl-model-list">
            {list.map((m) => {
              const selected = m.id === modelId;
              const resolved = parseSettings(m, byModel[m.id] ?? {});
              const est = estimateGenerationCostUsd(m.id, resolved, 1);
              return (
                <button
                  key={m.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className="kl-model-row"
                  data-selected={selected}
                  onClick={() => {
                    onSelect(m.id);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  <span className="kl-model-badge">
                    <ModelIcon modelId={m.id} size={20} />
                  </span>
                  <span className="kl-model-info">
                    <span className="kl-model-name">{m.label}</span>
                    <span className="kl-model-desc">{describeModel(m, mn)}</span>
                  </span>
                  {est !== null && <span className="kl-model-cost cm-mono">{formatUsd(est)}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
