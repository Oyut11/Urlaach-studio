"use client";

import { useEffect, useState } from "react";

import { useLocale } from "@/i18n";

export type DesktopUpdateStatus = {
  status: "idle" | "checking" | "available" | "downloading" | "downloaded" | "error";
  version?: string;
  percent?: number;
  releaseUrl?: string;
  error?: string;
};

type DesktopBridge = {
  appInfo?: () => Promise<{ name: string; version: string; platform: string }>;
  getUpdateStatus?: () => Promise<DesktopUpdateStatus>;
  onUpdateStatus?: (cb: (status: DesktopUpdateStatus) => void) => () => void;
  quitAndInstall?: () => Promise<void>;
};

const DEFAULT_RELEASES_URL = "https://github.com/Oyut11/Urlaach-studio/releases/latest";

export function formatUpdateBannerCopy(
  state: DesktopUpdateStatus,
  locale: "mn" | "en",
  platform: string | null,
): {
  title: string;
  actionLabel?: string;
  actionKind?: "restart" | "download";
  showProgress?: boolean;
} | null {
  const mn = locale === "mn";
  const ver = state.version ? ` v${state.version}` : "";
  const isMac = platform === "darwin";

  if (state.status === "downloaded") {
    return {
      title: mn
        ? `Шинэ хувилбар${ver} бэлэн боллоо`
        : `New version${ver} is ready`,
      actionLabel: mn ? "Дахин ачаалж шинэчлэх" : "Restart & update",
      actionKind: "restart",
    };
  }

  if (state.status === "downloading") {
    const pct = typeof state.percent === "number" ? ` ${state.percent}%` : "";
    return {
      title: mn
        ? `Шинэ хувилбар${ver} татаж байна…${pct}`
        : `Downloading update${ver}…${pct}`,
      showProgress: true,
    };
  }

  if (state.status === "available") {
    if (isMac) {
      return {
        title: mn
          ? `Шинэ хувилбар${ver} гарлаа. macOS дээр суулгагчаа татаж шинэчилнэ үү.`
          : `New version${ver} is available. Download the macOS installer to update.`,
        actionLabel: mn ? "Шинэ хувилбар татах ↗" : "Download update ↗",
        actionKind: "download",
      };
    }
    return {
      title: mn
        ? `Шинэ хувилбар${ver} гарлаа. Автоматаар татаж байна…`
        : `New version${ver} found. Downloading in the background…`,
    };
  }

  if (state.status === "error") {
    return {
      title: mn
        ? `Шинэ хувилбар${ver} автоматаар сууж чадсангүй. Гараар татаж суулгана уу.`
        : `Automatic update${ver} could not finish. Please download the installer manually.`,
      actionLabel: mn ? "Шинэ хувилбар татах ↗" : "Download update ↗",
      actionKind: "download",
    };
  }

  return null;
}

export function UpdateBanner() {
  const locale = useLocale((s) => s.locale);
  const [state, setState] = useState<DesktopUpdateStatus>({ status: "idle" });
  const [platform, setPlatform] = useState<string | null>(null);
  const [dismissedStatus, setDismissedStatus] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const bridge = (window as unknown as { desktop?: DesktopBridge }).desktop;
    if (!bridge) return;

    let active = true;
    void bridge.appInfo?.().then((info) => {
      if (active && info?.platform) setPlatform(info.platform);
    }).catch(() => {});

    void bridge.getUpdateStatus?.().then((initial) => {
      if (active && initial) setState(initial);
    }).catch(() => {});

    const unsubscribe = bridge.onUpdateStatus?.((next) => {
      if (!active || !next) return;
      setState(next);
      // Always re-surface the banner once the update finishes downloading
      if (next.status === "downloaded") {
        setDismissedStatus(null);
      }
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  if (dismissedStatus === state.status) return null;

  const copy = formatUpdateBannerCopy(state, locale, platform);
  if (!copy) return null;

  const releaseUrl = state.releaseUrl || DEFAULT_RELEASES_URL;

  function handleRestart() {
    const bridge = (window as unknown as { desktop?: DesktopBridge }).desktop;
    if (!bridge?.quitAndInstall || installing) return;
    setInstalling(true);
    void bridge.quitAndInstall().catch(() => {
      setInstalling(false);
    });
  }

  return (
    <div
      className="us-update-banner"
      data-status={state.status}
      role="status"
      aria-live="polite"
    >
      <div className="us-update-banner-main">
        <span className="us-update-dot" aria-hidden="true" />
        <span className="us-update-text">{copy.title}</span>
        {copy.showProgress && typeof state.percent === "number" && (
          <div className="us-update-progress" aria-hidden="true">
            <div
              className="us-update-progress-fill"
              style={{ width: `${Math.max(4, Math.min(100, state.percent))}%` }}
            />
          </div>
        )}
      </div>

      <div className="us-update-actions">
        {copy.actionKind === "restart" && copy.actionLabel && (
          <button
            type="button"
            className="us-update-cta"
            disabled={installing}
            onClick={handleRestart}
          >
            {installing
              ? locale === "mn"
                ? "Дахин ачаалж байна…"
                : "Restarting…"
              : copy.actionLabel}
          </button>
        )}
        {copy.actionKind === "download" && copy.actionLabel && (
          <a
            className="us-update-cta"
            href={releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {copy.actionLabel}
          </a>
        )}
        <button
          type="button"
          className="us-update-dismiss"
          aria-label={locale === "mn" ? "Хаах" : "Dismiss"}
          onClick={() => setDismissedStatus(state.status)}
        >
          ×
        </button>
      </div>
    </div>
  );
}
