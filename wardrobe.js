// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  // Garments are cut in torso space. The hem follows the hips, and
  // the collar sits behind the front arm and the existing neck layers.
  const fabric = {
    harbor: '#345877',
    'fern-shirt': '#f2dfb7',
    clover: '#699675',
    cloud: '#9882ba',
    alpine: '#b84d34',
    sunflower: '#41667f',
    koi: '#145456',
    'moss-knit': '#719077',
    raincoat: '#e7aa35',
    bee: '#f6bb43',
    trail: '#a97c4b',
    berry: '#c94f4c',
    'star-cloak': '#344677',
    royal: '#942842',
  };
  function fit(c, rig, render) {
    const hip = rig.spine[0].position,
      chest = rig.spine[3].position;
    const dx = chest.x - hip.x,
      dy = chest.y - hip.y;
    const span = Math.max(82, dx);
    c.save();
    c.translate((hip.x + chest.x) / 2, (hip.y + chest.y) / 2 + 7 * (1 - rig.view.profile));
    c.rotate(Math.atan2(dy, span));
    c.scale(Math.hypot(span, dy) / 100, -(1 + rig.view.curl * 0.08 + rig.view.breath * 0.018));
    render();
    c.restore();
  }

  // Each row is a cross section of a fabric panel in joint space.
  // The same outline clips the cloth, shading and seams.
  let textile;
  function fabricPattern(ctx) {
    if (!textile) {
      textile = SlothCoat.tile(36, 36);
      const threads = textile.getContext('2d');
      for (let y = 0; y < 36; y += 2) {
        for (let x = y % 3; x < 36; x += 3) {
          threads.fillStyle = (x + y) % 4 < 2 ? '#fff4da1d' : '#29221618';
          threads.fillRect(x, y, 1.6, 0.9);
        }
      }
    }
    return ctx.createPattern(textile, 'repeat');
  }

  function panel(ctx, outline, paint, fabric = true) {
    const path = new Path2D(outline);
    ctx.save();
    ctx.clip(path);
    paint();
    if (fabric) {
      ctx.fillStyle = fabricPattern(ctx);
      ctx.fill(path);
    }
    ctx.restore();
  }

  function shaded(ctx, x, y, dx, dy, colors) {
    const gradient = ctx.createLinearGradient(x - dx, y - dy, x + dx, y + dy);
    for (const [index, color] of colors.entries()) {
      gradient.addColorStop(index / (colors.length - 1), color);
    }
    return gradient;
  }

  const shell = ['#a17a4f', '#b89062', '#c19b6d', '#bc9567', '#b18b5f'];
  function coatColors(dye) {
    const swatch = SlothWellness.colors.find(color => color.name === dye && dye !== 'Original');
    return swatch ? [swatch.value, swatch.value, swatch.value] : shell;
  }

  const canvas = ['#666e53', '#777e61', '#83896e', '#7b8366', '#70775d'];

  function seam(ctx, path, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(new Path2D(path));
  }

  function fittedCoat(ctx, rig, dye) {
    fit(ctx, rig, () => {
      const outline =
        'M-51 -31Q-65 -20 -61 17Q-59 39 -36 43Q4 51 43 37Q61 29 63 11L60 -14Q53 -39 27 -41Q-15 -48 -51 -31Z';
      panel(ctx, outline, () => {
        ctx.fillStyle = shaded(ctx, 0, 0, 0, 43, coatColors(dye));
        ctx.fillRect(-70, -52, 140, 104);
        seam(ctx, 'M-54 25Q-20 37 27 28Q45 24 54 10', 6, '#fff2bb23');
        seam(ctx, 'M-53 25Q-20 37 27 28Q45 24 54 10', 1.1, '#794818a1');
        seam(ctx, 'M33 40Q51 12 48 -25M-52 27Q-60 0 -48 -32', 2, '#795c3f6b');
        seam(ctx, 'M35 40Q53 12 50 -25', 1, '#f4dec276');
        ctx.fillStyle = '#58391438';
        ctx.fill(new Path2D('M-33 5Q-23 2 -11 5L-13 -11Q-22 -16 -33 -11Z'));
        seam(ctx, 'M-34 5Q-23 2 -10 5', 2.2, '#fce3a4ad');
        seam(ctx, 'M5 -23q17 3 24 13m-54 -20q12 5 22 4', 3, '#77401640');
      });
    });
  }

  function fittedSeat(ctx, rig) {
    // Share the body transform so the waistband follows the torso through a turn.
    fit(ctx, rig, () => {
      const outline = 'M-25 -34Q-14 -8 -23 33Q-38 42 -52 32Q-67 20 -65 -2Q-66 -24 -52 -30Q-38 -36 -25 -34Z';
      panel(ctx, outline, () => {
        ctx.fillStyle = shaded(ctx, 0, 0, 0, 50, canvas);
        ctx.fillRect(-69, -44, 62, 88);
        seam(ctx, 'M-27 -35Q-15 -9 -25 34', 4, '#51594182');
        seam(ctx, 'M-27 -35Q-15 -9 -25 34', 0.9, '#c7c8a881');
        seam(ctx, 'M-51 7Q-45 10 -38 8L-38 -5Q-44 -9 -51 -5Z', 1.3, '#494e3b8a');
      });
    });
  }

  function normal(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    return length > 0.001 ? { x: -dy / length, y: dx / length } : { x: 0, y: 1 };
  }

  function harborSleeve(ctx, limb, dye) {
    const root = limb.shoulder.position;
    const elbow = limb.hinge.position;
    const length = Math.hypot(elbow.x - root.x, elbow.y - root.y);
    if (length < 4) return;
    const cuff = Math.min(29, length * 0.76);
    const cloth = SlothWellness.colors.find(color => color.name === dye && dye !== 'Original');
    ctx.save();
    ctx.translate(root.x, root.y);
    ctx.rotate(Math.atan2(elbow.y - root.y, elbow.x - root.x));
    const outline = `M-10 -15Q${cuff * 0.4} -18 ${cuff} -11Q${cuff + 4} 0 ${cuff} 12Q6 17 -10 14Z`;
    panel(ctx, outline, () => {
      ctx.fillStyle = cloth?.value ?? fabric.harbor;
      ctx.fillRect(-12, -20, cuff + 20, 40);
      for (let x = -6; x < cuff - 5; x += 14) seam(ctx, `M${x - 2} -18Q${x + 3} 0 ${x - 3} 18`, 5, '#e7d9b9');
      ctx.fillStyle = shaded(ctx, 0, 0, 0, 17, ['#442f2c77', '#362c252c', '#fff6d916', '#211c2a7a']);
      ctx.fillRect(-12, -20, cuff + 20, 40);
      seam(ctx, `M${cuff - 3} -12Q${cuff + 1} 0 ${cuff - 3} 13`, 3, '#263b4a');
      seam(ctx, `M${cuff - 5} -12Q${cuff - 1} 0 ${cuff - 5} 13`, 0.9, '#eadcc998');
    });
    ctx.restore();
  }

  function fittedLeg(ctx, limb, sleeve, dye) {
    const [root, bend, cuff] = [limb.shoulder.position, limb.hinge.position, limb.end.position];
    const upper = normal(root, bend);
    const lower = normal(bend, cuff);
    const widths = sleeve ? [18, 15, 9] : [17, 14, 10];
    const cap = { x: root.x + upper.y * 26, y: root.y - upper.x * 26 };
    function edge(point, axis, width) {
      return point.x + axis.x * width + ' ' + (point.y + axis.y * width);
    }
    const sides = [1, -1].map(sign => {
      const [a, b, c] = widths.map(width => width * sign);
      return {
        start: edge(root, upper, a),
        above: edge(bend, upper, b),
        joint: edge(bend, { x: (upper.x + lower.x) / 2, y: (upper.y + lower.y) / 2 }, b),
        below: edge(bend, lower, b),
        end: edge(cuff, lower, c),
      };
    });
    const [a, b] = sides;
    const outline =
      'M' +
      a.start +
      ' Q' +
      a.above +
      ' ' +
      a.joint +
      ' Q' +
      a.below +
      ' ' +
      a.end +
      ' L' +
      b.end +
      ' Q' +
      b.below +
      ' ' +
      b.joint +
      ' Q' +
      b.above +
      ' ' +
      b.start +
      ' Q' +
      cap.x +
      ' ' +
      cap.y +
      ' ' +
      a.start +
      'Z';
    panel(ctx, outline, () => {
      ctx.fillStyle = sleeve ? coatColors(dye)[1] : canvas[1];
      const left = Math.min(root.x, bend.x, cuff.x) - 32;
      const top = Math.min(root.y, bend.y, cuff.y) - 32;
      const width = Math.max(root.x, bend.x, cuff.x) - left + 32;
      const height = Math.max(root.y, bend.y, cuff.y) - top + 32;
      ctx.fillRect(left, top, width, height);
      // A small, diffuse shadow at the bend fades before the shoulder or hip.
      const crease = ctx.createRadialGradient(bend.x, bend.y, 0, bend.x, bend.y, 26);
      crease.addColorStop(0, '#3d302629');
      crease.addColorStop(1, '#3d302600');
      ctx.fillStyle = crease;
      ctx.fillRect(left, top, width, height);
      seam(ctx, 'M' + a.joint + ' Q' + a.below + ' ' + a.end, 1.15, '#33221450');
      seam(
        ctx,
        'M' + edge(bend, upper, 14) + ' Q' + bend.x + ' ' + bend.y + ' ' + edge(bend, lower, -12),
        1.5,
        '#32251432'
      );
      seam(ctx, 'M' + a.end + ' L' + b.end, 6, sleeve ? '#795d45' : '#545b45');
    });
  }

  function fittedBoot(ctx, limb) {
    const paw = limb.end.position;
    const axis = limb.contact?.normal ?? { x: -Math.cos(limb.handAngle), y: -Math.sin(limb.handAngle) };
    const sole = limb.contact?.point ?? { x: paw.x - axis.x * 12, y: paw.y - axis.y * 12 };
    ctx.save();
    ctx.translate(sole.x, sole.y);
    ctx.transform(axis.y, -axis.x, axis.x, axis.y, 0, 0);
    const outline = 'M-11 0Q-15 2 -14 8L-10 14L-10 23Q0 27 9 23L10 12Q19 10 15 5Q15 0 11 0Z';
    panel(
      ctx,
      outline,
      () => {
        ctx.fillStyle = shaded(ctx, 0, 11, 14, 0, ['#40645b', '#537b6e', '#698c7f', '#537b6e', '#41675d']);
        ctx.fillRect(-20, -2, 42, 31);
        seam(ctx, 'M-15 3Q1 2 19 3', 4, '#857350');
        seam(ctx, 'M-11 22Q0 19 10 22', 4, '#194d45');
        seam(ctx, 'M-8 9Q5 11 13 7', 1.5, '#a6dbbc69');
      },
      false
    );
    ctx.restore();
  }

  function styles({ shape, oval, ramp, sparkle, jewel, gold, glasses }) {
    const edge = 'M-57 -36Q-16 -62 47 -39C65 -33 68 -14 61 11Q58 28 46 34Q-7 50 -54 33Q-70 -4 -57 -36Z';
    const clip = new Path2D(edge);
    const hem = 'M-52 -36Q-64 1 -49 35';
    const neck = 'M42 -38Q27 -5 43 35';
    const brass = ['#8e5724', '#fed485', '#ffe9b8', '#ac682b'];
    function stud(c, x, y) {
      oval(c, x, y + 0.8, 3.6, 3.6, '#3223199c');
      oval(c, x, y, 3, 3, '#d3994a');
      oval(c, x - 1, y - 1, 1.5, 1.5, '#fff0ba');
    }
    function petal(c, x, y, angle) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      shape(c, 'M0 0Q-10 -13 0 -22Q11 -13 0 0', ramp(c, 8, ['#405f3d', '#91ad66', '#507046']));
      shape(c, 'M0 -2L0 -18', '#d4df9c', 1.1);
      c.restore();
    }
    // All threadwork is drawn inside the torso clipping path once per
    // color and lighting direction. Keep the motifs between the paws.
    function stitch(c, line, ink, width = 1.4) {
      c.save();
      c.setLineDash([2.1, 2.8]);
      shape(c, line, ink, width);
      c.restore();
    }
    function piping(c, ink, trim) {
      for (const line of [hem, neck]) {
        shape(c, line, '#39231950', 12);
        shape(c, line, ink, 9);
        shape(c, line, trim, 2.3);
      }
    }
    function harbor(c) {
      for (let x = -42; x < 65; x += 19) {
        c.save();
        c.translate(x, 0);
        shape(c, 'M3 -48Q-9 -2 4 49', '#fdf0d3', 9);
        c.restore();
      }
      piping(c, '#ad4835', '#ffe8b1');
      c.save();
      c.translate(-8, -5);
      c.rotate(-0.12);
      c.scale(0.64, 0.64);
      oval(c, 0, 0, 17, 17, '#294660');
      c.setLineDash([1.5, 2]);
      oval(c, 0, 0, 15, 15, '#e7d9b9', 1.6);
      c.setLineDash([]);
      oval(c, 0, -7, 3, 3, '#fff0c7', 2);
      shape(c, 'M0 -4V10M-5 -1H5M-10 3Q0 17 10 3M-10 7V3H-6M6 3H10V7', '#fff0c7', 2.1);
      c.restore();
    }
    function clover(c) {
      c.fillStyle = '#fff5db73';
      for (let i = -72; i < 65; i += 20) {
        c.fillRect(i, -53, 10, 110);
        c.fillRect(-70, i, 145, 10);
      }
      piping(c, '#fff1c8', '#618465');
      shape(c, 'M-4 5Q-3 -14 9 -25', '#395a37', 2.8);
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(2, -18);
        c.rotate(0.35 + (i * Math.PI) / 2);
        shape(c, 'M0 0C-17 -6 -8 -18 0 -11C8 -18 17 -6 0 0', '#275339');
        shape(c, 'M0 0C-13 -6 -7 -16 0 -10C7 -16 13 -6 0 0', '#57814c');
        shape(c, 'M0 -1L0 -8', '#adbe76', 1.6);
        c.restore();
      }
      shape(c, 'M-29 -4Q-8 -1 13 -5L12 20Q-7 33 -27 21Z', '#332e205c');
      shape(c, 'M-29 -7Q-8 -4 13 -8L11 17Q-7 30 -27 18Z', '#f2c1a0');
      shape(c, 'M-29 -7Q-7 -4 13 -8', '#fff3cf', 5);
      stitch(c, 'M-25 -2L-23 15Q-7 25 7 14L9 -2', '#9e593f');
      stud(c, -8, 3);
    }
    function clouds(c) {
      for (let row = -1; row <= 1; row++)
        for (let col = -2; col <= 2; col++) {
          c.save();
          c.translate(col * 41 - 8 + row * 18, row * 28);
          const puff = 'M-11 6C-19 6 -18 -6 -10 -5C-8 -15 6 -14 7 -5C19 -7 19 6 10 6Z';
          shape(c, puff, ramp(c, 11, ['#fffef7', '#fff5e3', '#d7c6d7'], true));
          shape(c, 'M-9 -1Q-7 3 -5 -1M2 -1Q4 3 6 -1', '#6d5569', 1.5);
          shape(c, 'M12 11L14 16L19 18L14 20L12 25L10 20L5 18L10 16Z', '#ffde8b');
          c.restore();
        }
      piping(c, '#fff0d3', '#af7a8f');
      for (const y of [-23, -4, 15]) {
        oval(c, 24, y + 1, 3.6, 3.6, '#744e6c');
        oval(c, 24, y, 3.3, 3.3, '#ffecd9');
        oval(c, 24, y, 1, 1, '#916982');
      }
    }
    function alpine(c) {
      shape(c, 'M-31 -55Q-45 1 -31 53M18 -52Q7 0 21 56', '#4e3839', 10);
      for (let i = -2; i <= 2; i++) {
        c.save();
        c.translate(-10 + i * i * 1.1, i * 34);
        shape(c, 'M-26 -8L-30 0L-26 8L-22 0ZM23 -8L19 0L23 8L27 0Z', '#efbf83');
        for (let j = 0; j < 8; j++) {
          c.rotate(Math.PI / 4);
          shape(c, 'M0 0V-14M-3 -10L0 -7L3 -10', '#ffedcd', 2.7);
          oval(c, 7, -15, 1.5, 1.5, '#ffedcd');
        }
        c.restore();
      }
      for (const line of [hem, neck]) {
        shape(c, line, '#f4ddad', 13);
        stitch(c, line, '#85472e', 8);
      }
    }
    function sunflower(c) {
      c.fillStyle = '#172a3c39';
      for (let x = -66; x < 66; x += 4) c.fillRect(x, -56, 1.5, 108);
      shape(c, 'M-28 -45Q-15 -3 -31 48M34 -46Q21 -1 34 40', '#22314e91', 3);
      shape(c, 'M-43 -48Q-31 -15 -35 39M19 -44Q8 -4 21 42', '#d9a76c', 9);
      for (const x of [-36, 15]) stud(c, x, -18);
      shape(c, 'M-33 6H13L10 23Q-10 33 -30 22Z', '#142e4b55');
      stitch(c, 'M-33 6H13L10 23Q-10 33 -30 22Z', '#e9c183');
      c.save();
      c.translate(-10, -4);
      shape(c, 'M0 20V2M-1 19Q-14 23 -17 11Q-6 10 -1 19M1 19Q3 10 16 10Q12 22 1 19', '#9fbc72', 2);
      for (let i = 0; i < 13; i++) {
        c.rotate((Math.PI * 2) / 13);
        oval(c, 0, -12, 4.1, 8, i % 2 ? '#f8ad27' : '#ffce43');
        shape(c, 'M0 -11L0 -17', '#ffe486', 1.2);
      }
      oval(c, 0, 0, 9, 9, '#714021');
      for (let i = 0; i < 11; i++)
        oval(c, Math.cos(i * 2.4) * i * 0.67, Math.sin(i * 2.4) * i * 0.67, 1.1, 1.1, '#d89137');
      c.restore();
      piping(c, '#2e3e51', '#f7d38e');
    }
    function koi(c) {
      for (let i = 0; i < 9; i++)
        for (let j = 0; j < 7; j++) {
          c.save();
          c.translate(-67 + j * 24 + (i % 2) * 12, i * 12 - 40);
          shape(c, 'M-12 0A12 12 0 0 1 12 0M-8 0A8 8 0 0 1 8 0M-4 0A4 4 0 0 1 4 0', '#ece2ac8a', 1.5);
          c.restore();
        }
      piping(c, '#7c4727', '#ffdf90');
      c.save();
      c.translate(-9, -1);
      c.rotate(-0.5);
      shape(
        c,
        'M-10 7Q-14 22 -29 23L-24 10Q-38 2 -31 -9Q-20 6 -10 7M3 -4Q0 -21 10 -21L17 -8',
        ramp(c, 26, gold)
      );
      const fish = 'M-20 8Q-3 -15 14 -14Q31 -13 28 -3Q23 12 -2 7Q-12 4 -20 8';
      shape(c, fish, '#ffdc90', 3.5);
      shape(c, fish, ramp(c, 16, ['#ffe2a6', '#d45e2c', '#a33522'], true));
      shape(c, 'M-8 -2Q-1 8 6 6L9 1Q1 -7 8 -13M15 -13Q8 -6 19 5Q20 -3 27 -4', '#fff0cb');
      shape(c, 'M11 0Q-3 0 0 16Q9 13 11 0', '#efa548');
      oval(c, 21, -6, 2.2, 2.2, '#472911');
      oval(c, 21.7, -7, 0.8, 0.8, '#fff0c7');
      c.restore();
      sparkle(c, -23, -23, 5);
      sparkle(c, 9, 24, 6);
    }
    function fern(c, ink) {
      shape(c, 'M0 15Q-3 -6 3 -17', ink, 1.9);
      for (let row = 0; row < 4; row++) {
        for (const side of [-1, 1]) {
          c.save();
          c.translate(-0.6 + row * 0.45, 11 - row * 6);
          c.scale(side * (1 - row * 0.12), 1);
          shape(c, 'M0 0Q2 -8 12 -8Q10 -1 0 0', ink);
          c.restore();
        }
      }
    }
    function fernShirt(c) {
      for (let col = -2; col <= 2; col++) {
        for (const y of [-40, 0, 40]) {
          c.save();
          c.translate(col * 28 - 5, y + (col % 2) * 11);
          c.rotate(0.45 * Math.cos(col * 3));
          fern(c, col % 2 ? '#355d4f' : '#64866b');
          c.restore();
        }
      }
      piping(c, '#244b3a', '#ffdfa1');
      shape(c, 'M20 -36Q16 -2 23 40', '#3d735b', 9);
      for (const y of [-22, -4, 14, 32]) stud(c, 19 + y * y * 0.003, y);
    }
    const textile = { harbor, clover, cloud: clouds, alpine, sunflower, koi, 'fern-shirt': fernShirt };
    function garment(c, id, color, reverse) {
      c.save();
      c.clip(clip);
      c.fillStyle = color;
      c.fillRect(-70, -53, 144, 102);
      if (textile[id]) {
        textile[id](c);
        // Fine cross-grain, fixed in fabric space so it never flickers.
        c.fillStyle = '#fff5d717';
        for (let y = -44; y < 46; y += 2.4) c.fillRect(-70, y, 144, 0.8);
      } else if (id === 'moss-knit') {
        for (let x = -51; x <= 54; x += 12) {
          for (let y = -48; y <= 39; y += 9) {
            c.save();
            c.translate(x, y);
            shape(c, 'M-4 -5Q-4 -2 0 1Q3 -1 4 -5', '#23302155', 3.2);
            shape(c, 'M-4 -6Q-4 -3 0 0Q3 -2 4 -6', '#fff9d385', 2.1);
            c.restore();
          }
        }
        shape(c, hem, '#f9ecc1', 8);
        shape(c, neck, '#f9ecc1', 12);
        shape(c, neck, '#8a765738', 7);
        c.setLineDash([1, 3]);
        shape(c, neck, '#614c2f99', 9);
        c.setLineDash([]);
      } else if (id === 'raincoat' || id === 'trail') {
        const rain = id === 'raincoat';
        shape(c, 'M-67 -27Q0 -16 67 -28L68 -60L-68 -60Z', '#fff3c135');
        shape(c, 'M-67 -27Q0 -16 67 -28', '#52371385', 2);
        shape(c, neck, '#45322594', 9);
        shape(c, neck, rain ? '#f3ecbd' : '#c1ad82', 4);
        shape(c, hem, '#3f371e65', 3);
        for (const x of rain ? [-37] : [-46, -6]) {
          c.save();
          c.translate(x, -9);
          shape(c, 'M0 0H31V27Q18 36 0 28Z', '#4e361d4f');
          shape(c, 'M0 0H31V7L16 13L0 7Z', rain ? '#ffe7a0' : '#d9b279');
          stud(c, 16, 7);
          c.setLineDash([2, 3]);
          shape(c, 'M3 10V26Q18 32 28 25V10', '#fff1c48f', 1.6);
          c.restore();
        }
        if (rain) {
          for (let y = -16; y <= 30; y += 16) stud(c, 26, y);
          shape(c, 'M24 -48Q32 -58 53 -47Q65 -41 54 -18Q48 -12 36 -22Z', color);
          shape(c, 'M28 -38L49 -23', '#fff4bc', 2.8);
        } else {
          oval(c, 11, -28, 11, 11, '#f6cf87');
          oval(c, 11, -28, 9, 9, '#386552');
          shape(c, 'M4 -24L10 -33L13 -29L15 -31L18 -24Z', '#fcf3c4');
        }
      } else if (id === 'bee') {
        for (const x of [-46, -8, 30]) {
          c.save();
          c.translate(x, 0);
          shape(c, 'M0 -51Q-15 -1 2 48', '#422f2a', 18);
          c.restore();
        }
        shape(c, neck, '#f7e5ae', 6);
      } else if (id === 'berry') {
        for (let i = 0; i < 5; i++)
          for (let j = 0; j < 6; j++) {
            const x = -51 + j * 19 + (i % 2) * 9,
              y = -31 + i * 15;
            oval(c, x, y + 1, 2.6, 4, '#77321e80');
            oval(c, x, y, 2, 3, '#ffe5a4');
          }
      } else if (id === 'star-cloak') {
        for (let i = 0; i < 36; i++) {
          const x = Math.sin(i * 98) * 56,
            y = Math.cos(i * 73) * 37;
          if (i % 6 === 0) sparkle(c, x, y, 5);
          else oval(c, x, y, 1.1, 1.1, '#fff4c5');
        }
        shape(c, 'M-47 12L-26 -13L0 0L19 -23L30 -7', '#f6dca6', 1.5);
        for (const [x, y] of [
          [-47, 12],
          [-26, -13],
          [0, 0],
          [19, -23],
          [30, -7],
        ])
          sparkle(c, x, y, 7);
        shape(c, hem, '#ffd486', 3);
        shape(c, neck, '#ffe0a2', 5);
        shape(c, 'M-19 -36A11 11 0 1 0 -8 -20Q-23 -20 -19 -36', '#fff6cb');
      } else {
        for (let i = 0; i < 4; i++) {
          c.save();
          c.translate(i * 21 - 42, 0);
          shape(c, 'M-8 -49Q-17 -5 -2 44Q-6 -5 3 -47', '#51203563');
          c.restore();
        }
        for (const line of [hem, neck]) {
          shape(c, line, '#f7dfa6', 20);
          shape(c, line, '#fff8ed', 15);
          c.setLineDash([2, 11]);
          shape(c, line, '#453c37', 3.2);
          c.setLineDash([]);
        }
        shape(c, 'M-38 -29Q-11 13 31 -28M-38 -29Q-20 27 31 -28', '#eac16c', 2);
        jewel(c, -8, -3, 7.5);
      }
      // Diffuse upper light, contact shade and a narrow fabric highlight.
      c.scale(1, reverse ? -1 : 1);
      shape(
        c,
        'M-77 -58H78V58H-77Z',
        ramp(c, 49, ['#3922105a', '#fffacc3a', '#ffffff09', '#38180e40', '#36190986'], true)
      );
      c.restore();
      shape(c, edge, '#674f332d', 1.9);
      if (id === 'bee') {
        for (const angle of [-0.75, 0.41]) {
          c.save();
          c.translate(-8, -33);
          c.rotate(angle);
          oval(c, 0, -16, 14, 21, '#e8f8f0da');
          oval(c, 0, -16, 14, 21, '#708c8d9c', 1.6);
          shape(c, 'M0 1Q-3 -15 2 -32M-1 -9L-10 -23M-1 -13L10 -22', '#65989e90', 1.6);
          c.restore();
        }
      }
      if (id === 'berry') for (let i = 0; i < 6; i++) petal(c, 49, 30 - i * 13, -1.36 - i * 0.1);
    }

    // Cache threadwork at double resolution. Only the carrier transform
    // changes from frame to frame, including while curled or inverted.
    const cloth = new Map();
    const pattern = {};
    for (const [id, color] of Object.entries(fabric)) {
      pattern[id] = [
        145,
        id === 'bee' ? 146 : 108,
        (c, options) => {
          const shade = SlothWellness.colors.find(v => v.name === options?.dye && v.unlock >= 0);
          const ink = shade && shade.name !== 'Original' ? shade.value : color;
          const reverse = options?.n?.y > 0;
          const key = id + ink + reverse;
          if (!cloth.has(key)) {
            const img = document.createElement('canvas');
            img.width = 304;
            img.height = 272;
            const ctx = img.getContext('2d');
            ctx.setTransform(2, 0, 0, 2, 152, 164);
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            garment(ctx, id, ink, reverse);
            cloth.set(key, img);
          }
          c.drawImage(cloth.get(key), -76, options || id !== 'bee' ? -82 : -69, 152, 136);
        },
      ];
    }
    return {
      ...pattern,
      'tide-cap': [
        88,
        50,
        c => {
          oval(c, 0, 12, 36, 7, '#633c2b6b');
          shape(
            c,
            'M-33 10C-31 -30 28 -30 32 10Q0 19 -33 10',
            ramp(c, 33, ['#782f2a', '#dd5840', '#ad3527', '#712827'])
          );
          shape(c, 'M-21 7Q-21 -14 -3 -19M18 7Q17 -14 1 -19', '#7d29266b', 1.8);
          oval(c, -1, -19, 4, 2.6, '#ad392f');
          shape(c, 'M-12 0Q-6 -8 0 -2T12 -3M-12 5Q-6 -3 0 3T12 2', '#fff2ce', 2.3);
          shape(
            c,
            'M-29 11Q-7 4 31 9Q56 17 26 20Q-4 14 -29 11',
            ramp(c, 37, ['#ad7347', '#f7e3bc', '#ffe9bc'])
          );
          stitch(c, 'M-20 11Q5 9 35 16', '#b76639');
        },
      ],
      'fern-wrap': [
        70,
        52,
        c => {
          shape(
            c,
            'M-29 -12Q3 -21 30 -11L4 24Q-18 10 -29 -12',
            ramp(c, 30, ['#153f35', '#4f9774', '#245345'])
          );
          stitch(c, 'M-25 -10L3 20L23 -9', '#eece89');
          c.save();
          c.scale(0.74, 0.74);
          c.translate(1, 3);
          c.rotate(0.25);
          fern(c, '#fff0c4');
          c.restore();
          shape(c, 'M-29 -14Q-4 -7 28 -14', '#206048', 9);
          shape(c, 'M-29 -17Q-4 -10 28 -17', '#91c38b', 2);
        },
      ],
      porthole: [
        70,
        50,
        c => {
          shape(c, 'M-28 -12Q-2 1 28 -12', ramp(c, 30, ['#101932', '#334477', '#1e2640']), 12);
          shape(c, 'M-28 -8Q-2 5 28 -8', ramp(c, 30, gold), 2);
          oval(c, 0, 0, 4, 5, '#deae56', 2);
          oval(c, 0, 11, 12, 12, ramp(c, 12, gold));
          jewel(c, 0, 11, 8.5);
          sparkle(c, -7, 4, 5);
        },
      ],
      'watch-cap': [
        82,
        54,
        c => {
          const knit = ['#844728', '#cd7d2c', '#efad48', '#b16728', '#773b21'];
          const dome = 'M-32 9Q-31 -23 -3 -23Q26 -24 32 9Z';
          shape(c, dome, ramp(c, 33, knit));
          c.save();
          c.clip(new Path2D(dome));
          for (let i = -5; i <= 5; i++) {
            c.save();
            c.translate(i * 5.5, 0);
            c.rotate(-i * 0.14);
            shape(c, 'M0 5Q-1 -6 0 -25', '#ffe8a246', 2.5);
            c.restore();
          }
          c.restore();
          const cuff = 'M-36 4Q-36 0 -32 0Q-2 -5 32 0Q37 1 36 4L35 16Q34 21 29 19Q-2 14 -32 19Q-37 18 -36 4';
          shape(c, cuff, ramp(c, 36, knit));
          c.save();
          c.clip(new Path2D(cuff));
          for (let x = -35; x < 36; x += 4) {
            c.fillStyle = '#682b1c5c';
            c.fillRect(x, -3, 1.6, 24);
            c.fillStyle = '#ffdc855b';
            c.fillRect(x + 2, -3, 1.2, 24);
          }
          c.restore();
          shape(c, 'M-20 1H-4V16H-20Z', '#fff0cd');
          shape(c, 'M-18 10H-6L-9 13H-15ZM-13 3V9H-18ZM-12 4L-7 9H-12Z', '#36576c');
        },
      ],
      boater: [
        102,
        50,
        c => {
          const straw = ['#a66a35', '#e9b773', '#ffe1a0', '#d9a05d', '#875029'];
          const crown = 'M-31 8L-28 -13Q-28 -19 0 -19Q28 -19 28 -13L31 8Z';
          shape(c, crown, ramp(c, 31, straw));
          oval(c, 0, -14, 27, 5, '#ba874c', 1.4);
          for (let y = -11; y <= -3; y += 3) {
            c.save();
            c.translate(0, y);
            stitch(c, 'M-27 0Q0 6 27 0', '#8b53176b');
            c.restore();
          }
          shape(c, 'M-30 -4Q0 3 30 -4L31 7Q0 14 -31 7Z', ramp(c, 31, ['#162a3f', '#44627c', '#142334']));
          oval(c, 0, 12, 47, 8, ramp(c, 48, straw));
          for (let y = 0; y < 3; y++) oval(c, 0, 12, 44 - y * 4, 6.5 - y * 1.7, '#8b531755', 0.9);
          shape(c, 'M-17 2L-30 -5Q-34 0 -30 7ZM-17 2L-6 -4Q-2 2 -5 8Z', '#263e59');
          stud(c, -17, 2);
        },
      ],
      acorn: [
        80,
        50,
        c => {
          oval(c, 0, 10, 35, 8, ramp(c, 34, ['#62432e', '#986336', '#694323']));
          shape(
            c,
            'M-33 10C-45 -9 8 -29 31 -5Q40 1 30 8Q-2 2 -33 10',
            ramp(c, 36, ['#79462e', '#de9251', '#9c5b32', '#673924'])
          );
          shape(c, 'M-27 5Q-13 -6 24 2', '#edbf8688', 1.8);
          shape(c, 'M-1 -11L-3 -20', '#754a2e', 5);
          petal(c, -3, -12, 1.34);
        },
      ],
      daisy: [
        92,
        49,
        c => {
          shape(c, 'M-36 14Q-8 -23 36 11', '#66804a', 6);
          for (let i = -2; i <= 2; i++) {
            const x = i * 15,
              y = i * i * 4 - 7;
            for (let j = 0; j < 7; j++)
              oval(c, x + 6 * Math.cos(j * 0.898), y + 6 * Math.sin(j * 0.898), 4.5, 4.5, '#fff6db');
            oval(c, x, y, 4.8, 4.8, '#c37d22');
            oval(c, x - 1, y - 1, 3, 3, '#f3bf52');
          }
        },
      ],
      witch: [
        94,
        82,
        c => {
          oval(c, 0, 21, 43, 11, ramp(c, 42, ['#634678', '#a987aa', '#372851']));
          shape(
            c,
            'M-30 20Q-22 -35 -2 -36Q17 -37 29 -21L9 -23Q22 -12 28 22Q3 30 -30 20',
            ramp(c, 30, ['#2f284a', '#705285', '#463366', '#332444'])
          );
          shape(c, 'M-25 9Q-4 14 24 9', ramp(c, 26, gold), 7);
          jewel(c, -2, 13, 6);
          sparkle(c, -7, -15, 6);
          sparkle(c, 8, -4, 4);
          stud(c, 29, -20);
        },
      ],
      tiara: [
        82,
        56,
        c => {
          shape(c, 'M-35 6Q-13 17 0 -7Q15 17 35 6M-33 8Q0 19 33 8', ramp(c, 36, gold), 3.6);
          for (let i = -4; i <= 4; i++) {
            const y = 6 - 18 * Math.exp(-i * i * 0.4) - i * i * 0.28;
            const r = 3.8 + 4 * Math.exp(-i * i);
            oval(c, 8 * i, y, r + 0.9, r + 0.9, '#be8b48');
            oval(c, 8 * i, y, r, r, i ? '#fff5de' : '#8edcdf');
            oval(c, 8 * i - 1.3, y - 1.3, r * 0.5, r * 0.45, '#fff');
          }
          sparkle(c, 0, -20, 6);
        },
      ],
      ribbon: [
        60,
        39,
        c => {
          for (const sign of [-1, 1]) {
            c.save();
            c.scale(sign, 1);
            shape(
              c,
              'M0 -1Q27 -28 26 -6Q32 22 17 13L0 3Z',
              ramp(c, 14, ['#982f3e', '#e48275', '#872339'], true)
            );
            shape(c, 'M4 0Q17 0 23 7', '#712839', 2);
            c.restore();
          }
          oval(c, 0, 0, 7, 9, ramp(c, 7, ['#953241', '#eda998', '#84273b']));
        },
      ],
      goggles: [62, 34, (c, yaw) => glasses(c, yaw, 'pilot')],
      lantern: [
        54,
        65,
        c => {
          oval(c, 0, -13, 11, 14, '#795539', 3);
          oval(c, 0, 4, 20, 23, '#f6d4753d');
          shape(c, 'M-12 -9L-10 17H10L12 -9Z', ramp(c, 12, ['#ed9735', '#ffffc7', '#efa335']));
          shape(c, 'M-12 -9L-10 17H10L12 -9Z', '#845735', 2.6);
          shape(c, 'M-17 -7L-7 -16H7L17 -7ZM-14 16H14L16 21H-16Z', ramp(c, 16, brass));
          sparkle(c, 0, 4, 8);
        },
      ],
      fireflies: [
        224,
        140,
        (c, time) => {
          for (let i = 0; i < 10; i++) {
            const a = i * 2.4 + time * 0.075;
            const x = Math.cos(a) * 95,
              y = Math.sin(a) * 53;
            const r = 11 + Math.sin(1.7 * time + 3 * i) * 3;
            const glow = c.createRadialGradient(x, y, 1, x, y, r);
            glow.addColorStop(0, '#ffffb1');
            glow.addColorStop(0.4, '#ffde5577');
            glow.addColorStop(1, '#ffda5400');
            oval(c, x, y, r, r, glow);
            oval(c, x, y, 2.3, 2.3, '#ffffcb');
          }
        },
      ],
    };
  }
  globalThis.SlothWardrobe = { fit, styles, fittedCoat, fittedSeat, fittedLeg, fittedBoot, harborSleeve };
})();
