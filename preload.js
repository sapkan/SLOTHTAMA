// Copyright (c) 2026 sapkan. All rights reserved.
const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, ...payload) => callback(...payload);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld('petHost', {
  playtest3D: process.argv.includes('--slothy-playtest-renderer'),
  ...(process.argv.includes('--slothy-playtest-renderer')
    ? { playtestTime: minutes => ipcRenderer.invoke('pet:playtest-time', minutes) }
    : {}),
  friends: input => ipcRenderer.invoke('friends:action', input),
  onFriends: callback => subscribe('friends:state', callback),
  copyFriendCode: code => {
    if (/^[A-Z2-9]{10}$/.test(code)) require('electron').clipboard.writeText(code);
  },
  onObstacles: callback => subscribe('obstacles:update', callback),
  onIdle: callback => subscribe('pet:idle', callback),
  onCursor: callback => subscribe('pet:cursor', callback),
  toggleDebug: () => ipcRenderer.send('pet:toggle-debug'),
  toggleDeveloperTools: () => ipcRenderer.send('pet:developer-tools'),
  rendererReady: version => ipcRenderer.send('pet:renderer-ready', version),
  rendererError: message => ipcRenderer.send('pet:renderer-error', message),
  onRelease: callback => subscribe('pet:release', callback),
  update: request => ipcRenderer.invoke('pet:update', request),
  openReports: () => ipcRenderer.send('pet:reports'),
  ...(process.defaultApp ? { open3D: () => ipcRenderer.send('pet:open-3d') } : {}),
  show: () => ipcRenderer.send('pet:show'),
  hide: () => ipcRenderer.send('pet:hide'),
  reportRequest: request => ipcRenderer.invoke('report:request', request),
  onDebug: callback => subscribe('pet:debug', callback),
  reportPanel: rect => ipcRenderer.send('obstacles:panel', rect),
  moveFake: rect => ipcRenderer.send('obstacles:fake', rect),
  linux: process.platform === 'linux',
  onLayout: callback => subscribe('pet:layout', callback),
  onSaveStatus: callback => subscribe('pet:save-status', callback),
  flush: () => ipcRenderer.send('pet:flush'),
  certificate: () => ipcRenderer.invoke('pet:certificate'),
  recovery: request => ipcRenderer.invoke('pet:recovery', request),
  onState: callback => subscribe('pet:state', callback),
  onOpenTab: callback => subscribe('pet:open-tab', callback),
  interactive: inside => ipcRenderer.send('pet:interactive', inside),
  shape: (rectangles, passThrough = false) => ipcRenderer.send('pet:shape', rectangles, passThrough),
  getData: () => ipcRenderer.invoke('pet:get-data'),
  dispatch: action => ipcRenderer.invoke('pet:dispatch', action),
});
