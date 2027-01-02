// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const { BrowserWindow, dialog, ipcMain, crashReporter } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { createReports } = require('./problem-reports');
const { readBundle } = require('./save');
const { MAX_BACKUP, MAX_SCREENSHOT } = require('./reporting/protocol');
const { validateReport } = require('./friends-ipc');

function registerReports({ profilePath, endpoint, getOverlay, diagnostics, appVersion, contentVersion }) {
  let panel,
    screenshot,
    backup,
    sending = false,
    captureBusy = false;
  const reports = createReports({
    directory: path.join(profilePath, 'reports'),
    endpoint,
    diagnostics,
    appVersion,
    contentVersion,
  });
  if (reports.status().automatic) {
    // Native minidumps remain local. Only the structured report pipeline
    // can submit to the configured endpoint.
    crashReporter.start({ uploadToServer: false });
  }

  function open() {
    if (panel && !panel.isDestroyed()) {
      panel.focus();
      return;
    }
    panel = new BrowserWindow({
      title: 'Report a problem · Slothy!',
      width: 510,
      height: 720,
      show: false,
      minWidth: 320,
      minHeight: 360,
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
      },
    });
    panel.setAlwaysOnTop(true, 'screen-saver');
    panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    panel.webContents.on('will-navigate', event => event.preventDefault());
    panel.on('closed', () => {
      panel = screenshot = backup = undefined;
    });
    panel.once('ready-to-show', () => panel?.show());
    void panel.loadFile(path.join(__dirname, 'report-window.html')).catch(() => panel?.destroy());
  }

  ipcMain.handle('report:request', async (event, input) => {
    if (
      !panel ||
      panel.isDestroyed() ||
      event.sender !== panel.webContents ||
      event.senderFrame !== event.sender.mainFrame
    )
      return { error: 'Open the report form in Settings.' };
    if (!validateReport(input)) return { error: 'Choose a report action.' };
    try {
      switch (input?.type) {
        case 'status':
          return reports.status();
        case 'automatic':
          await reports.setAutomatic(input.enabled === true);
          return reports.status();
        case 'capture': {
          if (captureBusy) return { error: 'A capture is already open.' };
          const overlay = getOverlay();
          if (!overlay || overlay.isDestroyed() || !overlay.isVisible())
            return { error: 'Show the sloth before capturing the overlay.' };
          captureBusy = true;
          try {
            const image = await overlay.webContents.capturePage();
            const { width } = image.getSize();
            const preview = width > 880 ? image.resize({ width: 880 }) : image;
            if (preview.isEmpty()) return { error: 'The overlay is empty.' };
            const bytes = preview.toPNG();
            if (bytes.length > MAX_SCREENSHOT)
              return { error: 'This screenshot is too large. Close some sloth controls and try again.' };
            screenshot = { data: bytes.toString('base64') };
            return { preview: 'data:image/png;base64,' + screenshot.data };
          } finally {
            captureBusy = false;
          }
        }
        case 'choose-backup': {
          const choice = await dialog.showOpenDialog(panel, {
            title: 'Choose a sloth backup to attach',
            properties: ['openFile'],
            filters: [{ name: 'Sloth backup', extensions: ['sloth'] }],
          });
          if (choice.canceled) return {};
          const file = choice.filePaths[0];
          if (!file || fs.statSync(file).size > MAX_BACKUP)
            return { error: 'Attach a .sloth backup of 8 MB or less.' };
          const bytes = fs.readFileSync(file);
          readBundle(bytes.toString('utf8'));
          backup = { data: bytes.toString('base64') };
          return { selected: true };
        }
        case 'submit': {
          if (sending) return { error: 'The report is already being queued.' };
          if (typeof input.description !== 'string' || input.description.length > 3000)
            return { error: 'Describe the problem in 3,000 characters or fewer.' };
          if ((input.screenshot === true && !screenshot) || (input.backup === true && !backup)) {
            return { error: 'Review the attachment before sending.' };
          }
          sending = true;
          try {
            const result = await reports.submit({
              description: input.description,
              includeDiagnostics: input.includeDiagnostics === true,
              screenshot: input.screenshot === true ? screenshot : null,
              backup: input.backup === true ? backup : null,
            });
            screenshot = backup = undefined;
            return result;
          } finally {
            sending = false;
          }
        }
        default:
          return { error: 'Choose a report action.' };
      }
    } catch (error) {
      return { ...reports.status(), error: error.message };
    }
  });

  return {
    open,
    isOpen: () => Boolean(panel && !panel.isDestroyed()),
    close: () => reports.close(),
    capture: (error, options) => reports.capture(error, options),
  };
}
module.exports = { registerReports };
