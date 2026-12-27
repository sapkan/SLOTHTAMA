// Copyright (c) 2026 sapkan. All rights reserved.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('slothyView', {
  close: () => ipcRenderer.send('slothy-view:command', 'close'),
  minimize: () => ipcRenderer.send('slothy-view:command', 'minimize'),
  desktop: enabled => {
    if (typeof enabled === 'boolean') ipcRenderer.send('slothy-view:command', 'desktop', enabled);
  },
  onVisible(callback) {
    const listener = (_event, visible) => callback(visible);
    ipcRenderer.on('slothy-view:visible', listener);
    return () => {
      ipcRenderer.removeListener('slothy-view:visible', listener);
    };
  },
});
