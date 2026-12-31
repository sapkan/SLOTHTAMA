// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  const device = globalThis.navigator;
  const light = (device?.deviceMemory ?? 8) <= 2 || (device?.hardwareConcurrency ?? 8) <= 2;

  function tile(width, height) {
    if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(width, height);
    const surface = document.createElement('canvas');
    surface.width = width;
    surface.height = height;
    return surface;
  }

  // Local x runs along a bone. Each profile gives [x, centre, radius]
  // through its cross sections, including the rounded ends of the joint.
  const coats = {
    torso: {
      length: 100,
      radius: 43,
      seed: 43,
      locks: 1900,
      hair: 13,
      profile: [
        [-35, 0, 0],
        [-32, 0, 14],
        [-23, 1, 27],
        [-8, 3, 36],
        [18, 5, 42],
        [47, 5, 43],
        [71, 3, 41],
        [98, 2, 37],
        [116, 1, 30],
        [127, 0, 20],
        [133, 0, 10],
        [134, 0, 0],
      ],
    },
    nape: {
      length: 55,
      radius: 29,
      seed: 31,
      locks: 600,
      hair: 10,
      profile: [
        [-15, 1, 0],
        [-12, 1, 18],
        [2, 1, 30],
        [22, 3, 27],
        [47, 1, 23],
        [59, 0, 19],
        [66, 0, 0],
      ],
    },
    thigh: {
      length: 80,
      radius: 26,
      seed: 753,
      locks: 495,
      hair: 12,
      profile: [
        [-22, 0, 0],
        [-18, 0, 14],
        [-4, 1, 23],
        [14, 1, 26],
        [40, 2, 22],
        [67, 0, 15],
        [81, 0, 14],
        [91, 0, 9],
        [94, 0, 0],
      ],
    },
    upper: {
      length: 100,
      radius: 19,
      seed: 302,
      locks: 510,
      hair: 13,
      profile: [
        [-17, 0, 0],
        [-14, 0, 11],
        [-5, 0, 17],
        [14, 1, 21],
        [45, 2, 18],
        [74, 2, 15],
        [98, 0, 13],
        [108, 0, 10],
        [112, 0, 0],
      ],
    },
    lower: {
      length: 96,
      radius: 15,
      seed: 910,
      locks: 375,
      hair: 11,
      profile: [
        [-12, 0, 0],
        [-9, 0, 9],
        [2, 0, 13],
        [22, -1, 15],
        [55, -2, 13],
        [81, -1, 10],
        [95, 0, 9],
        [101, 0, 6],
        [103, 0, 0],
      ],
    },
  };

  function section(profile, x) {
    for (let i = 1; i < profile.length; i++) {
      const a = profile[i - 1],
        b = profile[i];
      if (x > b[0]) continue;
      const t = (x - a[0]) / (b[0] - a[0]);
      return { centre: a[1] + (b[1] - a[1]) * t, radius: a[2] + (b[2] - a[2]) * t };
    }
    return { centre: 0, radius: 0 };
  }

  function outline(ctx, profile) {
    ctx.beginPath();
    ctx.moveTo(profile[0][0], profile[0][1]);
    for (const side of [1, -1]) {
      for (let i = 1; i < profile.length; i++) {
        const from = profile[side > 0 ? i - 1 : profile.length - i];
        const to = profile[side > 0 ? i : profile.length - i - 1];
        const x = (from[0] + to[0]) * 0.5;
        const y = (from[1] + to[1] + (from[2] + to[2]) * side) * 0.5;
        ctx.quadraticCurveTo(from[0], from[1] + side * from[2], x, y);
      }
      const end = side > 0 ? profile.at(-1) : profile[0];
      ctx.lineTo(end[0], end[1]);
    }
    ctx.closePath();
  }

  function undercoat(ctx, coat) {
    const base = ctx.createLinearGradient(0, -coat.radius, 0, coat.radius);
    base.addColorStop(0, '#554538');
    base.addColorStop(0.25, '#806c55');
    base.addColorStop(0.55, '#99876d');
    base.addColorStop(0.83, '#796d5d');
    base.addColorStop(1, '#50493e');
    outline(ctx, coat.profile);
    ctx.fillStyle = base;
    ctx.fill();
  }

  function furColour(tone, warmth) {
    const r = Math.round(tone + 17 + warmth);
    const g = Math.round(tone + 2);
    const b = Math.round(tone - 17 - warmth * 0.65);
    return `rgb(${r},${g},${b})`;
  }

  function paintLocks(ctx, coat) {
    let seed = coat.seed;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const body = coat === coats.torso;
    const neck = coat === coats.nape;
    const start = coat.profile[0][0],
      span = coat.profile.at(-1)[0] - start;
    ctx.lineCap = 'round';

    // A lock has one direction and several differently coloured guard hairs.
    // Reverse growth on a sloth's abdomen carries rain toward its back.
    for (let i = 0; i < coat.locks * (light ? 0.56 : 1); i++) {
      const x = start + random() * span;
      const { centre, radius } = section(coat.profile, x);
      const v = random() * 2 - 1;
      const y = centre + radius * v;
      const u = x / coat.length;
      const depth = Math.sqrt(1 - v * v) * Math.min(1, radius / coat.radius);
      const ripple = Math.sin(u * 24 + v * 4) + Math.sin(u * 57 + v * 7);
      const warmth = (random() - 0.5) * 17 + (neck ? 9 : 2) + ripple * 3;
      let tone = 96 + 44 * depth + ripple * 5 + (random() - 0.5) * 34;
      let dx = 1,
        dy = 0.33 * v;
      if (body) {
        // An irregular dark saddle and paler upper shoulders.
        const saddleX = (u - 0.34) * 3.1;
        const saddleY = (v - 0.63 + 0.034 * ripple) * 3.8;
        tone -= 63 * Math.exp(-saddleX * saddleX - saddleY * saddleY);
        tone += 14 * Math.sin(2.3 * u) + 11 * v;
        dx = -0.68 + 0.32 * Math.cos(u * 5) + 0.13 * ripple;
        dy = 0.72 + 0.28 * v + 0.13 * ripple;
      } else if (neck) {
        dx = -0.96;
        dy = 0.49 * v;
        tone += 16 * v;
      } else {
        tone -= 13 * u;
      }
      const angle = Math.atan2(dy, dx) + (random() - 0.5) * 0.52;
      const flowX = Math.cos(angle),
        flowY = Math.sin(angle);
      const size = coat.hair * (0.61 + random() * 0.59) * (0.58 + 0.42 * depth);
      const bend = (random() - 0.5) * size * 0.47;
      for (let j = 0; j < 7; j++) {
        const cross = (random() - 0.5) * 5;
        const along = (random() - 0.5) * 4;
        const rootX = x - flowY * cross + flowX * along;
        const rootY = y + flowX * cross + flowY * along;
        const reach = size * (0.79 + random() * 0.48);
        const tipDrift = (random() - 0.5) * 3;
        ctx.beginPath();
        ctx.moveTo(rootX, rootY);
        ctx.quadraticCurveTo(
          rootX + flowX * reach * 0.46 - flowY * bend,
          rootY + flowY * reach * 0.46 + flowX * bend,
          rootX + flowX * reach - flowY * tipDrift,
          rootY + flowY * reach + flowX * tipDrift
        );
        // Clumped, uneven highlights follow the fibre direction. Keep the
        // random sequence fixed so the sheen never sparkles between frames.
        const glint = 22 * Math.max(0, Math.cos(angle * 2 + ripple * 0.4));
        const value = j === 0 ? -44 : j === 6 ? 34 + glint : (random() - 0.48) * 72;
        ctx.strokeStyle = furColour(tone + value, warmth);
        ctx.lineWidth = j === 0 ? 1.8 : 0.29 + random() * 0.55;
        ctx.globalAlpha = j === 0 ? 0.38 : 0.76;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  const pigments = new Map([
    ['Honey', '#ffbc4c61'],
    ['Ash', '#6176897d'],
    ['Cocoa', '#411f1286'],
    ['Cinnamon', '#ba4a1f73'],
  ]);

  // Reuse the same hairs for every shade. Keep only the last coloured
  // copy with each source, including the face's cached viewing angles.
  function tinted(source, fur, face = false) {
    const pigment = pigments.get(fur);
    if (!pigment) return source.canvas;
    if (source.fur !== fur) {
      const { width, height } = source.canvas;
      const canvas = tile(width, height);
      const g = canvas.getContext('2d');
      g.drawImage(source.canvas, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      if (face) {
        // Leave the cream muzzle and eye markings visible under any tint.
        g.translate(width / 2, height / 2);
        g.scale(width / 86, height / 86);
        const crown = g.createRadialGradient(0, 0, 10, 0, 0, 36);
        crown.addColorStop(0, 'transparent');
        crown.addColorStop(0.55, pigment.slice(0, 7) + '18');
        crown.addColorStop(1, pigment);
        g.fillStyle = crown;
        g.fillRect(-43, -43, 86, 86);
      } else {
        g.fillStyle = pigment;
        g.fillRect(0, 0, width, height);
      }
      source.fur = fur;
      source.tinted = canvas;
    }
    return source.tinted;
  }

  // Light maps include the soft hair tips. Painting a solid outline over
  // a moving bone leaves a cut line between the guard hairs and undercoat.
  function lightMap(texture, coat, end, side) {
    const { canvas, x, y, width, height, density } = texture;
    const layer = tile(canvas.width, canvas.height);
    const ctx = layer.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.scale(density, density);
    ctx.translate(-x, -y);
    const r = coat.radius;
    const mid = coat.length * 0.5;
    const reach = mid + r * 0.76;
    const shade = ctx.createLinearGradient(mid - reach * end, -r * side, mid + reach * end, r * side);
    if (side) {
      shade.addColorStop(0, '#301d18a1');
      shade.addColorStop(0.32, '#46291117');
      shade.addColorStop(0.5, '#ffecbe00');
      shade.addColorStop(0.77, '#ffe3ac31');
      shade.addColorStop(0.9, '#ffdf9f28');
      shade.addColorStop(1, '#ffebbb87');
    } else {
      shade.addColorStop(0, '#301d1870');
      shade.addColorStop(0.43, '#40291b00');
      shade.addColorStop(0.85, '#ffe5bc30');
      shade.addColorStop(1, '#ffedc97a');
    }
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, width, height);
    return layer;
  }

  function texture(coat) {
    if (coat.texture) return coat.texture;
    const x = coat.profile[0][0] - 25,
      y = -coat.radius - 28;
    const width = coat.profile.at(-1)[0] - x + 25,
      height = -2 * y;
    const density = light ? 1 : 2;
    const canvas = tile(width * density, height * density);
    const ctx = canvas.getContext('2d');
    ctx.scale(density, density);
    ctx.translate(-x, -y);
    undercoat(ctx, coat);
    paintLocks(ctx, coat);

    // Feather the overlapping end of each joint. Keep full coverage past
    // the attachment so even a short, foreshortened bone stays connected.
    if (coat !== coats.torso) {
      const feather = ctx.createLinearGradient(coat.profile[0][0] - 3, 0, coat.radius * 0.77, 0);
      feather.addColorStop(0, '#0000');
      feather.addColorStop(0.46, coat === coats.lower ? '#000b' : '#0006');
      feather.addColorStop(1, '#000');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = feather;
      ctx.fillRect(x, y, width, height);
    }
    const texture = { canvas, x, y, width, height, density };
    texture.top = lightMap(texture, coat, 0, 1);
    texture.bottom = lightMap(texture, coat, 0, -1);
    if (coat !== coats.torso && coat !== coats.nape) {
      texture.shade = tile(canvas.width, canvas.height);
      const shade = texture.shade.getContext('2d');
      shade.drawImage(canvas, 0, 0);
      shade.globalCompositeOperation = 'source-in';
      shade.fillStyle = '#2e1d16';
      shade.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (!light) {
      texture.tip = lightMap(texture, coat, 1, 0);
      texture.base = lightMap(texture, coat, -1, 0);
    }
    coat.texture = texture;
    return texture;
  }

  function segment(ctx, coat, a, b, options, far, thickness = 1) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.01) return;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.scale(length / coat.length, thickness);
    const map = texture(coat);
    const { x, y, width, height } = map;
    const fibres = tinted(map, options.fur);
    // Densify the shoulder over a sleeve so its pattern doesn't show
    // through the soft transition between the arm and chest.
    if (!far && options.equipped?.outfit && (coat === coats.upper || coat === coats.thigh)) {
      ctx.drawImage(fibres, x, y, width, height);
    }
    ctx.drawImage(fibres, x, y, width, height);

    // Project the same upper-left light onto each bone's local axes.
    const { d, n } = options;
    const lx = -0.55 * d.x - 0.835 * d.y,
      ly = -0.55 * n.x - 0.835 * n.y;
    const cross = (ly * dx - lx * dy) / length;
    const along = (lx * dx + ly * dy) / length;
    const opacity = ctx.globalAlpha;
    ctx.globalAlpha = opacity * Math.abs(cross);
    ctx.drawImage(cross > 0 ? map.top : map.bottom, x, y, width, height);
    if (!light) {
      ctx.globalAlpha = opacity * Math.abs(along);
      ctx.drawImage(along > 0 ? map.tip : map.base, x, y, width, height);
    }
    if (far) {
      ctx.globalAlpha = opacity * 0.29;
      ctx.drawImage(map.shade, x, y, width, height);
    }
    ctx.restore();
  }

  // These locks share the texture's dorsal contour. Only their ends
  // bend, so there is no shearing or sliding at the roots.
  function guardHairs(ctx, rear, front, thickness, lag, time, motion, options) {
    const dx = front.x - rear.x,
      dy = front.y - rear.y;
    ctx.save();
    ctx.translate(rear.x, rear.y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.scale(Math.hypot(dx, dy) / coats.torso.length, thickness);
    ctx.lineCap = 'round';
    const drift = Math.sin(lag) * 21;
    const backlit = Math.max(0, -0.55 * options.n.x - 0.835 * options.n.y);
    const colors = [
      '#44382d70',
      pigments.get(options.fur) || '#bea98c78',
      '#8a775d7f',
      `rgba(255,230,185,${0.19 + 0.37 * backlit})`,
    ];
    for (let i = 0; i < 18; i++) {
      const x = i * 7 - 9;
      const { centre, radius } = section(coats.torso.profile, x);
      const y = centre + radius - 6;
      const length = 9 + 3 * Math.sin(i * 4.2);
      const breeze = motion ? Math.sin(time * 0.87 - i * 0.31) + 0.5 * Math.sin(time * 1.21 + i * 0.4) : 0;
      const sweep = -length * 0.54 + drift + 2.4 * Math.cos(i * 0.89) + breeze;
      for (let j = 0; j < 6; j++) {
        ctx.strokeStyle = colors[(i + j) % 4];
        ctx.lineWidth = j === 0 ? 1.38 : 0.63;
        ctx.beginPath();
        ctx.moveTo(x + j * 0.8, y);
        ctx.quadraticCurveTo(
          x + j * 0.64 + sweep * 0.28,
          y + length * 0.68,
          x + j * 0.48 + sweep,
          y + length + Math.sin(i + j) * 1.9
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawBody(ctx, rig, options) {
    const [pelvis, , , chest, , head] = rig.spine;
    const { breath, curl } = rig.view;
    const expansion = options.reducedMotion ? 0 : breath * 0.018;
    // As the sloth turns toward the viewer, its projected hips and shoulders
    // coincide, but the transverse width of its rib cage is still visible.
    const dx = chest.position.x - pelvis.position.x;
    const frontal = 1 - rig.view.profile;
    const padding = Math.max(0, 82 - dx) * 0.5;
    const rear = { x: pelvis.position.x - padding, y: pelvis.position.y + frontal * 7 };
    const front = { x: chest.position.x + padding, y: chest.position.y + frontal * 7 };
    const thickness = 1 + expansion + (curl || 0) * 0.08;
    const covered = options.equipped?.outfit === 'raincoat';
    if (!covered) segment(ctx, coats.torso, rear, front, options, false, thickness);
    if (!light && !covered)
      guardHairs(
        ctx,
        rear,
        front,
        thickness,
        options.reducedMotion ? 0 : (rig.view.furLag ?? 0),
        options.time ?? 0,
        !options.reducedMotion && curl < 0.9,
        options
      );
    segment(ctx, coats.nape, chest.position, head.position, options, false);
  }

  function drawClaws(ctx, limb, flex) {
    const wrist = limb.end.position;
    const normal = limb.contact?.normal ?? { x: -Math.cos(limb.handAngle), y: -Math.sin(limb.handAngle) };
    const contact = limb.contact?.point ?? { x: wrist.x - normal.x * 12, y: wrist.y - normal.y * 12 };
    ctx.save();
    ctx.translate(contact.x, contact.y);
    ctx.transform(normal.y, -normal.x, normal.x, normal.y, 0, 0);
    if (limb.planted && limb.contact) {
      ctx.save();
      ctx.scale(1, 0.33);
      const occlusion = ctx.createRadialGradient(0, -2, 1, 0, -2, 17);
      occlusion.addColorStop(0, '#29190eb3');
      occlusion.addColorStop(1, '#3c240e00');
      ctx.fillStyle = occlusion;
      ctx.fillRect(-17, -19, 34, 34);
      ctx.restore();
    }
    ctx.lineCap = 'round';
    // The middle hook passes through the exact IK contact. The turned-in
    // tips and rounded ends leave the claws wrapped around the support.
    for (const index of [-1, 0, 1]) {
      // The digits wrap in succession. The last digit to close is the
      // first to lift. Keep the middle shaft pinned while it bears weight.
      const hook = limb.hook ?? 1;
      const phase = Math.max(0, Math.min(1, (hook - (index + 1) * 0.27) / 0.46));
      const closed = phase * phase * (3 - 2 * phase);
      const free = 1 - closed;
      const x = index * 6;
      const tip = x + index * flex * 1.9 + free * (index * 1.8 + 2.4);
      const end = index === 0 ? 0 : 0.9 + free * 2.7;
      const keratin = ctx.createLinearGradient(x - 2, 13, x + 2, -4);
      keratin.addColorStop(0, limb.far ? '#44382f' : '#57483b');
      keratin.addColorStop(0.66, limb.far ? '#65594d' : '#847566');
      keratin.addColorStop(1, '#493d33');
      ctx.strokeStyle = keratin;
      ctx.lineWidth = 4.25;
      ctx.beginPath();
      ctx.moveTo(x + 1, 14);
      ctx.bezierCurveTo(x - 1, 10, tip - 2, 3, tip, end);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tip, end);
      ctx.quadraticCurveTo(tip + 3, end - 5.7 + free * 3.1, tip + 7.4 + free * 1.3, end - 1.4 + free * 4.2);
      ctx.lineWidth = 2.55;
      ctx.stroke();
      ctx.strokeStyle = '#cbb89461';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(x - 0.6, 12);
      ctx.bezierCurveTo(x - 1.5, 9, tip - 2.4, 3, tip - 0.9, end + 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLimb(ctx, limb, options) {
    const root = limb.shoulder.position,
      elbow = limb.hinge.position,
      wrist = limb.end.position;
    if (!limb.far) {
      const { d, n } = options;
      const x = root.x + 6 * (0.55 * d.x + 0.835 * d.y);
      const y = root.y + 6 * (0.55 * n.x + 0.835 * n.y);
      const shade = ctx.createRadialGradient(x, y, 3, x, y, 32);
      shade.addColorStop(0, '#2918075c');
      shade.addColorStop(1, '#321f0d00');
      ctx.fillStyle = shade;
      ctx.fillRect(x - 32, y - 32, 64, 64);
    }
    const tension = (limb.load ?? 0.5) - 0.5;
    const flex = 1 + tension * (limb.fore ? 0.11 : 0.05);
    const covered = limb.fore
      ? options.equipped?.outfit === 'raincoat'
      : options.equipped?.pants === 'garden-cargos';
    if (!covered) {
      segment(ctx, limb.fore ? coats.upper : coats.thigh, root, elbow, options, limb.far, flex);
      segment(ctx, coats.lower, elbow, wrist, options, limb.far, limb.fore ? 1 + tension * 0.045 : 1.05);
    }
    if (!limb.fore && options.equipped?.shoes === 'puddle-boots') return;
    // A short projected forearm still has a rounded palm at the claw roots.
    const angle = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x);
    const palm = ctx.createLinearGradient(wrist.x, wrist.y - 9, wrist.x, wrist.y + 9);
    palm.addColorStop(0, limb.far ? '#564737' : '#766250');
    palm.addColorStop(0.6, limb.far ? '#786451' : '#998471');
    palm.addColorStop(1, '#675744');
    ctx.fillStyle = palm;
    ctx.beginPath();
    ctx.ellipse(wrist.x, wrist.y, 7.5, 9, angle, 0, Math.PI * 2);
    ctx.fill();
    if (pigments.has(options.fur)) {
      ctx.fillStyle = pigments.get(options.fur);
      ctx.fill();
    }
    drawClaws(ctx, limb, limb.fore && !limb.far ? options.flex || 0 : 0);
    // Fine hairs cover the roots of the hooks, blending into the paw.
    ctx.save();
    ctx.translate(wrist.x, wrist.y);
    ctx.rotate(limb.handAngle);
    for (let i = 0; i < (light ? 16 : 53); i++) {
      const y = ((i * 7.29) % 15) - 7.5;
      const x = 3.7 * Math.cos(y * 0.19) + 1.25 * Math.sin(i * 8);
      ctx.strokeStyle = [pigments.get(options.fur) || '#977c64a1', '#594534ad', '#c8ae8d85'][i % 3];
      ctx.lineWidth = 0.65 + (i % 5) * 0.1;
      ctx.beginPath();
      ctx.moveTo(-6, y);
      ctx.quadraticCurveTo(-2, y + 0.7, x, y + Math.sin(i * 3));
      ctx.stroke();
    }
    ctx.restore();
  }

  globalThis.SlothCoat = { drawLimb, drawBody, tile, light, tinted };
})();
