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
