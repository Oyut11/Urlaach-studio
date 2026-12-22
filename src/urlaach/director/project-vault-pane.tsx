"use client";

import { useState } from "react";

import { ACCEPT_UPLOAD_ATTR } from "@/generation/file-safety";
import type { ElementKind, StudioElement } from "@/generation/stores/elements";
import type { StoryboardShot } from "@/generation/stores/storyboard";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";

import { saveFile } from "../download";
import { CheckIcon, CloseIcon, ImageIcon } from "../icons";

export function ProjectVaultPane(props: {
  mn: boolean;
  projectName: string;
  styleNote?: string;
  isBusy: boolean;
  projectElements: readonly StudioElement[];
  missingElementCount: number;
  renderedClips: readonly StoryboardShot[];
  keyframes: readonly StoryboardShot[];
  voices: readonly StoryboardShot[];
  onAddElement: (el: {
    kind: ElementKind;
    name: string;
    description: string;
    imageUrl?: string;
  }) => void;
  onGenerateMissingSheets: () => void;
  onSelectShot: (shotId: string) => void;
  onScanStatus: (phase: UploadScanPhase) => void;
  onCollapse?: () => void;
}) {
  const {
    mn,
    projectName,
    styleNote,
    isBusy,
    projectElements,
    missingElementCount,
    renderedClips,
    keyframes,
    voices,
    onAddElement,
    onGenerateMissingSheets,
    onSelectShot,
    onScanStatus,
    onCollapse,
  } = props;

  const [rightTab, setRightTab] = useState<"elements" | "vault">("elements");
  const [addingEl, setAddingEl] = useState(false);
  const [elKind, setElKind] = useState<ElementKind>("character");
  const [elName, setElName] = useState("");
  const [elDesc, setElDesc] = useState("");
  const [elImage, setElImage] = useState<string | undefined>(undefined);

  function handleSaveElement(e: React.FormEvent) {
    e.preventDefault();
    if (!elName.trim()) return;
    onAddElement({
      kind: elKind,
      name: elName.trim(),
      description: elDesc.trim(),
      imageUrl: elImage,
    });
    setElName("");
    setElDesc("");
    setElImage(undefined);
    setAddingEl(false);
  }

  async function handleElementFileUpload(file: File) {
    try {
      const up = await uploadMedia(file, { onScanStatus });
      if (up.url) setElImage(up.url);
    } catch {
      // Surfacing handled globally
    }
  }

  return (
    <aside className="ds-right-pane" aria-label={mn ? "Дүр, орчин ба төслийн сан" : "Project Assets"}>
      <div className="ds-right-tabs-bar">
        <div className="ds-right-tabs">
          <button
            type="button"
            className="ds-rtab"
            data-active={rightTab === "elements"}
            onClick={() => setRightTab("elements")}
          >
            {mn ? `Дүр ба орчин (${projectElements.length})` : `Elements (${projectElements.length})`}
          </button>
          <button
            type="button"
            className="ds-rtab"
            data-active={rightTab === "vault"}
            onClick={() => setRightTab("vault")}
          >
            {mn ? `Төслийн сан (${renderedClips.length})` : `Project Clips (${renderedClips.length})`}
          </button>
        </div>
        {onCollapse && (
          <button
            type="button"
            className="ds-collapse-btn"
            onClick={onCollapse}
            title={mn ? "Самбарыг нуух" : "Hide panel"}
            aria-label={mn ? "Самбарыг нуух" : "Hide panel"}
          >
            <CloseIcon size={12} />
          </button>
        )}
      </div>

      {rightTab === "elements" ? (
        <div className="ds-right-body">
          <div className="ds-vault-proj-head">
            <span className="ds-vault-lbl">
              {mn ? "Төсөл:" : "Project:"} <strong>{projectName}</strong>
            </span>
          </div>

          <div className="ds-right-actions">
            <button
              type="button"
              className="ds-mini-btn ds-mini-white"
              onClick={() => setAddingEl((v) => !v)}
            >
              + {mn ? "Шинэ дүр, орчин" : "Add Element"}
            </button>
            {missingElementCount > 0 && (
              <button
                type="button"
                className="ds-mini-btn ds-mini-accent"
                disabled={isBusy}
                onClick={onGenerateMissingSheets}
              >
                {mn
                  ? `Лавлах зураг (${missingElementCount})`
                  : `Generate Sheets (${missingElementCount})`}
              </button>
            )}
          </div>

          {addingEl && (
            <form className="ds-add-el-form" onSubmit={handleSaveElement}>
              <select
                className="ds-select"
                value={elKind}
                onChange={(e) => setElKind(e.target.value as ElementKind)}
              >
                <option value="character">{mn ? "Дүр" : "Character"}</option>
                <option value="location">{mn ? "Орчин" : "Location"}</option>
                <option value="prop">{mn ? "Эд зүйлс" : "Prop"}</option>
                <option value="brand">{mn ? "Брэнд" : "Brand"}</option>
                <option value="style">{mn ? "Хэв маяг" : "Style"}</option>
                <option value="narrator">{mn ? "Өгүүлэгч" : "Narrator"}</option>
              </select>
              <input
                type="text"
                className="ds-input"
                value={elName}
                onChange={(e) => setElName(e.target.value)}
                placeholder={mn ? "Нэр (ж.нь: Гол баатар)" : "Name"}
                required
              />
              <textarea
                rows={2}
                className="ds-input"
                value={elDesc}
                onChange={(e) => setElDesc(e.target.value)}
                placeholder={mn ? "Гадаад төрх, хувцас, гэрэлтүүлэг..." : "Visual traits, wardrobe..."}
              />
              <label className="ds-upload-lbl">
                <input
                  type="file"
                  accept={ACCEPT_UPLOAD_ATTR}
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleElementFileUpload(f);
                  }}
                />
                <span>
                  {elImage
                    ? mn
                      ? "✓ Лавлах зураг орсон"
                      : "✓ Reference uploaded"
                    : mn
                      ? "Лавлах зураг оруулах"
                      : "Upload reference"}
                </span>
              </label>
              <div className="ds-add-el-foot">
                <button type="submit" className="ds-mini-btn ds-mini-accent">
                  {mn ? "Хадгалах" : "Save"}
                </button>
                <button
                  type="button"
                  className="ds-mini-btn"
                  onClick={() => setAddingEl(false)}
                >
                  {mn ? "Болих" : "Cancel"}
                </button>
              </div>
            </form>
          )}

          {styleNote && (
            <div className="ds-style-card">
              <span className="ds-style-lbl">
                {mn ? "Төслийн нэгдсэн хэв маяг" : "Locked Visual Style"}
              </span>
              <p>{styleNote}</p>
            </div>
          )}

          <div className="ds-el-list">
            {projectElements.length === 0 ? (
              <p className="ds-empty-note">
                {mn
                  ? "Дүр, орчин, брэндээ энд нэмснээр бүх үзэгдэлд нэгдмэл хэвээр хадгалагдана."
                  : "Add characters, locations, or props here to keep every scene consistent."}
              </p>
            ) : (
              projectElements.map((el) => (
                <div key={el.id} className="ds-el-card">
                  <div className="ds-el-thumb">
                    {el.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={el.imageUrl} alt={el.name} />
                    ) : (
                      <ImageIcon size={16} />
                    )}
                  </div>
                  <div className="ds-el-info">
                    <div className="ds-el-top">
                      <strong>{el.name}</strong>
                      <span className="ds-el-handle">@{el.handle}</span>
                    </div>
                    <span className="ds-el-kind">
                      {el.kind === "character"
                        ? mn ? "Дүр" : "Character"
                        : el.kind === "location"
                          ? mn ? "Орчин" : "Location"
                          : el.kind === "prop"
                            ? mn ? "Эд зүйлс" : "Prop"
                            : el.kind === "brand"
                              ? mn ? "Брэнд" : "Brand"
                              : el.kind === "narrator"
                                ? mn ? "Өгүүлэгч" : "Narrator"
                                : mn ? "Хэв маяг" : "Style"}
                    </span>
                    {el.description && <p className="ds-el-desc">{el.description}</p>}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="ds-right-body">
          <div className="ds-vault-section">
            <span className="ds-vault-lbl">
              {mn ? `Видео клипүүд (${renderedClips.length})` : `Video Clips (${renderedClips.length})`}
            </span>
            {renderedClips.length === 0 ? (
              <p className="ds-empty-note">
                {mn
                  ? "Энэ төсөлд үүссэн бүх клипүүд энд автоматаар хадгалагдана."
                  : "All rendered clips for this project are saved here automatically."}
              </p>
            ) : (
              <div className="ds-vault-grid">
                {renderedClips.map((clip, i) => (
                  <div
                    key={clip.id}
                    className="ds-vault-item"
                    onClick={() => onSelectShot(clip.id)}
                  >
                    <video src={clip.videoUrl} poster={clip.keyframeUrl} muted playsInline />
                    <div className="ds-vault-meta">
                      <span>
                        {String(i + 1).padStart(2, "0")} · {clip.duration}
                        {mn ? "с" : "s"}
                      </span>
                      <button
                        type="button"
                        className="ds-ghost-icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (clip.videoUrl) {
                            void saveFile(clip.videoUrl, `${projectName}-clip-${i + 1}.mp4`);
                          }
                        }}
                        title={mn ? "Татах" : "Download"}
                      >
                        ↓
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ds-vault-section">
            <span className="ds-vault-lbl">
              {mn ? `Гол зургууд (${keyframes.length})` : `Keyframes (${keyframes.length})`}
            </span>
            <div className="ds-vault-grid">
              {keyframes.map((kf, i) => (
                <div key={kf.id} className="ds-vault-item" onClick={() => onSelectShot(kf.id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={kf.keyframeUrl} alt={kf.title} />
                  <div className="ds-vault-meta">
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    {kf.keyframeApproved && <CheckIcon size={10} />}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {voices.length > 0 && (
            <div className="ds-vault-section">
              <span className="ds-vault-lbl">
                {mn ? `Дуу хоолой (${voices.length})` : `Voiceovers (${voices.length})`}
              </span>
              <div className="ds-voice-list">
                {voices.map((v) => (
                  <div key={v.id} className="ds-voice-row">
                    <span>{v.title}</span>
                    <audio src={v.voiceAudioUrl} controls preload="none" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
