import { app, BrowserWindow, dialog, ipcMain, session, shell } from "electron";
import * as path from "node:path";
import * as fs from "node:fs";
import * as net from "node:net";
import * as crypto from "node:crypto";
import { spawn, ChildProcess } from "node:child_process";
import { autoUpdater } from "electron-updater";

/**
 * Urlaach Studio - Electron Main Process (Phase 2 + Phase 3)
 *
 * Follows the 100-year engineering rule:
 * - Single instance lock (prevents duplicate processes)
 * - Graceful shutdown of Next.js child process on quit
 * - Loopback isolation with per-launch security token
 * - OS keychain integration for encrypted credentials
 * - Auto-updater wired to GitHub Releases (unsigned builds)
 */

// ---------------------------------------------------------------------------
// Phase 3: Packaging & CI/CD configuration
// ---------------------------------------------------------------------------
const APP_NAME = "Urlaach Studio";
const PORT_POLL_INTERVAL_MS = 200;
const PORT_POLL_TIMEOUT_MS = 15000;

// ---------------------------------------------------------------------------
// Electron auto-updater: GitHub Releases provider (unsigned builds)
// ---------------------------------------------------------------------------
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;

// Allow the UI to query for updates and initiate download/install.
ipcMain.handle("desktop:check-for-updates", async () => {
  const checkResult = await autoUpdater.checkForUpdates();
  return checkResult;
});

ipcMain.handle("desktop:download-update", async () => {
  return autoUpdater.downloadUpdate();
});

ipcMain.handle("desktop:quit-and-install", async () => {
  autoUpdater.quitAndInstall();
});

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
let desktopPort: number | null = null;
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

app.on("ready", async () => {
  await launchDesktop();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    shutdown();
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
  desktopPort = await acquireFreePort();
  if (!desktopPort) {
    showSplashError("Failed to acquire a free port on 127.0.0.1.");
    return;
  }

  // 2. Generate per-launch security token
  desktopToken = crypto.randomBytes(32).toString("hex");

  // 3. Spawn Next.js standalone server via Electron's Node
  await spawnNextServer(desktopPort, desktopToken);

  // 4. Create BrowserWindow pointing at the local server
  createWindow(desktopPort, desktopToken);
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
    const standaloneServer = path.join(
      process.resourcesPath || process.cwd(),
      "resources",
      "server",
      "server.js"
    );

    // Fallback: during development, use .next/standalone directly
    const devServer = path.join(process.cwd(), ".next", "standalone", "server.js");

    const serverEntry = fs.existsSync(standaloneServer)
      ? standaloneServer
      : devServer;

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
      cwd: process.cwd(),
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let resolved = false;
    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        reject(new Error(`Next.js standalone server did not become ready within ${PORT_POLL_TIMEOUT_MS}ms`));
      }
    }, PORT_POLL_TIMEOUT_MS);

    const pollHealth = async (attempt = 0): Promise<void> => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/health`);
        if (res.ok) {
          resolved = true;
          clearTimeout(timeout);
          resolve();
          return;
        }
      } catch {
        // server not ready yet
      }

      if (attempt * PORT_POLL_INTERVAL_MS < PORT_POLL_TIMEOUT_MS) {
        setTimeout(() => pollHealth(attempt + 1), PORT_POLL_INTERVAL_MS);
      } else if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        reject(new Error(`Next.js standalone server health check failed`));
      }
    };

    if (nextProcess.stdout) {
      nextProcess.stdout.on("data", () => {
        void pollHealth();
      });
    }

    if (nextProcess.stderr) {
      nextProcess.stderr.on("data", (data) => {
        console.error(`[next-server] ${data}`);
      });
    }

    nextProcess.on("exit", (code) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        reject(new Error(`Next.js standalone server exited early with code ${code}`));
      }
    });
  });
}

function createWindow(port: number, token: string): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}`);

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
    mainWindow?.show();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// IPC: native dialogs & app info (Phase 2 progressive enhancement)
// ---------------------------------------------------------------------------
ipcMain.handle("desktop:save-dialog", async (_, defaultPath?: string) => {
  const result = await dialog.showSaveDialog(mainWindow as BrowserWindow, {
    defaultPath,
  });
  return { canceled: result.canceled, filePath: result.filePath };
});

ipcMain.handle("desktop:reveal-in-folder", async (_, filePath: string) => {
  try {
    await shell.showItemInFolder(filePath);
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

// ---------------------------------------------------------------------------
// Persistent encrypted storage options (documented, not yet implemented IPC
// handler to avoid unverified code paths per the 100-year rule: simplicity
// without superficiality. Credentials encryption via OS keychain is available
// at the storage layer and can be wired later when tested.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------
function shutdown(): void {
  if (nextProcess && !nextProcess.killed) {
    nextProcess.kill("SIGTERM");
    setTimeout(() => {
      if (!nextProcess!.killed) {
        nextProcess!.kill("SIGKILL");
      }
    }, 5000);
  }
  nextProcess = null;
}

function showSplashError(message: string): void {
  if (mainWindow) {
    mainWindow.loadURL(`data:text/html,<html><body style="font-family:sans-serif;padding:2rem"><h1>Urlaach Studio</h1><p style="color:red">${message}</p></body></html>`);
    mainWindow.show();
  }
}

