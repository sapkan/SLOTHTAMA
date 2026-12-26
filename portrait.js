// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const TAU = 2 * Math.PI;
  const portraits = new Map();

  function generator(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function oval(ctx, x, y, rx, ry, color, tilt = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, tilt, 0, TAU);
    ctx.fill();
  }

  function ramp(gradient, colors) {
    colors.forEach((color, i) => {
      gradient.addColorStop(i / (colors.length - 1), color);
    });
    return gradient;
  }

  // Face markings are specified in longitude and height on the skull.
  // Moving the head foreshortens the far eye band and reveals the near cheek.
  function project(longitude, y) {
    return Math.sin(longitude) * 36 * Math.sqrt(Math.max(0, 1 - (y / 32) ** 2));
  }

  function coatColor(x, y, longitude, noise) {
    const side = Math.abs(longitude);
    const crown = Math.hypot(side / 1.13, (y + 1) / 25);
    const pale = clamp((1.15 - crown) * 3.5 + noise * 0.007);
    const bandY = -4.4 + Math.max(0, side - 0.38) * 14;
    const distance = Math.hypot(Math.max(0, 0.37 - side) * 39, y - bandY);
    const mask = clamp((8.8 - distance - 3.4 * side) * 0.44) * clamp((1.38 - side) * 3);
    const bridge = Math.exp(-((side * 5) ** 2 + ((y - 1) / 9) ** 2));
    const throat = clamp((y - 10) / 19);
    const light = 9 - 0.016 * (x * x + y * y);
    const tone = noise + light - bridge * 22 - throat * 19;
    const red = mix(140 + 69 * pale, 72, mask) + tone;
    const green = mix(116 + 73 * pale, 53, mask) + tone;
    const blue = mix(92 + 60 * pale, 40, mask) + tone;
    return 'rgb(' + Math.round(red) + ',' + Math.round(green) + ',' + Math.round(blue) + ')';
  }

  // Bake the fine undercoat and guard hairs once per viewing angle. The
  // same roots and strand lengths persist through blinks and head motion.
  function* paintCoat(ctx, yaw) {
    const random = generator(117);
    const base = ramp(ctx.createRadialGradient(-6, -9, 3, 0, 0, 36), ['#ebd3ac', '#ae9373', '#6e5843']);
    oval(ctx, 0, 0, 36, 32, base);
    ctx.lineCap = 'round';
    for (let i = 0; i < (SlothCoat.light ? 3500 : 7300); i++) {
      if (i && i % 180 === 0) yield;
      const a = random() * TAU;
      const radius = Math.sqrt(random());
      const x = Math.cos(a) * radius * 36;
      const y = Math.sin(a) * radius * 32;
      const lon = Math.asin(clamp(x / Math.max(0.001, project(Math.PI / 2, y)), -1, 1)) - yaw;
      const crown = Math.hypot(lon, y / 24);
      const outer = clamp((crown - 0.7) * 2.2);
      const twist = 0.13 * Math.sin(x * 0.48 + y * 0.28);
      const direction = Math.atan2((y + 4) * 0.91, (lon + yaw * 0.34) * 32) + (random() - 0.5) * 0.64 + twist;
      const size = (0.85 + random() * 1.72) * (1 + outer * 1.2);
      const dx = Math.cos(direction) * size;
      const dy = Math.sin(direction) * size;
      const color = coatColor(x, y, lon, (random() + random() - 1) * 41 + 5 * Math.sin(y + x * 0.6));
      ctx.strokeStyle = color;
      ctx.lineWidth = i < 3800 && radius < 0.92 ? 0.96 : 0.12 + 0.37 * random();
      ctx.beginPath();
      ctx.moveTo(x - dx * 0.42, y - dy * 0.42);
      ctx.quadraticCurveTo(x + dx * 0.5, y + dy * 0.28, x + dx, y + dy + outer * 0.55);
      ctx.stroke();
    }
  }

  function portrait(index) {
    if (!portraits.has(index)) {
      const density = SlothCoat.light ? 2 : 3;
      const tile = SlothCoat.tile(86 * density, 86 * density);
      const g = tile.getContext('2d');
      g.setTransform(density, 0, 0, density, 43 * density, 43 * density);
      portraits.set(index, { canvas: tile, paint: paintCoat(g, index / 10) });
    }
    return portraits.get(index);
  }

  function undercoat(index, fur) {
    const face = portrait(index);
    while (face.paint) {
      if (face.paint.next().done) face.paint = null;
    }
    return SlothCoat.tinted(face, fur, true);
  }

  // Prepare neighboring angles in small idle slices. Turning can reuse the
  // work, but the visible frame never draws a half-finished coat.
  let preparing = false;
  function prepare(index) {
    if (preparing || typeof requestIdleCallback !== 'function' || document.hidden) return;
    if (portraits.get(index)?.paint === null) return;
    preparing = true;
    requestIdleCallback(deadline => {
      preparing = false;
      if (document.hidden || deadline.timeRemaining() < 2) return;
      const start = performance.now();
      const face = portrait(index);
      while (face.paint && performance.now() - start < 3 && deadline.timeRemaining() > 1) {
        if (face.paint.next().done) face.paint = null;
      }
    });
  }

  // Shade only the painted hair, including the wispy outer fringe. The
  // portrait, wardrobe and pet reuse this scratch surface in draw order.
  let litFace;
  function drawCoat(ctx, yaw, fur, sunX, sunY) {
    const density = SlothCoat.light ? 2 : 3;
    litFace ??= SlothCoat.tile(86 * density, 86 * density);
    const g = litFace.getContext('2d');
    g.save();
    g.setTransform(density, 0, 0, density, 43 * density, 43 * density);
    g.clearRect(-43, -43, 86, 86);
    const angle = yaw * 10;
    const left = Math.floor(angle);
    prepare(left - 1);
    prepare(left + 2);
    g.drawImage(undercoat(left, fur), -43, -43, 86, 86);
    g.globalAlpha = angle - left;
    g.drawImage(undercoat(left + 1, fur), -43, -43, 86, 86);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-atop';
    const sunlight = g.createLinearGradient(-35 * sunX, -35 * sunY, 35 * sunX, 35 * sunY);
    sunlight.addColorStop(0, '#3d241c87');
    sunlight.addColorStop(0.45, '#f4daab00');
    sunlight.addColorStop(0.86, '#ffe2a94a');
    sunlight.addColorStop(1, '#fff6ce96');
    g.fillStyle = sunlight;
    g.fillRect(-43, -43, 86, 86);
    g.restore();
    ctx.drawImage(litFace, -43, -43, 86, 86);
  }

  function eye(ctx, yaw, side, blink, lead, vertical, sunX, sunY) {
    const longitude = yaw + side * 0.375;
    const visible = clamp((1.53 - Math.abs(longitude)) * 3.5);
    if (!visible) return;
    const x = project(longitude, -4);
    ctx.save();
    ctx.translate(x, side * 0.42 - 4.4);
    ctx.scale(Math.sqrt(Math.max(0.1, Math.cos(longitude))), 1);
    ctx.rotate(side * 0.13);
    ctx.globalAlpha *= visible;
    const shadow = ramp(ctx.createRadialGradient(0, 0, 1, 0, 0, 6.8), ['#301f16', '#402d21cf', '#48332200']);
    oval(ctx, 0, 0, 7, 6, shadow);
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.84;
    ctx.strokeStyle = '#30221b';
    const open = 1 - blink;
    if (blink > 0) {
      oval(ctx, 0, 0, 5, blink * 3.35, 'rgba(155,117,83,' + blink * 0.68 + ')');
      ctx.lineWidth += blink * 0.8;
    }
    if (open > 0.03) {
      ctx.save();
      ctx.scale(1, open);
      oval(ctx, 0, 0, 3.9, 3.4, '#88613e');
      const iris = ramp(ctx.createRadialGradient(0, -1, 1, 0, 0, 3.6), [
        '#211713',
        '#57321d',
        '#a36e3d',
        '#22140d',
      ]);
      oval(ctx, 0, -0.2, 3.55, 3.12, iris);
      ctx.translate(lead * 0.72, vertical * 0.55);
      oval(ctx, 0.12, -0.47, 2.79, 2.76, '#110e0b');
      const glintX = sunX * 1.78 - lead * 0.39;
      const glintY = sunY * 1.54 - 0.38;
      oval(ctx, glintX, glintY, 1.76, 0.72, '#adc7cc50', -0.2);
      oval(ctx, glintX, glintY, 0.75, 0.65, '#fffbee');
      oval(ctx, glintX - 1.6 * sunY, glintY + sunX, 0.26, 0.24, '#f6faffca');
      oval(ctx, -sunX * 2, -sunY * 1.75, 0.67, 0.32, '#cf925e77');
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(-4, 0.1);
    ctx.quadraticCurveTo(0, mix(3.1, -6.3, open), 4.4, 0.28);
    ctx.stroke();
    ctx.restore();
  }

  // Cache the fine whiskers and pores separately so breathing can still
  // move the nose independently of the jaw.
  function detail(paint) {
    let tile;
    return ctx => {
      if (!tile) {
        tile = SlothCoat.tile(128, 128);
        const surface = tile.getContext('2d');
        surface.setTransform(4, 0, 0, 4, 64, 56);
        paint(surface);
      }
      ctx.drawImage(tile, -16, -14, 32, 32);
    };
  }
  const whiskers = detail(ctx => {
    const muzzleLight = ramp(ctx.createRadialGradient(-3, 2, 2, 0, 3, 15), [
      '#dfc69c',
      '#dbbf95c0',
      '#b79a7400',
    ]);
    oval(ctx, 0, 4, 15, 12, muzzleLight);
    const flecks = generator(7129);
    for (let i = 0; i < 165; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (1.1 + flecks() * 11);
      const y = flecks() * 6 + 2.4 - Math.abs(x) * 0.23;
      oval(ctx, x, y, 0.13, 0.34 + flecks() * 0.44, i % 3 ? '#ffedd150' : '#856e544f', -side * 0.7);
    }
    // Short dark hairs gather at the corners of the lips. The pale chin
    // catches reflected light below the shaded upper lip.
    const fold = ramp(ctx.createRadialGradient(0, 9, 2, 0, 9, 12), ['#7652377d', '#86604552', '#9c775000']);
    oval(ctx, 0, 9, 12, 6, fold);
    for (const side of [-1, 1]) {
      oval(ctx, side * 8.8, 7, 2.7, 0.82, '#96684150', -0.36 * side);
      oval(ctx, side * 8.9, 7.3, 1.7, 0.5, '#6948314a', -0.36 * side);
    }
  });
  const nose = detail(ctx => {
    const flecks = generator(7130);
    const snout = ramp(ctx.createRadialGradient(0, 1, 3, 0, 1, 10), ['#68443394', '#653d2870', '#653d2800']);
    oval(ctx, 0, 1, 10, 8, snout);
    oval(ctx, 0, 5.2, 0.5, 2.1, '#7f574243');
    ctx.fillStyle = ramp(ctx.createLinearGradient(0, -5, 0, 4), ['#6b5b4e', '#42352b', '#241c17']);
    ctx.beginPath();
    ctx.moveTo(-6.7, -0.8);
    ctx.bezierCurveTo(-6.2, -5.6, 5.6, -6.2, 6.7, -0.6);
    ctx.bezierCurveTo(7.5, 2.3, 2.8, 4.2, 0, 4.2);
    ctx.bezierCurveTo(-3, 4.2, -7, 2.4, -6.7, -0.8);
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 165; i++) {
      oval(ctx, flecks() * 14 - 7, flecks() * 9 - 4.5, 0.15, 0.18, i % 2 ? '#241a1550' : '#dbc6ac40');
    }
    ctx.restore();
    for (const s of [-1, 1]) {
      oval(ctx, s * 3.8, 1.4, 2.24, 1.14, '#8667557a', -s * 0.57);
      oval(ctx, s * 3.8, 1, 2.15, 1.01, '#1b1511', -s * 0.57);
      oval(ctx, s * 2.6, 2, 0.68, 0.26, '#0f0b09ba', -s * 0.85);
    }
  });

  function muzzle(ctx, yaw, yawn, chew, lick, sniff, smile, sunX, sunY) {
    ctx.save();
    ctx.translate(project(yaw, 4) + Math.sin(yaw) * 3.3, 5);
    ctx.scale(0.58 + 0.42 * Math.cos(yaw), 1);
    whiskers(ctx);
    const opening = yawn + chew * 0.43 + lick * 0.31;
    oval(ctx, -1, 11 + opening * 7, 6, 0.88, '#f4d8b449');
    ctx.fillStyle = ramp(ctx.createLinearGradient(0, 7, 0, 16), ['#432e23', '#38211d', '#795043']);
    ctx.beginPath();
    ctx.moveTo(-9.5, 6.7 - smile * 2);
    ctx.bezierCurveTo(-5, 9, 3.9, 9.6, 9.4, 6.6 - smile * 2);
    ctx.bezierCurveTo(5, 10.9 + opening * 9.8, -5, 10.2 + opening * 9.8, -9.5, 6.7 - smile * 2);
    ctx.fill();
    if (yawn > 0.1) oval(ctx, 0, 10 + yawn * 4, 4.6 * yawn, 1.55 * yawn, '#ab7768');
    if (lick > 0) {
      const tongue = ramp(ctx.createLinearGradient(0, 9, 0, 17), ['#925d52', '#cd9085']);
      oval(ctx, -1 + lick * 2, 9.6 + lick * 3.3, 2.3 * lick, 4.4 * lick, tongue, -0.32);
    }
    ctx.translate(sniff * Math.sin(yaw) * 0.7, -sniff * 1.25);
    ctx.scale(1 + sniff * 0.065, 1 + sniff * 0.035);
    nose(ctx);
    oval(ctx, sunX * 3.5, sunY * 2.4 - 0.45, 1.87, 0.54, '#c0b2a37d', sunX * 0.36);
    oval(ctx, sunX * 4.2, sunY * 2.6 - 0.45, 0.72, 0.26, '#f7f2df9e', sunX * 0.4);
    ctx.restore();
  }

  function hat(ctx, yaw, lag) {
    ctx.save();
    ctx.translate(-Math.sin(yaw) * 2, -25);
    ctx.rotate(0.05 + yaw * 0.06 + lag);
    oval(ctx, 0, 1.7, 30, 7.7, '#321d1247');
    oval(ctx, 0, 0, 34, 6, '#4b3426');
    oval(
      ctx,
      0,
      -1.2,
      34.3,
      5.7,
      ramp(ctx.createLinearGradient(-33, 0, 34, 2), ['#966343', '#ba8c66', '#77482e'])
    );
    ctx.beginPath();
    ctx.moveTo(-25, -2);
    ctx.bezierCurveTo(-22, -16, -25, -21, -15, -20);
    ctx.bezierCurveTo(-6, -19, 3, -17, 14, -20);
    ctx.bezierCurveTo(23, -22, 21, -15, 25, -2);
    ctx.quadraticCurveTo(0, 5, -25, -2);
    ctx.closePath();
    ctx.fillStyle = ramp(ctx.createLinearGradient(-25, -10, 25, -13), [
      '#946248',
      '#b7835d',
      '#975d3d',
      '#6d412d',
    ]);
    ctx.fill();
    ctx.save();
    ctx.clip();
    const speck = generator(732);
    for (let i = 0; i < 750; i++) {
      oval(
        ctx,
        speck() * 52 - 26,
        speck() * 24 - 21,
        0.25,
        0.48,
        i % 2 ? '#f4ce9f36' : '#42271842',
        speck() * 3
      );
    }
    ctx.restore();
    ctx.fillStyle = ramp(ctx.createLinearGradient(-24, 0, 25, 0), ['#39291f', '#77513a', '#42291d']);
    ctx.beginPath();
    ctx.moveTo(-24, -9);
    ctx.quadraticCurveTo(-3, -4, 24, -9);
    ctx.lineTo(25, -2);
    ctx.quadraticCurveTo(-2, 4, -25, -2);
    ctx.fill();
    ctx.restore();
  }

  function scarf(ctx, rig, { equipped }) {
    if (equipped?.scarf !== 'knit-scarf') return;
    const shoulder = rig.spine[3].position;
    const neck = rig.spine[4].position;
    const head = rig.spine[5].position;
    // A nearly end-on neck has no reliable projected angle. Rotate the
    // collar with the visible length and hide it behind the chin on turns.
    const depth = Math.abs(head.x - shoulder.x);
    const tilt = Math.atan2(head.y - shoulder.y, Math.max(12, depth));
    const span = clamp(Math.hypot(head.x - shoulder.x, head.y - shoulder.y) * 0.44, 16, 24);
    ctx.save();
    ctx.translate(mix(shoulder.x, neck.x, 0.69), mix(shoulder.y, neck.y, 0.69));
    ctx.globalAlpha *= clamp(depth / 17);
    ctx.rotate(tilt + 0.08 + (rig.view.scarfLag ?? 0));
    ctx.scale(span / 19, 1);
    oval(ctx, -3, 1, 15, 36, '#241d1547');
    ctx.beginPath();
    ctx.moveTo(-13, -32);
    ctx.bezierCurveTo(-8, -35, 7, -33, 12, -28);
    ctx.bezierCurveTo(16, -12, 15, 16, 10, 31);
    ctx.quadraticCurveTo(-1, 40, -12, 36);
    ctx.bezierCurveTo(-8, 22, -5, -13, -13, -32);
    ctx.fillStyle = ramp(ctx.createLinearGradient(0, -35, 0, 36), [
      '#394b39',
      '#63765a',
      '#a5ac89',
      '#7b8d6c',
      '#46563f',
    ]);
    ctx.fill();
    ctx.clip();
    ctx.lineCap = 'round';
    for (let i = -4; i <= 4; i++) {
      for (let j = -13; j <= 13; j++) {
        const y = j * 2.9;
        const x = i * 3.6 + 4 - 0.0057 * y * y;
        ctx.lineWidth = 1.32;
        ctx.strokeStyle = '#25301f67';
        ctx.beginPath();
        ctx.moveTo(x - 1.3, y);
        ctx.lineTo(x, y + 2.6);
        ctx.lineTo(x + 1.3, y);
        ctx.stroke();
        ctx.strokeStyle = '#ece7b668';
        ctx.lineWidth = 0.79;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // The pinnae stay buried. A small group of guard hairs above the
  // nearer ear catches light as the skin moves underneath.
  function temple(ctx, side, lift) {
    ctx.save();
    ctx.translate(side * 28, -13);
    ctx.scale(side, 1);
    ctx.rotate(-lift * 0.29);
    for (let i = 0; i < 21; i++) {
      const x = i * 0.22 + Math.cos(i * 3.54),
        y = 0.39 * i + Math.sin(i * 8.12);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 3, y - 2, x + 5 + Math.sin(i * 4.5), y - 4 + Math.cos(i * 0.72) * 2);
      ctx.strokeStyle = ['#614d4154', '#b29e8646', '#eee2cf40'][i % 3];
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }
    ctx.restore();
  }

  // The pet holds the stem. Project its wrist into the head frame so
  // the leaf always meets the lips, even under an angled perch.
  function leaf(ctx, rig, options, bearing, elevation, roll, progress) {
    const hand = rig.limbs[options.intent?.quirks?.hand === 'right' ? 1 : 3];
    const wrist = hand.end.position;
    const head = rig.spine[5].position;
    const { d, n } = options;
    const dx = wrist.x - head.x,
      dy = wrist.y - head.y;
    const wx = d.x * dx + n.x * dy,
      wy = d.y * dx + n.y * dy;
    const x = wx * Math.cos(roll) + wy * Math.sin(roll);
    const y = wy * Math.cos(roll) - wx * Math.sin(roll);
    const lipX = project(bearing, 4) + Math.sin(bearing) * 3.3;
    const lipY = 14 + elevation * 7;
    const gap = Math.hypot(lipX - x, lipY - y);
    const remaining = 1 - clamp((progress - 0.56) / 0.25);
    const visible = clamp((progress - 0.17) / 0.09) * clamp(remaining * 4);
    if (visible <= 0 || gap < 1) return;
    const length = Math.min(gap, 40);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(lipY - y, lipX - x));
    ctx.globalAlpha *= visible;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#6c7434';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.lineTo(length, 0);
    ctx.stroke();
    ctx.translate(length, 0);
    ctx.scale((length / 35) * (0.25 + remaining * 0.75), Math.sqrt(remaining));
    ctx.beginPath();
    ctx.moveTo(-29, 0);
    ctx.bezierCurveTo(-24, -12, -10, -7, 0, 0);
    ctx.bezierCurveTo(-8, 6, -23, 13, -29, 0);
    ctx.fillStyle = ramp(ctx.createLinearGradient(0, -7, 0, 7), ['#c5d57d', '#869c49', '#47642f']);
    ctx.fill();
    ctx.strokeStyle = '#d4d886b8';
    ctx.lineWidth = 0.93;
    ctx.beginPath();
    ctx.moveTo(-28, 0);
    ctx.lineTo(-1, 0);
    for (let i = 0; i < 4; i++) {
      const base = -26 + i * 5;
      for (const side of [-1, 1]) {
        ctx.moveTo(base, 0);
        ctx.quadraticCurveTo(base + 4, side * 2, base + 6, side * (5 - 0.5 * i));
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function draw(ctx, rig, options) {
    const { d, n, equipped, reducedMotion } = options;
    const { blink, yawn, curl, activity, progress = 0, eyeLead = 0, hatLag = 0, chew = 0 } = rig.view;
    const head = rig.spine[5].position;
    // Looking over a shoulder exposes the back of the head. The far eye
    // and then the muzzle leave the visible hemisphere of the skull.
    const limit = Math.PI * 0.75;
    const face = SlothPhysics.faceFrame(rig.view, d, n);
    const roll = face.angle;
    const bearing = clamp(face.bearing, -limit, limit);
    const elevation = clamp(face.elevation, -1, 1);
    const closed = clamp(Math.max(blink, curl, rig.view.sleepBlend ?? 0, yawn * 0.95));
    const motion = reducedMotion ? 0 : 1 - curl;
    const { accent, eyeY = 0 } = rig.view;
    const twitch = (accent?.flick || 0) * motion;
    const gesture = Math.sin(Math.PI * progress) ** 2;
    const sniff =
      activity === 'sniff'
        ? gesture * (0.55 - 0.45 * Math.cos(progress * TAU * 3))
        : Math.max(0.28 * twitch, accent?.sniff || 0, (rig.view.noseTwitch || 0) * motion);
    const lick = activity === 'lick' ? Math.sin(progress * TAU) ** 2 : 0;
    ctx.save();
    ctx.translate(head.x, head.y);
    // Change from the reflected rig basis to the shared head frame.
    ctx.transform(d.x, n.x, d.y, n.y, 0, 0);
    ctx.rotate(roll);
    const sunX = -0.55 * Math.cos(roll) - 0.835 * Math.sin(roll);
    const sunY = 0.55 * Math.sin(roll) - 0.835 * Math.cos(roll);
    const shade = ramp(ctx.createRadialGradient(0, 0, 16, 0, 0, 36), ['#30241887', '#30241850', '#30241800']);
    ctx.save();
    const neck = rig.spine[4].position;
    const dx = neck.x - head.x,
      dy = neck.y - head.y;
    const x = d.x * dx + n.x * dy,
      y = d.y * dx + n.y * dy;
    ctx.translate(
      (x * Math.cos(roll) + y * Math.sin(roll)) * 0.67 - sunX * 3,
      (y * Math.cos(roll) - x * Math.sin(roll)) * 0.67 - sunY * 3
    );
    ctx.fillStyle = shade;
    ctx.fillRect(-43, -43, 86, 86);
    ctx.restore();
    drawCoat(ctx, bearing, options.fur, sunX, sunY);
    temple(ctx, -1, twitch);
    temple(ctx, 1, twitch * 0.54);
    ctx.save();
    ctx.translate(0, elevation * 3);
    eye(ctx, bearing, -1, closed, eyeLead, eyeY, sunX, sunY);
    eye(ctx, bearing, 1, closed, eyeLead, eyeY, sunX, sunY);
    ctx.translate(0, elevation * 4);
    const visible = clamp((1.77 - Math.abs(bearing)) / 0.37);
    if (visible > 0) {
      ctx.globalAlpha *= visible;
      muzzle(ctx, bearing, yawn, chew, lick, sniff, accent?.smile || 0, sunX, sunY);
    }
    ctx.restore();
    if (equipped?.hat === 'felt-hat') hat(ctx, bearing, hatLag);
    if (activity === 'feed') leaf(ctx, rig, options, bearing, elevation, roll, progress);
    ctx.restore();
  }

  globalThis.SlothPortrait = { draw, scarf };
})();
