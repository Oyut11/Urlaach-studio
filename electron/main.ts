import { app, BrowserWindow, dialog, ipcMain, safeStorage, session, shell } from "electron";
import { autoUpdater } from "electron-updater";
import * as path from "node:path";
import * as fs from "node:fs";
import * as net from "node:net";
import * as crypto from "node:crypto";
import { spawn, ChildProcess } from "node:child_process";

/**
 * Urlaach Studio - Electron Main Process (Phase 2 + Phase 3)
 *
 * Follows the 100-year engineering rule:
 * - Single instance lock (prevents duplicate processes)
 * - Graceful shutdown of Next.js child process on quit
 * - Loopback isolation with per-launch security token
 * - OS keychain integration for encrypted credentials
 * - Auto-updater wired to GitHub Releases (unsigned builds)
 *
 * Module format: CommonJS. electron/package.json sets "type": "commonjs" so
 * tsc emits require()-based output that both the Electron main process and
 * the sandboxed CJS preload (electron/preload.cjs) can load.
 */

const APP_NAME = "Urlaach Studio";
const RELEASES_URL = "https://github.com/Oyut11/Urlaach-studio/releases/latest";
const PORT_POLL_INTERVAL_MS = 200;
const PORT_POLL_TIMEOUT_MS = 15000;
const HEALTH_TIMEOUT_MS = 10000;
const SHUTDOWN_KILL_TIMEOUT_MS = 5000;

type DesktopUpdateStatus = {
  status: "idle" | "checking" | "available" | "downloading" | "downloaded" | "error";
  version?: string;
  percent?: number;
  releaseUrl?: string;
  error?: string;
};

let latestUpdateStatus: DesktopUpdateStatus = { status: "idle" };

function publishUpdateStatus(next: DesktopUpdateStatus): void {
  latestUpdateStatus = next;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("desktop:update-status", next);
  }
}

function wireAutoUpdater(): void {
  autoUpdater.on("checking-for-update", () => {
    publishUpdateStatus({ status: "checking" });
  });

  autoUpdater.on("update-available", (info) => {
    publishUpdateStatus({
      status: "available",
      version: info?.version,
      releaseUrl: RELEASES_URL,
    });
  });

  autoUpdater.on("update-not-available", () => {
    publishUpdateStatus({ status: "idle" });
  });

  autoUpdater.on("download-progress", (progress) => {
    publishUpdateStatus({
      status: "downloading",
      version: latestUpdateStatus.version,
      percent: Math.max(0, Math.min(100, Math.round(progress?.percent ?? 0))),
      releaseUrl: RELEASES_URL,
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    publishUpdateStatus({
      status: "downloaded",
      version: info?.version ?? latestUpdateStatus.version,
      percent: 100,
      releaseUrl: RELEASES_URL,
    });
  });

  autoUpdater.on("error", (err) => {
    // Only surface an error banner if an update was actually detected/in progress;
    // silent startup network checks when offline should not nag the user.
    if (
      latestUpdateStatus.status === "available" ||
      latestUpdateStatus.status === "downloading"
    ) {
      publishUpdateStatus({
        status: "error",
        version: latestUpdateStatus.version,
        releaseUrl: RELEASES_URL,
        error: err instanceof Error ? err.message : String(err),
      });
    } else {
      publishUpdateStatus({ status: "idle" });
    }
  });
}

// ---------------------------------------------------------------------------
// Single-instance lock
// ---------------------------------------------------------------------------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let mainWindow: BrowserWindow | null = null;
let nextProcess: ChildProcess | null = null;
let desktopToken: string | null = null;

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------
app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on("ready", () => {
  wireAutoUpdater();
  void launchDesktop().catch((err) => {
    console.error("[urlaach] desktop launch failed:", err);
    showSplashError(err instanceof Error ? err.message : String(err));
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  shutdown();
});

// ---------------------------------------------------------------------------
// Core launch sequence (Phase 2)
// ---------------------------------------------------------------------------
async function launchDesktop(): Promise<void> {
  // 1. Acquire ephemeral port on loopback
  const port = await acquireFreePort();
  if (!port) {
    throw new Error("Failed to acquire a free port on 127.0.0.1.");
  }

  // 2. Generate per-launch security token
  desktopToken = crypto.randomBytes(32).toString("hex");

  // 3. Spawn Next.js standalone server via Electron's Node
  await spawnNextServer(port, desktopToken);

  // 4. Create BrowserWindow pointing at the local server
  createWindow(port, desktopToken);
}

function acquireFreePort(): Promise<number | null> {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", () => resolve(null));
    probe.listen(0, "127.0.0.1", () => {
      const port = (probe.address() as net.AddressInfo).port;
      probe.close(() => resolve(port));
    });
  });
}

function spawnNextServer(port: number, token: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // In packaged builds, process.resourcesPath already points to <app>/resources,
    // where electron-builder places extraResources under "server/server.js".
    const packagedServer = path.join(process.resourcesPath || "", "server", "server.js");

    // Fallback: during development, use .next/standalone directly.
    const devServer = path.join(process.cwd(), ".next", "standalone", "server.js");

    const serverEntry =
      app.isPackaged && fs.existsSync(packagedServer)
        ? packagedServer
        : fs.existsSync(devServer)
          ? devServer
          : packagedServer;

    if (!fs.existsSync(serverEntry)) {
      reject(new Error(`Next.js standalone server not found at ${serverEntry}`));
      return;
    }

    const env = {
      ...process.env,
      NODE_ENV: "production" as const,
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
      URLAACH_DESKTOP: "1",
      URLAACH_DESKTOP_TOKEN: token,
      URLAACH_STORAGE_DIR: path.join(app.getPath("userData"), "storage"),
      ELECTRON_RUN_AS_NODE: "1",
    };

    nextProcess = spawn(process.execPath, [serverEntry], {
      // The standalone bundle resolves .next/static and public/ relative to
      // server.js, so cwd must be the bundle directory, not the app root.
      cwd: path.dirname(serverEntry),
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      clearInterval(pollTimer);
      fn();
    };

    const fail = (message: string) => {
      const proc = nextProcess;
      nextProcess = null;
      if (proc && !proc.killed) proc.kill("SIGKILL");
      finish(() => reject(new Error(message)));
    };

    const tryHealth = async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/health`, {
          headers: { "x-urlaach-desktop-token": token },
        });
        if (res.ok) finish(resolve);
      } catch {
        // server not ready yet
      }
    };

    const timeout = setTimeout(
      () => fail(`Next.js standalone server did not become ready within ${PORT_POLL_TIMEOUT_MS}ms`),
      PORT_POLL_TIMEOUT_MS
    );

    const pollTimer = setInterval(() => {
      void tryHealth();
    }, PORT_POLL_INTERVAL_MS);

    if (nextProcess.stderr) {
      nextProcess.stderr.on("data", (data) => {
        console.error(`[next-server] ${data}`);
      });
    }

    nextProcess.on("exit", (code) => {
      if (!settled) {
        fail(`Next.js standalone server exited early with code ${code}`);
      }
    });

    nextProcess.on("error", (err) => {
      fail(`Failed to spawn Next.js standalone server: ${err.message}`);
    });
  });
}

function resolveAppIcon(): string | undefined {
  const packagedIcon = path.join(process.resourcesPath || "", "server", "public", "icon-512.png");
  if (app.isPackaged && fs.existsSync(packagedIcon)) return packagedIcon;
  const devIcon = path.join(process.cwd(), "public", "icon-512.png");
  if (fs.existsSync(devIcon)) return devIcon;
  return undefined;
}

function createWindow(port: number, token: string): void {
  const icon = resolveAppIcon();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    ...(icon ? { icon } : {}),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "..", "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}`);

  // Only allow navigation within the local loopback origin
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });

  // Attach the per-launch token to all /api/* requests on loopback
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: [`http://127.0.0.1:${port}/api/*`] },
    (details, callback) => {
      details.requestHeaders = details.requestHeaders || {};
      details.requestHeaders["x-urlaach-desktop-token"] = token;
      callback({ requestHeaders: details.requestHeaders });
    }
  );

  // External links open in OS default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.maximize();
    mainWindow?.show();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Background update check on launch (unsigned GitHub Releases provider).
  // Only meaningful in a packaged build; autoUpdater throws when unpackaged.
  if (app.isPackaged) {
    void autoUpdater.checkForUpdates().catch((err) => {
      console.warn("[urlaach] update check failed:", err);
    });
  }
}

// ---------------------------------------------------------------------------
// IPC: native dialogs, app info, encrypted storage, auto-updates
// ---------------------------------------------------------------------------
ipcMain.handle("desktop:save-dialog", async (_event, defaultPath?: string) => {
  const result = mainWindow
    ? await dialog.showSaveDialog(mainWindow, { defaultPath })
    : await dialog.showSaveDialog({ defaultPath });
  return { canceled: result.canceled, filePath: result.filePath };
});

ipcMain.handle("desktop:reveal-in-folder", async (_event, filePath: string) => {
  try {
    await shell.showItemInFolder(String(filePath));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

ipcMain.handle("desktop:app-info", () => ({
  name: APP_NAME,
  version: app.getVersion(),
  platform: process.platform,
}));

ipcMain.handle("desktop:get-update-status", () => latestUpdateStatus);

ipcMain.handle("desktop:check-for-updates", async () => {
  return autoUpdater.checkForUpdates();
});

ipcMain.handle("desktop:download-update", async () => {
  return autoUpdater.downloadUpdate();
});

ipcMain.handle("desktop:quit-and-install", async () => {
  autoUpdater.quitAndInstall();
});

// OS keychain-backed string encryption (Windows DPAPI / macOS Keychain /
// Linux Secret Service). Renderer must never see raw key material.
ipcMain.handle("desktop:encrypt", (_event, plaintext: string) => {
  if (typeof plaintext !== "string") {
    throw new Error("desktop:encrypt expects a string");
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("OS encryption is not available on this system");
  }
  return safeStorage.encryptString(plaintext).toString("base64");
});

ipcMain.handle("desktop:decrypt", (_event, ciphertext: string) => {
  if (typeof ciphertext !== "string") {
    throw new Error("desktop:decrypt expects a base64 string");
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("OS encryption is not available on this system");
  }
  return safeStorage.decryptString(Buffer.from(ciphertext, "base64"));
});

// ---------------------------------------------------------------------------
// Graceful shutdown: SIGTERM, bounded SIGKILL fallback
// ---------------------------------------------------------------------------
function shutdown(): void {
  const proc = nextProcess;
  nextProcess = null;
  if (proc && !proc.killed) {
    proc.kill("SIGTERM");
    const killer = setTimeout(() => {
      if (!proc.killed) proc.kill("SIGKILL");
    }, SHUTDOWN_KILL_TIMEOUT_MS);
    killer.unref();
  }
}

function showSplashError(message: string): void {
  const safeMessage = message.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const htmlDoc = `<!doctype html><html><body style="font-family:sans-serif;padding:2rem;background:#111;color:#eee"><h1>Urlaach Studio</h1><p style="color:#f66">${safeMessage}</p></body></html>`;
  // Must encodeURIComponent so '#' in hex colors does not truncate the data URL as a fragment.
  const html = `data:text/html;charset=utf-8,${encodeURIComponent(htmlDoc)}`;

  if (mainWindow) {
    void mainWindow.loadURL(html);
    mainWindow.show();
    return;
  }

  const icon = resolveAppIcon();
  mainWindow = new BrowserWindow({
    width: 640,
    height: 240,
    resizable: false,
    title: APP_NAME,
    ...(icon ? { icon } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  void mainWindow.loadURL(html);
  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
    app.quit();
  });
}
