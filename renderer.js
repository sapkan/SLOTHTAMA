// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  const $ = id => document.getElementById(id);
  const ui = $('pet-ui');
  const panel = $('pet-panel');
  const launcher = $('pet-launcher');
  const scene = document.querySelector('body > canvas');
  const stage = $('placement-stage');
  const editButton = $('pet-edit');
  const editBanner = $('edit-banner');
  const controls = $('placement-controls');
  const tabs = ['care', 'boutique', 'dna', 'friends', 'home', 'stats', 'items', 'build', 'settings'];
  const desktopDock = typeof petHost.open3D === 'function';
  const extraTab = tab => tabs.indexOf(tab) >= (desktopDock ? 4 : 3);
  if (desktopDock) {
    document.documentElement.classList.add('desktop-dock');
    tabs.splice(3, 0, tabs.pop());
    $('settings-tab').classList.remove('extra');
    $('more').before($('settings-tab'));
    $('more').textContent = 'More';
  }
  const fake = $('debug-window');

  let brain, social;
  if (!petHost.friends) $('friends-tab').hidden = true;
  let hud;
  let shop;
  let save, saveStatus, recovery;
  let pendingNotes, notesTimer;
  let layout;
  let pointer;
  let slothRect, lightRegion;
  let debugRegions = [];
  let obstacles = [];
  let debug = {};
  let fakeDrag;
  let lastPanelReport = '';
  let held = false;
  let interactive = false;
  let lastShape = '';

  let refreshQueued = false;
  let release = {},
    applyingUpdate = false;
  let nextOfferAt = 0;

  function showRelease(state) {
    if (!state) return;
    release = state;
    const notice = state.minimum
      ? 'Version ' + state.minimum.version + ' or later is recommended. ' + state.minimum.reason
      : state.message ||
        state.statusMessage ||
        (state.configured
          ? 'Updates are checked in the background.'
          : 'Updates are unavailable in this build.');
    const label = $('release-status');
    if ($('build-identity'))
      $('build-identity').textContent =
        'Slothy! ' +
        (state.shellVersion || state.version) +
        (state.build
          ? ' · ' + state.build.commit.slice(0, 10) + ' · Built ' + state.build.builtAt.slice(0, 10) + ' UTC'
          : '');
    const text = 'Content ' + state.version + ' · ' + state.channel + '. ' + notice;
    if (label.textContent !== text) label.textContent = text;
    $('check-update').hidden = !state.configured || state.testing;
    $('apply-update').hidden = !state.available;
    $('install-update').hidden = !state.shellReady;
  }

  async function applyUpdate(type, automatic = false) {
    if (applyingUpdate || !layout?.active) return;
    const blocked = () =>
      held ||
      fakeDrag ||
      uiPressed ||
      shop?.isEditing() ||
      dialog() ||
      prefs.pinned ||
      prefs.always ||
      saveStatus?.readOnly;
    if (blocked()) {
      if (!automatic)
        $('release-status').textContent =
          'Finish editing or dragging, close any dialogs, and unpin the dock.';
      return;
    }
    if (automatic && panel.classList.contains('open')) return;
    applyingUpdate = true;
    try {
      await saveNotes();
      if (blocked() || pendingNotes) return;
      const checkpoint = brain?.checkpoint();
      if (type === 'apply' && !checkpoint) {
        if (!automatic) $('release-status').textContent = 'Wait for your sloth to settle on a surface.';
        return;
      }
      document.body.inert = true;
      const result = await petHost.update(
        type === 'apply' ? { type, version: release.available, checkpoint } : { type }
      );
      if (!result?.ok && !automatic)
        $('release-status').textContent = result?.error || 'Check for an update again.';
    } catch {
      if (!automatic) $('release-status').textContent = 'The update could not be applied. Try again later.';
    } finally {
      document.body.inert = false;
      applyingUpdate = false;
    }
  }

  petHost.onRelease(showRelease);
  window.addEventListener('error', event =>
    petHost.rendererError(event.message || 'The desktop view stopped responding.')
  );
  window.addEventListener('unhandledrejection', event =>
    petHost.rendererError(event.reason?.message || 'A desktop task failed.')
  );

  const reveal = SlothReveal.createReveal();
  const defaults = SlothReveal.defaults;
  const prefs = {
    radius: defaults.REVEAL_RADIUS_PX,
    hideRadius: defaults.HIDE_RADIUS_PX,
    dwellMs: defaults.DWELL_MS,
    graceMs: defaults.GRACE_MS,
    fadeMs: defaults.FADE_MS,
    pinned: false,
    always: false,
    reduced: false,
    alerts: false,
    size: 100,
  };
  const hint = $('first-hint');
  let care, boutique, preview;
  const dialog = () => panel.querySelector('[role="dialog"]:not([hidden]),dialog[open]');
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'sloth-ui-v1';
  try {
    Object.assign(prefs, JSON.parse(localStorage.getItem(storageKey)));
  } catch {}
  if (!Number.isFinite(prefs.size) || prefs.size < 70 || prefs.size > 150) prefs.size = 100;
  let deadline,
    hintTimer,
    command,
    blurred = false,
    touch = false,
    keyboard = false;
  let uiPressed = false,
    settingsReady = false,
    showHint = !localStorage.getItem('sloth-hint-v1');
  let activeTab = 'care';
  let fallback;
  let portraitDrag;
  let draggedPortrait = false;
  const clampUnit = value => Math.min(1, Math.max(0, value));
  let portraitFur;
  function paintBubble(fur = 'Natural') {
    if (fur === portraitFur) return;
    portraitFur = fur;
    const ctx = $('portrait').getContext('2d');
    ctx.resetTransform();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(1.72, 0, 0, 1.72, 72, 73);
    const rig = {
      spine: Array.from({ length: 6 }, () => ({ position: { x: 0, y: 0 } })),
      view: { yaw: -0.09, pitch: 0, blink: 0, yawn: 0, curl: 0, roll: -0.1 },
    };
    ctx.scale(1, -1);
    SlothPortrait.draw(ctx, rig, { d: { x: 1, y: 0 }, n: { x: 0, y: -1 }, reducedMotion: true, fur });
  }
  function applySettings() {
    $('pet-size').value = prefs.size;
    $('size-value').textContent = prefs.size + '%';
    ui.style.setProperty('--fade', prefs.fadeMs + 'ms');
    ui.classList.toggle('reduced', prefs.reduced || systemMotion.matches);
    $('pin').setAttribute('aria-pressed', String(prefs.pinned));
    for (const key of Object.keys(prefs)) {
      const el = $(key);
      if (!el) continue;
      if (el.type === 'checkbox') el.checked = prefs[key];
      else el.value = prefs[key];
    }
    if (settingsReady) localStorage.setItem(storageKey, JSON.stringify(prefs));
    settingsReady = true;
    queueRegions();
  }
  function dismissHint() {
    clearTimeout(hintTimer);
    hint.hidden = true;
    launcher.classList.remove('hinting');
    localStorage.setItem('sloth-hint-v1', 'seen');
    queueRegions();
  }
  function requestControls(action) {
    command = action;
    if (['show', 'toggle', 'focus'].includes(action)) blurred = false;
    queueRegions();
  }
  function readReveal(editing) {
    const now = performance.now();
    const box = visibleRect(launcher);
    if (!box) return reveal.snapshot();
    const prev = reveal.snapshot();
    const rects = prev.shown ? [visibleRect(panel), visibleRect(controls)] : [];
    const focused =
      panel.contains(document.activeElement) &&
      (keyboard || document.activeElement.matches('input,textarea,select,[contenteditable=true]'));
    const renaming = panel.contains(document.activeElement?.closest('.rename-sloth'));
    const state = reveal.update(now, {
      ...prefs,
      command,
      touch,
      // X11 can temporarily blur the shaped overlay while the name editor
      // is focused. Keep its controls available until editing ends.
      blurred: blurred && !renaming,
      editing,
      focused,
      dialog: !!dialog(),
      dragging: !!(uiPressed || shop?.isPlacing()),
      point: pointer,
      rects,
      center: { x: box.x + box.width / 2, y: box.y + box.height / 2 },
      width: layout.area.width,
      height: layout.area.height,
    });
    command = undefined;
    clearTimeout(deadline);
    const next = reveal.nextAt();
    if (Number.isFinite(next)) deadline = setTimeout(queueRegions, Math.max(1, Math.ceil(next - now)));
    launcher.classList.toggle('near', state.near);
    if (ui.dataset.state !== state.state) {
      ui.dataset.state = state.state;
      panel.classList.toggle('open', state.shown);
      panel.inert = !state.interactive;
      panel.setAttribute('aria-hidden', String(!state.interactive));
      launcher.setAttribute('aria-expanded', String(state.shown));
      if (state.shown && !hint.hidden) dismissHint();
      if (!state.shown) {
        boutique?.clear();
        $('shortcuts').hidden = true;
        $('help').setAttribute('aria-expanded', 'false');
      }
    }
    return state;
  }

  function visibleRect(element) {
    const { x, y, width, height } = element.getBoundingClientRect();
    return width > 0 && height > 0 ? { x, y, width, height } : null;
  }

  function layoutUi() {
    const area = layout?.area;
    stage.hidden = scene.hidden = !layout?.active;
    ui.hidden = !layout?.active && !layout?.restorePortrait;
    ui.toggleAttribute('data-restore-only', layout?.restorePortrait === true);
    launcher.setAttribute('aria-label', layout?.restorePortrait ? 'Show Slothy' : 'Sloth controls');
    launcher.title = layout?.restorePortrait
      ? 'Show Slothy'
      : 'Click to open. Drag or use the arrow keys to move.';
    if (!area) return;
    if (layout.active && showHint) {
      showHint = false;
      hint.hidden = false;
      launcher.classList.add('hinting');
      localStorage.setItem('sloth-hint-v1', 'seen');
      hintTimer = setTimeout(dismissHint, 5500);
    }
    positionPortrait();
  }

  // On-screen keyboards can shrink or pan the visual viewport without
  // changing Electron's work area. Keep the editor inside the visible part.
  function visibleWorkArea() {
    const area = layout.area;
    const viewport = window.visualViewport;
    if (!viewport) return area;
    const x = Math.max(area.x, viewport.offsetLeft);
    const y = Math.max(area.y, viewport.offsetTop);
    return {
      x,
      y,
      width: Math.max(0, Math.min(area.x + area.width, viewport.offsetLeft + viewport.width) - x),
      height: Math.max(0, Math.min(area.y + area.height, viewport.offsetTop + viewport.height) - y),
    };
  }

  function positionPortrait() {
    if (!layout?.active && !layout?.restorePortrait) return;
    const area = visibleWorkArea();
    for (const [key, value] of Object.entries(area)) {
      document.documentElement.style.setProperty(`--work-${key}`, `${value}px`);
    }
    const { x, y } = prefs.portraitPosition || {};
    ui.classList.toggle('portrait-moved', Number.isFinite(x) && Number.isFinite(y));
    if (!ui.classList.contains('portrait-moved')) return;
    const size = launcher.offsetWidth;
    const left = area.x + clampUnit(x) * Math.max(0, area.width - size);
    const top = area.y + clampUnit(y) * Math.max(0, area.height - launcher.offsetHeight);
    const above = top - area.y;
    const below = area.y + area.height - top - launcher.offsetHeight;
    const dockLeft = Math.max(area.x, Math.min(left, area.x + area.width - panel.offsetWidth));
    ui.style.setProperty('--portrait-left', left + 'px');
    ui.style.setProperty('--portrait-top', top + 'px');
    ui.style.setProperty('--dock-left', dockLeft + 'px');
    ui.style.setProperty('--dock-edge', (above > below ? top - 9 : top + launcher.offsetHeight + 9) + 'px');
    ui.style.setProperty('--dock-room', Math.max(0, Math.max(above, below) - 17) + 'px');
    ui.classList.toggle('dock-above', above > below);
  }

  function movePortrait(left, top) {
    const area = visibleWorkArea();
    prefs.portraitPosition = {
      x: clampUnit((left - area.x) / Math.max(1, area.width - launcher.offsetWidth)),
      y: clampUnit((top - area.y) / Math.max(1, area.height - launcher.offsetHeight)),
    };
    if (!hint.hidden) dismissHint();
    positionPortrait();
    queueRegions();
  }

  function showFake() {
    fake.hidden = !layout?.active || !debug.fake;
    const rect = debug.fullscreen ? layout?.area : debug.rect;
    if (!rect) return;
    fake.classList.toggle('is-fullscreen', Boolean(debug.fullscreen));
    for (const [key, value] of Object.entries({
      left: rect.x,
      top: rect.y,
      width: rect.width,
      height: rect.height,
    })) {
      fake.style[key] = `${value}px`;
    }
  }

  function fakeRegions() {
    const rect = visibleRect(fake);
    if (!rect) return [];
    if (!debug.fullscreen) return [rect];
    if (!petHost.linux) return [];
    const { x, y, width, height } = rect;
    return [
      { x, y, width, height: 5 },
      { x, y: y + height - 5, width, height: 5 },
      { x, y, width: 5, height },
      { x: x + width - 5, y, width: 5, height },
      visibleRect(fake.querySelector('span')),
    ].filter(Boolean);
  }

  fake.addEventListener('pointerdown', event => {
    if (event.button !== 0 || debug.fullscreen || !debug.rect) return;
    fakeDrag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      rect: debug.rect,
      resize: event.target.classList.contains('debug-resize'),
    };
    fake.setPointerCapture(event.pointerId);
    queueRegions();
  });
  fake.addEventListener('pointermove', event => {
    if (fakeDrag?.id !== event.pointerId || !layout?.active) return;
    const { rect, resize } = fakeDrag;
    const { x, y, width, height } = layout.area;
    const dx = event.clientX - fakeDrag.x;
    const dy = event.clientY - fakeDrag.y;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    debug.rect = resize
      ? {
          ...rect,
          width: clamp(rect.width + dx, 200, x + width - rect.x),
          height: clamp(rect.height + dy, 120, y + height - rect.y),
        }
      : {
          ...rect,
          x: clamp(rect.x + dx, x, x + width - rect.width),
          y: clamp(rect.y + dy, y, y + height - rect.height),
        };
    showFake();
    petHost.moveFake(debug.rect);
    queueRegions();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    fake.addEventListener(event, () => {
      fakeDrag = null;
      queueRegions();
    });
  }

  function refreshRegions() {
    if (!refreshQueued) return;
    refreshQueued = false;
    clearTimeout(fallback);
    if (layout?.restorePortrait) {
      const rect = visibleRect(launcher);
      if (!rect) return;
      const inside =
        !!pointer &&
        pointer.x >= rect.x &&
        pointer.x < rect.x + rect.width &&
        pointer.y >= rect.y &&
        pointer.y < rect.y + rect.height;
      if (petHost.linux) {
        const shape = JSON.stringify([rect, !inside]);
        if (shape !== lastShape) {
          lastShape = shape;
          petHost.shape([rect], !inside);
        }
      } else if (inside !== interactive) {
        interactive = inside;
        petHost.interactive(inside);
      }
      return;
    }
    if (!layout?.active) return;
    brain?.track(pointer);
    const editing = Boolean(layout?.active && shop?.isEditing());
    document.body.classList.toggle('is-editing', editing);
    const placing = Boolean(shop?.isPlacing());
    if (editButton.getAttribute('aria-pressed') !== String(editing)) {
      editButton.setAttribute('aria-pressed', String(editing));
      $('edit-label').textContent = editing ? 'Done' : 'Edit';
      editButton.title = editing ? 'Finish editing (E)' : 'Edit items (E when the pet is focused)';
    }
    editBanner.hidden = !editing || placing || !save?.placed.length;
    panel.classList.toggle('placing', placing);
    $('undo').disabled = placing || !shop?.canUndo();
    $('redo').disabled = placing || !shop?.canRedo();
    const bubbleRect = visibleRect(launcher);
    const revealState = readReveal(editing);
    const painted = revealState.interactive || (petHost.linux && revealState.state === 'HIDING');
    const panelRect = painted ? visibleRect(panel) : null;
    const shopRect = ['items', 'clothes', 'build'].includes(activeTab) && !editing ? panelRect : null;
    const reportKey = JSON.stringify(shopRect);
    if (reportKey !== lastPanelReport) {
      lastPanelReport = reportKey;
      petHost.reportPanel(shopRect);
    }
    const gap =
      pointer &&
      slothRect &&
      pointer.x >= slothRect.x &&
      pointer.x < slothRect.x + slothRect.width &&
      pointer.y >= slothRect.y &&
      pointer.y < slothRect.y + slothRect.height &&
      globalThis.SlothyPlayable?.isReady() &&
      !globalThis.SlothyPlayable.hit(pointer);
    const regions = layout?.active
      ? [
          bubbleRect,
          panelRect,
          visibleRect(hint),
          visibleRect(controls),
          gap || social?.away() ? null : slothRect,
          social && visibleRect(social.notice),
          ...fakeRegions(),
          ...(shop?.getRegions() || []),
        ].filter(Boolean)
      : [];
    const inside = Boolean(
      layout?.active &&
        (held ||
          portraitDrag ||
          fakeDrag ||
          (pointer &&
            regions.some(
              ({ x, y, width, height }) =>
                pointer.x >= x && pointer.x < x + width && pointer.y >= y && pointer.y < y + height
            )))
    );
    if (petHost.linux) {
      // setShape clips paint as well as hits on X11. Only expose the
      // additional pixels while the window ignores clicks over the light.
      const rectangles = [...regions, ...debugRegions];
      if (gap && slothRect && !social?.away()) rectangles.push(slothRect);
      const pair = social && visibleRect(social.playdate || social.stage);
      if (pair) rectangles.push(pair);
      if (lightRegion) rectangles.push(lightRegion);
      // A held or falling body can leave last frame's sprite before the next
      // shape IPC lands. Keep the work area painted until the motion settles.
      if (layout.area && (held || shop?.coversDesktop?.())) rectangles.push(layout.area);
      const passThrough = !inside;
      const shape = JSON.stringify([rectangles, passThrough]);
      if (shape !== lastShape) {
        lastShape = shape;
        petHost.shape(rectangles, passThrough);
      }
      return;
    }
    if (inside !== interactive) {
      interactive = inside;
      petHost.interactive(inside);
    }
  }

  function queueRegions() {
    if (refreshQueued) return;
    refreshQueued = true;
    // A held sloth moves before the next compositor frame. On X11 the shape
    // clips paint, so the swing has to open before that frame is drawn.
    if (petHost.linux && (held || shop?.coversDesktop?.())) {
      refreshRegions();
      return;
    }
    requestAnimationFrame(refreshRegions);
    // A fully clipped X11 overlay can have no compositor frames at startup.
    fallback = setTimeout(refreshRegions, 48);
  }

  function setTab(tab) {
    if (tab !== 'care') care?.cancel();
    if (tab !== 'dna') dialog()?.querySelector('.dna-cancel')?.click();
    if (saveStatus?.readOnly) tab = 'dna';
    if (tab === 'shop') tab = 'boutique';
    if (tab !== 'boutique') boutique?.clear();
    more(extraTab(tab));
    panel.scrollTop = 0;
    if (!tabs.includes(tab)) return;
    activeTab = tab;
    panel.dataset.view = tab;
    const group = ['clothes', 'items', 'build'].includes(tab) ? 'shop' : tab;
    for (const name of tabs) {
      const button = $(name + '-tab');
      button.tabIndex = name === tab ? 0 : -1;
      button.setAttribute('aria-selected', String(name === tab));
    }
    for (const name of ['care', 'boutique', 'dna', 'friends', 'home', 'stats', 'shop', 'settings'])
      $(name + '-panel').hidden = name !== group;
    $(group + '-panel').setAttribute('aria-labelledby', tab + '-tab');
    if (tab === 'friends') social?.show();
    queueRegions();
  }

  function closePanel() {
    care?.cancel();
    finishEdit();
    dialog()?.querySelector('.dna-cancel')?.click();
    uiPressed = false;
    document.activeElement?.blur();
    requestControls('escape');
  }

  function syncState() {
    if (save) {
      ui.dataset.room = save.room || 'Glade';
      paintBubble(save.fur);
      const savedNotes = save.notes ?? localStorage.getItem('sloth-notes') ?? '';
      if (!pendingNotes && $('notes') !== document.activeElement) $('notes').value = savedNotes;
      recovery?.update(save, saveStatus);
      hud?.update(save);
      care?.update(save);
      boutique?.update(save);
      if (layout) shop?.update(save, layout);
    }
    queueRegions();
  }

  function syncLayout(next) {
    if (!next.active) {
      care?.cancel();
      closePanel();
      panel.classList.remove('open');
      panel.inert = true;
      panel.setAttribute('aria-hidden', 'true');
      launcher.setAttribute('aria-expanded', 'false');
    }
    const changed = JSON.stringify(next) !== JSON.stringify(layout);
    layout = next;
    social?.layout(Boolean(next.active));
    boutique?.set3D(next.desktop3D && next.active);
    layoutUi();
    showFake();
    if (!next.active) {
      held = false;
      finishPortraitDrag();
      fakeDrag = null;
      debugRegions = [];
      lightRegion = undefined;
      pointer = undefined;
      interactive = false;
      uiPressed = false;
      touch = false;
      lastPanelReport = '';
      lastShape = '';
      shop?.setEditMode(false);
    }
    syncState();
    if (changed) brain?.setLayout(saveStatus?.readOnly ? { ...next, active: false } : next);
    if (next.active && saveStatus?.readOnly) showSaveStatus(saveStatus);
  }

  let audio;
  function whistle() {
    if (SlothAudio.muted || !save?.settings?.sound || !save.settings.baby || !audio) return;
    const call = audio.createOscillator();
    const gain = audio.createGain();
    const t = audio.currentTime;
    call.frequency.setValueAtTime(650, t);
    call.frequency.exponentialRampToValueAtTime(960, t + 0.67);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.013, t + 0.19);
    gain.gain.linearRampToValueAtTime(0, t + 0.72);
    call.connect(gain).connect(audio.destination);
    call.start(t);
    call.stop(t + 0.73);
  }

  async function dispatch(action, hand = false) {
    try {
      if (action.settings?.sound && window.AudioContext) {
        audio ??= new AudioContext();
        await audio.resume();
      }
      const before = save;
      const result = await petHost.dispatch(action);
      if (result.ok && ['tend', 'pet', 'feed', 'nap', 'groom'].includes(action.type)) {
        care?.sharedMoment(action.type === 'tend' ? action.tool : action.type, before, result.save);
      }
      if (result.ok && action.type === 'tend') {
        brain?.signal(action.tool, pointer);
        SlothAudio.play('tap');
      }
      if (result.ok && action.type === 'pet') brain?.respondToPet(hand);
      if (result.ok && ['buy', 'equip', 'rebirth', 'pet', 'feed', 'nap', 'groom'].includes(action.type)) {
        if (['buy', 'rebirth'].includes(action.type)) SlothAudio.play('purchase');
        burst();
        if (['groom', 'nap'].includes(action.type)) brain?.signal(action.type);
      }
      if (result.ok && action.type === 'feed') brain?.signal('feed');
      if (result.ok && action.type === 'settings' && action.settings.sound) {
        whistle();
        brain?.signal('sound', pointer);
      }
      if (result.ok && ['place', 'move'].includes(action.type)) {
        const targets = shop.getTargets();
        brain?.signal('item', targets.find(t => t.id === action.id) || targets.at(-1));
      }
      return result;
    } catch (error) {
      return { ok: false, save, error: error.message };
    }
  }

  launcher.addEventListener('pointerdown', event => {
    if (!layout?.active || !event.isPrimary || event.button !== 0) return;
    const { x, y } = launcher.getBoundingClientRect();
    portraitDrag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: x,
      top: y,
    };
    draggedPortrait = false;
    launcher.setPointerCapture(event.pointerId);
    queueRegions();
  });
  launcher.addEventListener('pointermove', event => {
    if (portraitDrag?.id !== event.pointerId || !layout?.active) return;
    const dx = event.clientX - portraitDrag.x;
    const dy = event.clientY - portraitDrag.y;
    if (!draggedPortrait && Math.hypot(dx, dy) < 6) return;
    draggedPortrait = true;
    movePortrait(portraitDrag.left + dx, portraitDrag.top + dy);
  });
  function finishPortraitDrag(event) {
    if (!portraitDrag || (event && portraitDrag.id !== event.pointerId)) return;
    const { id } = portraitDrag;
    portraitDrag = undefined;
    if (launcher.hasPointerCapture(id)) launcher.releasePointerCapture(id);
    if (draggedPortrait) applySettings();
    queueRegions();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    launcher.addEventListener(type, finishPortraitDrag);
  launcher.addEventListener('keydown', event => {
    const delta = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[
      event.key
    ];
    if (!layout?.active || !delta || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const { x, y } = launcher.getBoundingClientRect();
    movePortrait(x + delta[0], y + delta[1]);
    applySettings();
  });
  if (petHost.playtest3D) {
    document.documentElement.classList.add('playtest-3d');
    const testControls = $('playtest-controls');
    testControls.hidden = false;
    const states = $('playtest-state');
    for (const name of ['sleep', 'reach', ...Object.keys(SlothBehavior.duration)]) {
      states.add(new Option(name.replace(/([A-Z])/g, ' $1').toLowerCase(), name));
    }
    testControls.addEventListener('click', async event => {
      const button = event.target.closest('button');
      if (!button) return;
      const { action, signal, minutes, crawl } = button.dataset;
      if (crawl) {
        const edge = brain?.snapshot()?.edge;
        if (!['floor', 'window-top'].includes(edge?.kind)) {
          $('playtest-feedback').textContent = 'Place Slothy on the floor or a window top first.';
          return;
        }
        const from = edge.point(0);
        const to = edge.point(edge.length);
        const towardLeft = crawl === 'left';
        brain.signal('playtest-crawl', from.x < to.x === towardLeft ? from : to);
        $('playtest-feedback').textContent = towardLeft ? 'Crawling left.' : 'Crawling right.';
      } else if (minutes) {
        const advanced = await petHost.playtestTime(Number(minutes));
        $('playtest-feedback').textContent = advanced ? 'Save time advanced.' : 'Could not advance time.';
      } else if (action) {
        const result = await dispatch({ type: action });
        $('playtest-feedback').textContent = result.ok ? 'Action completed.' : result.error;
      } else if (signal) brain?.signal(signal, signal === 'playtest-state' ? states.value : undefined);
    });
  }

  $('reset-portrait').addEventListener('click', () => {
    delete prefs.portraitPosition;
    positionPortrait();
    applySettings();
  });
  launcher.addEventListener('click', event => {
    if (layout?.restorePortrait) return petHost.show();
    if (event.detail && draggedPortrait) return;
    if (shop?.isEditing()) return closePanel();
    requestControls('toggle');
  });
  $('pet-close').addEventListener('click', closePanel);
  if (!petHost.playtest3D) $('playtest-controls')?.remove();
  if (!petHost.open3D) $('preview-settings')?.remove();
  if (petHost.open3D && !petHost.playtest3D && desktopDock) {
    $('preview-settings').hidden = false;
    $('open-3d').onclick = async () => {
      await saveNotes();
      petHost.open3D();
    };
  }
  if (typeof petHost.hide === 'function') {
    $('desktop-visibility').hidden = false;
    $('hide-slothy').addEventListener('click', async () => {
      await saveNotes();
      petHost.hide();
    });
  }
  $('open-reports').onclick = () => petHost.openReports();
  $('check-update').onclick = async () => {
    const button = $('check-update');
    button.disabled = true;
    $('release-status').textContent = 'Checking for updates…';
    try {
      const result = await petHost.update({ type: 'check' });
      if (result.error) $('release-status').textContent = result.error;
    } catch {
      $('release-status').textContent = 'Updates are unavailable. Try again later.';
    } finally {
      button.disabled = false;
    }
  };
  $('apply-update').onclick = () => applyUpdate('apply');
  $('install-update').onclick = () => applyUpdate('restart');
  $('pin').addEventListener('click', () => {
    prefs.pinned = !prefs.pinned;
    applySettings();
  });
  $('help').addEventListener('click', () => {
    $('shortcuts').hidden = !$('shortcuts').hidden;
    $('help').setAttribute('aria-expanded', String(!$('shortcuts').hidden));
    queueRegions();
  });
  hint.addEventListener('click', dismissHint);
  async function saveNotes() {
    clearTimeout(notesTimer);
    if (!pendingNotes || saveStatus?.readOnly) return;
    const draft = pendingNotes;
    const result = await dispatch({ type: 'notes', ...draft });
    if (result.ok && pendingNotes === draft) {
      pendingNotes = undefined;
      localStorage.removeItem('sloth-notes');
    }
  }
  $('notes').addEventListener('input', () => {
    if (!save) return;
    pendingNotes = { slothId: save.dna.slothId, text: $('notes').value };
    clearTimeout(notesTimer);
    notesTimer = setTimeout(saveNotes, 450);
  });
  function flushLifecycle() {
    void saveNotes();
    petHost.flush();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushLifecycle();
  });
  window.addEventListener('pagehide', flushLifecycle);
  window.addEventListener('blur', flushLifecycle);
  function more(open) {
    panel.classList.toggle('expanded', open);
    $('more').setAttribute('aria-expanded', String(open));
  }
  $('more').onclick = () => {
    if (panel.classList.contains('expanded') && extraTab(activeTab)) setTab('care');
    else more(!panel.classList.contains('expanded'));
  };
  function audioState() {
    $('mute').setAttribute('aria-pressed', String(SlothAudio.muted));
    $('mute').title = SlothAudio.muted ? 'Unmute sounds' : 'Mute sounds';
    $('mute').setAttribute('aria-label', $('mute').title);
  }
  $('mute').onclick = () => {
    SlothAudio.toggle();
    audioState();
  };
  audioState();
  function burst() {
    if (ui.classList.contains('reduced') || panel.inert || panel.querySelector('.fleck')) return;
    for (let i = 0; i < 7; i++) {
      const fleck = document.createElement('span');
      fleck.className = 'fleck';
      fleck.textContent = i % 2 ? '✦' : '❧';
      panel.append(fleck);
      const flight = fleck.animate(
        [
          { opacity: 0, transform: 'translate(0,0)' },
          { opacity: 0.95, offset: 0.24 },
          {
            opacity: 0,
            transform: 'translate(' + (i - 3) * 26 + 'px,' + (-38 - Math.random() * 50) + 'px) rotate(45deg)',
          },
        ],
        { duration: 3200, easing: 'ease-in-out' }
      );
      flight.onfinish = () => fleck.remove();
    }
  }
  ui.addEventListener('pointerover', event => {
    const button = event.target.closest('button:enabled');
    if (button && !button.contains(event.relatedTarget)) SlothAudio.play('hover');
  });
  ui.addEventListener(
    'click',
    event => {
      if (event.target.closest('button:enabled'))
        SlothAudio.play(event.target.closest('[role=tab]') ? 'tab' : 'tap');
    },
    true
  );
  $('pet-size').addEventListener('input', event => {
    prefs.size = event.target.valueAsNumber;
    $('size-value').textContent = prefs.size + '%';
  });
  $('pet-size').addEventListener('focus', () => {
    $('pet-size').closest('.size-settings').scrollIntoView({ block: 'nearest' });
  });
  $('pet-size').addEventListener('change', applySettings);
  $('reset-size').addEventListener('click', () => {
    prefs.size = 100;
    applySettings();
  });
  for (const control of $('ui-settings').querySelectorAll('input')) {
    control.addEventListener('change', () => {
      const key = control.id;
      prefs[key] =
        control.type === 'checkbox'
          ? control.checked
          : Math.max(Number(control.min), Math.min(Number(control.max), Number(control.value)));
      if (key === 'radius') prefs.hideRadius = prefs.radius + 50;
      prefs.hideRadius = Math.max(prefs.hideRadius, prefs.radius + 10);
      applySettings();
    });
  }
  systemMotion.addEventListener('change', applySettings);
  for (const name of tabs) $(name + '-tab').addEventListener('click', () => setTab(name));
  panel.querySelector('[role=tablist]').addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const i = tabs.indexOf(activeTab) + (event.key === 'ArrowRight' ? 1 : -1);
    setTab(
      event.key === 'Home'
        ? 'care'
        : event.key === 'End'
          ? tabs.at(-1)
          : tabs[(i + tabs.length) % tabs.length]
    );
    $(activeTab + '-tab').focus();
  });
  function finishEdit() {
    shop?.setEditMode(false);
    queueRegions();
  }
  function toggleEdit() {
    if (!layout?.active || !shop || saveStatus?.readOnly) return;
    if (shop.isEditing()) return finishEdit();
    shop.setEditMode(true);
    setTab(save.placed.length ? 'build' : 'items');
    requestControls('show');
  }
  editButton.addEventListener('click', toggleEdit);
  $('undo').addEventListener('click', () => shop.undo());
  $('redo').addEventListener('click', () => shop.redo());
  window.addEventListener(
    'keydown',
    event => {
      keyboard = true;
      if (event.code === 'KeyR' && event.shiftKey && (event.ctrlKey || event.metaKey) && !event.repeat) {
        event.preventDefault();
        petHost.openReports();
        return;
      }
      if (event.code === 'KeyD' && event.shiftKey && (event.ctrlKey || event.metaKey) && !event.repeat) {
        event.preventDefault();
        petHost.toggleDeveloperTools();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (care?.tool) return care.cancel();
        if (dialog()) dialog().querySelector('.dna-cancel')?.click();
        else closePanel();
        return;
      }
      if (
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.target.closest?.('input:not([type=range]),textarea,select,[contenteditable=true]')
      )
        return;
      if (event.key.toLowerCase() === 'd') {
        event.preventDefault();
        petHost.toggleDebug();
      } else if (event.key.toLowerCase() === 'e') {
        event.preventDefault();
        toggleEdit();
      }
    },
    true
  );
  window.addEventListener(
    'pointerdown',
    event => {
      keyboard = false;
      touch = event.pointerType === 'touch' || matchMedia('(hover:none)').matches;
      uiPressed = panel.contains(event.target);
      if (touch && !launcher.contains(event.target)) requestControls(uiPressed ? 'show' : 'outside');
      queueRegions();
    },
    true
  );
  for (const type of ['pointerup', 'pointercancel'])
    window.addEventListener(
      type,
      () => {
        uiPressed = false;
        queueRegions();
      },
      true
    );
  function updatePointer(point) {
    if ((!layout?.active && !layout?.restorePortrait) || !point) return;
    if (pointer?.x === point.x && pointer?.y === point.y) return;
    pointer = point;
    blurred = false;
    queueRegions();
  }
  window.addEventListener(
    'pointermove',
    event => {
      if (event.pointerType === 'mouse') touch = false;
      updatePointer({ x: event.clientX, y: event.clientY });
    },
    { capture: true, passive: true }
  );
  window.addEventListener('blur', () => {
    blurred = true;
    uiPressed = false;
    queueRegions();
  });
  window.addEventListener('focus', () => {
    blurred = false;
    queueRegions();
  });
  window.addEventListener('focusin', queueRegions);
  window.addEventListener('focusout', queueRegions);
  window.addEventListener('resize', queueRegions);
  function fitDock() {
    positionPortrait();
    const editor = document.activeElement?.closest('.rename-sloth');
    if (editor) editor.scrollIntoView({ block: 'nearest' });
    queueRegions();
  }
  window.visualViewport?.addEventListener('resize', fitDock);
  window.visualViewport?.addEventListener('scroll', fitDock);
  window.addEventListener('orientationchange', queueRegions);
  document.documentElement.addEventListener('pointerleave', event => {
    // Crossing an X11 input-shape edge also emits pointerleave. Only
    // treat a real display exit as a departure from the bubble zone.
    if (
      event.clientX <= 0 ||
      event.clientY <= 0 ||
      event.clientX >= innerWidth - 1 ||
      event.clientY >= innerHeight - 1
    ) {
      pointer = undefined;
      queueRegions();
    }
  });
  const observer = new ResizeObserver(queueRegions);
  for (const element of [launcher, panel, controls]) observer.observe(element);
  applySettings();
  paintBubble();
  setTab('care');

  petHost.onLayout(syncLayout);
  petHost.onObstacles(list => {
    obstacles = list;
    brain?.setObstacles(list);
  });
  document.addEventListener('wheel', () => brain?.signal('scroll'), { passive: true });
  petHost.onIdle(idle => brain?.signal(idle ? 'idle' : 'presence'));
  petHost.onCursor(point => {
    if (!touch) updatePointer(point);
  });
  petHost.onDebug(next => {
    debug = next;
    showFake();
    brain?.setDebug(next.surfaces);
    queueRegions();
  });
  function showSaveStatus(status) {
    const recovered = saveStatus?.readOnly && !status.readOnly;
    saveStatus = status;
    const away = status.away;
    const minutes = away?.minutes || 0;
    const elapsed =
      minutes >= 480
        ? '8h+'
        : minutes < 60
          ? minutes + 'm'
          : Math.floor(minutes / 60) + 'h' + (minutes % 60 ? ' ' + (minutes % 60) + 'm' : '');
    const text =
      status.issue ||
      (away && !sessionStorage.getItem('sloth-away-seen')
        ? (save?.dna?.name || 'Your sloth') + ' saved your spot · ' + elapsed + ' away'
        : status.lastSaved
          ? 'Saved just now'
          : 'Preparing save…');
    const label = $('save-status');
    if (label.textContent !== text) label.textContent = text;
    label.classList.toggle('problem', !!status.issue);
    launcher.classList.toggle('save-warning', !!status.issue);
    if (recovered && layout?.active) brain?.setLayout(layout);
    if (status.readOnly && layout?.active) {
      setTab('dna');
      requestControls('show');
    }
    $('dna-panel').classList.toggle('recovery-only', status.readOnly);
    editButton.disabled = status.readOnly;
    recovery?.update(save, status);
  }
  launcher.addEventListener('click', () => sessionStorage.setItem('sloth-away-seen', '1'));
  petHost.onSaveStatus(showSaveStatus);
  petHost.onState((next, restored) => {
    if (restored || (save && save.dna.slothId !== next.dna.slothId)) {
      clearTimeout(notesTimer);
      pendingNotes = undefined;
      $('notes').value = next.notes || '';
      brain?.adopt(next);
    }
    save = next;
    syncState();
  });
  petHost.onOpenTab(tab => {
    setTab(tab);
    requestControls('show');
    keyboard = true;
    requestAnimationFrame(() => $(activeTab + '-tab').focus());
  });

  // The dock can cover the real pet. Mirror the same rendered frame in
  // the selected card, without moving the pet or advancing a second rig.
  const mirror = document.createElement('canvas');
  mirror.className = 'fitting';
  mirror.width = 300;
  mirror.height = 144;
  mirror.setAttribute('aria-hidden', 'true');
  function fitPreview() {
    if (!preview || !slothRect || !layout?.active) return;
    const selected = panel.querySelector('.bt-preview[aria-pressed=true]');
    if (!selected) return;
    if (mirror.parentNode !== selected) selected.querySelector('canvas').after(mirror);
    const showcase = selected.closest('.bt-showcase');
    const heightForCard = showcase ? 180 : 144;
    if (mirror.height !== heightForCard) mirror.height = heightForCard;
    if (showcase && globalThis.SlothyPlayable?.closeup(mirror, 1.32, true)) return;
    const { x, y, width, height } = slothRect;
    if (!width || !height) return;
    const ratio = scene.width / innerWidth;
    const scale = Math.min(mirror.width / width, mirror.height / height);
    const w = width * scale,
      h = height * scale;
    const ctx = mirror.getContext('2d');
    ctx.clearRect(0, 0, mirror.width, mirror.height);
    ctx.drawImage(
      scene,
      x * ratio,
      y * ratio,
      width * ratio,
      height * ratio,
      (mirror.width - w) / 2,
      (mirror.height - h) / 2,
      w,
      h
    );
  }
  petHost
    .getData()
    .then(data => {
      save ??= data.save;
      if (petHost.friends)
        import('./friends.js').then(({ friends }) => {
          social = friends({
            root: $('friends-panel'),
            scene,
            save: () => save,
            refresh: queueRegions,
            open: () => {
              setTab('friends');
              requestControls('show');
            },
          });
          social.layout(Boolean(layout?.active));
          if (activeTab === 'friends') social.show();
        });
      showRelease(data.release);
      if (data.platformNotice) {
        $('platform-notice').textContent = data.platformNotice;
        $('platform-notice').hidden = false;
      }
      if (save.settings?.sound && window.AudioContext) audio = new AudioContext();
      SlothAccessories.configure?.(data.items);
      SlothAudio.configure(data.sounds || {});
      care = SlothCare.create({
        root: $('care-panel'),
        dnaRoot: $('dna-panel'),
        dispatch,
        onTool(tool) {
          const badge = $('tool-badge');
          badge.hidden = !tool;
          scene.style.cursor = tool ? SlothTending.cursor(tool) : '';
          if (tool) badge.style.backgroundImage = `url("${SlothTending.icon(tool).toDataURL()}")`;
        },
      });
      SlothTending.bind(
        scene,
        () => care.tool,
        care.use,
        event => {
          if (!slothRect || shop?.isEditing()) return false;
          const { x, y, width, height } = slothRect;
          return (
            event.clientX >= x &&
            event.clientX < x + width &&
            event.clientY >= y &&
            event.clientY < y + height
          );
        },
        capture => {
          held = capture;
          queueRegions();
        }
      );
      recovery = SlothRecovery.create($('dna-panel'), dispatch);
      showSaveStatus(data.status);
      boutique = SlothBoutique.create({
        root: $('boutique-panel'),
        items: data.items,
        dispatch,
        preview: item => {
          preview = item;
          mirror.remove();
        },
      });
      boutique.set3D(layout?.desktop3D && layout.active);
      hud = SlothHud.createHud({ root: $('stats-panel'), dispatch });
      shop = SlothShop.createShop({
        root: $('shop-panel'),
        stage,
        controls,
        items: data.items,
        dispatch,
        onRegionsChanged: queueRegions,
        onDone: finishEdit,
        onSurfacesChanged: () => brain?.refreshSurfaces(),
        overPet(event) {
          if (!slothRect || shop?.isEditing()) return false;
          const point = { x: event.clientX, y: event.clientY };
          if (
            point.x < slothRect.x ||
            point.x >= slothRect.x + slothRect.width ||
            point.y < slothRect.y ||
            point.y >= slothRect.y + slothRect.height
          )
            return false;
          return !(globalThis.SlothyPlayable?.isReady() && !globalThis.SlothyPlayable.hit(point));
        },
        onPetPointer: (type, event) => brain?.pointer(type, event),
      });
      brain = SlothBrain.createBrain({
        canvas: document.querySelector('canvas[aria-label="Sloth desktop pet"]'),
        getSave: () =>
          preview
            ? { ...save, equipped: preview.ensemble ?? { ...save.equipped, [preview.slot]: preview.id } }
            : save,
        onActivity: activity => {
          const indicator = $('pet-activity');
          if (indicator.textContent !== activity) indicator.textContent = activity;
        },
        setRect(rect, marks = [], light) {
          lightRegion = light;
          slothRect = rect;
          debugRegions = marks;
          queueRegions();
        },
        setCapture(capture) {
          held = capture;
          queueRegions();
        },
        getFeedback: () => care.feedback,
        getSize: () => prefs.size / 100,
        onRender(rig, options) {
          if (!panel.classList.contains('open')) return;
          if (activeTab === 'care') care.paint(rig, options);
          if (activeTab === 'boutique') care.paint(rig, options, boutique.display);
          if (activeTab === 'settings') care.paint(rig, options, $('size-preview'), prefs.size / 150);
        },
        onPet: hand => dispatch({ type: 'pet' }, hand),
        stepItems: dt => shop.stepItems(dt),
        getItems: () => shop.getTargets(),
        reduceMotion: () => prefs.reduced,
        restoreCheckpoint: data.checkpoint,
        onIntent: snapshot => {
          SlothAudio.rest(snapshot.activity);
          hud.live(snapshot);
          care.live(snapshot);
          if (preview) requestAnimationFrame(fitPreview);
          launcher.classList.toggle('alert', prefs.alerts && !!save.wellness.moment);
          if ($('pet-reason').textContent !== snapshot.reason) $('pet-reason').textContent = snapshot.reason;
          if (release.available && snapshot.activity === 'sleep' && performance.now() >= nextOfferAt) {
            nextOfferAt = performance.now() + 8000;
            void applyUpdate('apply', true);
          }
        },
        onWhistle: whistle,
        getPlacedSurfaces: () => shop.getSurfaces(),
      });
      brain.setObstacles(obstacles);
      brain.setDebug(Boolean(debug.surfaces));
      syncState();
      if (layout) brain.setLayout(saveStatus?.readOnly ? { ...layout, active: false } : layout);
      petHost.rendererReady(data.release.version);
      if (data.reportAvailable && !localStorage.getItem('sloth-report-choice-v1')) {
        setTimeout(() => {
          if (!layout?.active || localStorage.getItem('sloth-report-choice-v1')) return;
          localStorage.setItem('sloth-report-choice-v1', 'seen');
          petHost.openReports();
        }, 1000);
      }
    })
    .catch(error => {
      console.error('Could not load sloth controls:', error);
      $('stats-panel').textContent = 'Could not load sloth controls.';
    });
})();
