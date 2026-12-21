// Urlaach Studio - Electron Preload Script
// Exposes safe, typed IPC to the renderer via contextBridge.

import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("desktop", {
  // Native dialog: Save As...
  saveDialog: (defaultPath?: string) =>
    ipcRenderer.invoke("desktop:save-dialog", defaultPath),

  // Reveal file in OS file manager
  revealInFolder: (filePath: string) =>
    ipcRenderer.invoke("desktop:reveal-in-folder", filePath),

  // App info
  appInfo: () => ipcRenderer.invoke("desktop:app-info"),

  // Auto-update controls
  checkForUpdates: () => ipcRenderer.invoke("desktop:check-for-updates"),
  downloadUpdate: () => ipcRenderer.invoke("desktop:download-update"),
  quitAndInstall: () => ipcRenderer.invoke("desktop:quit-and-install"),

  // Encrypted storage helpers
  encryptString: (plaintext: string) => ipcRenderer.invoke("desktop:encrypt", plaintext),
  decryptString: (ciphertext: string) => ipcRenderer.invoke("desktop:decrypt", ciphertext),
});
