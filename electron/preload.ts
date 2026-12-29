import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("writeMoreDesktop", {
  isElectron: true,
  platform: process.platform,
  openExternal: (url: string) => ipcRenderer.invoke("open-external", url),
  pickVaultFolder: () => ipcRenderer.invoke("pick-vault-folder"),
  onMenuAction: (callback: (action: string) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, action: string) => {
      callback(action);
    };
    ipcRenderer.on("menu-action", handler);
    return () => ipcRenderer.removeListener("menu-action", handler);
  },
});
