"use client";

import type { StoryboardShot } from "@/generation/stores/storyboard";

import { CheckIcon, CloseIcon, ImageIcon, VideoIcon } from "../icons";

export function SceneCommentDock(props: {
  mn: boolean;
  shot: StoryboardShot;
  commentText: string;
  revisingShot: boolean;
  isBusy: boolean;
  onCommentChange: (v: string) => void;
  onSubmitComment: () => void;
  onApproveFrame: () => void;
  onRerenderFrame: () => void;
  onRenderClip: () => void;
  onClose: () => void;
}) {
  const {
    mn,
    shot,
    commentText,
    revisingShot,
    isBusy,
    onCommentChange,
    onSubmitComment,
    onApproveFrame,
    onRerenderFrame,
    onRenderClip,
    onClose,
  } = props;

  return (
    <div className="ds-comment-dock" role="region" aria-label={mn ? "Үзэгдэл засварлах" : "Edit scene"}>
      <div className="ds-comment-head">
        <div className="ds-comment-meta">
          <strong>{shot.title}</strong>
          <span>
            {shot.duration}
            {mn ? "с" : "s"}
          </span>
        </div>
        <div className="ds-comment-actions">
          {shot.keyframeUrl && !shot.keyframeApproved && (
            <button type="button" className="ds-mini-btn ds-mini-white" onClick={onApproveFrame}>
              <CheckIcon size={11} />
              <span>{mn ? "Гол зураг батлах" : "Approve Frame"}</span>
            </button>
          )}
          <button
            type="button"
            className="ds-mini-btn"
            disabled={isBusy}
            onClick={onRerenderFrame}
          >
            <ImageIcon size={11} />
            <span>{mn ? "Зураг дахин үүсгэх" : "Re-render Frame"}</span>
          </button>
          <button
            type="button"
            className="ds-mini-btn ds-mini-accent"
            disabled={isBusy || !shot.keyframeApproved || !shot.keyframeUrl}
            onClick={onRenderClip}
            title={
              !shot.keyframeApproved
                ? mn
                  ? "Эхлээд гол зургийг батална уу"
                  : "Approve keyframe first"
                : undefined
            }
          >
            <VideoIcon size={11} />
            <span>{mn ? "Клип үүсгэх" : "Render Clip"}</span>
          </button>
          <button
            type="button"
            className="ds-ghost-icon"
            onClick={onClose}
            aria-label={mn ? "Хаах" : "Close"}
          >
            <CloseIcon size={13} />
          </button>
        </div>
      </div>

      <div className="ds-comment-form">
        <input
          type="text"
          className="ds-comment-input"
          value={commentText}
          onChange={(e) => onCommentChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onSubmitComment();
            }
          }}
          placeholder={
            mn
              ? "Энэ кадрт юу өөрчлөх вэ? Жишээ: гэрлийг дулаан болго, камерыг ойртуул..."
              : "What should change in this exact frame or clip?"
          }
        />
        <button
          type="button"
          className="ds-assemble-btn"
          disabled={revisingShot || !commentText.trim()}
          onClick={onSubmitComment}
        >
          {revisingShot
            ? mn
              ? "Шинэчилж байна..."
              : "Updating..."
            : mn
              ? "Найруулагч руу илгээх"
              : "Apply Edit"}
        </button>
      </div>
    </div>
  );
}
