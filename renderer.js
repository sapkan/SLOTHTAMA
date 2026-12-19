(() => {
  const $ = id => document.getElementById(id);
  const ui = $('pet-ui');
  const panel = $('pet-panel');
  const launcher = $('pet-launcher');
  const stage = $('placement-stage');
  const editButton = $('pet-edit');
  const editBanner = $('edit-banner');
  const controls = $('placement-controls');
  const tabs = ['stats', 'shop'];
  const fake = $('debug-window');

  let brain;
  let hud;
  let shop;
  let save;
  let layout;
  let pointer;
  let slothRect;
  let debugRegions = [];
  let obstacles = [];
  let debug = {};
  let fakeDrag;
  let lastPanelReport = '';
  let held = false;
  let interactive = false;
  let lastShape = '';
  let selectedTab = 'stats';
  let panelOpen = false;
  let refreshQueued = false;

  function visibleRect(element) {
    const { x, y, width, height } = element.getBoundingClientRect();
    return width > 0 && height > 0 ? { x, y, width, height } : null;
  }

  function layoutUi() {
    const area = layout?.area;
    ui.hidden = !layout?.active;
    stage.hidden = !layout?.active;
    if (!area) return;
    for (const [key, value] of Object.entries(area)) {
      document.documentElement.style.setProperty(`--work-${key}`, `${value}px`);
    }
  }

  function showFake() {
    fake.hidden = !layout?.active || !debug.fake;
    const rect = debug.fullscreen ? layout?.area : debug.rect;
    if (!rect) return;
    fake.classList.toggle('is-fullscreen', Boolean(debug.fullscreen));
    for (const [key, value] of Object.entries({ left: rect.x, top: rect.y, width: rect.width, height: rect.height })) {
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
      { x, y, width, height: 5 }, { x, y: y + height - 5, width, height: 5 },
      { x, y, width: 5, height }, { x: x + width - 5, y, width: 5, height },
      visibleRect(fake.querySelector('span')),
    ].filter(Boolean);
  }

  fake.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || debug.fullscreen || !debug.rect) return;
    fakeDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, rect: debug.rect,
      resize: event.target.classList.contains('debug-resize') };
    fake.setPointerCapture(event.pointerId);
    queueRegions();
  });
  fake.addEventListener('pointermove', (event) => {
    if (fakeDrag?.id !== event.pointerId || !layout?.active) return;
    const { rect, resize } = fakeDrag;
    const { x, y, width, height } = layout.area;
    const dx = event.clientX - fakeDrag.x;
    const dy = event.clientY - fakeDrag.y;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    debug.rect = resize ? { ...rect,
      width: clamp(rect.width + dx, 200, x + width - rect.x),
      height: clamp(rect.height + dy, 120, y + height - rect.y),
    } : { ...rect, x: clamp(rect.x + dx, x, x + width - rect.width),
      y: clamp(rect.y + dy, y, y + height - rect.height) };
    showFake();
    petHost.moveFake(debug.rect);
    queueRegions();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    fake.addEventListener(event, () => { fakeDrag = null; queueRegions(); });
  }

  function refreshRegions() {
    refreshQueued = false;
    const editing = Boolean(layout?.active && shop?.isEditing());
    document.body.classList.toggle('is-editing', editing);
    const placing = Boolean(shop?.isPlacing());
    if (editButton.getAttribute('aria-pressed') !== String(editing)) {
      editButton.setAttribute('aria-pressed', String(editing));
      $('edit-label').textContent = editing ? 'Done' : 'Edit';
      editButton.title = editing ? 'Finish editing (E)' : 'Edit items (E when the pet is focused)';
    }
    editBanner.hidden = !editing || placing || !save?.placed.length;
    panel.hidden = !panelOpen || placing;
    if (editing || panelOpen) launcher.hidden = true;
    else launcher.hidden = false;

    const shopRect = layout?.active && selectedTab === 'shop' && !editing ? visibleRect(panel) : null;
    const reportKey = JSON.stringify(shopRect);
    if (reportKey !== lastPanelReport) {
      lastPanelReport = reportKey;
      petHost.reportPanel(shopRect);
    }
    const regions = layout?.active ? [
      visibleRect(launcher), visibleRect(editButton), visibleRect(editBanner), visibleRect(panel), visibleRect(controls), slothRect, ...fakeRegions(),
      ...(shop?.getRegions() || []),
    ].filter(Boolean) : [];
    if (petHost.linux) {
      const rectangles = [...regions, ...debugRegions];
      const shape = JSON.stringify(rectangles);
      if (shape !== lastShape) {
        lastShape = shape;
        petHost.shape(rectangles);
      }
      return;
    }

    const inside = Boolean(layout?.active && (held || fakeDrag || pointer && regions.some(({ x, y, width, height }) =>
      pointer.x >= x && pointer.x < x + width && pointer.y >= y && pointer.y < y + height
    )));
    if (inside !== interactive) {
      interactive = inside;
      petHost.interactive(inside);
    }
  }

  function queueRegions() {
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(refreshRegions);
  }

  function setTab(tab, { open = true, focus = false } = {}) {
    if (!tabs.includes(tab)) return;
    selectedTab = tab;
    panelOpen = open;
    panel.hidden = !open;
    launcher.hidden = open;
    launcher.setAttribute('aria-expanded', String(open));
    for (const name of tabs) {
      const selected = name === tab;
      const button = $(`${name}-tab`);
      button.tabIndex = selected ? 0 : -1;
      button.setAttribute('aria-selected', String(selected));
      $(`${name}-panel`).hidden = !selected;
    }
    if (focus) (open ? $(`${tab}-tab`) : launcher).focus();
    queueRegions();
  }

  function closePanel() {
    shop?.setEditMode(false);
    setTab(selectedTab, { open: false, focus: true });
  }

  function syncState() {
    if (save) {
      hud?.update(save);
      if (layout) shop?.update(save, layout);
    }
    queueRegions();
  }

  function syncLayout(next) {
    const changed = JSON.stringify(next) !== JSON.stringify(layout);
    layout = next;
    layoutUi();
    showFake();
    if (!next.active) {
      held = false;
      fakeDrag = null;
      debugRegions = [];
      pointer = undefined;
      lastShape = '';
      shop?.setEditMode(false);
    }
    syncState();
    if (changed) brain?.setLayout(next);
  }

  let audio;
  function whistle() {
    if (!save?.settings?.sound || !save.settings.baby || !audio) return;
    const call = audio.createOscillator();
    const gain = audio.createGain();
    const t = audio.currentTime;
    call.frequency.setValueAtTime(650,t);
    call.frequency.exponentialRampToValueAtTime(960,t+.67);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.013,t+.19);
    gain.gain.linearRampToValueAtTime(0,t+.72);
    call.connect(gain).connect(audio.destination);
    call.start(t);
    call.stop(t+.73);
  }

  async function dispatch(action,hand=false) {
    try {
      if (action.settings?.sound && window.AudioContext) {
        audio ??= new AudioContext();
        await audio.resume();
      }
      const result = await petHost.dispatch(action);
      if (result.ok && action.type === 'pet') brain?.respondToPet(hand);
      if (result.ok && action.type === 'feed') brain?.signal('feed');
      if (result.ok && action.type === 'settings' && action.settings.sound) {
        whistle();
        brain?.signal('sound',pointer);
      }
      if (result.ok && ['place','move'].includes(action.type)) {
        const targets = shop.getTargets();
        brain?.signal('item',targets.find(t=>t.id===action.id) || targets.at(-1));
      }
      return result;
    } catch (error) {
      return { ok: false, save, error: error.message };
    }
  }

  launcher.addEventListener('click', () => setTab(selectedTab, { focus: true }));
  $('pet-close').addEventListener('click', closePanel);
  for (const name of tabs) $(`${name}-tab`).addEventListener('click', () => setTab(name));
  panel.querySelector('[role=tablist]').addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tab = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[1] :
      tabs[1 - tabs.indexOf(selectedTab)];
    setTab(tab, { focus: true });
  });
  function toggleEdit() {
    if (!layout?.active || !shop) return;
    const enabled = !shop.isEditing();
    shop.setEditMode(enabled);
    if (enabled) setTab('shop', { open: true });
    else setTab(selectedTab, { open: false });
    editButton.focus();
    queueRegions();
  }

  editButton.addEventListener('click', toggleEdit);
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest?.('input:not([type=range]), textarea, select, [contenteditable="true"]')) return;
    if (event.key.toLowerCase() === 'd') {
      event.preventDefault();
      petHost.toggleDebug();
    } else if (event.key.toLowerCase() === 'e') {
      event.preventDefault();
      toggleEdit();
    } else if (event.key === 'Escape') {
      if (shop?.isEditing()) {
        shop.setEditMode(false);
        setTab(selectedTab, { open: false });
        editButton.focus();
      } else if (panelOpen) closePanel();
    }
  });
  window.addEventListener('pointermove', (event) => {
    pointer = { x: event.clientX, y: event.clientY };
    if (!petHost.linux) queueRegions();
  }, true);
  document.documentElement.addEventListener('pointerleave', () => {
    pointer = undefined;
    queueRegions();
  });
  const observer = new ResizeObserver(queueRegions);
  for (const element of [launcher, editButton, editBanner, panel, controls]) observer.observe(element);

  petHost.onLayout(syncLayout);
  petHost.onObstacles(list => {
    obstacles = list;
    brain?.setObstacles(list);
  });
  petHost.onCursor(point => brain?.track(point));
  petHost.onDebug(next => {
    debug = next;
    showFake();
    brain?.setDebug(next.surfaces);
    queueRegions();
  });
  petHost.onState((next) => { save = next; syncState(); });
  petHost.onOpenTab(tab => setTab(tab));

  petHost.getData().then((data) => {
    save ??= data.save;
    if (save.settings?.sound && window.AudioContext) audio = new AudioContext();
    hud = SlothHud.createHud({ root: $('stats-panel'), dispatch });
    shop = SlothShop.createShop({
      root: $('shop-panel'), stage, controls, items: data.items, dispatch,
      onRegionsChanged: queueRegions,
      onSurfacesChanged: () => brain?.refreshSurfaces(),
    });
    brain = SlothBrain.createBrain({
      canvas: document.querySelector('canvas[aria-label="Sloth desktop pet"]'),
      getSave: () => save,
      onActivity: activity => {
        const indicator = $('pet-activity');
        if (indicator.textContent !== activity) indicator.textContent = activity;
      },
      setRect(rect, marks = []) {
        slothRect = rect;
        debugRegions = marks;
        queueRegions();
      },
      setCapture(capture) {
        held = capture;
        queueRegions();
      },
      onPet: hand => dispatch({ type: 'pet' },hand),
      stepItems: dt => shop.stepItems(dt),
      getItems: () => shop.getTargets(),
      onIntent: snapshot => hud.live(snapshot),
      onWhistle: whistle,
      getPlacedSurfaces: () => shop.getSurfaces(),
    });
    brain.setObstacles(obstacles);
    brain.setDebug(Boolean(debug.surfaces));
    syncState();
    if (layout) brain.setLayout(layout);
  }).catch((error) => {
    console.error('Could not load sloth controls:', error);
    $('stats-panel').textContent = 'Could not load sloth controls.';
  });
})();
