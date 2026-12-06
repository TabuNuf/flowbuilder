// Electron composition root: starts the server, shows its page in one window, stops it on quit.
import { app, BrowserWindow, session, shell } from 'electron';
import path from 'node:path';
import { start, defaultFlowsDir } from '../src/root.js';

let running = null;

function openWindow(url) {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'Flow Builder',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  const origin = new URL(url).origin;
  // The page never leaves the server; other links open in the system browser.
  win.webContents.on('will-navigate', (event, target) => {
    let parsed;
    try {
      parsed = new URL(target);
    } catch {
      event.preventDefault();
      return;
    }
    if (parsed.origin === origin) return;
    event.preventDefault();
    if (/^https?:$/.test(parsed.protocol)) shell.openExternal(parsed.href);
  });
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:/.test(target)) shell.openExternal(target);
    return { action: 'deny' };
  });
  // The page exports a flow as a download; the system save dialog opens in Documents with the flow's name.
  win.webContents.session.on('will-download', (event, item) => {
    item.setSaveDialogOptions({
      defaultPath: path.join(app.getPath('documents'), item.getFilename()),
      filters: [{ name: 'Flow Builder flow', extensions: ['json'] }],
    });
  });
  win.loadURL(url);
  return win;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    if (running) running.close();
  });
  app.whenReady().then(async () => {
    // The page asks for nothing (camera, location, notifications...): every request is denied.
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => callback(false));
    running = await start({ port: 0, flowsDir: defaultFlowsDir(app.getPath('documents')) });
    openWindow(running.url);
  });
}
