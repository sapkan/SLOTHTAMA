// web-host-shim.js
// Makes the Electron desktop code run in a plain browser.
// In the desktop app, preload.js provides the real window.petHost.
(function () {
  if (window.petHost) return; // real Electron bridge present — leave it alone

  const noop = async () => ({ ok: true });

  window.petHost = new Proxy(
    {
      // Desktop-only actions: report that they're unavailable instead of crashing
      update: async () => ({
        ok: false,
        error: 'Updates are only available in the desktop app.'
      }),

      // The desktop app hands the renderer a save file on startup.
      // In the browser we supply an empty one so the app can boot.
      getData: async () => ({
        save: { settings: {} },
        release: {},
        items: {},
        sounds: {}
      }),

      onRelease: () => {},
      rendererError: (msg) => console.warn('[slothy]', msg),
      isDesktop: false,
      platform: 'web'
    },
    {
      // Any other petHost method the code calls becomes a harmless no-op
      get(target, prop) {
        if (prop in target) return target[prop];
        return noop;
      },
      has() {
        return true;
      }
    }
  );
})();
