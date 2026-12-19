const { powerMonitor, app, BrowserWindow, dialog, Menu, nativeImage, screen, Tray, ipcMain } = require('electron');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { SAVE_TICK_MS, PATROL_RECT } = require('./config');
const { startWindowWatcher } = require('./windowWatcher');
const { clipPose } = require('./pose');
const { sanitizeClips } = require('./clips');
const { clipRegions, layoutFor, windowBoundsFor } = require('./display');
const { isLoginEnabled, setLoginEnabled } = require('./login');
const { openSave } = require('./save');
const items = require('./items.json');

const APP_NAME = 'Sloth Desktop Pet';
const EMPTY_SHAPE = [{ x: -2, y: -2, width: 1, height: 1 }];
const isLinux = process.platform === 'linux';
const overlays = new Map();
let activeDisplay;
let hidden = false;
let tray;
let quitting = false;
let store;
let clips;
let saveTimer;
let stopWatcher;
let windows = [];
const debugState = { fake: false, fullscreen: false, surfaces: false };
const fakeByDisplay = new Map();

app.setName(APP_NAME);
if (isLinux) app.commandLine.appendSwitch('ozone-platform', 'x11');

function setInteractive(overlay, interactive) {
  if (isLinux || overlay.interactive === interactive) return;
  overlay.interactive = interactive;
  overlay.win.setIgnoreMouseEvents(!interactive, { forward: true });
}

function setShape(overlay, rectangles) {
  if (!isLinux) return;
  const shape = rectangles.length ? rectangles : EMPTY_SHAPE;
  const key = JSON.stringify(shape);
  if (key === overlay.shapeKey) return;
  overlay.win.setShape(shape);
  overlay.shapeKey = key;
}

function clearInput(overlay) {
  setInteractive(overlay, false);
  setShape(overlay, []);
}

function sendLayout(overlay) {
  if (!overlay.ready || overlay.win.isDestroyed()) return;
  const active = !hidden && overlay.display.id === activeDisplay;
  if (!active) clearInput(overlay);
  const content = overlay.win.getContentBounds();
  const layout = layoutFor(overlay.display, content, active);
  layout.display = localRect(overlay.display.bounds, content);
  layout.patrol = PATROL_RECT === 'bounds' ? layoutFor({
    ...overlay.display, workArea: overlay.display.bounds,
  }, content, active).area : layout.area;
  const key = JSON.stringify(layout);
  if (key === overlay.layoutKey) return;
  overlay.layoutKey = key;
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
  const convert = process.platform === 'win32' ? rect => screen.screenToDipRect(overlay.win, rect) :
    isLinux && typeof screen.screenToDipPoint === 'function' ? rect => {
      const start = screen.screenToDipPoint({ x: rect.x, y: rect.y });
      const end = screen.screenToDipPoint({ x: rect.x + rect.width, y: rect.y + rect.height });
      return { ...start, width: end.x - start.x, height: end.y - start.y };
    } : undefined;
  return { origin, display: localRect(overlay.display.bounds, origin), convert,
    key: JSON.stringify([activeDisplay, origin, overlay.display.bounds]) };
}

function fakeRect(overlay) {
  const origin = overlay.win.getContentBounds();
  const area = layoutFor(overlay.display, origin, true).area;
  const width = Math.min(area.width, Math.max(200, area.width * .46));
  const height = Math.min(area.height, Math.max(120, area.height * .40));
  return fakeByDisplay.get(overlay.display.id) || {
    x: area.x + (area.width - width) / 2, y: area.y + area.height * .31, width, height,
  };
}

function sendDebug(overlay = overlays.get(activeDisplay)) {
  if (!overlay?.ready || hidden) return;
  overlay.win.webContents.send('pet:debug', { ...debugState, rect: fakeRect(overlay) });
}

function sendObstacles(overlay = overlays.get(activeDisplay)) {
  if (!overlay?.ready || hidden) return;
  const display = localRect(overlay.display.bounds, overlay.win.getContentBounds());
  const list = debugState.fake ? [{
    ...(debugState.fullscreen ? display : fakeRect(overlay)), id: 'debug-window', foreground: true,
  }] : [...windows, ...(overlay.shopRect ? [{
    ...overlay.shopRect, id: 'sloth-shop', foreground: overlay.win.isFocused(),
  }] : [])];
  const key = JSON.stringify(list);
  if (overlay.obstacleKey !== key) {
    overlay.obstacleKey = key;
    overlay.win.webContents.send('obstacles:update', list);
  }
}

function toggleDebug(key, enabled) {
  if (key === 'fullscreen') debugState.fake = enabled || debugState.fake;
  if (key === 'fake' && !enabled) debugState.fullscreen = false;
  debugState[key] = enabled;
  if (enabled) showPet();
  sendDebug();
  sendObstacles();
  updateTrayMenu();
}

function showPet() {
  if (quitting) return;
  hidden = false;
  for (const overlay of overlays.values()) {
    if (overlay.ready && !overlay.win.isVisible()) overlay.win.showInactive();
    sendLayout(overlay);
  }
}

function hidePet() {
  hidden = true;
  for (const overlay of overlays.values()) {
    overlay.pendingTab = null;
    sendLayout(overlay);
    overlay.win.hide();
  }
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
      backgroundThrottling: false,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  const overlay = { win, display, ready: false };
  clearInput(overlay);

  win.on('show', () => {
    win.setAlwaysOnTop(true, 'screen-saver');
    sendLayout(overlay);
  });
  win.on('focus', () => sendObstacles());
  win.on('blur', () => sendObstacles());
  win.on('move', () => sendLayout(overlay));
  win.on('resize', () => sendLayout(overlay));
  win.on('close', (event) => {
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
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('did-start-loading', () => {
    overlay.ready = false;
    overlay.layoutKey = undefined;
    overlay.obstacleKey = undefined;
    clearInput(overlay);
  });
  win.webContents.on('did-finish-load', () => {
    overlay.ready = true;
    if (!hidden) win.showInactive();
    sendLayout(overlay);
    if (overlay.pendingTab && !hidden && display.id === activeDisplay) {
      openTab(overlay.pendingTab);
    }
    overlay.pendingTab = null;
  });
  win.loadFile(path.join(__dirname, 'index.html')).catch((error) => {
    if (!win.isDestroyed()) console.error('Could not load the sloth overlay:', error);
  });
  return overlay;
}

function syncDisplays() {
  const displays = screen.getAllDisplays();
  const ids = new Set(displays.map((display) => display.id));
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
    overlay.win.setAlwaysOnTop(true, 'screen-saver');
    if (process.platform === 'darwin') {
      overlay.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
    sendLayout(overlay);
  }
  updateTrayMenu();
}

function ownedOverlay(event) {
  if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) return null;
  return [...overlays.values()].find((overlay) => overlay.win.webContents === event.sender) || null;
}

function activeOverlay(event) {
  const overlay = ownedOverlay(event);
  return !hidden && overlay?.display.id === activeDisplay ? overlay : null;
}

function broadcastSave(save) {
  for (const overlay of overlays.values()) {
    if (overlay.ready && !overlay.win.isDestroyed()) {
      overlay.win.webContents.send('pet:state', save);
    }
  }
}

function dispatch(action) {
  const result = store.dispatch(action);
  if (result.ok) broadcastSave(result.save);
  return result;
}

function registerIpc() {
  ipcMain.on('pet:toggle-debug', event => {
    if (activeOverlay(event)) toggleDebug('surfaces', !debugState.surfaces);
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
    const overlay = activeOverlay(event);
    if (overlay && typeof interactive === 'boolean') setInteractive(overlay, interactive);
  });
  ipcMain.on('pet:shape', (event, rectangles) => {
    const overlay = activeOverlay(event);
    if (isLinux && overlay && Array.isArray(rectangles)) {
      setShape(overlay, clipRegions(rectangles, overlay.win.getContentBounds()));
    }
  });
  ipcMain.handle('pet:get-data', (event) => {
    if (!ownedOverlay(event)) throw new Error('Unknown sloth overlay.');
    const sounds={};
    for(const name of ['hover','tap','tab','purchase']){
      const file='assets/audio/'+name+'.wav';
      if(existsSync(path.join(__dirname,file))) sounds[name]=file;
    }
    return { save: store.get(), items, clips, sounds };
  });
  ipcMain.handle('pet:dispatch', (event, action) => {
    if (!ownedOverlay(event)) throw new Error('Unknown sloth overlay.');
    if (!activeOverlay(event)) return { ok: false, save: store.get(), error: 'This sloth overlay is inactive.' };
    return dispatch(action);
  });
}

function loadClips() {
  const file = path.join(__dirname, 'app', 'assets', 'sloth', 'clips.json');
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
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show sloth', click: showPet },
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
          showPet();
        },
      })),
    },
    {
      label: 'Launch at login',
      type: 'checkbox',
      checked: isLoginEnabled(),
      click: (item) => {
        try {
          setLoginEnabled(item.checked);
        } catch (error) {
          dialog.showErrorBox('Could not update Launch at login', error.message);
        }
        updateTrayMenu();
      },
    },
    { type: 'separator' },
    { label: 'Debug: fake window', type: 'checkbox', checked: debugState.fake,
      click: item => toggleDebug('fake', item.checked) },
    { label: 'Debug: fake fullscreen', type: 'checkbox', checked: debugState.fullscreen,
      click: item => toggleDebug('fullscreen', item.checked) },
    { label: 'Debug: surfaces', sublabel: 'D while focused', type: 'checkbox', checked: debugState.surfaces,
      click: item => toggleDebug('surfaces', item.checked) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showPet);
  app.on('activate', showPet);
  app.on('window-all-closed', () => {
    // The tray remains available when a display's overlay is removed.
  });
  app.on('before-quit', () => {
    quitting = true;
  });
  app.on('will-quit', () => {
    clearInterval(saveTimer);
    stopWatcher?.();
    try {
      store?.flush();
    } catch (error) {
      console.error('Could not save sloth state:', error);
    }
    tray?.destroy();
  });

  app.whenReady().then(() => {
    app.dock?.hide();
    Menu.setApplicationMenu(null);
    store = openSave(path.join(app.getPath('userData'), 'sloth-save.json'), { items });
    clips = loadClips();
    registerIpc();
    // Click-through regions do not emit pointermove on Linux. Pass only
    // changed display-local positions to the active pet.
    let idle=false, lastOverlay;
    let lastPresence=performance.now();
    const presenceTimer=setInterval(()=>{
      const now=performance.now();
      const seconds=Math.min(15,(now-lastPresence)/1000);
      lastPresence=now;
      const overlay=overlays.get(activeDisplay);
      if(hidden || !overlay?.ready || overlay.win.isDestroyed()) return;
      const absent=powerMonitor.getSystemIdleTime()>=300;
      if(absent!==idle || overlay!==lastOverlay) overlay.win.webContents.send('pet:idle',absent);
      lastOverlay=overlay;
      idle=absent;
      if(!idle && overlay.win.isVisible() && powerMonitor.getSystemIdleState(300)!=='locked'){
        try {
          const next=store.presence(seconds);
          if(next) broadcastSave(next);
        } catch (error) {
          console.error('Could not save companion time',error);
        }
      }
    },15000);
    app.once('will-quit',()=>clearInterval(presenceTimer));
    let lastCursor;
    const cursorTimer = setInterval(() => {
      const overlay = overlays.get(activeDisplay);
      if (!overlay?.ready || hidden || overlay.win.isDestroyed()) return;
      const p = screen.getCursorScreenPoint();
      const bounds = overlay.win.getContentBounds();
      const x = p.x-bounds.x, y = p.y-bounds.y;
      if (lastCursor?.x === x && lastCursor.y === y && lastCursor.id === activeDisplay) return;
      lastCursor = {x,y,id:activeDisplay};
      overlay.win.webContents.send('pet:cursor',{x,y});
    },33);
    app.once('will-quit', () => clearInterval(cursorTimer));

    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')));
    tray.setToolTip(APP_NAME);
    tray.on('click', showPet);
    syncDisplays();
    for (const event of ['display-added', 'display-removed', 'display-metrics-changed']) {
      screen.on(event, syncDisplays);
    }
    stopWatcher = startWindowWatcher({ context: watcherContext, publish(next) {
      windows = next;
      sendObstacles();
    } });
    saveTimer = setInterval(() => {
      const result = dispatch({ type: 'tick' });
      if (!result.ok) console.warn('Could not update sloth state:', result.error);
    }, SAVE_TICK_MS);
  }).catch((error) => {
    console.error('Could not start Sloth Desktop Pet:', error);
    app.exit(1);
  });
}
