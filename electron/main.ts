import "dotenv/config";
import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import http from "http";
import path from "path";
import { startServer } from "../server/index";

let mainWindow: BrowserWindow | null = null;
let apiServer: http.Server | null = null;

async function createWindow() {
  const isDev = process.env.NODE_ENV === "development";
  const staticDir = isDev
    ? undefined
    : path.resolve(__dirname, "../../dist");

  const { server, port } = await startServer({
    port: isDev ? 4319 : 0,
    staticDir,
  });
  apiServer = server;

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: "#1e1e1e",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    trafficLightPosition:
      process.platform === "darwin" ? { x: 14, y: 14 } : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    await mainWindow.loadURL("http://localhost:5173");
  } else {
    await mainWindow.loadURL(`http://127.0.0.1:${port}`);
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("open-external", async (_event, url: string) => {
  if (typeof url === "string" && /^https?:\/\//i.test(url)) {
    await shell.openExternal(url);
  }
});

ipcMain.handle("pick-vault-folder", async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openDirectory", "createDirectory"],
    title: "Choose Write More Vault Folder",
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

app.whenReady().then(() => {
  createWindow().catch((err) => {
    console.error("Failed to create Electron window:", err);
    app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow().catch(console.error);
    }
  });
});

app.on("window-all-closed", () => {
  if (apiServer) {
    apiServer.close();
    apiServer = null;
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});
