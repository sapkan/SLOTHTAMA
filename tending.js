// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  // One set of hand-painted tool icons for the kit, cursor and stroke.
  const icons = new Map();
  function icon(tool) {
    if (icons.has(tool)) return icons.get(tool);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 144;
    const c = canvas.getContext('2d');
    c.scale(3, 3);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const path = (d, ink, stroke = 0) => {
      const p = new Path2D(d);
      if (stroke) {
        c.strokeStyle = ink;
        c.lineWidth = stroke;
        c.stroke(p);
      } else {
        c.fillStyle = ink;
        c.fill(p);
      }
    };
    const grad = (a, b, ...colors) => {
      const g = c.createLinearGradient(a, 0, b, 0);
      colors.forEach((v, i) => {
        g.addColorStop(i / (colors.length - 1), v);
      });
      return g;
    };
    const oval = (x, y, w, h, color) => {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      c.fill();
    };
    oval(24, 42, 15, 2.5, '#29472f17');
    const wood = grad(12, 34, '#825431', '#e0a564', '#ffdc96', '#cd874a', '#88502d');
    if (tool === 'brush') {
      c.translate(24, 23);
      c.rotate(-0.84);
      c.translate(-24, -23);
      path('M21 23C23 34 16 43 23 46C31 47 25 35 27 23Z', wood);
      oval(23.5, 41.5, 1.4, 1.5, '#865431');
      oval(24, 15, 11, 14, wood);
      oval(22, 14, 9, 12, '#fddd9d');
      oval(22, 14, 8, 11, '#744934');
      for (let y = -2; y <= 2; y++)
        for (let x = -2; x <= 2; x++) {
          if (x * x + y * y > 6) continue;
          const u = 22 + x * 2.9,
            v = 15 + y * 3.9;
          path('M' + u + ' ' + v + 'l-2 -2', '#b48659', 1.9);
          oval(u - 2, v - 2, 1, 1, '#f8e5bd');
        }
    } else if (tool === 'cloth') {
      path(
        'M5 22L22 11L44 20V33Q45 36 40 38L25 43L6 36Q2 34 5 22',
        grad(5, 43, '#509796', '#98d5cd', '#488786')
      );
      path('M6 26L25 34L43 27M6 31L25 39L43 32', '#ceeee1', 1.4);
      path(
        'M4 22Q3 20 6 18L19 8Q20 7 24 8L42 15Q47 18 42 22L26 32Z',
        grad(4, 42, '#77b5ae', '#d9f3e5', '#81bcb5')
      );
      path('M12 14L34 25M15 12L37 23', '#f6fff4', 1.75);
      path('M23 29L39 19', '#4e9890', 1);
      for (const [x, y] of [
        [32, 9],
        [38, 5],
        [43, 10],
      ]) {
        oval(x, y, 3, 3, '#a1d5d9');
        oval(x - 0.6, y - 1, 1, 1, '#fff');
      }
    } else if (tool === 'water') {
      path('M33 24Q45 18 43 28Q42 34 32 35', '#468493', 4);
      path('M7 21H37L34 38Q21 46 10 38Z', grad(8, 36, '#487696', '#9cd0dc', '#d6ece4', '#80b6c7', '#457593'));
      oval(22, 21, 15.2, 5, '#eef7ed');
      oval(22, 21, 13, 3.4, '#457f9e');
      oval(22, 22, 12, 2.3, '#7bcad8');
      path(
        'M22 3C20 7 16 10 16 14A6 6 0 0 0 28 14C28 10 23 6 22 3',
        grad(16, 28, '#3e8ab7', '#92d5eb', '#3b94c6')
      );
      path('M20 10Q17 14 20 15', '#effdff', 1.7);
      path('M14 28L15 34', '#f5ffffa0', 2);
    } else {
      path(
        'M17 10H31V15Q38 16 38 22V38Q38 44 24 43Q10 43 10 38V22Q10 16 17 15Z',
        grad(10, 38, '#76432e', '#dd9052', '#fad096', '#c37545', '#713c2f')
      );
      path('M10 22Q22 25 38 22V35Q24 39 10 35Z', '#fff5d8');
      path('M24 26V34M20 30H28', '#48846e', 3);
      path('M15 5Q23 3 33 5V12H15Z', grad(15, 33, '#3f735d', '#9ec2a6', '#336953'));
      for (let x = 17; x < 33; x += 3) path('M' + x + ' 6v4', '#fff6d885', 0.9);
      path('M14 20L17 17', '#fff3be', 1.5);
    }
    icons.set(tool, canvas);
    return canvas;
  }

  function cursor(tool) {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    c.getContext('2d').drawImage(icon(tool), 0, 0, 32, 32);
    return 'url("' + c.toDataURL() + '") 12 13, pointer';
  }

  function speck(c, leaf, x, y, angle) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    if (leaf) {
      c.fillStyle = '#503c22a0';
      c.fill(new Path2D('M-11 2Q-2 -10 12 1Q4 12 -11 2'));
      c.fillStyle = '#839343';
      c.fill(new Path2D('M-11 0Q-3 -13 12 -1Q4 10 -11 0'));
      c.strokeStyle = '#eee8a3';
      c.lineWidth = 1.5;
      c.stroke(new Path2D('M-13 0Q-5 -2 9 -1M-4 -1l4 -4M1 -1l4 3'));
    } else {
      c.fillStyle = '#6e452dbe';
      c.fill(new Path2D('M-10 3Q-15 -6 -5 -6Q0 -14 7 -5Q16 -2 10 4Q8 10 3 7Q-7 12 -10 3'));
      c.fillRect(12, -9, 4, 4);
      c.fillRect(-9, 9, 3, 3);
      c.fillStyle = '#c29563ac';
      c.fillRect(-6, -5, 6, 2);
    }
    c.restore();
  }

  // Anchor dirt to the rib cage even while the animal turns, curls or
  // climbs. Keep the face clear and leave the underlying coat untouched.
  function paint(c, rig, { wellness: w, feedback, d, n, reducedMotion }) {
    if (!w) return;
    const [hips, , , chest, , head] = rig.spine.map(b => b.position);
    const x = (hips.x + chest.x) / 2,
      y = (hips.y + chest.y) / 2;
    const span = Math.max(0.6, (chest.x - hips.x) / 100);
    const leaf = [-23, 24, -0.48],
      spot = [-18, -9, 0.32];
    const mark = w.moment === 'brush' ? leaf : w.moment === 'cloth' ? spot : null;
    if (mark) speck(c, mark === leaf, x + mark[0] * span, y + mark[1], mark[2]);
    if (w.moment === 'medicine') {
      c.save();
      c.translate(head.x, head.y);
      c.transform(d.x, n.x, d.y, n.y, 0, 0);
      c.rotate(SlothPhysics.faceFrame(rig.view, d, n).angle);
      c.fillStyle = '#8bc2d4';
      c.fill(new Path2D('M29 -23Q17 -10 29 -9Q38 -10 29 -23'));
      c.restore();
    }
    if (!feedback) return;
    const t = (performance.now() - feedback.start) / 800;
    if (t < 0 || t >= 1) return;
    const cleaning = feedback.tool === 'brush' || feedback.tool === 'cloth';
    const pos = feedback.tool === 'brush' ? leaf : spot;
    c.save();
    c.translate(cleaning ? x + (pos?.[0] || 0) * span : head.x, cleaning ? y + (pos?.[1] || 0) : head.y);
    c.transform(d.x, n.x, d.y, n.y, 0, 0);
    if (!cleaning) c.rotate(SlothPhysics.faceFrame(rig.view, d, n).angle);
    const wave = reducedMotion ? 0 : Math.sin(Math.PI * t);
    c.globalAlpha *= Math.min(1, t * 10, (1 - t) * 4);
    c.translate(
      cleaning ? -wave * 30 : SlothPhysics.faceFrame(rig.view, d, n).bearing < 0 ? -38 : 38,
      cleaning ? -wave * 12 : 13
    );
    c.rotate((cleaning ? -0.22 : 0.24) * wave);
    c.drawImage(icon(feedback.tool), -27, -30, 54, 54);
    c.restore();
  }

  // Click or pass the tool across the animal. Capture belongs to the
  // tool for the entire stroke, even if the last speck is cleared mid-drag.
  function bind(element, selected, use, inside, capture) {
    let stroke;
    const hit = event => inside?.(event) ?? true;
    element.addEventListener(
      'pointerdown',
      event => {
        if (!selected() || !hit(event) || event.button !== 0 || stroke) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        stroke = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
        element.setPointerCapture(stroke.id);
        capture?.(true);
        use();
      },
      true
    );
    element.addEventListener(
      'pointermove',
      event => {
        if (stroke?.id !== event.pointerId || !selected() || !hit(event)) return;
        if (
          event.timeStamp - stroke.time < 260 ||
          Math.hypot(event.clientX - stroke.x, event.clientY - stroke.y) < 17
        )
          return;
        Object.assign(stroke, { x: event.clientX, y: event.clientY, time: event.timeStamp });
        use();
      },
      true
    );
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      element.addEventListener(
        name,
        event => {
          if (stroke?.id !== event.pointerId) return;
          stroke = null;
          if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
          capture?.(false);
        },
        true
      );
    }
  }
  globalThis.SlothTending = { icon, cursor, bind, paint };
})();
