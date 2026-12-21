"use client";

import { useEffect, useRef, useState } from "react";

import {
  ACCEPT_AUDIO_ATTR,
  ACCEPT_DOCUMENT_ATTR,
  ACCEPT_IMAGE_ATTR,
  ACCEPT_UPLOAD_ATTR,
  ACCEPT_VIDEO_ATTR,
} from "@/generation/file-safety";
import { useLocale } from "@/i18n";

import { AudioIcon, ImageIcon, VideoIcon } from "./icons";

function FileDocIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 2h5.2L12.5 5.3V14H4V2z" />
      <path d="M9 2v3.5h3.5" />
      <path d="M6 8.5h4.2M6 11h3" />
    </svg>
  );
}

type AttachCategory = {
  id: "image" | "video" | "audio" | "document" | "all";
  accept: string;
  labelMn: string;
  labelEn: string;
  hintMn: string;
  hintEn: string;
};

const CATEGORIES: readonly AttachCategory[] = [
  {
    id: "image",
    accept: ACCEPT_IMAGE_ATTR,
    labelMn: "Зураг",
    labelEn: "Photos",
    hintMn: "PNG, JPG, WEBP, GIF",
    hintEn: "PNG, JPG, WEBP, GIF",
  },
  {
    id: "video",
    accept: ACCEPT_VIDEO_ATTR,
    labelMn: "Видео",
    labelEn: "Video",
    hintMn: "MP4, MOV, WEBM, MKV",
    hintEn: "MP4, MOV, WEBM, MKV",
  },
  {
    id: "audio",
    accept: ACCEPT_AUDIO_ATTR,
    labelMn: "Дуу, хөгжим",
    labelEn: "Audio",
    hintMn: "MP3, WAV, M4A, OGG",
    hintEn: "MP3, WAV, M4A, OGG",
  },
  {
    id: "document",
    accept: ACCEPT_DOCUMENT_ATTR,
    labelMn: "Баримт бичиг",
    labelEn: "Files & Docs",
    hintMn: "PDF, DOCX, MD, EPUB, TXT, SRT",
    hintEn: "PDF, DOCX, MD, EPUB, TXT, SRT",
  },
];

export function AttachmentMenuButton({
  onSelectFile,
  direction = "up",
  align = "left",
  size = "md",
  disabled = false,
}: {
  onSelectFile: (file: File) => void;
  direction?: "up" | "down";
  align?: "left" | "right";
  size?: "sm" | "md";
  disabled?: boolean;
}) {
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const [open, setOpen] = useState(false);
  const [accept, setAccept] = useState<string>(ACCEPT_UPLOAD_ATTR);
  const wrapRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(ev: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function pickCategory(catAccept: string) {
    setOpen(false);
    setAccept(catAccept);
    // Allow React to flush the accept attribute before opening the OS file picker
    window.setTimeout(() => {
      if (fileRef.current) {
        fileRef.current.accept = catAccept;
        fileRef.current.click();
      }
    }, 0);
  }

  return (
    <div ref={wrapRef} className="kl-pop-wrap oa-attach-wrap">
      <input
        ref={fileRef}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onSelectFile(f);
        }}
      />
      <button
        type="button"
        className={size === "sm" ? "oa-circle-btn oa-circle-btn-sm" : "oa-circle-btn"}
        aria-label={mn ? "Файл, медиа хавсаргах" : "Attach photo, video, audio, or file"}
        aria-expanded={open}
        aria-haspopup="menu"
        title={mn ? "Зураг, видео, дуу, файл хавсаргах" : "Attach media or documents"}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        <svg
          width={size === "sm" ? 14 : 16}
          height={size === "sm" ? 14 : 16}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="oa-attach-pop"
          data-dir={direction}
          data-align={align}
        >
          <div className="oa-attach-head">
            {mn ? "Хавсаргах төрөл сонгоно уу" : "Choose attachment type"}
          </div>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="menuitem"
              className="oa-attach-item"
              onClick={() => pickCategory(cat.accept)}
            >
              <span className="oa-attach-ico">
                {cat.id === "image" && <ImageIcon size={14} />}
                {cat.id === "video" && <VideoIcon size={14} />}
                {cat.id === "audio" && <AudioIcon size={14} />}
                {cat.id === "document" && <FileDocIcon size={14} />}
              </span>
              <span className="oa-attach-txt">
                <strong>{mn ? cat.labelMn : cat.labelEn}</strong>
                <span>{mn ? cat.hintMn : cat.hintEn}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
