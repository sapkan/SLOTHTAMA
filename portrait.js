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
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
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
    const pale = clamp((1.15 - crown) * 3.5 + noise * .007);
    const bandY = -4.4 + Math.max(0, side - .38) * 14;
    const distance = Math.hypot(Math.max(0, .37 - side) * 39, y - bandY);
    const mask = clamp((8.8 - distance - 3.4 * side) * .44) * clamp((1.38 - side) * 3);
    const bridge = Math.exp(-((side * 5) ** 2 + ((y - 1) / 9) ** 2));
    const throat = clamp((y - 10) / 19);
    const light = 10 - .45 * x - .76 * y - .016 * (x * x + y * y);
    const tone = noise + light - bridge * 22 - throat * 19;
    const red = mix(140 + 69 * pale, 72, mask) + tone;
    const green = mix(116 + 73 * pale, 53, mask) + tone;
    const blue = mix(92 + 60 * pale, 40, mask) + tone;
    return 'rgb(' + Math.round(red) + ',' + Math.round(green) + ',' + Math.round(blue) + ')';
  }

  // Bake the fine undercoat and guard hairs once per viewing angle. The
  // same roots and strand lengths persist through blinks and head motion.
  function paintCoat(ctx, yaw) {
    const random = generator(117);
    const base = ramp(ctx.createRadialGradient(-6, -9, 3, 0, 0, 36),
      ['#ebd3ac', '#ae9373', '#6e5843']);
    oval(ctx, 0, 0, 36, 32, base);
    ctx.lineCap = 'round';
    for (let i = 0; i < 7300; i++) {
      const a = random() * TAU;
      const radius = Math.sqrt(random());
      const x = Math.cos(a) * radius * 36;
      const y = Math.sin(a) * radius * 32;
      const lon = Math.asin(clamp(x / Math.max(.001, project(Math.PI / 2, y)), -1, 1)) - yaw;
      const crown = Math.hypot(lon, y / 24);
      const outer = clamp((crown - .70) * 2.2);
      const twist = .13 * Math.sin(x * .48 + y * .28);
      const direction = Math.atan2((y + 4) * .91, (lon + yaw * .34) * 32) +
        (random() - .5) * .64 + twist;
      const size = (.85 + random() * 1.72) * (1 + outer * 1.2);
      const dx = Math.cos(direction) * size;
      const dy = Math.sin(direction) * size;
      const color = coatColor(x, y, lon, (random() + random() - 1) * 41 + 5 * Math.sin(y + x * .6));
      ctx.strokeStyle = color;
      ctx.lineWidth = i < 3800 && radius < .92 ? .96 : .12 + .37 * random();
      ctx.beginPath();
      ctx.moveTo(x - dx * .42, y - dy * .42);
      ctx.quadraticCurveTo(x + dx * .5, y + dy * .28, x + dx, y + dy + outer * .55);
      ctx.stroke();
    }
  }

  function undercoat(index) {
    if (!portraits.has(index)) {
      const tile = new OffscreenCanvas(258, 258);
      const g = tile.getContext('2d');
      g.setTransform(3, 0, 0, 3, 129, 129);
      paintCoat(g, index / 10);
      portraits.set(index, tile);
    }
    return portraits.get(index);
  }

  function drawCoat(ctx, yaw) {
    const angle = yaw * 10;
    const left = Math.floor(angle);
    ctx.drawImage(undercoat(left), -43, -43, 86, 86);
    ctx.save();
    ctx.globalAlpha = angle - left;
    ctx.drawImage(undercoat(left + 1), -43, -43, 86, 86);
    ctx.restore();
  }

  function eye(ctx, yaw, side, blink) {
    const longitude = yaw + side * .375;
    const visible = clamp((1.53 - Math.abs(longitude)) * 3.5);
    if (!visible) return;
    const x = project(longitude, -4);
    ctx.save();
    ctx.translate(x, side * .42 - 4.4);
    ctx.scale(Math.sqrt(Math.max(.1, Math.cos(longitude))), 1);
    ctx.rotate(side * .13);
    ctx.globalAlpha *= visible;
    const shadow = ramp(ctx.createRadialGradient(0, 0, 1, 0, 0, 6.8),
      ['#301f16', '#402d21cf', '#48332200']);
    oval(ctx, 0, 0, 7, 6, shadow);
    ctx.lineCap = 'round';
    ctx.lineWidth = .84;
    ctx.strokeStyle = '#30221b';
    const open = 1 - blink;
    if (open > .03) {
      ctx.save();
      ctx.scale(1, open);
      oval(ctx, 0, 0, 3.9, 3.4, '#88613e');
      oval(ctx, 0, -.2, 3.55, 3.12, '#251a15');
      oval(ctx, .25, -.47, 2.79, 2.76, '#110e0b');
      oval(ctx, -.8, -1.4, 1.82, .73, '#adc7cc50', -.2);
      oval(ctx, -1.3, -1.5, .74, .66, '#fffbee');
      oval(ctx, 1.2, 1.56, .67, .32, '#cf925e77');
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(-4, .1);
    ctx.quadraticCurveTo(0, mix(2.1, -6.3, open), 4.4, .28);
    ctx.stroke();
    ctx.restore();
  }

  function muzzle(ctx, yaw, yawn) {
    ctx.save();
    ctx.translate(project(yaw, 4) + Math.sin(yaw) * 3.3, 5);
    ctx.scale(.58 + .42 * Math.cos(yaw), 1);
    const muzzleLight = ramp(ctx.createRadialGradient(-3, 2, 2, 0, 3, 15),
      ['#dfc69c', '#dbbf95c0', '#b79a7400']);
    oval(ctx, 0, 4, 15, 12, muzzleLight);
    const flecks = generator(7129);
    for (let i = 0; i < 165; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (1.1 + flecks() * 11);
      const y = flecks() * 6 + 2.4 - Math.abs(x) * .23;
      oval(ctx, x, y, .13, .34 + flecks() * .44, i % 3 ? '#ffedd150' : '#856e544f', -side * .7);
    }
    // Short dark hairs gather at the corners of the lips. The pale chin
    // catches reflected light below the shaded upper lip.
    const fold = ramp(ctx.createRadialGradient(0, 9, 2, 0, 9, 12),
      ['#7652377d', '#86604552', '#9c775000']);
    oval(ctx, 0, 9, 12, 6, fold);
    for (const side of [-1, 1]) {
      oval(ctx, side * 8.8, 7, 2.7, .82, '#96684150', -.36 * side);
      oval(ctx, side * 8.9, 7.3, 1.7, .5, '#6948314a', -.36 * side);
    }
    oval(ctx, -1, 11 + yawn * 7, 6, .88, '#f4d8b449');
    ctx.fillStyle = ramp(ctx.createLinearGradient(0, 7, 0, 16),
      ['#432e23', '#38211d', '#795043']);
    ctx.beginPath();
    ctx.moveTo(-9.5, 6.7);
    ctx.bezierCurveTo(-5, 9, 3.9, 9.6, 9.4, 6.6);
    ctx.bezierCurveTo(5, 10.9 + yawn * 9.8, -5, 10.2 + yawn * 9.8, -9.5, 6.7);
    ctx.fill();
    if (yawn > .1) oval(ctx, 0, 10 + yawn * 4, 4.6 * yawn, 1.55 * yawn, '#ab7768');
    const snout = ramp(ctx.createRadialGradient(0, 1, 3, 0, 1, 10),
      ['#68443394', '#653d2870', '#653d2800']);
    oval(ctx, 0, 1, 10, 8, snout);
    oval(ctx, 0, 5.2, .5, 2.1, '#7f574243');
    ctx.fillStyle = ramp(ctx.createLinearGradient(0, -5, 0, 4),
      ['#6b5b4e', '#42352b', '#241c17']);
    ctx.beginPath();
    ctx.moveTo(-6.7, -.8);
    ctx.bezierCurveTo(-6.2, -5.6, 5.6, -6.2, 6.7, -.6);
    ctx.bezierCurveTo(7.5, 2.3, 2.8, 4.2, 0, 4.2);
    ctx.bezierCurveTo(-3, 4.2, -7, 2.4, -6.7, -.8);
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 165; i++) {
      oval(ctx, flecks() * 14 - 7, flecks() * 9 - 4.5, .15, .18,
        i % 2 ? '#241a1550' : '#dbc6ac40');
    }
    ctx.restore();
    for (const s of [-1, 1]) {
      oval(ctx, s * 3.8, 1.4, 2.24, 1.14, '#8667557a', -s * .57);
      oval(ctx, s * 3.8, 1, 2.15, 1.01, '#1b1511', -s * .57);
      oval(ctx, s * 2.6, 2, .68, .26, '#0f0b09ba', -s * .85);
    }
    oval(ctx, -2, -2.4, 2.1, .56, '#c0b2a37d', -.24);
    ctx.restore();
  }

  function hat(ctx, yaw) {
    ctx.save();
    ctx.translate(-Math.sin(yaw) * 2, -25);
    ctx.rotate(.05 + yaw * .06);
    oval(ctx, 0, 1.7, 30, 7.7, '#321d1247');
    oval(ctx, 0, 0, 34, 6, '#4b3426');
    oval(ctx, 0, -1.2, 34.3, 5.7, ramp(ctx.createLinearGradient(-33, 0, 34, 2),
      ['#966343', '#ba8c66', '#77482e']));
    ctx.beginPath();
    ctx.moveTo(-25, -2);
    ctx.bezierCurveTo(-22, -16, -25, -21, -15, -20);
    ctx.bezierCurveTo(-6, -19, 3, -17, 14, -20);
    ctx.bezierCurveTo(23, -22, 21, -15, 25, -2);
    ctx.quadraticCurveTo(0, 5, -25, -2);
    ctx.closePath();
    ctx.fillStyle = ramp(ctx.createLinearGradient(-25, -10, 25, -13),
      ['#946248', '#b7835d', '#975d3d', '#6d412d']);
    ctx.fill();
    ctx.save();
    ctx.clip();
    const speck = generator(732);
    for (let i = 0; i < 750; i++) {
      oval(ctx, speck() * 52 - 26, speck() * 24 - 21, .25, .48,
        i % 2 ? '#f4ce9f36' : '#42271842', speck() * 3);
    }
    ctx.restore();
    ctx.fillStyle = ramp(ctx.createLinearGradient(-24, 0, 25, 0),
      ['#39291f', '#77513a', '#42291d']);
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
    const tilt = Math.atan2(head.y - shoulder.y, head.x - shoulder.x);
    const span = clamp(Math.hypot(head.x - shoulder.x, head.y - shoulder.y) * .44, 16, 24);
    ctx.save();
    ctx.translate(mix(shoulder.x, neck.x, .69), mix(shoulder.y, neck.y, .69));
    ctx.rotate(tilt + .08);
    ctx.scale(span / 19, 1);
    oval(ctx, -3, 1, 15, 36, '#241d1547');
    ctx.beginPath();
    ctx.moveTo(-13, -32);
    ctx.bezierCurveTo(-8, -35, 7, -33, 12, -28);
    ctx.bezierCurveTo(16, -12, 15, 16, 10, 31);
    ctx.quadraticCurveTo(-1, 40, -12, 36);
    ctx.bezierCurveTo(-8, 22, -5, -13, -13, -32);
    ctx.fillStyle = ramp(ctx.createLinearGradient(0, -35, 0, 36),
      ['#394b39', '#63765a', '#a5ac89', '#7b8d6c', '#46563f']);
    ctx.fill();
    ctx.clip();
    ctx.lineCap = 'round';
    for (let i = -4; i <= 4; i++) {
      for (let j = -13; j <= 13; j++) {
        const y = j * 2.9;
        const x = i * 3.6 + 4 - .0057 * y * y;
        ctx.lineWidth = 1.32;
        ctx.strokeStyle = '#25301f67';
        ctx.beginPath();
        ctx.moveTo(x - 1.3, y);
        ctx.lineTo(x, y + 2.6);
        ctx.lineTo(x + 1.3, y);
        ctx.stroke();
        ctx.strokeStyle = '#ece7b668';
        ctx.lineWidth = .79;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function draw(ctx, rig, { d, n, equipped, reducedMotion, time }) {
    const { yaw, pitch, blink, yawn, curl } = rig.view;
    const head = rig.spine[5].position;
    // The neck can counter-rotate as the body goes under a branch. Project
    // the direction of travel into the horizontal and vertical gaze axes.
    const look = clamp(yaw, -.9, .95);
    const bearing = clamp(look * d.x + pitch * n.x, -.85, .85);
    const elevation = look * d.y + pitch * n.y;
    const roll = d.x * d.y * .6 + curl * .26 * d.x +
      (reducedMotion ? 0 : Math.sin(time * .44) * .036);
    const closed = Math.max(blink, curl, yawn * .95);
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.transform(d.x, n.x, d.y, n.y, 0, 0);
    ctx.rotate(roll);
    const shade = ramp(ctx.createRadialGradient(0, 0, 20, 0, 0, 39),
      ['#3024186f', '#30241845', '#30241800']);
    oval(ctx, -d.x * 7, 3 - d.y * 7, 38, 35, shade);
    drawCoat(ctx, bearing);
    ctx.save();
    ctx.translate(0, elevation * 3);
    eye(ctx, bearing, -1, closed);
    eye(ctx, bearing, 1, closed);
    ctx.translate(0, elevation * 4);
    muzzle(ctx, bearing, yawn);
    ctx.restore();
    if (equipped?.hat === 'felt-hat') hat(ctx, bearing);
    ctx.restore();
  }

  globalThis.SlothPortrait = { draw, scarf };
})();
