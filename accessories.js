// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  const paths = new Map();
  const sprites = new Map();
  const gold = ['#8d5422', '#f5c75b', '#fff3ae', '#d29835', '#8a4f19'];
  const jade = ['#21453b', '#53987b', '#1b5948'];
  const tau = Math.PI * 2;

  // Optional transparent art overrides use the same registration as the
  // procedural originals. Only bundled files are allowed. A missing file
  // leaves the vector fallback available to both the shelf and the pet.
  function configure(items) {
    for (const { id, sprite } of items) {
      if (!/^assets\/accessories\/[a-z0-9_-]+\.(png|webp)$/i.test(sprite)) continue;
      if (sprites.has(id)) continue;
      const image = new Image();
      image.src = sprite;
      sprites.set(id, image);
    }
  }

  function ramp(c, width, colors, vertical = false) {
    const gradient = vertical
      ? c.createLinearGradient(0, -width, 0, width)
      : c.createLinearGradient(-width, 0, width, 0);
    colors.forEach((color, i) => {
      gradient.addColorStop(i / (colors.length - 1), color);
    });
    return gradient;
  }

  function paint(c, path, color, stroke = 0) {
    if (stroke) {
      c.strokeStyle = color;
      c.lineWidth = stroke;
      c.stroke(path);
    } else {
      c.fillStyle = color;
      c.fill(path);
    }
  }

  function shape(c, d, color, stroke) {
    if (!paths.has(d)) paths.set(d, new Path2D(d));
    paint(c, paths.get(d), color, stroke);
  }

  function oval(c, x, y, w, h, color, stroke = 0) {
    const path = new Path2D();
    path.ellipse(x, y, w, h, 0, 0, tau);
    paint(c, path, color, stroke);
  }

  function jewel(c, x, y, r) {
    oval(c, x, y, r + 1, r + 1, '#f9e1a0');
    oval(c, x, y, r, r, '#195140');
    oval(c, x - 0.25 * r, y - 0.27 * r, 0.61 * r, 0.58 * r, '#559b75');
    oval(c, x - 0.42 * r, y - 0.41 * r, 0.26 * r, 0.22 * r, '#e8ffe7');
  }

  function crown(c) {
    oval(c, 0, 9, 23, 6, '#41240e55');
    const body = 'M-22 -10 L-10 -2 L0 -16 L10 -2 L22 -10 L18 9 Q0 15 -18 9Z';
    shape(c, body, ramp(c, 23, gold));
    shape(c, body, '#875424', 1);
    shape(c, 'M-18 6 Q0 11 18 6', '#fff1af', 2);
    shape(c, 'M-17 9 Q0 14 17 9', '#865425', 1.5);
    jewel(c, 0, 0, 3.9);
    for (const x of [-22, 0, 22]) oval(c, x, x ? -10 : -16, 2.7, 2.7, '#efd081');
    for (const x of [-13, 13]) jewel(c, x, 1, 1.55);
  }

  function bow(c) {
    for (const sign of [-1, 1]) {
      c.save();
      c.scale(sign, 1);
      shape(
        c,
        'M1 2 Q12 -10 23 -10 Q29 0 23 11 Q15 12 1 3',
        ramp(c, 13, ['#cad69a', '#719854', '#305936'], true)
      );
      shape(c, 'M2 2 Q16 -3 23 -7', '#dbdda9', 1.4);
      shape(c, 'M1 3 Q11 0 21 6', '#315634', 1.6);
      shape(c, 'M4 3 L19 17 L11 15 L10 19 L1 3', '#60824e');
      c.restore();
    }
    jewel(c, 0, 2, 4.4);
  }

  function headphones(c) {
    const arch = 'M-35 13 C-40 -46 40 -46 35 13';
    shape(c, arch, '#473724', 7.4);
    shape(c, arch, ramp(c, 35, gold), 4.7);
    for (const x of [-35, 35]) {
      c.save();
      c.translate(x, 8);
      c.rotate(-Math.sign(x) * 0.21);
      oval(c, 0, 0, 9, 15, '#142f2b');
      oval(c, 0, -1, 7.5, 13, ramp(c, 8, jade));
      oval(c, 0, 0, 5, 10, ramp(c, 7, gold), 1.4);
      oval(c, 0, 0, 2.3, 4, '#ecdbad');
      c.restore();
    }
  }

  // Match the spherical projection used by the face's two eyes.
  function glasses(c, yaw, style = 'round') {
    const centers = [-1, 1].map(side => {
      const a = yaw + side * 0.375;
      return { x: Math.sin(a) * 35.72, rx: Math.sqrt(Math.max(0.08, Math.cos(a))), a };
    });
    c.globalAlpha *= Math.min(1, Math.max(0, (1.67 - Math.abs(yaw)) * 4));
    const bridge = centers[0].x + 10 * centers[0].rx;
    c.beginPath();
    c.moveTo(bridge, 0);
    c.quadraticCurveTo(Math.sin(yaw) * 35, -3, centers[1].x - 10 * centers[1].rx, 0);
    c.strokeStyle = '#7e5026';
    c.lineWidth = 2.25;
    c.stroke();
    for (const { x, rx, a } of centers) {
      c.save();
      c.globalAlpha *= Math.min(1, Math.max(0, (1.63 - Math.abs(a)) * 4));
      c.translate(x, 0);
      c.scale(rx, 1);
      if (style === 'kelp' || style === 'cranberry') {
        const kelp = style === 'kelp';
        c.scale(a > yaw ? 1 : -1, 1);
        const lens = kelp
          ? 'M-10 -4Q-10 -8 -5 -8H6Q11 -8 11 -4V4Q11 8 6 8H-5Q-10 8 -10 4Z'
          : 'M-10 -3Q-8 -8 1 -8L12 -11Q12 9 0 9Q-10 9 -10 -3Z';
        shape(c, lens, kelp ? '#a4f6e426' : '#c22f4c52');
        shape(c, lens, kelp ? '#123e36' : '#6f1b2f', 3.7);
        shape(c, lens, kelp ? '#418b76' : '#ce3e57', 1.9);
        shape(c, 'M-7 -4Q-4 -6 0 -6', '#ffffedb6', 1.5);
        oval(c, 10, -5, 1.3, 1.3, '#ffd88c');
      } else {
        if (style === 'pilot') {
          oval(c, 0, 0, 11, 10, ramp(c, 10, ['#39828c', '#1b363e', '#528e96'], true));
          shape(c, 'M-8 -2L-4 -6M-7 1L-1 -5', '#cee9d583', 2.5);
        } else oval(c, 0, 0, 10, 9, '#afded436');
        oval(c, 0, 0, 10, 9, '#482913', 3.35);
        oval(c, 0, -0.5, 10, 9, ramp(c, 12, gold), 1.45);
        shape(c, 'M-7 -3 Q-5 -7 -2 -7', '#fffdeaa6', 1.7);
      }
      c.restore();
    }
  }

  // Each palette runs across the thigh, from the shaded seam to the
  // fold catching the light. The waistband shares it with both legs.
  const trousers = {
    'dock-shorts': ['#193453', '#48729f', '#31567f', '#192f48'],
    'garden-cargos': ['#304028', '#879767', '#697447', '#38452b'],
    'plum-quilt': ['#512b48', '#b57796', '#985d84', '#552c4a'],
    'comet-silk': ['#172042', '#394e85', '#27345e', '#171b39'],
  };
  function trouserLeg(c, id) {
    const cut = 'M-22 39Q-27 27 -25 -2C-24 -31 25 -31 25 -1L21 39Q0 45 -22 39Z';
    shape(c, cut, ramp(c, 25, trousers[id]));
    const cuff = 'M-21 36Q0 42 20 36';
    if (id === 'garden-cargos') {
      shape(c, 'M-17 -3H15L14 21Q3 29 -15 22Z', '#3e5133');
      shape(c, 'M-15 2H14V19Q5 25 -14 20Z', '#899660');
      shape(c, 'M-17 -4H16V4L1 11L-17 5Z', '#afba78');
      oval(c, 1, 5, 3, 3, '#9a6c2e');
      oval(c, 0, 4, 1.8, 1.8, '#ffdf8f');
      shape(c, 'M-19 -9V1', '#d09c4a', 4);
      shape(c, cuff, '#445733', 7);
    } else if (id === 'plum-quilt') {
      c.save();
      c.clip(paths.get(cut));
      for (const sign of [-1, 1]) {
        c.save();
        c.scale(sign, 1);
        for (let y = -60; y < 56; y += 13) {
          c.save();
          c.translate(0, y);
          shape(c, 'M-28 -26L28 26', '#55314b8c', 3);
          shape(c, 'M-28 -25L28 27', '#ffdbd966', 1.4);
          c.restore();
        }
        c.restore();
      }
      c.restore();
      shape(c, cuff, '#ebacc1', 9);
      c.setLineDash([1, 3]);
      shape(c, cuff, '#934b72', 7);
      c.setLineDash([]);
    } else if (id === 'comet-silk') {
      shape(c, 'M-19 31Q-3 7 11 1M-13 33Q0 14 12 6', ramp(c, 23, gold), 2.3);
      sparkle(c, 11, 1, 11);
      sparkle(c, -9, -7, 5);
      sparkle(c, 12, 24, 4);
      shape(c, cuff, ramp(c, 23, gold), 6);
    } else {
      shape(c, 'M-12 -5H13L10 15L0 20L-12 14Z', '#305176');
      c.setLineDash([2, 2]);
      shape(c, 'M-12 -5H13L10 15L0 20L-12 14Z', '#ebc489', 1.4);
      c.setLineDash([]);
      shape(c, 'M-10 4L0 9L12 3', '#efbe75', 2);
      shape(c, cuff, '#8eaac4', 10);
      shape(c, cuff, '#dbdcce', 1.6);
    }
  }

  function pantsIcon(c, id) {
    c.save();
    c.beginPath();
    c.rect(-42, -20, 84, 55);
    c.clip();
    for (const sign of [-1, 1]) {
      c.save();
      c.translate(sign * 15, -9);
      c.rotate(-sign * 0.13);
      c.scale(0.74, 0.94);
      trouserLeg(c, id);
      c.restore();
    }
    c.restore();
    shape(c, 'M-31 -20Q0 -15 31 -20', ramp(c, 32, trousers[id]), 15);
    shape(c, 'M-31 -23Q0 -18 31 -23', '#ffffff46', 1.4);
    shape(c, 'M-20 -23L-20 -13M20 -23L20 -13', '#12101e55', 4.3);
    oval(c, 0, -17, 3, 3, '#ffd88c');
  }

  const footwear = {
    'deck-shoes': ['#923124', '#f07452', '#b53d2b'],
    'trail-boots': ['#784222', '#d49a50', '#864724'],
    'puddle-boots': ['#14605c', '#73d4b7', '#1d8877'],
    starlit: ['#1d1934', '#53598e', '#292345'],
  };
  function shoe(c, id) {
    const hiking = id === 'trail-boots';
    const rubber = id === 'puddle-boots';
    const silk = id === 'starlit';
    const leather = ramp(c, 14, footwear[id]);
    const collar = rubber ? -16 : hiking ? -12 : -8;
    c.fillStyle = leather;
    c.beginPath();
    c.roundRect(-12, collar, 21, -collar + 2, 3);
    c.fill();
    shape(c, 'M-12 -6Q-15 0 -11 7Q3 10 17 6Q20 -2 10 -4L8 -6Z', leather);
    c.fillStyle = silk ? '#ddbd70' : hiking ? '#3e3025' : '#fff0cf';
    c.beginPath();
    c.roundRect(-13, collar - 1, 23, 4, 2);
    c.fill();
    if (silk) {
      shape(c, 'M-5 -6L8 3', ramp(c, 10, gold), 5);
      jewel(c, 2, 0, 3.4);
    } else if (rubber) {
      shape(c, 'M-11 -9H8', '#f7c651', 3);
      shape(c, 'M9 -2Q15 -2 15 2', '#9feacc', 2.5);
    } else {
      shape(c, 'M-3 -4L9 2M-3 2L9 -4', hiking ? '#4b3129' : '#fff6df', 2.3);
      if (hiking) shape(c, 'M9 -3Q17 -3 17 5H10Z', '#5a3828');
    }
    const sole = 'M-11 6Q7 9 17 5';
    shape(c, sole, hiking ? '#352d26' : rubber ? '#ffca60' : silk ? '#dfb554' : '#fff0d2', 4);
    if (hiking) {
      c.setLineDash([3, 3]);
      shape(c, sole, '#876348', 2.5);
      c.setLineDash([]);
    }
  }

  function dressLimb(c, limb, { equipped = {}, dye }) {
    if (limb.fore && equipped.outfit !== 'raincoat' && equipped.outfit !== 'harbor') return;
    if (!limb.fore && !(equipped.pants || equipped.shoes)) return;
    c.save();
    c.lineCap = c.lineJoin = 'round';
    if (limb.far) c.globalAlpha *= 0.86;
    if (limb.fore) {
      if (equipped.outfit === 'harbor') SlothWardrobe.harborSleeve(c, limb, dye);
      else SlothWardrobe.fittedLeg(c, limb, true, dye);
      c.restore();
      return;
    }
    if (equipped.pants === 'garden-cargos') {
      SlothWardrobe.fittedLeg(c, limb, false);
    } else if (Object.hasOwn(trousers, equipped.pants)) {
      const hip = limb.shoulder.position;
      const knee = limb.hinge.position;
      const dx = knee.x - hip.x,
        dy = knee.y - hip.y;
      c.save();
      c.translate(hip.x, hip.y);
      c.rotate(Math.atan2(dy, dx) + Math.PI / 2);
      c.scale(1, -Math.min(1.18, Math.max(0.42, Math.hypot(dx, dy) / 54)));
      trouserLeg(c, equipped.pants);
      c.restore();
    }
    if (equipped.shoes === 'puddle-boots') {
      SlothWardrobe.fittedBoot(c, limb);
    } else if (Object.hasOwn(footwear, equipped.shoes)) {
      // The soles follow the planted paw normal. The claw tips keep a
      // clear gap beyond the sole, even on a rotated perch or at a corner.
      c.translate(limb.end.position.x, limb.end.position.y);
      c.rotate(limb.handAngle + Math.PI / 2);
      c.scale(1, -1);
      shoe(c, equipped.shoes);
    }
    c.restore();
  }

  function coffee(c) {
    shape(c, 'M3 -8 L8 -27', '#245948', 3.5);
    shape(
      c,
      'M-13 -12 L13 -12 L10 17 Q0 21 -10 17 Z',
      ramp(c, 13, ['#795032', '#f1ceb0', '#c38447', '#775031'])
    );
    shape(c, 'M-12 -4 Q0 0 12 -4 L11 10 Q0 14 -11 10Z', '#f4e8cc');
    oval(c, 0, 4, 5, 5, '#296246');
    shape(c, 'M-2 6 Q-3 2 3 1 Q3 6 -2 6', '#d4e3b9');
    for (const x of [-7, 0, 6]) {
      c.save();
      c.translate(x, -9);
      c.rotate(x * 0.1 + 0.3);
      c.fillStyle = '#f7eed79c';
      c.fillRect(-2.5, -2.5, 5, 5);
      c.restore();
    }
    shape(c, 'M-13 -12 Q-11 -21 12 -15 L13 -12Z', '#f9f2ded6');
    oval(c, 0, -12, 15, 3.2, '#f5edd9');
    shape(c, 'M-8 13 L-8 15', '#ffefcb', 1.4);
  }

  function hammock(c) {
    shape(
      c,
      'M-96 -33 Q0 31 96 -33 Q0 87 -96 -33',
      ramp(c, 90, ['#481b36', '#a64362', '#ce8296', '#912e57', '#4b1936'])
    );
    shape(c, 'M-95 -33 Q0 33 95 -33', ramp(c, 96, gold), 3);
    shape(c, 'M-73 -16 Q0 42 73 -16', '#f9b8bd90', 2);
    for (const x of [-95, 95]) oval(c, x, -33, 6, 6, '#ecc679', 3);
  }

  function sparkle(c, x, y, size) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    shape(c, 'M0 -1 Q.12 -.1 .78 0 Q.1 .13 0 1 Q-.1 .1 -.78 0 Q-.1 -.1 0 -1', '#fff5b6');
    c.restore();
  }

  function halo(c) {
    oval(c, 0, 0, 26, 6, '#ffd68166', 9);
    oval(c, 0, 0, 26, 6, ramp(c, 27, gold), 4.2);
    oval(c, 0, -0.45, 26, 6, '#fffac8', 1.5);
    sparkle(c, 19, -4, 6);
  }

  // Keep the veils behind the pet. Generate a small transparent
  // texture only while visible, shared by the desktop and both mirrors.
  const skies = new Map();
  const fieldWidth = 408,
    fieldHeight = 232;
  const falloff = Float32Array.from({ length: 512 }, (_, i) => Math.exp(-i / 56));
  function sky(time, compact = false) {
    // The default pet is under 200 display pixels wide. Sample every other
    // ray on that path, keeping a separate full-size cache for large previews.
    const step = compact ? 2 : 1;
    const tick = Math.floor(time * 20 + 0.00001);
    let layer = skies.get(step);
    if (!layer) {
      const lights = document.createElement('canvas');
      lights.width = fieldWidth / step;
      lights.height = fieldHeight / step;
      const ctx = lights.getContext('2d');
      layer = { lights, ctx, lightPixels: ctx.createImageData(lights.width, lights.height) };
      skies.set(step, layer);
    }
    const { lights, ctx, lightPixels } = layer;
    if (layer.tick === tick) return lights;
    layer.tick = tick;
    const t = tick / 20;
    const ink = lightPixels.data;
    const sin = Math.sin;
    for (let i = 0; i < fieldWidth; i += step) {
      const x = i / (fieldWidth / 2) - 1;
      const fade = Math.max(0, 1 - x * x);
      const ends = Math.min(1, fade * 3.5);
      const wave = sin(x * 6.6 - t * 0.31 + 0.4 * sin(2.7 * x + t * 0.24));
      const ripple = sin(x * 12 + t * 0.37 + wave);
      const top = 45 + 99 * x * x + 8 * wave + 3 * ripple;
      const far = 55 + 88 * x * x + 14 * sin(x * 7 + t * 0.29 - 1);
      const near = 187 + 9 * sin(x * 6 - t * 0.35) - 42 * x * x;
      const hue = 0.5 + 0.5 * sin(5 * x + t * 0.34 + wave * 0.45);
      const tint = 0.5 + 0.5 * sin(x * 6.3 - t * 0.26);
      const softness = 0.84 + 0.1 * sin(x * 18 + t * 0.42) + 0.06 * ripple;
      for (let j = 0, p = (i * 4) / step; j < fieldHeight; j += step, p += 4 * lights.width) {
        const dy = j - top;
        const primary = falloff[Math.min(511, (dy * dy * 0.095) | 0)] * softness;
        const violet = falloff[Math.min(511, ((j - far) ** 2 * 0.071) | 0)] * (0.5 + 0.37 * tint);
        const beam = falloff[Math.min(511, (dy * dy * 1.7) | 0)] * (0.34 + 0.15 * wave);
        const base = falloff[Math.min(511, ((j - near) ** 2 * 0.058) | 0)] * (0.33 + 0.48 * x * x);
        const haze = primary + violet + beam + base;
        const intensity = 1 / Math.max(0.01, haze);
        ink[p] = (primary * 56 + violet * 151 + beam * 226 + base * 71) * intensity;
        ink[p + 1] = (primary * (203 + 45 * hue) + violet * 116 + beam * 255 + base * 209) * intensity;
        ink[p + 2] = (primary * (248 - 87 * hue) + violet * 247 + beam * 211 + base * 196) * intensity;
        ink[p + 3] = Math.min(108, 59 * haze) * ends * ends * Math.min(1, j / 25, (fieldHeight - 1 - j) / 25);
      }
    }
    ctx.putImageData(lightPixels, 0, 0);
    ctx.save();
    ctx.scale(1 / step, 1 / step);
    for (let i = 0; i < 11; i++) {
      const x = 24 + i * 36 + 6 * sin(t * 0.19 + i * 7);
      const y = 31 + ((x - 204) / 184) ** 2 * 95 + sin(i * 33) * 11 + 5 * sin(t * 0.48 + i);
      const glow = 0.5 + 0.5 * sin(t * 0.81 + i * 3.8);
      ctx.globalAlpha = 0.23 + 0.7 * glow;
      sparkle(ctx, x, y, 1.4 + (i % 3 === 0 ? 3.5 : 1.25) * glow);
    }
    ctx.restore();
    return lights;
  }

  function aurora(c, time) {
    c.drawImage(sky(time), -105, -59, 210, 115);
  }

  const styles = {
    ...globalThis.SlothWardrobe?.styles({ shape, oval, ramp, sparkle, jewel, gold, glasses }),
    kelp: [58, 30, (c, yaw) => glasses(c, yaw, 'kelp')],
    cranberry: [58, 30, (c, yaw) => glasses(c, yaw, 'cranberry')],
    'felt-hat': [
      74,
      36,
      c => {
        oval(c, 0, 9, 34, 6, ramp(c, 35, ['#795136', '#bf976d', '#603e29']));
        shape(
          c,
          'M-25 8 Q-23 -16 -16 -13 Q0 -10 16 -13 Q23 -16 25 8 Q0 15 -25 8',
          ramp(c, 24, ['#91583b', '#bc8761', '#6e402a'])
        );
        shape(c, 'M-24 3 Q0 8 24 3', '#59321f', 6);
      },
    ],
    'knit-scarf': [
      64,
      52,
      c => {
        shape(c, 'M-7 0 L-24 16 L-14 24 L3 0 M0 2 L11 24 L26 19 L9 1', '#61765a');
        oval(c, 0, -5, 28, 13, ramp(c, 29, ['#40503b', '#a8b48b', '#4f614b']));
        for (let x = -22; x < 23; x += 4) shapeAt(c, x, -6);
      },
    ],
    crown: [52, 42, crown],
    'leaf-bow': [60, 44, bow],
    headphones: [96, 68, headphones],
    glasses: [56, 32, glasses],
    coffee: [35, 59, coffee],
    'velvet-hammock': [216, 95, hammock],
    halo: [67, 35, halo],
    aurora: [237, 145, aurora],
  };
  for (const id of Object.keys(trousers)) styles[id] = [84, 66, c => pantsIcon(c, id)];
  for (const id of Object.keys(footwear))
    styles[id] = [
      42,
      38,
      c => {
        c.translate(-2, 3);
        shoe(c, id);
      },
    ];

  function shapeAt(c, x, y) {
    c.save();
    c.translate(x, y);
    shape(c, 'M-1 -6 L0 -4 L2 -6 M-1 0 L0 2 L2 0 M-1 6 L0 8 L2 6', '#dae2b276', 1);
    c.restore();
  }

  function paintItem(c, id, parameter = 0) {
    const style = styles[id];
    if (!style) return;
    const [w, h, render] = style;
    const sprite = sprites.get(id);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (sprite?.naturalWidth) c.drawImage(sprite, -w / 2, -h / 2, w, h);
    else render(c, parameter);
  }

  function icon(item) {
    configure([item]);
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 80;
    const c = canvas.getContext('2d');
    const [w, h] = styles[item.id] || [100, 80];
    function repaint() {
      c.clearRect(0, 0, 100, 80);
      const size = Math.min(92 / w, 72 / h);
      c.save();
      c.translate(50, 40);
      c.scale(size, size);
      paintItem(c, item.id);
      c.restore();
    }
    repaint();
    const sprite = sprites.get(item.id);
    if (sprite && !sprite.complete) sprite.addEventListener('load', repaint, { once: true });
    return canvas;
  }

  function draw(c, rig, options, layer) {
    const { equipped = {}, d, n, time = 0, reducedMotion } = options;
    const { hatLag = 0, profile = 1 } = rig.view;
    const head = rig.spine[5].position;
    const shoulder = rig.spine[3].position;
    const hips = rig.spine[0].position;
    if (layer === 'coat') {
      if (equipped.outfit === 'raincoat') {
        SlothWardrobe.fittedCoat(c, rig, options.dye);
      } else if (equipped.outfit) {
        SlothWardrobe.fit(c, rig, () => paintItem(c, equipped.outfit, options));
      }
      if (equipped.pants === 'garden-cargos') {
        SlothWardrobe.fittedSeat(c, rig);
      } else if (Object.hasOwn(trousers, equipped.pants)) {
        c.save();
        c.translate(hips.x, hips.y);
        c.scale(0.65 + 0.35 * profile, 1 + (rig.view.breath || 0) * 0.018);
        const seat = 'M18 40C-44 39 -47 -30 16 -33Q30 -5 18 40Z';
        shape(c, seat, ramp(c, 40, trousers[equipped.pants], true));
        shape(c, 'M17 39Q28 0 15 -32', '#2616076b', 8);
        shape(c, 'M18 38Q28 0 16 -31', '#faf2c891', 2.1);
        c.restore();
      }
      return;
    }
    if (layer === 'collar') {
      if (['ribbon', 'fern-wrap', 'porthole'].includes(equipped.scarf)) {
        const neck = rig.spine[4].position;
        c.save();
        c.translate(shoulder.x * 0.8 + neck.x * 0.2, shoulder.y * 0.8 + neck.y * 0.2);
        const tilt = Math.atan2(neck.y - shoulder.y, Math.max(16, neck.x - shoulder.x));
        c.rotate(tilt * 0.68 + (rig.view.scarfLag || 0));
        c.scale(0.85, -0.89);
        paintItem(c, equipped.scarf);
        c.restore();
      }
      return;
    }
    if (layer === 'back') {
      if (equipped.aura === 'aurora' || equipped.aura === 'fireflies' || equipped.habitat) {
        c.save();
        c.translate((shoulder.x + hips.x) / 2, (shoulder.y + hips.y) / 2);
        c.transform(d.x, n.x, d.y, n.y, 0, 0);
        c.scale(0.49 + 0.51 * profile, 1);
        if (equipped.aura === 'aurora' || equipped.aura === 'fireflies')
          paintItem(c, equipped.aura, reducedMotion ? 0 : time);
        if (equipped.habitat) {
          c.translate(0, 32 + n.y * 9);
          paintItem(c, equipped.habitat);
        }
        c.restore();
      }
      return;
    }

    const { angle: roll, bearing, elevation } = SlothPhysics.faceFrame(rig.view, d, n);
    c.save();
    c.translate(head.x, head.y);
    c.transform(d.x, n.x, d.y, n.y, 0, 0);
    c.rotate(roll);
    if (equipped.eyes) {
      c.save();
      c.translate(0, Math.max(-1, Math.min(1, elevation)) * 3 - 4.4);
      paintItem(c, equipped.eyes, bearing);
      c.restore();
    }
    if (equipped.hat && equipped.hat !== 'felt-hat') {
      c.save();
      if (equipped.hat === 'leaf-bow') {
        c.translate(-18, -23);
        c.rotate(-0.43);
        c.scale(0.7, 0.7);
      } else {
        const offset = {
          crown: -33,
          acorn: -35,
          daisy: -27,
          witch: -47,
          tiara: -35,
          'watch-cap': -38,
          boater: -41,
          'tide-cap': -38,
        };
        c.translate(0, offset[equipped.hat] || 0);
      }
      c.rotate(hatLag);
      paintItem(c, equipped.hat);
      c.restore();
    }
    if (equipped.aura === 'halo') {
      c.translate(
        0,
        equipped.hat === 'witch'
          ? -88
          : ['tiara', 'crown', 'acorn', 'watch-cap', 'boater', 'tide-cap'].includes(equipped.hat)
            ? -62
            : -47
      );
      paintItem(c, 'halo');
    }
    c.restore();

    if (equipped.held) {
      const paw = rig.limbs.find(limb => limb.fore && !limb.far).end.position;
      c.save();
      c.translate(paw.x, paw.y);
      c.transform(d.x, n.x, d.y, n.y, 0, 0);
      c.translate(n.x * 13 + d.x * 9, n.y * 10);
      c.scale(0.8, 0.8);
      paintItem(c, equipped.held);
      c.restore();
    }
  }

  globalThis.SlothAccessories = { configure, icon, draw, dressLimb, sky };
})();
