"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { clearPlatformCredentials, savePlatformCredentials } from "@/generation/actions";
import { useLocale } from "@/i18n";

import { CloseIcon } from "./icons";
import { OpenRouterSetupGuide } from "./openrouter-guide";

export function KeyModal({
  configured,
  onClose,
  onSaved,
  onCleared,
}: {
  configured: boolean;
  onClose: () => void;
  onSaved: () => void;
  onCleared: () => void;
}) {
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const ref = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(!configured);

  useEffect(() => {
    ref.current?.showModal();
    panelRef.current?.focus();
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await savePlatformCredentials({ api_key: apiKey });
      onSaved();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : mn
            ? "Түлхүүр хадгалж чадсангүй"
            : "Could not save the key",
      );
    } finally {
      setBusy(false);
    }
  }

  async function onClear() {
    setBusy(true);
    setError(null);
    try {
      await clearPlatformCredentials();
      setApiKey("");
      onCleared();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : mn
            ? "Түлхүүр устгаж чадсангүй"
            : "Could not remove the key",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="ohf-keys-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="ohf-dialog-panel ohf-keys-panel"
        style={{ maxWidth: showGuide ? 620 : undefined, maxHeight: "90vh", overflowY: "auto" }}
      >
        <div className="ohf-keys-head">
          <div>
            <div id="ohf-keys-title" className="ohf-keys-title">
              {mn ? "OpenRouter API түлхүүр" : "OpenRouter API key"}
            </div>
            <p className="ohf-keys-copy">
              {configured
                ? mn
                  ? "OpenRouter API түлхүүр идэвхтэй байна. Солих бол шинэ sk-or- түлхүүр оруулаарай."
                  : "An OpenRouter API key is active (browser cookie or local server config). Enter a new sk-or- key to override it in this browser."
                : mn
                  ? "Өөрийн OpenRouter API түлхүүрээ (sk-or-...) энд оруулна уу. Түлхүүр зөвхөн энэ хөтчийн httpOnly күүкид аюулгүй хадгалагдана."
                  : "Paste your OpenRouter API key (sk-or-...). It stays in an httpOnly cookie and is sent server-side as Authorization: Bearer. You can also set OPENROUTER_API_KEY in .env.local."}
            </p>
          </div>
          <button
            type="button"
            className="ohf-icon-btn"
            aria-label={mn ? "Хаах" : "Close"}
            onClick={onClose}
          >
            <CloseIcon size={13} />
          </button>
        </div>

        <form className="ohf-keys-form" onSubmit={(event) => void onSubmit(event)}>
          <label className="ohf-field">
            <div className="ohf-field-label">{mn ? "API түлхүүр" : "API key"}</div>
            <input
              className="ohf-input ohf-input--mono"
              name="api_key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="sk-or-v1-..."
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
            />
          </label>

          {error && (
            <div className="ohf-alert" role="alert">
              <span className="ohf-alert-text">{error}</span>
            </div>
          )}

          <div className="ohf-keys-actions">
            <button
              type="button"
              className="ohf-btn-quiet"
              onClick={() => setShowGuide((v) => !v)}
              style={{ marginRight: "auto" }}
            >
              {showGuide
                ? mn
                  ? "Зурган заавар нуух"
                  : "Hide setup guide"
                : mn
                  ? "Зурган заавар үзэх"
                  : "Visual setup guide"}
            </button>
            {configured && (
              <button type="button" className="ohf-btn-quiet" disabled={busy} onClick={() => void onClear()}>
                {mn ? "Түлхүүр устгах" : "Remove key"}
              </button>
            )}
            <button type="submit" className="ohf-keys-save" disabled={busy || !apiKey.trim()}>
              {busy
                ? mn
                  ? "Хадгалж байна…"
                  : "Saving…"
                : configured
                  ? mn
                    ? "Түлхүүр солих"
                    : "Replace key"
                  : mn
                    ? "Түлхүүр хадгалах"
                    : "Save key"}
            </button>
          </div>
        </form>

        {showGuide && <OpenRouterSetupGuide compact />}
      </div>
    </dialog>
  );
}