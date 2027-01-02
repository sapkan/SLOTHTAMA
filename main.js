// Copyright (c) 2026 sapkan. All rights reserved.
const {
  powerMonitor,
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeImage,
  screen,
  Tray,
  ipcMain,
  session,
} = require('electron');
const { existsSync, readFileSync, statSync } = require('node:fs');
const path = require('node:path');
const { SAVE_TICK_MS, PATROL_RECT } = require('./config');
const { startWindowWatcher } = require('./windowWatcher');
const { clipPose } = require('./pose');
const { sanitizeClips } = require('./clips');
const { clipRegions, layoutFor, windowBoundsFor } = require('./display');
const { isLoginEnabled, setLoginEnabled, refreshLoginEntry } = require('./login');
const { openSave, readBundle, writeAtomic, MAX_BACKUP_BYTES } = require('./save');
const { recoveryCode } = require('./identity');
const { openContentStore } = require('./content-update');
const { createContentSession } = require('./desktop-content');
const { createUpdates } = require('./release-updates');
const { registerReports } = require('./desktop-reports');
const { validateFriendsInput, validateDispatch, validateUpdate, validateRecovery } = require('./friends-ipc');
const bundledItems = require('./items.json');

const APP_NAME = 'Slothy!';
const PROFILE_DIRECTORY = 'Sloth Desktop Pet';
const EMPTY_SHAPE = [{ x: -2, y: -2, width: 1, height: 1 }];
const isLinux = process.platform === 'linux';
const wayland =
  isLinux && (process.env.XDG_SESSION_TYPE === 'wayland' || Boolean(process.env.WAYLAND_DISPLAY));
const overlays = new Map();
let activeDisplay;
const playtest3D =
  !app.isPackaged &&
  process.argv.includes('--slothy-playtest') &&
  app.commandLine.hasSwitch('user-data-dir') &&
  existsSync(path.join(app.getPath('userData'), '.slothy-playtest-copy'));
let playtestOffset = 0;
let desktop3D = !process.argv.includes('--slothy-2d');
let restorePortrait = false;
let hidden = !app.isPackaged && process.argv.includes('--slothy-3d');
let preview;
let tray;
let quitting = false;
let store;
let social;
async function friendsRequest(input) {
  const result = await social.request(input);
  for (const { win } of overlays.values())
    if (!win.isDestroyed()) win.webContents.send('friends:state', result);
  return result;
}
let clips, contentStore, contentSession, content, updates, reports, releaseTimer;
let items = bundledItems;
let updateState = {};
let nativeDialogs = 0;
let knownIssue = '';
const recentErrors = [];
const shellVersion = require('./package.json').version;
let releaseConfiguration = {};
try {
  releaseConfiguration = JSON.parse(readFileSync(path.join(__dirname, 'release-public.json'), 'utf8'));
} catch {}

let saveTimer;
let stopWatcher;
let windows = [];
let developerTools = !app.isPackaged && process.argv.includes('--sloth-developer');
const debugState = { fake: false, fullscreen: false, surfaces: false };
const fakeByDisplay = new Map();

// Keep the entire original profile in place, including Chromium storage.
const appData = app.getPath('appData');
if (
  !app.commandLine.hasSwitch('user-data-dir') &&
  app.getPath('userData') === path.join(appData, app.getName())
) {
  app.setPath('userData', path.join(appData, PROFILE_DIRECTORY));
}
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.slothdesktop.pet');
if (isLinux) app.commandLine.appendSwitch('ozone-platform', 'x11');

function setInteractive(overlay, interactive) {
  if (overlay.interactive === interactive) return;
  overlay.interactive = interactive;
  // Linux click-through uses the X11 window shape. Ignoring mouse events
  // replaces the input region with a 1×1 hole, and hover is not forwarded.
  if (isLinux) return;
  overlay.win.setIgnoreMouseEvents(!interactive, { forward: true });
}

function setShape(overlay, rectangles, _passThrough = false) {
  if (!isLinux) return;
  const shape = rectangles.length ? rectangles : EMPTY_SHAPE;
  const key = JSON.stringify(shape);
  const changed = key !== overlay.shapeKey;
  if (changed) {
    overlay.win.setShape(shape);
    overlay.shapeKey = key;
  }
  // Shape already lets clicks through outside the pet and controls, including
  // XFCE logout dialogs. Do not ignore mouse events on Linux.
  if (overlay.ignoringLight !== false) {
    overlay.win.setIgnoreMouseEvents(false);
    overlay.ignoringLight = false;
  }
}

function pinOverlay(win) {
  // floating stays above apps but below session dialogs. screen-saver sat on top
  // of xfce4-session-logout and ate Restart/Shut Down clicks.
  win.setAlwaysOnTop(true, 'floating');
}

function clearInput(overlay) {
  overlay.cursor = undefined;
  overlay.shopRect = undefined;
  setInteractive(overlay, false);
  setShape(overlay, []);
}

function sendLayout(overlay) {
  if (!overlay.ready || overlay.win.isDestroyed()) return;
  const active = !hidden && overlay.display.id === activeDisplay;
  const restore = hidden && restorePortrait && overlay.display.id === activeDisplay;
  if (!active && !restore) clearInput(overlay);
  const content = overlay.win.getContentBounds();
  const layout = layoutFor(overlay.display, content, active);
  layout.display = localRect(overlay.display.bounds, content);
  layout.desktop3D = desktop3D;
  layout.restorePortrait = restore;
  layout.patrol =
    PATROL_RECT === 'bounds'
      ? layoutFor(
          {
            ...overlay.display,
            workArea: overlay.display.bounds,
          },
          content,
          active
        ).area
      : layout.area;
  const key = JSON.stringify(layout);
  if (key === overlay.layoutKey) return;
  overlay.layoutKey = key;
  overlay.cursor = undefined;
  overlay.win.webContents.send('pet:layout', layout);
  if (active) {
    sendDebug(overlay);
    sendObstacles(overlay);
  }
}

function localRect(rect, origin) {
  return { x: rect.x - origin.x, y: rect.y - origin.y, width: rect.width, height: rect.height };
}

function watcherContext() {
  const overlay = overlays.get(activeDisplay);
  if (!overlay || overlay.win.isDestroyed() || hidden) return undefined;
  const origin = overlay.win.getContentBounds();
  const convert =
    process.platform === 'win32'
      ? rect => screen.screenToDipRect(overlay.win, rect)
      : isLinux && typeof screen.screenToDipPoint === 'function'
        ? rect => {
            const start = screen.screenToDipPoint({ x: rect.x, y: rect.y });
            const end = screen.screenToDipPoint({ x: rect.x + rect.width, y: rect.y + rect.height });
            return { ...start, width: end.x - start.x, height: end.y - start.y };
          }
        : undefined;
  return {
    origin,
    display: localRect(overlay.display.bounds, origin),
    convert,
    key: JSON.stringify([activeDisplay, origin, overlay.display.bounds]),
  };
}

function fakeRect(overlay) {
  const origin = overlay.win.getContentBounds();
  const area = layoutFor(overlay.display, origin, true).area;
  const width = Math.min(area.width, Math.max(200, area.width * 0.46));
  const height = Math.min(area.height, Math.max(120, area.height * 0.4));
  return (
    fakeByDisplay.get(overlay.display.id) || {
      x: area.x + (area.width - width) / 2,
      y: area.y + area.height * 0.31,
      width,
      height,
    }
  );
}

function sendDebug(overlay = overlays.get(activeDisplay)) {
  if (!overlay?.ready || hidden) return;
  overlay.win.webContents.send('pet:debug', { ...debugState, rect: fakeRect(overlay) });
}

function sendObstacles(overlay = overlays.get(activeDisplay)) {
  if (!overlay?.ready || hidden) return;
  const display = localRect(overlay.display.bounds, overlay.win.getContentBounds());
  const list = debugState.fake
    ? [
        {
          ...(debugState.fullscreen ? display : fakeRect(overlay)),
          id: 'debug-window',
          foreground: true,
        },
      ]
    : [
        ...windows,
        ...(overlay.shopRect
          ? [
              {
                ...overlay.shopRect,
                id: 'sloth-shop',
                foreground: overlay.win.isFocused(),
              },
            ]
          : []),
      ];
  const key = JSON.stringify(list);
  if (overlay.obstacleKey !== key) {
    overlay.obstacleKey = key;
    overlay.win.webContents.send('obstacles:update', list);
  }
}

function toggleDebug(key, enabled) {
  if (!developerTools) return;
  if (key === 'fullscreen') debugState.fake = enabled || debugState.fake;
  if (key === 'fake' && !enabled) debugState.fullscreen = false;
  debugState[key] = enabled;
  if (enabled) showPet();
  sendDebug();
  sendObstacles();
  updateTrayMenu();
}

// An explicit tray choice overrides the visibility saved when the preview opened.
function dismissPreview() {
  const previous = preview;
  preview = undefined;
  previous?.destroy();
}

function showPet() {
  if (quitting) return;
  dismissPreview();
  hidden = false;
  restorePortrait = false;
  for (const overlay of overlays.values()) {
    if (overlay.ready && !overlay.win.isVisible()) overlay.win.showInactive();
    sendLayout(overlay);
  }
}

function hidePet(keepPortrait = true) {
  dismissPreview();
  flushSave();
  hidden = true;
  restorePortrait = keepPortrait;
  for (const overlay of overlays.values()) {
    overlay.pendingTab = null;
    clearInput(overlay);
    sendLayout(overlay);
    if (!keepPortrait || overlay.display.id !== activeDisplay) overlay.win.hide();
  }
}

function previewBounds(area, width, height) {
  width = Math.min(width, Math.max(350, area.width - 32), area.width);
  height = Math.min(height, Math.max(360, area.height - 32), area.height);
  return {
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
  };
}

function openPreview() {
  if (quitting) return;
  if (preview) {
    if (preview.isMinimized()) preview.restore();
    preview.show();
    return;
  }
  const display = overlays.get(activeDisplay)?.display ?? screen.getPrimaryDisplay();
  const bounds = previewBounds(display.workArea, 1000, 780);
  const opaque = process.argv.includes('--slothy-3d-opaque');
  const win = new BrowserWindow({
    ...bounds,
    title: '3D preview · Slothy!',
    show: true,
    frame: false,
    movable: true,
    resizable: true,
    autoHideMenuBar: true,
    transparent: !opaque,
    backgroundColor: opaque ? '#faf6ec' : '#00000000',
    hasShadow: opaque,
    minWidth: Math.min(350, bounds.width),
    minHeight: Math.min(360, bounds.height),
    maximizable: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, 'slothy-view-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  const restorePet = !hidden;
  hidePet(false);
  preview = win;
  win.once('closed', () => {
    if (preview !== win) return;
    preview = undefined;
    if (restorePet) showPet();
  });
  const page = win.webContents;
  page.on('will-navigate', event => event.preventDefault());
  page.on('will-frame-navigate', event => event.preventDefault());
  page.setWindowOpenHandler(() => ({ action: 'deny' }));
  let studioBounds;
  page.ipc.on('slothy-view:command', (event, command, value) => {
    if (preview !== win || !event.senderFrame || event.senderFrame !== page.mainFrame) return;
    if (command === 'close') win.close();
    if (command === 'minimize') win.minimize();
    if (command === 'desktop' && !opaque && typeof value === 'boolean' && value !== Boolean(studioBounds)) {
      if (value) {
        studioBounds = win.getBounds();
        win.setBounds(previewBounds(screen.getDisplayMatching(studioBounds).workArea, 460, 410));
      } else {
        win.setBounds(studioBounds);
        studioBounds = undefined;
      }
      win.setAlwaysOnTop(value);
    }
  });
  for (const event of ['show', 'hide', 'minimize', 'restore']) {
    win.on(event, () => {
      if (!page.isDestroyed()) page.send('slothy-view:visible', event === 'show' || event === 'restore');
    });
  }
  const failed = error => {
    if (quitting || win.isDestroyed()) return;
    recordError(error);
    win.destroy();
    dialog.showErrorBox(APP_NAME, 'Could not open the 3D preview. You can still use the 2D sloth.');
  };
  page.on('render-process-gone', () => failed('3D preview renderer stopped.'));
  win
    .loadFile(path.join(__dirname, 'slothy-view.html'), { query: opaque ? { opaque: '1' } : {} })
    .catch(failed);
}

function showDefaultPet() {
  if (!tray || quitting) return;
  showPet();
}

function switchDesktopArt(enabled) {
  if (!tray || quitting) return;
  desktop3D = enabled;
  showPet();
  updateTrayMenu();
}

function openTab(tab) {
  showPet();
  const overlay = overlays.get(activeDisplay);
  if (!overlay) return;
  if (!overlay.ready) {
    overlay.pendingTab = tab;
    return;
  }
  overlay.win.focus();
  overlay.win.webContents.send('pet:open-tab', tab);
}

function createOverlay(display) {
  const win = new BrowserWindow({
    ...windowBoundsFor(display, isLinux),
    show: false,
    title: APP_NAME,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    skipTaskbar: true,
    ...(isLinux && { type: 'toolbar' }),
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      additionalArguments: playtest3D ? ['--slothy-playtest-renderer'] : [],
      backgroundThrottling: false,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  const overlay = { win, display, ready: false };
  clearInput(overlay);

  win.on('show', () => {
    pinOverlay(win);
    sendLayout(overlay);
  });
  win.on('focus', () => sendObstacles());
  win.on('blur', () => {
    sendObstacles();
    flushSave();
  });
  win.on('move', () => sendLayout(overlay));
  win.on('resize', () => sendLayout(overlay));
  win.on('close', event => {
    if (quitting) return;
    event.preventDefault();
    hidePet();
  });
  win.webContents.on('before-input-event', (event, input) => {
    const modifier = process.platform === 'darwin' ? input.meta : input.control;
    if (input.type === 'keyDown' && modifier && input.key?.toLowerCase() === 'w') {
      event.preventDefault();
      hidePet();
    }
  });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  let crashes = [];
  win.webContents.on('render-process-gone', (_event, details) => {
    if (quitting || win.isDestroyed() || details.reason === 'clean-exit') return;
    recordError('Renderer stopped (' + details.reason + ').', true);
    if (contentSession?.failed(overlay.contentVersion)) return;
    overlay.ready = false;
    clearInput(overlay);
    flushSave(true);
    const at = Date.now();
    crashes = crashes.filter(time => at - time < 60000);
    crashes.push(at);
    if (crashes.length <= 2) {
      setTimeout(() => {
        if (!quitting && !win.isDestroyed()) win.webContents.reload();
      }, 700);
    } else {
      void dialog.showMessageBox({
        type: 'warning',
        title: APP_NAME,
        message: 'The desktop view could not recover.',
        detail: 'Your saved sloth is on disk. Reopen the app to try again.',
      });
    }
  });
  win.webContents.on('did-start-navigation', ({ isSameDocument, isMainFrame }) => {
    if (!isMainFrame || isSameDocument) return;
    overlay.ready = false;
    overlay.layoutKey = undefined;
    overlay.obstacleKey = undefined;
    clearInput(overlay);
  });
  win.webContents.on('did-finish-load', () => {
    overlay.ready = true;
    if (!hidden || (restorePortrait && display.id === activeDisplay)) win.showInactive();
    sendLayout(overlay);
    if (overlay.pendingTab && !hidden && display.id === activeDisplay) {
      openTab(overlay.pendingTab);
    }
    overlay.pendingTab = null;
  });
  loadOverlay(overlay);
  return overlay;
}

function syncDisplays() {
  const displays = screen.getAllDisplays();
  const ids = new Set(displays.map(display => display.id));
  if (!ids.has(activeDisplay)) {
    windows = [];
    activeDisplay = screen.getPrimaryDisplay().id;
  }
  for (const [id, overlay] of overlays) {
    if (!ids.has(id)) {
      overlays.delete(id);
      overlay.win.destroy();
    }
  }
  for (const display of displays) {
    const overlay = overlays.get(display.id) || createOverlay(display);
    overlays.set(display.id, overlay);
    overlay.display = display;
    if (!hidden && activeDisplay !== display.id) overlay.pendingTab = null;
    overlay.win.setBounds(windowBoundsFor(display, isLinux));
    pinOverlay(overlay.win);
    if (process.platform === 'darwin') {
      overlay.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
    sendLayout(overlay);
  }
  contentSession?.reconcile(content?.version);
  updateTrayMenu();
}

function ownedOverlay(event) {
  if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) return null;
  return [...overlays.values()].find(overlay => overlay.win.webContents === event.sender) || null;
}

function activeOverlay(event) {
  const overlay = ownedOverlay(event);
  return !hidden && overlay?.display.id === activeDisplay ? overlay : null;
}

function inputOverlay(event) {
  const overlay = ownedOverlay(event);
  return (!hidden || restorePortrait) && overlay?.display.id === activeDisplay ? overlay : null;
}

function broadcastSave(save, restored = false) {
  for (const overlay of overlays.values()) {
    if (overlay.ready && !overlay.win.isDestroyed()) {
      overlay.win.webContents.send('pet:state', save, restored);
    }
  }
}

function publishSaveStatus() {
  const status = store.status();
  if (status.issue && status.issue !== knownIssue) recordError(status.issue);
  knownIssue = status.issue;
  for (const overlay of overlays.values()) {
    if (overlay.ready && !overlay.win.isDestroyed()) overlay.win.webContents.send('pet:save-status', status);
  }
}
function flushSave(force = false) {
  if (!store || store.status().readOnly) return;
  if (!force && !store.status().issue && Date.now() - store.status().lastSaved < 5000) return;
  try {
    broadcastSave(store.flush());
  } catch {}
  publishSaveStatus();
}
function dispatch(action) {
  const result = store.dispatch(action);
  if (result.ok) broadcastSave(result.save);
  publishSaveStatus();
  if (
    result.ok &&
    social &&
    ['equip', 'unequip', 'dye', 'appearance', 'randomize', 'wear-look', 'rename'].includes(action?.type)
  )
    void friendsRequest({ op: 'sync' });
  return result;
}

function recordError(error, fatal = false) {
  const message = typeof error === 'string' ? error : error?.message || 'Unknown application error';
  if (recentErrors.at(-1) !== message) {
    recentErrors.push(message.slice(0, 400));
    if (recentErrors.length > 12) recentErrors.shift();
  }
  try {
    reports?.capture(message, { fatal });
  } catch {}
}

function releaseStatus() {
  return {
    ...updateState,
    ...contentSession?.status(),
    statusMessage: updateState.message || '',
    shellVersion,
    build: require('./package.json').slothyBuild,
    version: content.version,
    channel: releaseConfiguration.channel || 'stable',
    configured: Boolean(releaseConfiguration.feedUrl && releaseConfiguration.publicKey),
  };
}

function publishReleaseStatus() {
  for (const overlay of overlays.values()) {
    if (overlay.ready && !overlay.win.isDestroyed())
      overlay.win.webContents.send('pet:release', releaseStatus());
  }
}

function loadOverlay(overlay, checkpoint) {
  overlay.contentVersion = content.version;
  overlay.restoreCheckpoint = checkpoint;
  overlay.win.loadFile(path.join(content.path, 'index.html')).catch(error => {
    if (overlay.win.isDestroyed() || quitting) return;
    if (!contentSession?.failed(overlay.contentVersion))
      console.error('Could not load the sloth overlay:', error);
  });
}

function contentItems(selection) {
  if (selection.path === __dirname) return bundledItems;
  const list = JSON.parse(readFileSync(path.join(selection.path, 'items.json'), 'utf8'));
  const ids = new Set();
  if (!Array.isArray(list) || !list.length || list.length > 2000) throw Error('Invalid item catalog.');
  for (const item of list) {
    if (
      !item ||
      typeof item.id !== 'string' ||
      !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(item.id) ||
      ids.has(item.id) ||
      typeof item.name !== 'string' ||
      !Number.isSafeInteger(item.price) ||
      item.price < 0 ||
      !Number.isFinite(item.width) ||
      !Number.isFinite(item.height) ||
      item.width <= 0 ||
      item.height <= 0
    ) {
      throw Error('Invalid item catalog.');
    }
    ids.add(item.id);
  }
  return list;
}

function reloadContent(checkpoint, { fallback = false } = {}) {
  let selected = contentStore.select();
  if (fallback && selected.pending) selected = { version: shellVersion, path: __dirname, pending: false };
  items = contentItems(selected);
  content = selected;
  clips = loadClips();
  store.setItems(items);
  for (const overlay of overlays.values()) {
    if (!overlay.win.isDestroyed())
      loadOverlay(overlay, overlay.display.id === activeDisplay ? checkpoint : undefined);
  }
}

function registerIpc() {
  ipcMain.handle('friends:action', (event, input) => {
    if (!activeOverlay(event) || store.status().readOnly) return { enabled: false };
    const checked = validateFriendsInput(input);
    if (checked.error) return { enabled: input?.op !== 'view', error: checked.error };
    if (input.op === 'view') return social.request(input);
    return friendsRequest(input);
  });
  if (playtest3D) {
    ipcMain.handle('pet:playtest-time', (event, minutes) => {
      if (!activeOverlay(event) || ![15, 60, 720].includes(minutes) || store.status().readOnly) return false;
      playtestOffset += minutes * 60_000;
      flushSave(true);
      return !store.status().issue;
    });
  }
  ipcMain.on('pet:open-3d', event => {
    if (!app.isPackaged && activeOverlay(event)) openPreview();
  });
  ipcMain.on('pet:hide', event => {
    if (activeOverlay(event)) hidePet(true);
  });
  ipcMain.on('pet:show', event => {
    if (hidden && restorePortrait && ownedOverlay(event)?.display.id === activeDisplay) showPet();
  });
  ipcMain.on('pet:renderer-ready', (event, version) => {
    const overlay = ownedOverlay(event);
    if (overlay?.contentVersion === version) contentSession?.ready(overlay.display.id, version);
  });
  ipcMain.on('pet:renderer-error', (event, message) => {
    if (ownedOverlay(event) && typeof message === 'string') recordError(message.slice(0, 400));
  });
  ipcMain.on('pet:reports', event => {
    if (activeOverlay(event)) reports?.open();
  });
  ipcMain.handle('pet:update', async (event, request) => {
    const overlay = activeOverlay(event);
    if (!overlay) return { error: 'Open controls on the active display.' };
    if (!validateUpdate(request)) return { error: 'Choose an update action.' };
    try {
      if (request?.type === 'check') return await updates.check();
      if (nativeDialogs || reports?.isOpen() || store.status().readOnly)
        return { error: 'Close dialogs and finish recovery before updating.' };
      if (request?.type === 'restart') {
        store.flush();
        return { ok: await updates.restart() };
      }
      if (request?.type === 'apply') {
        const snapshot = request.checkpoint;
        if (!snapshot?.support || JSON.stringify(snapshot).length > 12000)
          return { error: 'Wait for the sloth to settle on a surface.' };
        return { ok: contentSession.apply(request.version, snapshot) };
      }
    } catch (error) {
      return { error: error.message };
    }
    return { error: 'Choose an update action.' };
  });
  ipcMain.on('pet:developer-tools', event => {
    if (app.isPackaged || !activeOverlay(event)) return;
    developerTools = !developerTools;
    if (!developerTools) {
      Object.assign(debugState, { fake: false, fullscreen: false, surfaces: false });
      sendDebug();
      sendObstacles();
    }
    updateTrayMenu();
  });
  ipcMain.on('pet:toggle-debug', event => {
    if (!app.isPackaged && activeOverlay(event)) toggleDebug('surfaces', !debugState.surfaces);
  });
  ipcMain.on('obstacles:panel', (event, rect) => {
    const overlay = ownedOverlay(event);
    if (!overlay) return;
    overlay.shopRect = rect && clipRegions([rect], overlay.win.getContentBounds())[0];
    if (overlay.display.id === activeDisplay) sendObstacles(overlay);
  });
  ipcMain.on('obstacles:fake', (event, rect) => {
    const overlay = activeOverlay(event);
    if (!overlay || !debugState.fake || debugState.fullscreen) return;
    const clipped = clipRegions([rect], overlay.win.getContentBounds())[0];
    if (!clipped || clipped.width < 200 || clipped.height < 120) return;
    fakeByDisplay.set(overlay.display.id, clipped);
    sendObstacles(overlay);
  });
  ipcMain.on('pet:interactive', (event, interactive) => {
    const overlay = inputOverlay(event);
    if (overlay && typeof interactive === 'boolean') setInteractive(overlay, interactive);
  });
  ipcMain.on('pet:shape', (event, rectangles, passThrough) => {
    const overlay = inputOverlay(event);
    if (isLinux && overlay && Array.isArray(rectangles)) {
      setShape(overlay, clipRegions(rectangles, overlay.win.getContentBounds()), passThrough === true);
    }
  });
  ipcMain.on('pet:flush', event => {
    if (ownedOverlay(event)) flushSave();
  });
  ipcMain.handle('pet:certificate', event => {
    if (!activeOverlay(event) || store.status().readOnly) return null;
    return recoveryCode(store.get().dna);
  });
  ipcMain.handle('pet:recovery', async (event, request) => {
    if (!activeOverlay(event)) return { error: 'Open controls on your active display.' };
    if (!validateRecovery(request)) return { error: 'Choose a recovery action.' };
    nativeDialogs++;
    try {
      if (request?.type === 'export') {
        const { canceled, filePath } = await dialog.showSaveDialog({
          title: 'Download my sloth',
          defaultPath: 'Slothy.sloth',
          filters: [{ name: 'Sloth backup', extensions: ['sloth'] }],
        });
        if (canceled) return {};
        writeAtomic(filePath, JSON.parse(store.bundle(social.backup())));
        return { exported: true };
      }
      if (request?.type === 'import') {
        const { filePaths, canceled } = await dialog.showOpenDialog({
          title: 'Choose a sloth backup',
          properties: ['openFile'],
          filters: [{ name: 'Sloth backup', extensions: ['sloth'] }],
        });
        if (canceled) return {};
        if (statSync(filePaths[0]).size > MAX_BACKUP_BYTES) throw Error('This sloth file is too large.');
        const { state, friendsKey } = readBundle(readFileSync(filePaths[0], 'utf8'));
        const days = Math.max(0, Math.floor((Date.now() - state.dna.createdAt) / 86400000));
        const choice = await dialog.showMessageBox({
          type: 'question',
          title: 'Preview sloth backup',
          message: 'Meet ' + state.dna.name,
          detail:
            days +
            ' days together · ' +
            state.stats.coins +
            ' coins. The current sloth is backed up before switching.',
          buttons: ['Cancel', 'Restore backup'],
          defaultId: 0,
          cancelId: 0,
        });
        if (choice.response !== 1) return {};
        broadcastSave(store.importState(state), true);
        social.restore(friendsKey);
        publishSaveStatus();
        return { restored: true };
      }
      if (request?.type === 'identity') {
        if (typeof request.code !== 'string' || request.code.length > 100)
          return { error: 'Check the Recovery Code.' };
        const choice = await dialog.showMessageBox({
          type: 'question',
          title: 'Restore a sloth’s identity',
          message: 'Restore from Recovery Code?',
          detail:
            'This restores the adoption name, traits and appearance. A custom name, inventory, coins, bond and care history require a full backup.',
          buttons: ['Cancel', 'Restore identity'],
          defaultId: 0,
          cancelId: 0,
        });
        if (choice.response !== 1) return {};
        broadcastSave(store.restoreIdentity(request.code), true);
        publishSaveStatus();
        return { restored: true };
      }
    } catch (error) {
      return { error: error.message };
    } finally {
      nativeDialogs--;
    }
    return {};
  });
  ipcMain.handle('pet:get-data', event => {
    const overlay = ownedOverlay(event);
    if (!overlay) throw new Error('Unknown sloth overlay.');
    const sounds = {};
    for (const name of ['hover', 'tap', 'tab', 'purchase']) {
      const file = 'assets/audio/' + name + '.wav';
      if (existsSync(path.join(content.path, file))) sounds[name] = file;
    }
    const platformNotice = wayland
      ? 'Wayland limits desktop overlays and window discovery. This app uses XWayland when available. Choose an X11 session for full desktop patrol.'
      : '';
    const checkpoint = overlay.restoreCheckpoint;
    overlay.restoreCheckpoint = undefined;
    return {
      save: store.get(),
      status: store.status(),
      items,
      clips,
      sounds,
      platformNotice,
      checkpoint,
      release: releaseStatus(),
      reportAvailable: Boolean(releaseConfiguration.reportUrl),
    };
  });
  ipcMain.handle('pet:dispatch', (event, action) => {
    if (!ownedOverlay(event)) throw new Error('Unknown sloth overlay.');
    if (!activeOverlay(event))
      return { ok: false, save: store.get(), error: 'This sloth overlay is inactive.' };
    if (!validateDispatch(action)) return { ok: false, save: store.get(), error: 'Unknown action.' };
    return dispatch(action);
  });
}

function loadClips() {
  const file = path.join(content.path, 'app', 'assets', 'sloth', 'clips.json');
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    const sanitized = sanitizeClips(raw);
    for (const [name, clip] of Object.entries(sanitized)) {
      Object.assign(clip, clipPose({ ...raw[name], name }));
    }
    return sanitized;
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Could not load sloth clips:', error.message);
    return {};
  }
}

function updateTrayMenu() {
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Show sloth', click: showDefaultPet },
      { label: desktop3D ? 'Show 2D pet' : 'Show 3D pet', click: () => switchDesktopArt(!desktop3D) },
      ...(app.isPackaged ? [] : [{ label: '3D studio', click: openPreview }]),
      { label: 'Stats', click: () => openTab('stats') },
      { label: 'Shop', click: () => openTab('shop') },
      {
        label: 'Sloth lives on:',
        submenu: screen.getAllDisplays().map((display, index) => ({
          label: display.label || `Display ${index + 1}`,
          type: 'radio',
          checked: display.id === activeDisplay,
          click: () => {
            if (activeDisplay !== display.id) windows = [];
            activeDisplay = display.id;
            syncDisplays();
            if (preview) {
              const { width, height } = preview.getBounds();
              preview.setBounds(previewBounds(display.workArea, width, height));
            } else {
              showDefaultPet();
            }
          },
        })),
      },
      {
        label: 'Launch at login',
        type: 'checkbox',
        checked: isLoginEnabled(),
        click: item => {
          try {
            setLoginEnabled(item.checked);
          } catch (error) {
            dialog.showErrorBox('Could not update Launch at login', error.message);
          }
          updateTrayMenu();
        },
      },
      ...(developerTools
        ? [
            { type: 'separator' },
            {
              label: 'Debug: fake window',
              type: 'checkbox',
              checked: debugState.fake,
              click: item => toggleDebug('fake', item.checked),
            },
            {
              label: 'Debug: fake fullscreen',
              type: 'checkbox',
              checked: debugState.fullscreen,
              click: item => toggleDebug('fullscreen', item.checked),
            },
            {
              label: 'Debug: surfaces',
              sublabel: 'D while focused',
              type: 'checkbox',
              checked: debugState.surfaces,
              click: item => toggleDebug('surfaces', item.checked),
            },
          ]
        : []),
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() },
    ])
  );
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, args) => {
    if (!tray || quitting) return;
    if (args.includes('--slothy-2d')) switchDesktopArt(false);
    else if (args.includes('--slothy-3d')) switchDesktopArt(true);
    else showDefaultPet();
  });
  app.on('activate', showDefaultPet);
  app.on('window-all-closed', () => {
    // The tray remains available when a display's overlay is removed.
  });
  app.on('before-quit', () => {
    quitting = true;
  });
  app.on('will-quit', () => {
    clearInterval(saveTimer);
    clearInterval(releaseTimer);
    updates?.close();
    contentSession?.close();
    reports?.close();
    stopWatcher?.();
    try {
      flushSave(true);
    } catch (error) {
      console.error('Could not save sloth state:', error);
    }
    tray?.destroy();
  });

  app
    .whenReady()
    .then(() => {
      session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) =>
        callback(false)
      );
      session.defaultSession.setPermissionCheckHandler(() => false);
      app.dock?.hide();
      try {
        refreshLoginEntry();
      } catch {
        console.warn('Could not refresh the launch-at-login entry.');
      }
      Menu.setApplicationMenu(null);
      const profilePath = app.getPath('userData');
      contentStore = openContentStore({
        root: path.join(profilePath, 'content'),
        bundledPath: __dirname,
        shellVersion,
        bundledVersion: shellVersion,
        publicKey: releaseConfiguration.publicKey,
      });
      content = contentStore.select();
      if (content.reason) updateState.message = content.reason;
      try {
        items = contentItems(content);
      } catch {
        content = { version: shellVersion, path: __dirname, pending: false };
        updateState.message = 'The downloaded catalog could not load. Using bundled content.';
      }
      store = openSave(path.join(profilePath, 'sloth-save.json'), {
        items,
        keepUnavailable: true,
        now: () => Date.now() + playtestOffset,
      });
      social = require('./friends-client').client(
        path.join(profilePath, 'friends.json'),
        require('electron').safeStorage,
        () => store.get()
      );
      if (!store.status().readOnly) void friendsRequest({ op: 'sync' });
      setInterval(() => {
        if (!store.status().readOnly) void friendsRequest({ op: 'sync' });
      }, 90000).unref();
      if (playtest3D) playtestOffset = Math.max(0, (store.get().updatedAt ?? 0) - Date.now());
      clips = loadClips();
      reports = registerReports({
        profilePath,
        endpoint: releaseConfiguration.reportUrl,
        appVersion: shellVersion,
        contentVersion: () => content.version,
        getOverlay: () => overlays.get(activeDisplay)?.win,
        diagnostics: () => ({
          appVersion: shellVersion,
          contentVersion: content.version,
          os: process.platform,
          displays: screen
            .getAllDisplays()
            .map(display => ({ ...display.size, scaleFactor: display.scaleFactor })),
          recentErrors: [...recentErrors],
          saveIntegrity: store.status().readOnly
            ? 'recovery needed'
            : store.status().issue
              ? 'unavailable'
              : 'verified',
        }),
      });
      process.on('uncaughtExceptionMonitor', error => recordError(error, true));
      contentSession = createContentSession({
        store: contentStore,
        beforeSwitch(version) {
          store.flush();
          writeAtomic(
            path.join(profilePath, 'content-backups', version + '.sloth'),
            JSON.parse(store.bundle())
          );
        },
        reload: reloadContent,
        windows: () => [...overlays.keys()],
        notify: publishReleaseStatus,
      });
      const autoUpdater =
        app.isPackaged && releaseConfiguration.shellUpdates && releaseConfiguration.feedUrl
          ? require('electron-updater').autoUpdater
          : undefined;
      updates = createUpdates({
        configuration: releaseConfiguration,
        appVersion: shellVersion,
        profilePath,
        content: contentStore,
        autoUpdater,
        isPackaged: app.isPackaged,
        onContentReady: (version, metadata) => contentSession.offer(version, metadata),
        onStatus(state) {
          updateState = state;
          if (state.invalidateContent) contentSession.invalidate();
          else publishReleaseStatus();
        },
      });
      if (releaseConfiguration.feedUrl && releaseConfiguration.publicKey) {
        setTimeout(() => void updates?.check(), 3000).unref();
        releaseTimer = setInterval(() => void updates.check(), 60 * 60 * 1000);
        releaseTimer.unref();
      }
      registerIpc();
      // Click-through regions do not emit pointermove on Linux. Pass only
      // changed display-local positions to the active pet.
      let idle = false,
        lastOverlay;
      let lastPresence = performance.now();
      const presenceTimer = setInterval(() => {
        const now = performance.now();
        const seconds = Math.min(15, (now - lastPresence) / 1000);
        lastPresence = now;
        const overlay = overlays.get(activeDisplay);
        if (hidden || !overlay?.ready || overlay.win.isDestroyed()) return;
        const absent = powerMonitor.getSystemIdleTime() >= 300;
        if (absent !== idle || overlay !== lastOverlay) overlay.win.webContents.send('pet:idle', absent);
        lastOverlay = overlay;
        idle = absent;
        if (!idle && overlay.win.isVisible() && powerMonitor.getSystemIdleState(300) !== 'locked') {
          try {
            const next = store.presence(seconds);
            if (next) broadcastSave(next);
            publishSaveStatus();
          } catch {
            publishSaveStatus();
          }
        }
      }, 15000);
      app.once('will-quit', () => clearInterval(presenceTimer));
      const cursorTimer = setInterval(() => {
        const overlay = overlays.get(activeDisplay);
        if (!overlay?.ready || (hidden && !restorePortrait) || overlay.win.isDestroyed()) return;
        const p = screen.getCursorScreenPoint();
        const bounds = overlay.win.getContentBounds();
        const x = p.x - bounds.x,
          y = p.y - bounds.y;
        if (overlay.cursor?.x === x && overlay.cursor?.y === y) return;
        overlay.cursor = { x, y };
        overlay.win.webContents.send('pet:cursor', { x, y });
      }, 33);
      app.once('will-quit', () => clearInterval(cursorTimer));

      tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')));
      tray.setToolTip(APP_NAME);
      tray.on('click', showDefaultPet);
      syncDisplays();
      if (hidden) openPreview();
      else showDefaultPet();
      for (const event of ['display-added', 'display-removed', 'display-metrics-changed']) {
        screen.on(event, syncDisplays);
      }
      stopWatcher = startWindowWatcher({
        context: watcherContext,
        publish(next) {
          windows = next;
          sendObstacles();
        },
      });
      saveTimer = setInterval(() => flushSave(true), Math.min(30000, SAVE_TICK_MS));
      powerMonitor.on('suspend', () => flushSave(true));
    })
    .catch(error => {
      console.error('Could not start Slothy!:', error);
      app.exit(1);
    });
}
