// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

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

  const softToys = new Map();

  function snuggle(ctx, rig, { intent, d, n }) {
    if (rig.view.activity !== 'cling' || !globalThis.SlothShop?.paintItem) return;
    const progress = rig.view.progress ?? 0;
    const held = Math.max(0, Math.min(1, (progress - 0.05) / 0.24, (0.97 - progress) / 0.19));
    if (held <= 0) return;
    // The same fleece pattern and stitching are used in the shop and in
    // the arms. Keep the little bear tucked between the chest and forearm.
    const choice = intent?.target?.itemId ?? intent?.quirks?.plush;
    const appearance = choice === 'honey-plush' ? 'honey-plush' : 'moss-plush';
    if (!softToys.has(appearance)) {
      const toy = SlothShop.paintItem(document, { appearance, width: 49, height: 54 });
      softToys.set(appearance, toy);
    }
    const chest = rig.spine[3].position;
    ctx.save();
    ctx.translate(chest.x + 6, Math.max(26, chest.y - 25));
    ctx.transform(d.x, n.x, d.y, n.y, 0, 0);
    ctx.rotate(-d.x * 0.23);
    ctx.globalAlpha *= held * held * (3 - 2 * held);
    const shade = ctx.createRadialGradient(0, 4, 5, 0, 4, 28);
    shade.addColorStop(0, '#281c16a3');
    shade.addColorStop(1, '#281c1600');
    ctx.fillStyle = shade;
    ctx.fillRect(-29, -25, 58, 58);
    ctx.drawImage(softToys.get(appearance), -22, -24, 44, 48);
    ctx.restore();
  }

  function drawLimbs(ctx, rig, options, far) {
    for (const limb of rig.limbs) {
      if (limb.far !== far) continue;
      SlothCoat.drawLimb(ctx, limb, options);
      globalThis.SlothAccessories?.dressLimb?.(ctx, limb, options);
    }
  }

  function draw(ctx, rig, options) {
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    if (['floor', 'window-top'].includes(options.kind) && !['turn', 'held', 'fall'].includes(options.state)) {
      const hip = rig.spine[0].position;
      const chest = rig.spine[3].position;
      const span = Math.max(74, chest.x - hip.x);
      const height = Math.max(0, (hip.y + chest.y) / 2 - 44);
      ctx.save();
      ctx.translate((hip.x + chest.x) / 2 + 3, 0);
      ctx.scale((span + 100) / 200, 0.1 + height * 0.001);
      ctx.globalAlpha *= 1 / (1 + height * 0.035);
      const shadow = ctx.createRadialGradient(0, 0, 8, 0, 0, 100);
      shadow.addColorStop(0, '#35241a9c');
      shadow.addColorStop(0.5, '#38281d60');
      shadow.addColorStop(1, '#34251c00');
      ctx.fillStyle = shadow;
      ctx.fillRect(-100, -26, 200, 126);
      ctx.restore();
    }
    globalThis.SlothAccessories?.draw(ctx, rig, options, 'back');
    options = { ...options, flex: rig.view.accent?.flex };
    drawLimbs(ctx, rig, options, true);
    SlothCoat.drawBody(ctx, rig, options);
    globalThis.SlothAccessories?.draw(ctx, rig, options, 'coat');
    snuggle(ctx, rig, options);
    drawLimbs(ctx, rig, options, false);
    SlothPortrait.scarf(ctx, rig, options);
    globalThis.SlothAccessories?.draw(ctx, rig, options, 'collar');
    SlothPortrait.draw(ctx, rig, options);
    globalThis.SlothAccessories?.draw(ctx, rig, options, 'front');
    globalThis.SlothTending?.paint(ctx, rig, options);
    if (options.debug) skeleton(ctx, rig);
    ctx.restore();
  }

  globalThis.SlothArt = { draw };
})();
