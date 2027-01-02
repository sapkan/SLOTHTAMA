// Copyright (c) 2026 sapkan. All rights reserved.
const { app, BrowserWindow } = require('electron');
const path = require('node:path');

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../../preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  await win.loadFile(path.join(__dirname, '../../index.html'));
  const before = win.webContents.getURL();
  await win.webContents.executeJavaScript('location.href = "https://example.com/"');
  await new Promise(resolve => setTimeout(resolve, 500));
  const after = win.webContents.getURL();
  if (!before.startsWith('file:') || after !== before) {
    console.error('navigation was not blocked', before, after);
    app.exit(1);
    return;
  }
  console.log('renderer navigation blocked', after);
  app.exit(0);
});
