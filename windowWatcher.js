// Copyright (c) 2026 sapkan. All rights reserved.
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { selectTarget } = require('./surfaces');
const execute = promisify(execFile);
const run = async (program, ...args) =>
  (await execute(program, args, { timeout: 900, env: { ...process.env, LC_ALL: 'C' } })).stdout;
const SYSTEM_OWNERS =
  /^(?:dock|finder desktop|window server|windowserver|systemuiserver|control center|controlcenter|windows shell experience host|shellexperiencehost(?:\.exe)?|gnome-shell|plasmashell|xfce4-panel|xfdesktop|xwayland)$/i;
const SYSTEM_TITLES = /^(?:program manager|desktop|taskbar|menu bar|notification center)$/i;

async function listX11() {
  const root = await run(
    'xprop',
    '-root',
    '_NET_CLIENT_LIST_STACKING',
    '_NET_ACTIVE_WINDOW',
    '_NET_SUPPORTING_WM_CHECK'
  );
  const stack = root.split('\n').find(line => line.startsWith('_NET_CLIENT_LIST_STACKING'));
  if (!stack?.includes('#')) {
    if (/_NET_SUPPORTING_WM_CHECK\(WINDOW\): window id # 0x0*[1-9a-f]/i.test(root)) return [];
    throw new Error('The X11 window manager does not expose an EWMH window list.');
  }
  const activeId = root
    .split('\n')
    .find(line => line.startsWith('_NET_ACTIVE_WINDOW'))
    ?.match(/0x[0-9a-f]+/i)?.[0];
  const ids = (stack.match(/0x[0-9a-f]+/gi) || []).slice(-128);
  const windows = await Promise.all(
    ids.map(async id => {
      try {
        const props = await run(
          'xprop',
          '-id',
          id,
          '_NET_WM_WINDOW_TYPE',
          '_NET_WM_STATE',
          '_NET_WM_PID',
          '_NET_FRAME_EXTENTS',
          '_NET_WM_NAME',
          'WM_CLASS'
        );
        const type = props.split('\n').find(line => line.startsWith('_NET_WM_WINDOW_TYPE')) || '';
        if (
          /WINDOW_TYPE_(DESKTOP|DOCK|TOOLBAR|MENU|SPLASH|DROPDOWN_MENU|POPUP_MENU|TOOLTIP|NOTIFICATION|COMBO|DND)\b/.test(
            type
          )
        )
          return null;
        if (/STATE_HIDDEN\b/.test(props)) return null;
        const info = await run('xwininfo', '-id', id);
        if (!/Map State:\s+IsViewable\b/.test(info) || /Override Redirect State:\s+yes/i.test(info))
          return null;
        const number = label => Number(info.match(new RegExp(label + ':\\s*(-?\\d+)'))?.[1]);
        const extents = props
          .match(/_NET_FRAME_EXTENTS\(CARDINAL\) = (\d+), (\d+), (\d+), (\d+)/)
          ?.slice(1)
          .map(Number) || [0, 0, 0, 0];
        const [l, r, t, b] = extents;
        return {
          id,
          foreground: id === activeId,
          visible: true,
          owner: {
            processId: Number(props.match(/_NET_WM_PID\(CARDINAL\) = (\d+)/)?.[1]),
            name: props.match(/WM_CLASS\(STRING\) = ".*?", "([^"]+)"/)?.[1],
          },
          title: props.match(/_NET_WM_NAME\(UTF8_STRING\) = "(.*?)"/)?.[1],
          bounds: {
            x: number('Absolute upper-left X') - l,
            y: number('Absolute upper-left Y') - t,
            width: number('Width') + l + r,
            height: number('Height') + t + b,
          },
        };
      } catch {
        return null; // A window can disappear between enumeration and inspection.
      }
    })
  );
  return windows.filter(Boolean);
}

function localWindows(windows, origin, convert = rect => rect, pid = process.pid) {
  return windows.flatMap(window => {
    if (
      !window?.bounds ||
      window.id == null ||
      window.owner?.processId === pid ||
      window.minimized ||
      window.isMinimized ||
      window.visible === false ||
      window.isVisible === false ||
      window.system ||
      window.isSystemWindow ||
      SYSTEM_OWNERS.test(window.owner?.name || '') ||
      SYSTEM_TITLES.test(window.title || '')
    )
      return [];
    const bounds = convert(window.bounds);
    if (
      ![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite) ||
      bounds.width < 200 ||
      bounds.height < 120
    )
      return [];
    return [
      {
        ...bounds,
        x: bounds.x - origin.x,
        y: bounds.y - origin.y,
        id: String(window.id),
        foreground: Boolean(window.foreground),
        visible: true,
      },
    ];
  });
}

function startWindowWatcher({ context, publish, warn = console.warn, platform = process.platform }) {
  let running = true;
  let timer;
  let previous;
  let fastUntil = 0;
  let warned = false;
  const started = Date.now();
  let nativeModule;

  async function poll() {
    if (!running) return;
    try {
      const ctx = context();
      if (!ctx) return;
      let windows;
      if (platform === 'linux') {
        if (process.env.XDG_SESSION_TYPE === 'wayland' || !process.env.DISPLAY) {
          throw new Error('Window enumeration is unavailable on Wayland or without an X11 display.');
        }
        // EWMH supplies visibility, actual window IDs and dock types, which
        // get-windows does not expose consistently on X11.
        windows = await listX11();
      } else {
        nativeModule ||= import('get-windows');
        const native = await nativeModule;
        const options = { accessibilityPermission: false, screenRecordingPermission: false };
        const [all, active] = await Promise.all([native.openWindows(options), native.activeWindow(options)]);
        if (!Array.isArray(all)) throw new Error('The OS did not provide an open-window list.');
        windows = all.map(window => ({ ...window, foreground: window.id === active?.id }));
      }
      if (!running || context()?.key !== ctx.key) return;
      const list = localWindows(windows, ctx.origin, ctx.convert);
      const target = selectTarget(list, ctx.display);
      const signature =
        target && JSON.stringify([target.id, target.x, target.y, target.width, target.height]);
      if (signature && previous && signature !== previous) fastUntil = Date.now() + 500;
      previous = signature;
      publish(list);
    } catch (error) {
      if (!running) return;
      if (!warned && (platform !== 'linux' || Date.now() - started > 1250)) {
        warned = true;
        warn(`Sloth window watcher unavailable: ${error.message} Desktop patrol remains available.`);
      }
      previous = undefined;
      publish([]);
    } finally {
      if (running) timer = setTimeout(poll, Date.now() < fastUntil ? 67 : 250);
    }
  }
  void poll();
  return () => {
    running = false;
    clearTimeout(timer);
  };
}

module.exports = { startWindowWatcher, localWindows, listX11 };
