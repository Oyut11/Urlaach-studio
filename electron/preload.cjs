// Urlaach Studio - Electron Preload Script (CommonJS)
// Exposes safe, typed IPC to the renderer via contextBridge.
//
// This file must stay CommonJS: sandboxed preload scripts cannot use ESM.
// It is intentionally plain .cjs source (no compile step) so the sandboxed
// renderer contract cannot silently break under a bundler or module change.

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  // Native dialog: Save As...
  saveDialog: (defaultPath) =>
    ipcRenderer.invoke("desktop:save-dialog", defaultPath),

  // Reveal file in OS file manager
  revealInFolder: (filePath) =>
    ipcRenderer.invoke("desktop:reveal-in-folder", filePath),

  // App info
  appInfo: () => ipcRenderer.invoke("desktop:app-info"),

  // Auto-update controls
  getUpdateStatus: () => ipcRenderer.invoke("desktop:get-update-status"),
  onUpdateStatus: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("desktop:update-status", listener);
    return () => {
      ipcRenderer.removeListener("desktop:update-status", listener);
    };
  },
  checkForUpdates: () => ipcRenderer.invoke("desktop:check-for-updates"),
  downloadUpdate: () => ipcRenderer.invoke("desktop:download-update"),
  quitAndInstall: () => ipcRenderer.invoke("desktop:quit-and-install"),

  // Encrypted storage helpers (OS keychain via safeStorage)
  encryptString: (plaintext) => ipcRenderer.invoke("desktop:encrypt", plaintext),
  decryptString: (ciphertext) => ipcRenderer.invoke("desktop:decrypt", ciphertext),
});
