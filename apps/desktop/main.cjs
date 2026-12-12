const { app, BrowserWindow, shell, dialog } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const instance = randomUUID();
let backend = null;
async function ready(url) {
  for (let i = 0; i < 100; i++) {
    if (backend.exitCode !== null) throw new Error("Backend đã dừng. Kiểm tra cổng 8765 hoặc nhật ký khởi động.");
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok && (await r.json()).instance === instance) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(
    "Không khởi động được backend. Kiểm tra cổng 8765 và FFmpeg.",
  );
}
app.whenReady().then(async () => {
  const address = "http://127.0.0.1:8765";
  const root = path.resolve(__dirname, "../..");
  const command = app.isPackaged
    ? path.join(process.resourcesPath, "backend", "firefly-api.exe")
    : "uv";
  const args = app.isPackaged
    ? []
    : [
        "run",
        "uvicorn",
        "apps.api.main:app",
        "--host",
        "127.0.0.1",
        "--port",
        "8765",
      ];
  backend = spawn(command, args, {
    cwd: app.isPackaged ? process.resourcesPath : root,
    env: {
      ...process.env,
      FIREFLY_INSTANCE: instance,
      FIREFLY_PORT: "8765",
      FIREFLY_DATA_DIR: path.join(app.getPath("userData"), "data"),
    },
    windowsHide: true,
    stdio: "ignore",
  });
  backend.on("error", (e) =>
    dialog.showErrorBox("Không mở được studio", e.message),
  );
  try {
    await ready(address);
    const window = new BrowserWindow({
      width: 1560,
      height: 980,
      minWidth: 780,
      minHeight: 600,
      backgroundColor: "#0b0d10",
      title: "Firefly AI Film Studio",
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    window.webContents.setWindowOpenHandler(({ url }) => {
      if (
        url === "https://firefly.adobe.com/" ||
        url.startsWith("https://developer.adobe.com/")
      )
        void shell.openExternal(url);
      return { action: "deny" };
    });
    window.webContents.on("will-navigate", (event, url) => {
      if (new URL(url).origin !== address) event.preventDefault();
    });
    window.webContents.session.setPermissionRequestHandler(
      (_webContents, _permission, callback) => callback(false),
    );
    await window.loadURL(app.isPackaged ? address : "http://127.0.0.1:5173");
  } catch (e) {
    dialog.showErrorBox("Lỗi khởi động", e.message);
    app.quit();
  }
});
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  if (backend) backend.kill();
});
