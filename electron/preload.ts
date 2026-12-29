import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("writeMoreDesktop", {
  isElectron: true,
  platform: process.platform,
  openExternal: (url: string) => ipcRenderer.invoke("open-external", url),
  pickVaultFolder: () => ipcRenderer.invoke("pick-vault-folder"),
});
