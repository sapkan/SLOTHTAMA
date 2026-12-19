(() => {
  const $ = id => document.getElementById(id);
  const ui = $('pet-ui');
  const panel = $('pet-panel');
  const launcher = $('pet-launcher');
  const stage = $('placement-stage');
  const editButton = $('pet-edit');
  const editBanner = $('edit-banner');
  const controls = $('placement-controls');
  const tabs = ['home','stats','clothes','items','build','settings'];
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

  let refreshQueued = false;

  const reveal = SlothReveal.createReveal();
  const defaults = SlothReveal.defaults;
  const prefs = {radius:defaults.REVEAL_RADIUS_PX,hideRadius:defaults.HIDE_RADIUS_PX,
    dwellMs:defaults.DWELL_MS,graceMs:defaults.GRACE_MS,fadeMs:defaults.FADE_MS,
    pinned:false,always:false,reduced:false,alerts:false};
  const hint = $('first-hint');
  const dialog = $('confirm-adopt');
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'sloth-ui-v1';
  try { Object.assign(prefs,JSON.parse(localStorage.getItem(storageKey))); } catch {}
  let deadline, hintTimer, command, blurred = false, touch = false, keyboard = false;
  let uiPressed = false, settingsReady = false, showHint = !localStorage.getItem('sloth-hint-v1');
  let activeTab = 'home';
  let fallback;
  function paintBubble() {
    const ctx=$('portrait').getContext('2d');
    ctx.setTransform(1.72,0,0,1.72,72,73);
    const rig={spine:Array.from({length:6},()=>({position:{x:0,y:0}})),
      view:{yaw:-.09,pitch:0,blink:0,yawn:0,curl:0,roll:-.1}};
    SlothPortrait.draw(ctx,rig,{d:{x:1,y:0},n:{x:0,y:1},reducedMotion:true});
  }
  function applySettings() {
    ui.style.setProperty('--fade',prefs.fadeMs+'ms');
    ui.classList.toggle('reduced',prefs.reduced || systemMotion.matches);
    $('pin').setAttribute('aria-pressed',String(prefs.pinned));
    for(const key of Object.keys(prefs)) {
      const el=$(key);
      if (!el) continue;
      if (el.type==='checkbox') el.checked=prefs[key];
      else el.value=prefs[key];
    }
    if(settingsReady) localStorage.setItem(storageKey,JSON.stringify(prefs));
    settingsReady=true;
    queueRegions();
  }
  function dismissHint() {
    clearTimeout(hintTimer);
    hint.hidden=true;
    launcher.classList.remove('hinting');
    localStorage.setItem('sloth-hint-v1','seen');
    queueRegions();
  }
  function requestControls(action) {
    command=action;
    if (['show','toggle','focus'].includes(action)) blurred=false;
    queueRegions();
  }
  function readReveal(editing) {
    const now=performance.now();
    const box=visibleRect(launcher);
    if (!box) return reveal.snapshot();
    const prev=reveal.snapshot();
    const rects=prev.shown ? [visibleRect(panel),visibleRect(controls)] : [];
    const focused=panel.contains(document.activeElement) &&
      (keyboard || document.activeElement.matches('input,textarea,select,[contenteditable=true]'));
    const state=reveal.update(now,{...prefs,command,touch,blurred,editing,focused,
      dialog:!dialog.hidden,dragging:!!(uiPressed || shop?.isPlacing()),point:pointer,rects,
      center:{x:box.x+box.width/2,y:box.y+box.height/2},width:layout.area.width,height:layout.area.height});
    command=undefined;
    clearTimeout(deadline);
    const next=reveal.nextAt();
    if(Number.isFinite(next)) deadline=setTimeout(queueRegions,Math.max(1,Math.ceil(next-now)));
    launcher.classList.toggle('near',state.near);
    if (ui.dataset.state!==state.state) {
      ui.dataset.state=state.state;
      panel.classList.toggle('open',state.shown);
      panel.inert=!state.interactive;
      panel.setAttribute('aria-hidden',String(!state.interactive));
      launcher.setAttribute('aria-expanded',String(state.shown));
      if(state.shown && !hint.hidden) dismissHint();
      if(!state.shown) {
        $('shortcuts').hidden=true;
        $('help').setAttribute('aria-expanded','false');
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
    ui.hidden = !layout?.active;
    stage.hidden = !layout?.active;
    if (!area) return;
    if(layout.active && showHint) {
      showHint=false;
      hint.hidden=false;
      launcher.classList.add('hinting');
      localStorage.setItem('sloth-hint-v1','seen');
      hintTimer=setTimeout(dismissHint,5500);
    }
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
    if (!refreshQueued) return;
    refreshQueued = false;
    clearTimeout(fallback);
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
    panel.classList.toggle('placing',placing);
    $('undo').disabled=placing || !shop?.canUndo();
    $('redo').disabled=placing || !shop?.canRedo();
    const bubbleRect=visibleRect(launcher);
    const revealState=readReveal(editing);
    const painted=revealState.interactive || (petHost.linux && revealState.state==='HIDING');
    const panelRect=painted ? visibleRect(panel) : null;
    const shopRect = ['items','clothes','build'].includes(activeTab) && !editing ? panelRect : null;
    const reportKey = JSON.stringify(shopRect);
    if (reportKey !== lastPanelReport) {
      lastPanelReport = reportKey;
      petHost.reportPanel(shopRect);
    }
    const regions = layout?.active ? [
      bubbleRect, panelRect, visibleRect(hint), visibleRect(controls), slothRect, ...fakeRegions(),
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
    // A fully clipped X11 overlay can have no compositor frames at startup.
    fallback=setTimeout(refreshRegions,48);
  }

  function setTab(tab) {
    if (tab==='shop') tab='items';
    if (!tabs.includes(tab)) return;
    activeTab=tab;
    panel.dataset.view=tab;
    const group=['clothes','items','build'].includes(tab) ? 'shop' : tab;
    for (const name of tabs) {
      const button=$(name+'-tab');
      button.tabIndex=name===tab ? 0 : -1;
      button.setAttribute('aria-selected',String(name===tab));
    }
    for (const name of ['home','stats','shop','settings']) $(name+'-panel').hidden=name!==group;
    $(group+'-panel').setAttribute('aria-labelledby',tab+'-tab');
    queueRegions();
  }

  function closePanel() {
    finishEdit();
    dialog.hidden=true;
    uiPressed=false;
    document.activeElement?.blur();
    requestControls('escape');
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

  launcher.addEventListener('click', () => {
    if(shop?.isEditing()) return closePanel();
    requestControls('toggle');
  });
  launcher.addEventListener('focus', () => { if(keyboard) requestControls('focus'); });
  $('pet-close').addEventListener('click',closePanel);
  $('pin').addEventListener('click',()=>{
    prefs.pinned=!prefs.pinned;
    applySettings();
  });
  $('help').addEventListener('click',()=>{
    $('shortcuts').hidden=!$('shortcuts').hidden;
    $('help').setAttribute('aria-expanded',String(!$('shortcuts').hidden));
    queueRegions();
  });
  hint.addEventListener('click',dismissHint);
  $('notes').value=localStorage.getItem('sloth-notes') || '';
  $('notes').addEventListener('input',()=>localStorage.setItem('sloth-notes',$('notes').value));
  $('adopt').addEventListener('click',()=>{ dialog.hidden=false; $('adopt-yes').focus(); queueRegions(); });
  $('adopt-no').addEventListener('click',()=>{ dialog.hidden=true; queueRegions(); });
  $('adopt-yes').addEventListener('click',async()=>{
    $('adopt-yes').disabled=true;
    const result=await dispatch({type:'adopt'});
    if(result.ok) {
      brain.adopt(result.save);
      dialog.hidden=true;
    }
    $('adopt-yes').disabled=false;
    queueRegions();
  });
  for(const control of $('ui-settings').querySelectorAll('input')) {
    control.addEventListener('change',()=>{
      const key=control.id;
      prefs[key]=control.type==='checkbox' ? control.checked :
        Math.max(Number(control.min),Math.min(Number(control.max),Number(control.value)));
      if (key==='radius') prefs.hideRadius=prefs.radius+50;
      prefs.hideRadius=Math.max(prefs.hideRadius,prefs.radius+10);
      applySettings();
    });
  }
  systemMotion.addEventListener('change',applySettings);
  for (const name of tabs) $(name+'-tab').addEventListener('click',()=>setTab(name));
  panel.querySelector('[role=tablist]').addEventListener('keydown',event=>{
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const i=tabs.indexOf(activeTab)+(event.key==='ArrowRight'?1:-1);
    setTab(event.key==='Home' ? 'home' : event.key==='End' ? 'settings' : tabs[(i+tabs.length)%tabs.length]);
    $(activeTab+'-tab').focus();
  });
  function finishEdit() {
    shop?.setEditMode(false);
    queueRegions();
  }
  function toggleEdit() {
    if(!layout?.active || !shop) return;
    if(shop.isEditing()) return finishEdit();
    shop.setEditMode(true);
    setTab(save.placed.length ? 'build' : 'items');
    requestControls('show');
  }
  editButton.addEventListener('click',toggleEdit);
  $('undo').addEventListener('click',()=>shop.undo());
  $('redo').addEventListener('click',()=>shop.redo());
  window.addEventListener('keydown', event=>{
    keyboard=true;
    if(event.key==='Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePanel();
      return;
    }
    if(event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      event.target.closest?.('input:not([type=range]),textarea,select,[contenteditable=true]')) return;
    if(event.key.toLowerCase()==='d') {
      event.preventDefault();
      petHost.toggleDebug();
    } else if(event.key.toLowerCase()==='e') {
      event.preventDefault();
      toggleEdit();
    }
  },true);
  window.addEventListener('pointerdown',event=>{
    keyboard=false;
    touch=event.pointerType==='touch' || matchMedia('(hover:none)').matches;
    uiPressed=panel.contains(event.target);
    if(touch && !launcher.contains(event.target)) requestControls(uiPressed ? 'show' : 'outside');
    queueRegions();
  },true);
  for(const type of ['pointerup','pointercancel']) window.addEventListener(type,()=>{
    uiPressed=false;
    queueRegions();
  },true);
  function updatePointer(point) {
    if(!layout?.active || !point) return;
    if (pointer?.x===point.x && pointer?.y===point.y) return;
    pointer=point;
    blurred=false;
    queueRegions();
  }
  window.addEventListener('pointermove',event=>{
    if(event.pointerType==='mouse') touch=false;
    updatePointer({x:event.clientX,y:event.clientY});
  },{capture:true,passive:true});
  window.addEventListener('blur',()=>{ blurred=true; uiPressed=false; queueRegions(); });
  window.addEventListener('focus',()=>{ blurred=false; queueRegions(); });
  window.addEventListener('focusin',queueRegions);
  window.addEventListener('focusout',queueRegions);
  window.addEventListener('resize',queueRegions);
  window.addEventListener('orientationchange',queueRegions);
  document.documentElement.addEventListener('pointerleave',event=>{
    // Crossing an X11 input-shape edge also emits pointerleave. Only
    // treat a real display exit as a departure from the bubble zone.
    if(event.clientX<=0 || event.clientY<=0 || event.clientX>=innerWidth-1 || event.clientY>=innerHeight-1) {
      pointer=undefined;
      queueRegions();
    }
  });
  const observer = new ResizeObserver(queueRegions);
  for(const element of [launcher,panel,controls]) observer.observe(element);
  applySettings();
  paintBubble();
  setTab('home');

  petHost.onLayout(syncLayout);
  petHost.onObstacles(list => {
    obstacles = list;
    brain?.setObstacles(list);
  });
  petHost.onCursor(point => { if (!touch) updatePointer(point); });
  petHost.onDebug(next => {
    debug = next;
    showFake();
    brain?.setDebug(next.surfaces);
    queueRegions();
  });
  petHost.onState((next) => { save = next; syncState(); });
  petHost.onOpenTab(tab => {
    setTab(tab);
    requestControls('show');
    keyboard=true;
    requestAnimationFrame(()=>$(activeTab+'-tab').focus());
  });

  petHost.getData().then((data) => {
    save ??= data.save;
    if (save.settings?.sound && window.AudioContext) audio = new AudioContext();
    hud = SlothHud.createHud({ root: $('stats-panel'), dispatch });
    shop = SlothShop.createShop({
      root: $('shop-panel'), stage, controls, items: data.items, dispatch,
      onRegionsChanged: queueRegions, onDone:finishEdit,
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
      reduceMotion:()=>prefs.reduced,
      onIntent: snapshot => {
        hud.live(snapshot);
        const {energy,hunger,affection}=snapshot.drives;
        launcher.classList.toggle('alert',prefs.alerts && (energy<.22 || hunger>.7 || affection<.15));
        if ($('pet-reason').textContent!==snapshot.reason) $('pet-reason').textContent=snapshot.reason;
      },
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
