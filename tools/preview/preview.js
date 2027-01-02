// Copyright (c) 2026 sapkan. All rights reserved.
// Sandboxed iframes treat classic scripts as CORS-cross-origin, so import()
// cannot use a relative specifier. Resolve against this file's own URL.
const previewScriptUrl = document.currentScript?.src;
const previewTimeout = setTimeout(previewUnavailable, 12000);
function previewUnavailable() {
  const message = document.querySelector('#preview-loading span');
  if (message) message.textContent = 'Here’s a still while the live preview is unavailable.';
}
(async () => {
  'use strict';
  const $ = id => document.getElementById(id);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const canvas = $('animal');
  const animalControl = $('animal-control');
  const ctx = canvas.getContext('2d');
  const response = await fetch('items.json');
  if (!response.ok) throw Error('Cannot load preview items');
  const items = await response.json();
  const bark = SlothShop.paintItem(
    document,
    items.find(item => item.id === 'oak-branch')
  );
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const { tools, normalize, colors, tend, connect } = SlothWellness;
  const save = { settings: SlothBehavior.defaultSettings, stats: { energy: 90, hunger: 30, affection: 55 } };
  const equips = {};
  let world,
    wellness,
    feedback,
    pose,
    point,
    stage,
    perch,
    scale,
    selected,
    drag,
    debug = false,
    previous = 0;
  let dye = 'Original';
  const previewKey = 'slothy-preview-save-v1';
  function remember() {
    try {
      localStorage.setItem(previewKey, JSON.stringify({ bond: wellness.bond, equips, dye }));
    } catch {
      // The preview still works when browser storage is disabled.
    }
  }
  const light = navigator.hardwareConcurrency <= 4;
  let unavailable = false;
  window.petHost = {
    rendererError(message) {
      if (message.startsWith('3D worker:')) return;
      unavailable = true;
      $('preview-loading').hidden = false;
      previewUnavailable();
    },
  };
  await import(new URL('./slothy-playable.js', previewScriptUrl || location.href).href);
  window.SlothyPlayable.configure(true);
  function line(ctx, a, b, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function skeleton(ctx, rig) {
    ctx.lineCap = 'round';
    function marker(p, size, color) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    function arc(start, joint, angle) {
      const direction = Math.atan2(joint.y - start.y, joint.x - start.x);
      ctx.beginPath();
      ctx.arc(joint.x, joint.y, 17, direction - angle, direction + angle);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#fed484';
      ctx.stroke();
    }
    for (let i = 1; i < rig.spine.length; i++) {
      const a = rig.spine[i - 1].position;
      const b = rig.spine[i].position;
      line(ctx, a, b, 3, '#8bffe1');
      marker(b, 3, '#e3fff2');
    }
    arc(rig.spine[3].position, rig.spine[4].position, 29 * SlothRig.RAD);
    for (const limb of rig.limbs) {
      const root = limb.shoulder.position;
      const joint = limb.hinge.position;
      const end = limb.end.position;
      for (const [a, b] of [
        [limb.root.position, root],
        [root, joint],
        [joint, end],
      ]) {
        line(ctx, a, b, 2.6, limb.planted ? '#78efd1' : '#ffcf80');
      }
      for (const p of [root, joint, end]) marker(p, 3.2, '#edffe8');
      if (limb.contact) marker(limb.contact.point, 4.5, '#afffdc');
      const t = limb.target;
      line(ctx, { x: t.x - 6, y: t.y }, { x: t.x + 6, y: t.y }, 1.8, '#ffe193');
      line(ctx, { x: t.x, y: t.y - 6 }, { x: t.x, y: t.y + 6 }, 1.8, '#ffe193');
      arc(root, joint, limb.limits[1]);
      arc(joint, end, limb.wristLimit);
    }
  }
  // The web preview borrows the desktop simulation, with an enlarged
  // logical viewport. No purchases, disk writes or desktop IPC occur.
  function resize() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, light ? 1.25 : 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    scale = Math.min(width / 300, height / 220);
    stage = { x: 0, y: 0, width: width / scale, height: height / scale - 20 };
    perch = { x: stage.width / 2, y: stage.height * 0.35 };
    if (!world) world = SlothPhysics.createWorld({ area: stage, save });
    else world.setArea(stage);
    const half = 122 * (0.86 - 0.14);
    world.setBranches([
      { id: 'oak', start: { x: perch.x - half, y: perch.y }, end: { x: perch.x + half, y: perch.y } },
    ]);
  }
  function place(mode, initial = false) {
    const p = mode === 'branch' ? perch : { x: perch.x, y: stage.height * (mode === 'ground' ? 0.96 : 0.49) };
    world.hold(p);
    if (mode !== 'carry') world.release(p);
    if (initial) {
      world.advance(1, { save });
      pose = world.advance(1, { save });
    }
  }
  let frame,
    unattended = 0,
    dozing = false,
    hovering = false;
  function schedule() {
    if (!document.hidden) frame = requestAnimationFrame(drawFrame);
  }
  function present() {
    unattended = 0;
    if (dozing) world.signal('presence');
    dozing = false;
  }
  for (const event of ['pointerdown', 'pointermove', 'keydown', 'scroll']) {
    window.addEventListener(event, present, { passive: true, capture: true });
  }
  window.addEventListener('scroll', () => world.signal('scroll'), { passive: true });
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frame);
    previous = performance.now();
    schedule();
  });
  function drawFrame(now) {
    try {
      render(now);
    } catch (error) {
      // The retained poster also covers failures after a successful first paint.
      $('preview-loading').hidden = false;
      previewUnavailable();
      console.error('Slothy preview could not draw the scene', error);
    }
  }
  function render(now) {
    if (now - previous < (motion.matches || light ? 32 : 15)) return schedule();
    const seconds = Math.min((now - previous) / 1000, 0.12);
    previous = now;
    unattended += seconds;
    if (!dozing && unattended > 180 && !drag) {
      dozing = true;
      world.signal('idle');
    }
    pose = world.advance(seconds, { save, cursor: point, reducedMotion: motion.matches }) || pose;
    SlothAudio.rest(pose.intent.activity);
    const { n, d, rig, route, point: origin } = pose;
    const mode =
      route.state === 'held'
        ? 'carry'
        : route.state === 'fall'
          ? ''
          : route.edge.kind === 'branch'
            ? 'branch'
            : route.edge.kind === 'floor'
              ? 'ground'
              : '';
    for (const button of modes) {
      const pressed = String(mode === button.dataset.place);
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    }
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const zoom = canvas.width / stage.width;
    ctx.scale(zoom, zoom);
    // Extend hardwood beyond the contact interval. Its underside is
    // exactly the same fractional rail as the desktop branch.
    ctx.drawImage(bark, perch.x - 122, perch.y - 45 * 0.76, 244, 45);
    ctx.translate(origin.x, origin.y);
    const size = SlothDesktopRig.SCALE;
    ctx.transform(d.x * size, d.y * size, n.x * size, n.y * size, 0, 0);
    const options = {
      surface: route.edge.id,
      n,
      d,
      debug,
      time: pose.time,
      kind: route.edge.kind,
      state: route.state,
      intent: pose.intent,
      reducedMotion: motion.matches,
      equipped: equips,
      dye,
      wellness,
      feedback,
    };
    if (!window.SlothyPlayable.paint(ctx, rig, options, point?.x ?? 0, pose, null)) {
      if (!unavailable) schedule();
      return;
    }
    SlothTending.paint(ctx, rig, options);
    if (debug) skeleton(ctx, rig);
    if (!$('preview-loading').hidden) {
      clearTimeout(previewTimeout);
      $('preview-loading').hidden = true;
    }
    schedule();
  }

  function local(event) {
    const box = canvas.getBoundingClientRect();
    return { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale };
  }
  function hit(event) {
    if (!pose) return false;
    const p = local(event);
    return [...pose.rig.spine, ...pose.rig.limbs.flatMap(l => [l.end, l.hinge])].some(b => {
      const anchor = pose.toWorld(b.position);
      return Math.hypot(p.x - anchor.x, p.y - anchor.y) < 26;
    });
  }
  function describe(text) {
    $('message').textContent = text;
  }
  const buttons = {};
  let shared = false;
  const intro = 'Pick a tool and tap your sloth, or tap with an empty hand for a slow dance.';
  function kit() {
    for (const [id, button] of Object.entries(buttons)) {
      button.setAttribute('aria-pressed', String(selected === id));
    }
    $('health').textContent =
      selected === 'medicine'
        ? 'Sniffles'
        : wellness.recoveringUntil
          ? 'Recovering'
          : 'Bond ' + wellness.bond;
    canvas.style.cursor = selected ? SlothTending.cursor(selected) : '';
    animalControl.setAttribute('aria-label', selected ? tools[selected].prompt : 'Pet your sloth');
  }
  function choose(tool) {
    // Preview one optional event on demand, without waiting for desktop time.
    selected = wellness.moment = tool;
    if (tool) wellness.recoveringUntil = 0;
    describe(tool ? tools[tool].prompt + '. Tap the sloth to use it.' : intro);
    kit();
  }
  function use() {
    const tool = selected;
    tend(wellness, tool, Date.now());
    remember();
    shared = true;
    world.signal(tool, point);
    SlothAudio.play('tap');
    feedback = { start: performance.now(), tool };
    selected = null;
    kit();
    describe(tools[tool].done + ' +1 bond');
    if (tool === 'medicine')
      setTimeout(() => {
        SlothWellness.advance(wellness, Date.now());
        kit();
      }, SlothWellness.RECOVERY + 50);
  }
  function spendTime(action) {
    if (action === 'groom' && (selected === 'brush' || selected === 'cloth')) return use();
    choose(null);
    const gain = !shared;
    if (gain) {
      connect(wellness);
      remember();
    }
    shared = true;
    kit();
    world.signal(action, point);
    describe(
      {
        pet: 'A little dance, in sloth time.',
        feed: 'A snack of young leaves.',
        groom: 'Fluffed up and cozy.',
        nap: 'Settling in for a nap…',
      }[action] + (gain ? ' +1 bond' : '')
    );
  }
  const trials = { brush: 'A stray leaf', cloth: 'A muddy spot', water: 'A cool sip', medicine: 'Sniffles' };
  for (const [id, tool] of Object.entries(tools)) {
    const b = document.createElement('button');
    b.append(SlothTending.icon(id), tool.label, document.createElement('small'));
    b.querySelector('small').textContent = trials[id];
    b.onclick = () => choose(id === selected ? null : id);
    buttons[id] = b;
    $('tools').append(b);
  }
  SlothTending.bind(canvas, () => selected, use, hit);
  animalControl.addEventListener('click', event => {
    if (event.detail) return; // The canvas handles pointer gestures.
    if (selected) use();
    else spendTime('pet');
  });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !hit(event) || drag) return;
    point = local(event);
    drag = { start: point, id: event.pointerId };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointerleave', () => {
    hovering = false;
  });
  canvas.addEventListener('pointermove', event => {
    point = local(event);
    const over = hit(event);
    if (over && !hovering && !drag) world.signal('approach', point);
    hovering = over;
    if (drag?.id !== event.pointerId) return;
    if (Math.hypot(point.x - drag.start.x, point.y - drag.start.y) > 3) drag.active = true;
    if (drag.active) world.hold(point);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(name, event => {
      if (event.pointerId !== drag?.id) return;
      if (drag.active) world.release(point);
      else if (name === 'pointerup') spendTime('pet');
      drag = null;
    });
  const modes = all('[data-place]');
  for (const button of modes) button.onclick = () => place(button.dataset.place);
  for (const button of all('[data-action]'))
    button.onclick = () => {
      if (pose.route.state === 'held') place('ground');
      spendTime(button.dataset.action);
    };
  for (const button of all('[data-pane]'))
    button.onclick = () => {
      choose(null);
      for (const option of all('[data-pane]')) {
        option.setAttribute('aria-pressed', String(option === button));
        $(option.dataset.pane).hidden = option !== button;
      }
    };
  function rack() {
    const category = $('category').value;
    $('rack').replaceChildren();
    $('dyes').hidden = category !== 'outfit';
    for (const item of items.filter(i => i.slot === category)) {
      const button = document.createElement('button');
      const price = document.createElement('small');
      price.textContent = item.price ? item.price.toLocaleString() + ' coins' : 'Free';
      button.append(SlothAccessories.icon(item), item.name, price);
      button.setAttribute('aria-pressed', String(equips[item.slot] === item.id));
      button.title = item.description;
      button.onclick = () => {
        if (equips[item.slot] === item.id) delete equips[item.slot];
        else equips[item.slot] = item.id;
        remember();
        for (const b of $('rack').children)
          b.setAttribute('aria-pressed', String(b === button && !!equips[item.slot]));
      };
      $('rack').append(button);
    }
    if (!$('rack').childElementCount) $('rack').textContent = 'No items in this category yet.';
  }
  for (const [id, label] of Object.entries({
    outfit: 'Outfits',
    hat: 'Headwear',
    eyes: 'Eyewear',
    scarf: 'Neckwear',
    held: 'Held items',
    aura: 'Auras',
  })) {
    $('category').add(new Option(label, id));
  }
  wellness = normalize();
  try {
    const remembered = JSON.parse(localStorage.getItem(previewKey));
    wellness = normalize({ bond: remembered?.bond });
    for (const item of items) {
      if (item.slot && remembered?.equips?.[item.slot] === item.id) equips[item.slot] = item.id;
    }
    if (colors.some(color => color.name === remembered?.dye)) dye = remembered.dye;
  } catch {
    // Ignore unavailable storage or a malformed preview save.
  }
  for (const color of colors) {
    const button = document.createElement('button');
    button.style.backgroundColor = color.value;
    button.title = color.name;
    button.setAttribute('aria-pressed', String(color.name === dye));
    button.setAttribute('aria-label', color.name);
    button.onclick = () => {
      dye = color.name;
      if (!equips.outfit) {
        equips.outfit = 'moss-knit';
        rack();
      }
      remember();
      for (const b of $('dyes').children) b.setAttribute('aria-pressed', String(b === button));
    };
    $('dyes').append(button);
  }
  $('category').onchange = rack;
  $('bones').onclick = () => {
    debug = !debug;
    $('bones').setAttribute('aria-pressed', String(debug));
  };
  $('restart').onclick = () => {
    try {
      localStorage.removeItem(previewKey);
    } catch {}
    location.reload();
  };
  function volume() {
    $('sound').setAttribute('aria-pressed', String(SlothAudio.muted));
    $('sound').title = SlothAudio.muted ? 'Unmute sound' : 'Mute sound';
    $('sound').setAttribute('aria-label', $('sound').title);
  }
  $('sound').onclick = () => {
    SlothAudio.toggle();
    volume();
  };
  document.addEventListener('click', event => {
    if (event.target.closest('button')) SlothAudio.play('tap');
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') choose(null);
  });
  save.wellness = wellness;
  volume();
  choose(null);
  rack();
  resize();
  place('branch', true);
  SlothBehavior.greet(world, 'slothy-demo-greeted');
  new ResizeObserver(resize).observe(canvas);
  schedule();
})().catch(previewUnavailable);
