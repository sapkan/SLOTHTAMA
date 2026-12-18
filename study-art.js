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
      for (const [a, b] of [[limb.root.position, root], [root, joint], [joint, end]]) {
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

  function draw(ctx, rig, options) {
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    if (['floor', 'window-top'].includes(options.kind) && !['turn', 'held', 'fall'].includes(options.state)) {
      const shadow = ctx.createRadialGradient(0, 0, 10, 0, 0, 100);
      shadow.addColorStop(0, '#34251c66');
      shadow.addColorStop(1, '#34251c00');
      ctx.save();
      ctx.scale(1, .11);
      ctx.fillStyle = shadow;
      ctx.fillRect(-100, 0, 200, 100);
      ctx.restore();
    }
    for (const limb of rig.limbs) if (limb.far) SlothCoat.drawLimb(ctx, limb, options);
    SlothCoat.drawBody(ctx, rig, options);
    SlothPortrait.scarf(ctx, rig, options);
    for (const limb of rig.limbs) if (!limb.far) SlothCoat.drawLimb(ctx, limb, options);
    SlothPortrait.draw(ctx, rig, options);
    if (options.debug) skeleton(ctx, rig);
    ctx.restore();
  }

  globalThis.SlothArt = { draw };
})();
