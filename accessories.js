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
  function glasses(c, yaw, pilot = false) {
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
      if (pilot) {
        oval(c, 0, 0, 11, 10, ramp(c, 10, ['#39828c', '#1b363e', '#528e96'], true));
        shape(c, 'M-8 -2L-4 -6M-7 1L-1 -5', '#cee9d583', 2.5);
      } else oval(c, 0, 0, 10, 9, '#afded436');
      oval(c, 0, 0, 10, 9, '#482913', 3.35);
      oval(c, 0, -0.5, 10, 9, ramp(c, 12, gold), 1.45);
      shape(c, 'M-7 -3 Q-5 -7 -2 -7', '#fffdeaa6', 1.7);
      c.restore();
    }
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

  function aurora(c, time) {
    const light = ramp(c, 108, ['#ebbbef', '#90c7ff', '#97ffcf', '#ffeea6', '#eda7e6']);
    const wash = c.createRadialGradient(0, 0, 26, 0, 0, 69);
    wash.addColorStop(0, '#95ccec8a');
    wash.addColorStop(0.72, '#80ffdd77');
    wash.addColorStop(1, '#b7cdf800');
    c.save();
    c.scale(1.52, 1);
    oval(c, 0, 0, 69, 69, wash);
    c.restore();
    for (const angle of [-0.23, 0.18]) {
      c.save();
      c.rotate(angle);
      c.globalAlpha *= 0.75;
      oval(c, 0, 0, 105, 45, light, 3.8);
      c.restore();
    }
    for (let i = 0; i < 11; i++) {
      const a = (tau * i) / 11 + time * 0.09;
      sparkle(c, Math.cos(a) * 107, Math.sin(a) * 58, 4.5 + 2 * Math.sin(time + i));
    }
  }

  const styles = {
    ...globalThis.SlothWardrobe?.styles({ shape, oval, ramp, sparkle, jewel, gold, glasses }),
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
      if (equipped.outfit) {
        SlothWardrobe.fit(c, rig, () => paintItem(c, equipped.outfit, options));
      }
      if (equipped.scarf === 'ribbon') {
        c.save();
        c.translate(shoulder.x - 5, shoulder.y + 1);
        c.scale(1, -1);
        c.rotate(-0.15);
        paintItem(c, 'ribbon');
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
          : ['tiara', 'crown', 'acorn', 'watch-cap', 'boater'].includes(equipped.hat)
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

  globalThis.SlothAccessories = { configure, icon, draw };
})();
