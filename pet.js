// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  const { FRAME_MS } = SlothConfig;
  const { SCALE } = SlothDesktopRig;
  const TAU = Math.PI * 2;

  const activityLabels = {
    crawl: 'Crawling',
    climb: 'Climbing',
    hang: 'Hanging',
    sleep: 'Sleeping',
    look: 'Looking around',
    stretch: 'Reaching',
    scratch: 'Scratching',
    yawn: 'Yawning',
    held: 'Being held',
    turn: 'Turning',
    blink: 'Blinking',
    nod: 'Nodding off',
    curl: 'Curling up',
    wake: 'Waking up',
    reach: 'Reaching out',
    idleReach: 'Stretching',
    happy: 'Content',
    shy: 'Feeling shy',
    sniff: 'Sniffing',
    rake: 'Grooming',
    lick: 'Grooming',
    feed: 'Eating leaves',
    bask: 'Basking',
    cling: 'Cuddling',
    dig: 'Digging',
    land: 'Settling',
    fall: 'Dropping',
    alert: 'Alert',
    pause: 'Resting',
  };

  function sleepLetters(ctx, head, scale, view, options, area) {
    if (!view.sleepBlend || options.reducedMotion) return null;
    const side = head.x + 98 * scale < area.x + area.width ? 1 : -1;
    // In a short preview let the letters drift across the sky, clear of the lower edge.
    const above = head.y - area.y;
    const below = area.height - above;
    const up = above >= Math.min(94 * scale, below) ? -1 : 1;
    const travel = Math.min(54, Math.max(0, (up < 0 ? above : below) / scale - 43));
    const x = head.x + 60 * scale * side;
    const y = head.y + 25 * scale * up;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4 * scale;
    ctx.strokeStyle = '#fff9e8';
    ctx.fillStyle = '#385358';
    for (let i = 0; i < 2; i++) {
      const phase = (options.time / 6.8 + i / 2) % 1;
      const px = x + (20 * phase + 5 * Math.sin(TAU * phase)) * side * scale;
      const py = y + travel * phase * scale * up;
      ctx.globalAlpha = view.sleepBlend * 0.78 * Math.sin(Math.PI * phase) ** 2;
      ctx.font = '600 ' + (19 + 13 * phase) * scale + 'px system-ui';
      ctx.strokeText('z', px, py);
      ctx.fillText('z', px, py);
    }
    ctx.restore();
    return { x: x - 42 * scale, y: y - 76 * scale, width: 84 * scale, height: 152 * scale };
  }

  function createBrain({
    canvas,
    setRect,
    setCapture,
    onPet,
    getPlacedSurfaces,
    getSave = () => ({}),
    getSize = () => 1,
    onActivity,
    onIntent,
    onRender,
    getFeedback,
    stepItems,
    getItems,
    onWhistle,
    reduceMotion,
    restoreCheckpoint,
  }) {
    const ctx = canvas.getContext('2d');
    const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let nextHud = 0;
    let animation, spriteRect, cursor;
    let releasedOffset;
    let layout, world, frameTimer, displayFrame, previous, held;
    let obstacles = [];
    let debug = false;
    let dirtyKey = '';
    let exposed;
    let previousMask;
    let dirty = [];
    let elapsed = 0;
    let lastActivity;
    let renderCost = 0;

    function resizeCanvas() {
      if (!layout?.active) return;
      const ratio = Math.max(window.devicePixelRatio || 1, layout.scaleFactor || 1);
      canvas.width = Math.round(innerWidth * ratio);
      canvas.height = Math.round(innerHeight * ratio);
      ctx.setTransform(canvas.width / innerWidth, 0, 0, canvas.height / innerHeight, 0, 0);
      dirty = [];
      dirtyKey = '';
    }

    function cancelFrame() {
      clearTimeout(frameTimer);
      if (displayFrame != null) window.cancelAnimationFrame(displayFrame);
      displayFrame = frameTimer = undefined;
    }

    function scheduleFrame(delay) {
      if (delay != null || !window.requestAnimationFrame) {
        frameTimer = setTimeout(frame, delay ?? FRAME_MS);
        return;
      }
      displayFrame = window.requestAnimationFrame(frame);
      // A completely shaped-away desktop overlay can miss compositor frames.
      frameTimer = setTimeout(frame, 100);
    }

    function setLayout(next) {
      cancelFrame();
      layout = next;
      const use3D = !!(next.active && next.desktop3D);
      if (globalThis.SlothyPlayable) globalThis.SlothyPlayable.configure(use3D);
      else if (use3D)
        void import('./slothy-playable.js')
          .then(() => globalThis.SlothyPlayable.configure(!!(layout?.active && layout.desktop3D)))
          .catch(error => window.petHost?.rendererError('3D renderer: ' + error.message));
      cancelHold();
      releasedOffset = undefined;
      animation = undefined;
      spriteRect = undefined;
      dirty = [];
      dirtyKey = '';
      exposed = undefined;
      if (!layout.active) {
        // Release the desktop-sized backing store while only the portrait is shown.
        canvas.width = canvas.height = 1;
        setRect(null, []);
        return;
      }
      const area = next.patrol || next.area;
      const display = next.display || area;
      const first = !world;
      if (first)
        world = SlothPhysics.createWorld({
          area,
          display,
          save: getSave(),
          stepItems,
          onWhistle,
        });
      else world.setArea(area, display);
      refreshSurfaces();
      if (first) {
        world.restore(restoreCheckpoint, obstacles);
        SlothBehavior.greet(world, 'slothy-greeted');
      }
      resizeCanvas();
      previous = performance.now();
      scheduleFrame(0);
    }

    function refreshSurfaces() {
      if (layout?.active && world) world.setBranches(getPlacedSurfaces());
    }

    function ellipse(x, y, rx, ry, fill, stroke) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
    }

    function boundsFor(animation, area, visible) {
      const { rig, toWorld, scale } = animation;
      const bones = rig.spine.concat(rig.limbs.flatMap(limb => [limb.shoulder, limb.hinge, limb.end]));
      const points = Array.isArray(visible)
        ? visible.map(toWorld)
        : bones.map(bone => toWorld(bone.position));
      // The halo and tall hats can extend past the padded skeleton.
      // Include their tips for both X11 clipping and dirty-rect clearing.
      const gear = getSave().equipped || {};
      if (!Array.isArray(visible) && (gear.hat === 'witch' || gear.aura === 'halo')) {
        const p = toWorld(rig.spine[5].position);
        const { angle } = SlothPhysics.faceFrame(rig.view, animation.d, animation.n);
        const reach = (gear.hat === 'witch' ? 53 : 24) * scale;
        points.push({ x: p.x + Math.sin(angle) * reach, y: p.y - Math.cos(angle) * reach });
      }
      const pad = Array.isArray(visible) && !debug ? 6 : Math.ceil((debug ? 80 : 67) * scale);
      const left = Math.max(area.x, Math.floor(Math.min(...points.map(p => p.x)) - pad));
      const top = Math.max(area.y, Math.floor(Math.min(...points.map(p => p.y)) - pad));
      const right = Math.min(area.x + area.width, Math.ceil(Math.max(...points.map(p => p.x)) + pad));
      const bottom = Math.min(area.y + area.height, Math.ceil(Math.max(...points.map(p => p.y)) + pad));
      return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
    }

    function drawDebug(view, area) {
      ctx.font = '13px system-ui';
      const grips = animation.rig.limbs.filter(limb => limb.planted).length;
      const { rig } = animation;
      const degrees = angle => Math.round(angle / SlothRig.RAD) + '°';
      const { drives, reason } = animation.intent;
      const percent = key => Math.round(drives[key] * 100);
      const lines = [
        animation.support + '   ·   ' + animation.speed.toFixed(2) + ' px/s',
        'Head ' +
          degrees(SlothPhysics.faceFrame(rig.view, animation.d, animation.n).angle) +
          '   Neck tilt ' +
          degrees(rig.view.roll),
        reason,
        `Energy ${percent('energy')}   Hunger ${percent('hunger')}   Warmth ${percent('warmth')}`,
        `Affection ${percent('affection')}   Curiosity ${percent('curiosity')}   Comfort ${percent('comfort')}`,

        `${view.mode} / ${rig.view.activity} / ${grips} grips`,
        `Neck yaw ${degrees(rig.view.yaw)}    Pitch ${degrees(rig.view.pitch)}`,
        ...rig.limbs.map(limb => {
          const side = limb.far ? 'Far' : 'Near';
          const joint = limb.fore ? 'elbow' : 'knee';
          const end = limb.fore ? 'wrist' : 'ankle';
          return `${side} ${joint} ${degrees(limb.hinge.rotation)}    ${end} ${degrees(limb.wrist)}`;
        }),
      ];
      const label = {
        x: area.x + 12,
        y: area.y + 68,
        width: Math.max(...lines.map(text => ctx.measureText(text).width)) + 44,
        height: 18 * lines.length + 14,
      };
      ctx.fillStyle = '#182623ed';
      ctx.fillRect(label.x, label.y, label.width, label.height);
      ctx.fillStyle = '#d8fff0';
      lines.forEach((text, i) => {
        ctx.fillText(text, label.x + 10, label.y + 20 + 18 * i);
      });
      const regions = [label];
      ctx.strokeStyle = '#8de8c3';
      ctx.lineWidth = 2;
      const line = (a, b) => {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        const x = Math.floor(Math.min(a.x, b.x) - 3);
        const y = Math.floor(Math.min(a.y, b.y) - 3);
        regions.push({
          x,
          y,
          width: Math.ceil(Math.max(a.x, b.x) - x + 3),
          height: Math.ceil(Math.max(a.y, b.y) - y + 3),
        });
      };
      for (const edge of view.mode === 'WINDOW' ? view.gripSurfaces : view.surfaces) {
        // Half of a boundary stroke would otherwise fall outside the overlay.
        line(
          { x: edge.start.x + edge.n.x, y: edge.start.y + edge.n.y },
          { x: edge.end.x + edge.n.x, y: edge.end.y + edge.n.y }
        );
        const mid = edge.point(edge.length / 2);
        const tip = { x: mid.x + edge.n.x * 26, y: mid.y + edge.n.y * 26 };
        line(mid, tip);
        for (const sign of [-1, 1])
          line(tip, {
            x: tip.x - edge.n.x * 7 + edge.d.x * sign * 5,
            y: tip.y - edge.n.y * 7 + edge.d.y * sign * 5,
          });
      }
      ctx.strokeStyle = '#ffc77e';
      const origin = { x: label.x + label.width - 20, y: label.y + 8 };
      const tip = { x: origin.x, y: origin.y + 27 };
      line(origin, tip);
      for (const dx of [-5, 5]) line(tip, { x: tip.x + dx, y: tip.y - 7 });
      for (const limb of rig.limbs)
        if (limb.contact) {
          const grip = animation.toWorld(limb.contact.point);
          ellipse(grip.x, grip.y, 3, 3, '#93ffe1', '#165649');
        }
      ellipse(animation.point.x, animation.point.y, 4, 4, '#ffcb81');
      return regions;
    }

    function draw(view) {
      if (!animation) return;
      if (dirty.length) {
        const rx = canvas.width / innerWidth;
        const ry = canvas.height / innerHeight;
        ctx.save();
        ctx.resetTransform();
        // Clear whole device pixels. A fractional clear can leave translucent edges.
        for (const rect of dirty) {
          const x = Math.floor(rect.x * rx);
          const y = Math.floor(rect.y * ry);
          ctx.clearRect(
            x,
            y,
            Math.ceil((rect.x + rect.width) * rx) - x,
            Math.ceil((rect.y + rect.height) * ry) - y
          );
        }
        ctx.restore();
      }
      const area = layout.patrol || layout.area;
      ctx.save();
      ctx.beginPath();
      ctx.rect(area.x, area.y, area.width, area.height);
      const obstacle = view.mode === 'WINDOW' && !held?.dragging && view.obstacle;
      ctx.clip();
      if (obstacle) {
        ctx.beginPath();
        ctx.rect(area.x, area.y, area.width, area.height);
        ctx.rect(obstacle.x, obstacle.y, obstacle.width, obstacle.height);
        ctx.clip('evenodd');
      }

      let vine;
      if (view.trip) {
        const { start, end } = view.trip[1];
        const bark = ctx.createLinearGradient(start.x - 4, 0, start.x + 4, 0);
        bark.addColorStop(0, '#483924');
        bark.addColorStop(0.37, '#9b8455');
        bark.addColorStop(1, '#4a472c');
        vine = {
          x: Math.floor(start.x) - 1,
          y: Math.floor(start.y),
          width: 9,
          height: Math.ceil(end.y - start.y) + 2,
        };
        ctx.fillStyle = bark;
        ctx.fillRect(start.x, start.y, 6, end.y - start.y);
      }
      const { point, d, n, rig, scale } = animation;
      // The carrier retains its physical anchor and grip rules. During a 2D
      // pickup, keep the torso at the same offset the user actually grabbed.
      const now = performance.now();
      let offset;
      if (held?.dragging && held.offset) {
        const torso = animation.toWorld(rig.spine[2].position);
        offset = {
          x: held.pointer.x + held.offset.x - torso.x,
          y: held.pointer.y + held.offset.y - torso.y,
        };
        releasedOffset = { ...offset, at: now };
      } else if (releasedOffset) {
        const fade = Math.max(0, 1 - (now - releasedOffset.at) / 180);
        offset = { x: releasedOffset.x * fade, y: releasedOffset.y * fade };
        if (!fade) releasedOffset = undefined;
      }
      ctx.translate(point.x + (offset?.x ?? 0), point.y + (offset?.y ?? 0));
      ctx.transform(d.x * scale, d.y * scale, n.x * scale, n.y * scale, 0, 0);
      const save = getSave();
      const options = {
        clipArea: {
          ...area,
          rx: canvas.width / innerWidth,
          ry: canvas.height / innerHeight,
          height: obstacle ? Math.min(area.height, obstacle.y - area.y) : area.height,
        },
        debug,
        d,
        n,
        intent: animation.intent,
        time: elapsed,
        state: view.state,
        kind: view.edge?.kind,
        surface: view.edge?.id,
        reducedMotion: reduceMotion?.() || motionPreference?.matches,
        equipped: save.equipped,
        fur: save.fur,
        wellness: save.wellness,
        dye: save.dye,
        feedback: getFeedback?.(),
      };
      const cursorOffset = cursor
        ? Math.max(-1, Math.min(1, ((cursor.x - point.x) * d.x + (cursor.y - point.y) * d.y) / 180))
        : 0;
      const visible = globalThis.SlothyPlayable?.paint(ctx, rig, options, cursorOffset, animation, held);
      if (!visible) SlothArt.draw(ctx, rig, options);
      ctx.restore();
      const picture = offset
        ? {
            ...animation,
            toWorld(p) {
              const point = animation.toWorld(p);
              return { x: point.x + offset.x, y: point.y + offset.y };
            },
          }
        : animation;
      const head = picture.toWorld(rig.spine[5].position);
      const letters = sleepLetters(ctx, head, scale, rig.view, options, area);
      onRender?.(rig, options);

      const sprite = boundsFor(picture, area, visible);
      spriteRect = sprite;
      const debugRegions = debug ? drawDebug(view, area) : [];
      if (vine) debugRegions.push(vine);
      if (letters) debugRegions.push(letters);
      // Linux setShape clips paint. A held sloth follows the pointer and
      // rolls with the drag, so the exposed rect has to cover that swing.
      let shape = sprite;
      if (held?.dragging || view.state === 'held' || view.state === 'fall') {
        const paint = options.paintRegion;
        const swingX = held?.pointer?.x;
        const swingY = held?.pointer?.y;
        const left = Math.min(sprite.x, paint?.x ?? sprite.x, swingX == null ? sprite.x : swingX - 96);
        const top = Math.min(sprite.y, paint?.y ?? sprite.y, swingY == null ? sprite.y : swingY - 84);
        const right = Math.max(
          sprite.x + sprite.width,
          paint ? paint.x + paint.width : sprite.x + sprite.width,
          swingX == null ? sprite.x + sprite.width : swingX + 96
        );
        const bottom = Math.max(
          sprite.y + sprite.height,
          paint ? paint.y + paint.height : sprite.y + sprite.height,
          swingY == null ? sprite.y + sprite.height : swingY + 96
        );
        const x = Math.max(area.x, Math.floor(left));
        const y = Math.max(area.y, Math.floor(top));
        shape = {
          x,
          y,
          width: Math.max(0, Math.min(area.x + area.width, Math.ceil(right)) - x),
          height: Math.max(0, Math.min(area.y + area.height, Math.ceil(bottom)) - y),
        };
      }
      dirty = [options.paintRegion ?? shape, ...debugRegions];
      if (options.lightRegion) dirty.push(options.lightRegion);
      const key = JSON.stringify([shape, debugRegions, options.lightRegion]);
      if (key !== dirtyKey || previousMask !== options.inputMask) {
        previousMask = options.inputMask;
        dirtyKey = key;
        setRect(shape, debugRegions, options.lightRegion);
      }
      exposed = { shape, marks: debugRegions, light: options.lightRegion };
    }

    function exposeDrag() {
      if (!held?.dragging || !layout?.active) return;
      const area = layout.patrol || layout.area;
      const base = exposed?.shape ?? spriteRect;
      if (!base || !area) return;
      const left = Math.min(base.x, held.pointer.x - 120);
      const top = Math.min(base.y, held.pointer.y - 110);
      const right = Math.max(base.x + base.width, held.pointer.x + 120);
      const bottom = Math.max(base.y + base.height, held.pointer.y + 120);
      const x = Math.max(area.x, Math.floor(left));
      const y = Math.max(area.y, Math.floor(top));
      const shape = {
        x,
        y,
        width: Math.max(0, Math.min(area.x + area.width, Math.ceil(right)) - x),
        height: Math.max(0, Math.min(area.y + area.height, Math.ceil(bottom)) - y),
      };
      const marks = exposed?.marks ?? [];
      const light = exposed?.light;
      const key = JSON.stringify([shape, marks, light]);
      if (key === dirtyKey) return;
      dirtyKey = key;
      setRect(shape, marks, light);
    }

    function frame() {
      cancelFrame();
      if (!layout?.active) return;
      const now = performance.now();
      if (typeof document !== 'undefined' && document.hidden) {
        previous = now;
        scheduleFrame(250);
        return;
      }
      const seconds = (now - previous) / 1000;
      previous = now;
      const area = layout.patrol || layout.area;
      const shortEdge = Math.min(area.width, area.height);
      const base = SCALE * Math.min(1.25, Math.max(0.85, Math.sqrt(shortEdge / 900)));
      const reduced = reduceMotion?.() || motionPreference?.matches;
      animation = world.advance(seconds, {
        windowPickup: true,
        pointerDriven: layout.desktop3D && globalThis.SlothyPlayable?.isReady?.(),
        scale: Math.min(base * getSize(), shortEdge / 320),
        cursor,
        obstacles,
        save: getSave(),
        items: getItems?.(),
        reducedMotion: reduced,
      });
      if (!animation) {
        scheduleFrame(FRAME_MS);
        return;
      }
      const view = animation.route;
      elapsed = animation.time;
      if (elapsed >= nextHud) {
        onIntent?.(animation.intent);
        nextHud = elapsed + 0.25;
      }
      const pose = animation?.rig.view;
      if (pose && pose.activity !== lastActivity) {
        lastActivity = pose.activity;
        onActivity?.(activityLabels[lastActivity] || 'Resting');
      }
      if (debug) {
        canvas.dataset.mode = view.mode;
        canvas.dataset.state = view.state;
        canvas.dataset.activity = pose.activity;
        canvas.dataset.support = animation.support;
        canvas.dataset.upright = String(animation.worldUp);
        canvas.dataset.speed = animation.speed.toFixed(3);
        canvas.dataset.surface = view.edge?.id || '';
        canvas.dataset.grips = String(animation?.rig.limbs.filter(limb => limb.planted).length || 0);
      } else if (canvas.dataset.mode) {
        delete canvas.dataset.mode;
        for (const key of ['state', 'activity', 'support', 'upright', 'speed']) delete canvas.dataset[key];
        delete canvas.dataset.surface;
        delete canvas.dataset.grips;
      }
      draw(view);
      const settled = pose.activity === 'sleep' && pose?.curl >= 0.999 && view.mode !== 'WINDOW' && !held;
      const cost = performance.now() - now;
      renderCost += 0.08 * (cost - renderCost);
      if (layout.desktop3D && !settled && !reduced && globalThis.SlothyPlayable?.isReady?.()) scheduleFrame();
      else {
        const interval = settled ? 80 : renderCost > 11 || reduced ? FRAME_MS : FRAME_MS / 2;
        scheduleFrame(Math.max(1, interval - cost));
      }
    }

    function localPoint(event) {
      return { x: event.clientX, y: event.clientY };
    }

    function respondToPet(hand = false) {
      world?.signal(hand ? 'hand' : 'pet', cursor);
    }

    function track(point) {
      if (!layout?.active || !point) return;
      const distance = p => Math.hypot(p.x - animation.point.x, p.y - animation.point.y);
      if (animation && distance(point) < 115 && (!cursor || distance(cursor) > 115))
        world.signal('approach', point);
      cursor = point;
    }

    function onDown(event) {
      if (!layout?.active || event.button !== 0 || held || !dirty.length) return;
      const pointer = localPoint(event);
      if (
        !spriteRect ||
        (globalThis.SlothyPlayable?.isReady() && !globalThis.SlothyPlayable.hit(pointer)) ||
        pointer.x < spriteRect.x ||
        pointer.x >= spriteRect.x + spriteRect.width ||
        pointer.y < spriteRect.y ||
        pointer.y >= spriteRect.y + spriteRect.height
      )
        return;
      if (animation.intent.activity === 'sleep') {
        clearTimeout(frameTimer);
        scheduleFrame(0);
      }
      cursor = pointer;
      const hand = animation.rig.limbs.some((limb, index) => {
        const p =
          globalThis.SlothyPlayable?.wrist?.(index, animation.scale) ?? animation.toWorld(limb.end.position);
        return (
          limb.fore &&
          !limb.planted &&
          Math.hypot(pointer.x - p.x, pointer.y - p.y) < Math.max(14, 35 * animation.scale)
        );
      });
      const visual = globalThis.SlothyPlayable?.grab(pointer);
      const torso = animation.toWorld(animation.rig.spine[2].position);
      held = {
        id: event.pointerId,
        start: pointer,
        pointer,
        dragging: false,
        hand,
        visual,
        offset: visual ? undefined : { x: torso.x - pointer.x, y: torso.y - pointer.y },
      };
      canvas.setPointerCapture(event.pointerId);
      setCapture(true);
    }

    function onMove(event) {
      track(localPoint(event));
      if (held?.id !== event.pointerId) return;
      held.pointer = localPoint(event);
      if (Math.hypot(held.pointer.x - held.start.x, held.pointer.y - held.start.y) > 5) held.dragging = true;
      if (held.dragging) {
        world.hold(held.pointer);
        // X11 clips paint to the window shape. Open the swing before the next
        // frame so a fast drag does not hide the held sloth.
        exposeDrag();
        if (displayFrame == null && frameTimer == null) scheduleFrame(0);
      }
    }

    function cancelHold() {
      if (!held) return;
      const grab = held;
      held = null;
      if (grab.offset && releasedOffset) releasedOffset.at = performance.now();
      if (grab.dragging) {
        if (grab.visual) globalThis.SlothyPlayable?.drop?.(grab.pointer, grab.visual);
        world.release(grab.pointer);
      }
      if (canvas.hasPointerCapture(grab.id)) canvas.releasePointerCapture(grab.id);
      setCapture(false);
    }

    function onRelease(event) {
      if (held?.id !== event.pointerId) return;
      if (held.dragging && event.type === 'pointerup') held.pointer = localPoint(event);
      const pet = !held.dragging && event.type === 'pointerup';
      const hand = held.hand;
      cancelHold();
      if (pet) onPet(hand);
    }

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
      canvas.addEventListener(event, onRelease);
    window.addEventListener('resize', resizeCanvas);

    function destroy() {
      cancelFrame();
      cancelHold();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
        canvas.removeEventListener(event, onRelease);
      window.removeEventListener('resize', resizeCanvas);
      setRect(null, []);
    }

    return {
      setLayout,
      refreshSurfaces,
      respondToPet,
      destroy,
      track,
      adopt(save) {
        world?.adopt(save);
      },
      checkpoint: () => world?.checkpoint(),
      signal(type, point) {
        world?.signal(type, point);
      },
      pointer(type, event) {
        if (type === 'owns') return held?.id === event.pointerId;
        if (type === 'down') onDown(event);
        else if (type === 'move') onMove(event);
        else onRelease(event);
      },
      setObstacles(next) {
        obstacles = next;
      },
      setDebug(value) {
        debug = value;
      },
      snapshot: () => world?.snapshot()?.route,
    };
  }

  globalThis.SlothBrain = { createBrain, sleepLetters };
})();
