// Copyright (c) 2026 sapkan. All rights reserved.
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const LOGIN_ID = 'com.slothdesktop.pet';

function launchArgs() {
  return process.defaultApp ? [app.getAppPath()] : [];
}

function windowsLoginOptions() {
  return {
    name: LOGIN_ID,
    path: process.execPath,
    args: launchArgs(),
  };
}

function quoteDesktopArgument(argument) {
  // Desktop entries parse value escapes before parsing the quoted Exec arguments.
  const quoted = '"' + argument.replace(/["`$\\]/g, '\\$&').replace(/%/g, '%%') + '"';
  return quoted.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t');
}

function desktopEntry() {
  const configHome = process.env.XDG_CONFIG_HOME;
  const config = path.isAbsolute(configHome || '') ? configHome : path.join(app.getPath('home'), '.config');
  // Keep the executable token fixed so GLib can validate paths before field expansion.
  // AppImage executes Electron from a temporary mount or extraction.
  const executable = path.isAbsolute(process.env.APPIMAGE || '') ? process.env.APPIMAGE : process.execPath;
  const command = [executable, '--ozone-platform=x11', ...launchArgs()].map(quoteDesktopArgument).join(' ');

  return {
    file: path.join(config, 'autostart', `${LOGIN_ID}.desktop`),
    contents: `[Desktop Entry]\nType=Application\nName=Slothy!\nExec=/usr/bin/env -- ${command}\n`,
  };
}

function launchAgent() {
  const argumentsXml = [process.execPath, ...launchArgs()]
    .map(argument => {
      const escaped = argument.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `    <string>${escaped}</string>`;
    })
    .join('\n');

  return {
    file: path.join(app.getPath('home'), 'Library', 'LaunchAgents', `${LOGIN_ID}.plist`),
    contents: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LOGIN_ID}</string>
  <key>ProgramArguments</key>
  <array>
${argumentsXml}
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
`,
  };
}

function startupFile() {
  if (process.platform === 'linux') return desktopEntry();
  if (process.platform === 'darwin' && !app.isPackaged) return launchAgent();
  return null;
}

function isLoginEnabled() {
  const entry = startupFile();
  if (entry) return fs.existsSync(entry.file);

  const options = process.platform === 'win32' ? windowsLoginOptions() : {};
  return app.getLoginItemSettings(options).openAtLogin;
}

function setLoginEnabled(enabled) {
  const entry = startupFile();
  if (entry) {
    if (enabled) {
      fs.mkdirSync(path.dirname(entry.file), { recursive: true });
      const temporaryFile = `${entry.file}.${process.pid}.tmp`;
      try {
        fs.writeFileSync(temporaryFile, entry.contents);
        fs.renameSync(temporaryFile, entry.file);
      } finally {
        fs.rmSync(temporaryFile, { force: true });
      }
    } else {
      fs.rmSync(entry.file, { force: true });
    }
    return;
  }

  const options = process.platform === 'win32' ? windowsLoginOptions() : {};
  app.setLoginItemSettings({ ...options, openAtLogin: enabled });
}

function refreshLoginEntry() {
  const entry = startupFile();
  // Preserve the installed registration ID, and update its executable in place.
  if (entry && fs.existsSync(entry.file) && fs.readFileSync(entry.file, 'utf8') !== entry.contents) {
    setLoginEnabled(true);
  } else if (process.platform === 'win32') {
    const settings = app.getLoginItemSettings(windowsLoginOptions());
    if (settings.launchItems?.some(item => item.name === LOGIN_ID && item.enabled)) setLoginEnabled(true);
  }
}
module.exports = { isLoginEnabled, setLoginEnabled, refreshLoginEntry };
