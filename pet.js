(() => {
  const { FRAME_MS, STEP_DISTANCE, BODY_THICKNESS } = SlothConfig;
  const { STEP, pendulum, swing, drag, gripImpulse } = SlothPhysics;
  const { createDesktopRig, SCALE } = SlothDesktopRig;
  const TAU = Math.PI * 2;

  const activityLabels = {
    crawl: 'Crawling', climb: 'Climbing', hang: 'Hanging', sleep: 'Sleeping', look: 'Looking around',
    stretch: 'Reaching', scratch: 'Scratching', yawn: 'Yawning', held: 'Being held', turn: 'Turning',
    land: 'Settling', fall: 'Dropping', alert: 'Alert', pause: 'Resting',
  };

  function createBrain({ canvas, setRect, setCapture, onPet, getPlacedSurfaces, getSave = () => ({}), onActivity }) {
    const ctx = canvas.getContext('2d');
    const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const desktopRig = createDesktopRig();
    const swingBody = pendulum();
    let animation, spriteRect, cursor;
    let layout, patrol, frameTimer, previous, accumulator, held;
    let obstacles = [];
    let debug = false;
    let dirtyKey = '';
    let dirty = [];
    let happyUntil = 0;
    let elapsed = 0;
    let lastActivity;

    function resizeCanvas() {
      if (!layout?.active) return;
      const ratio = Math.max(window.devicePixelRatio || 1, layout.scaleFactor || 1);
      canvas.width = Math.round(innerWidth * ratio);
      canvas.height = Math.round(innerHeight * ratio);
      ctx.setTransform(canvas.width / innerWidth, 0, 0, canvas.height / innerHeight, 0, 0);
      dirty = [];
      dirtyKey = '';
    }

    function setLayout(next) {
      clearTimeout(frameTimer);
      frameTimer = undefined;
      layout = next;
      cancelHold();
      desktopRig.reset();
      animation = undefined;
      spriteRect = undefined;
      dirty = [];
      dirtyKey = '';
      if (!layout.active) {
        ctx.save();
        ctx.resetTransform();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
        setRect(null, []);
        return;
      }
      const area = next.patrol || next.area;
      const display = next.display || area;
      if (!patrol) {
        patrol = SlothPatrol.createPatrol({
          area, display, now: performance.now(), thickness: BODY_THICKNESS,
        });
      } else patrol.setArea(area, display);
      refreshSurfaces();
      resizeCanvas();
      previous = performance.now();
      accumulator = 0;
      frameTimer = setTimeout(frame, 0);
    }

    function refreshSurfaces() {
      if (layout?.active && patrol) patrol.setBranches(getPlacedSurfaces());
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

    function boundsFor(animation, area) {
      const { rig, toWorld } = animation;
      const bones = rig.spine.concat(rig.limbs.flatMap(limb => [limb.shoulder, limb.hinge, limb.end]));
      const points = bones.map(bone => toWorld(bone.position));
      const pad = debug ? 38 : Math.ceil(67 * SCALE);
      const left = Math.max(area.x, Math.floor(Math.min(...points.map(p => p.x)) - pad));
      const top = Math.max(area.y, Math.floor(Math.min(...points.map(p => p.y)) - pad));
      const right = Math.min(area.x + area.width, Math.ceil(Math.max(...points.map(p => p.x)) + pad));
      const bottom = Math.min(area.y + area.height, Math.ceil(Math.max(...points.map(p => p.y)) + pad));
      return { x: left, y: top, width: Math.max(0, right-left), height: Math.max(0, bottom-top) };
    }

    function drawDebug(view, area) {
      ctx.font = '13px system-ui';
      const grips = animation.rig.limbs.filter(limb => limb.planted).length;
      const { rig } = animation;
      const degrees = angle => Math.round(angle / SlothRig.RAD) + '°';
      const lines = [
        `${view.mode} / ${rig.view.activity} / ${grips} grips`,
        `Neck yaw ${degrees(rig.view.yaw)}    Pitch ${degrees(rig.view.pitch)}`,
        ...rig.limbs.map(limb => {
          const side = limb.far ? 'Far' : 'Near';
          const joint = limb.fore ? 'elbow' : 'knee';
          const end = limb.fore ? 'wrist' : 'ankle';
          return `${side} ${joint} ${degrees(limb.hinge.rotation)}    ${end} ${degrees(limb.wrist)}`;
        }),
      ];
      const label = { x: area.x + 12, y: area.y + 68,
        width: Math.max(...lines.map(text => ctx.measureText(text).width)) + 20, height: 18 * lines.length + 14 };
      ctx.fillStyle = '#182623ed';
      ctx.fillRect(label.x, label.y, label.width, label.height);
      ctx.fillStyle = '#d8fff0';
      lines.forEach((text, i) => ctx.fillText(text, label.x + 10, label.y + 20 + 18 * i));
      const regions = [label];
      ctx.strokeStyle = '#8de8c3';
      ctx.lineWidth = 2;
      const line = (a, b) => {
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        const x = Math.floor(Math.min(a.x, b.x) - 3);
        const y = Math.floor(Math.min(a.y, b.y) - 3);
        regions.push({ x, y, width: Math.ceil(Math.max(a.x, b.x) - x + 3),
          height: Math.ceil(Math.max(a.y, b.y) - y + 3) });
      };
      for (const edge of (view.mode === 'WINDOW' ? view.gripSurfaces : view.surfaces)) {
        // Half of a boundary stroke would otherwise fall outside the overlay.
        line({ x: edge.start.x + edge.n.x, y: edge.start.y + edge.n.y },
          { x: edge.end.x + edge.n.x, y: edge.end.y + edge.n.y });
        const mid = edge.point(edge.length / 2);
        const tip = { x: mid.x + edge.n.x * 26, y: mid.y + edge.n.y * 26 };
        line(mid, tip);
        for (const sign of [-1, 1]) line(tip, {
          x: tip.x - edge.n.x * 7 + edge.d.x * sign * 5,
          y: tip.y - edge.n.y * 7 + edge.d.y * sign * 5,
        });
      }
      ellipse(animation.point.x, animation.point.y, 4, 4, '#ffcb81');
      return regions;
    }

    function draw(view) {
      if (!animation) return;
      for (const area of dirty) ctx.clearRect(area.x, area.y, area.width, area.height);
      const area = layout.patrol || layout.area;
      ctx.save();
      ctx.beginPath();
      ctx.rect(area.x, area.y, area.width, area.height);
      const obstacle = view.mode === 'WINDOW' && view.obstacle;
      ctx.clip();
      if (obstacle) {
        ctx.beginPath();
        ctx.rect(area.x, area.y, area.width, area.height);
        ctx.rect(obstacle.x, obstacle.y, obstacle.width, obstacle.height);
        ctx.clip('evenodd');
      }

      const { point, d, n, rig } = animation;
      ctx.translate(point.x, point.y);
      ctx.transform(d.x*SCALE, d.y*SCALE, n.x*SCALE, n.y*SCALE, 0, 0);
      SlothArt.draw(ctx, rig, {
        debug, d, n, time: elapsed, state: view.state, kind: view.edge?.kind,
        reducedMotion: motionPreference?.matches, equipped: getSave().equipped,
      });
      ctx.restore();

      const sprite = boundsFor(animation, area);
      spriteRect = sprite;
      const debugRegions = debug ? drawDebug(view, area) : [];
      dirty = [sprite, ...debugRegions];
      const key = JSON.stringify(dirty);
      if (key !== dirtyKey) {
        dirtyKey = key;
        setRect(sprite, debugRegions);
      }
    }

    function frame() {
      if (!layout.active) return;
      const now = performance.now();
      accumulator += Math.min((now - previous) / 1000, .12);
      previous = now;
      let view = patrol.snapshot();
      while (accumulator >= STEP) {
        const old = view;
        view = patrol.step(now, STEP, obstacles);
        if (held?.dragging) {
          held.anchor = drag(held, held.anchor, held.pointer, held.swing);
          patrol.hold(held.anchor);
          view = patrol.snapshot();
        }
        elapsed += STEP;
        if ((view.edge?.kind === 'ceiling' || view.edge?.kind === 'branch') && ['travel', 'pause', 'turn', 'alert'].includes(view.state)) {
          gripImpulse(swingBody, old.travel, view.travel - old.travel, STEP_DISTANCE);
          swing(swingBody, Math.sin(elapsed * 2.2) * .15);
        } else {
          swingBody.angle = 0;
          swingBody.velocity = 0;
        }
        animation = desktopRig.step(view, STEP, { cursor, stats: getSave().stats, pleased: now < happyUntil, reducedMotion: motionPreference?.matches,
          sway: (held?.swing.angle || swingBody.angle)*46 });
        accumulator -= STEP;
      }
      const pose = animation?.rig.view;
      if (pose && pose.activity !== lastActivity) {
        lastActivity = pose.activity;
        onActivity?.(activityLabels[lastActivity] || 'Resting');
      }
      if (debug) {
        canvas.dataset.mode = view.mode;
        canvas.dataset.state = view.state;
        canvas.dataset.surface = view.edge?.id || '';
        canvas.dataset.grips = String(animation?.rig.limbs.filter(limb => limb.planted).length || 0);
      } else if (canvas.dataset.mode) {
        delete canvas.dataset.mode;
        delete canvas.dataset.state;
        delete canvas.dataset.surface;
        delete canvas.dataset.grips;
      }
      draw(view);
      const settled = view.state === 'sleep' && pose?.curl >= .999 && view.mode !== 'WINDOW' && !held;
      frameTimer = setTimeout(frame, settled ? 400 : FRAME_MS);
    }

    function localPoint(event) {
      return { x: event.clientX, y: event.clientY };
    }

    function respondToPet() {
      const now = performance.now();
      happyUntil = now + 2400;
      patrol?.wake(now);
    }

    function onDown(event) {
      if (!layout?.active || event.button !== 0 || held || !dirty.length) return;
      const pointer = localPoint(event);
      if (!spriteRect || pointer.x < spriteRect.x || pointer.x >= spriteRect.x + spriteRect.width ||
          pointer.y < spriteRect.y || pointer.y >= spriteRect.y + spriteRect.height) return;
      if (patrol.snapshot().state === 'sleep') {
        patrol.wake(performance.now());
        clearTimeout(frameTimer);
        frameTimer = setTimeout(frame, 0);
      }
      held = { id: event.pointerId, start: pointer, pointer, anchor: pointer,
        dragging: false, vx: 0, vy: 0, swing: pendulum() };
      canvas.setPointerCapture(event.pointerId);
      setCapture(true);
    }

    function onMove(event) {
      cursor = localPoint(event);
      if (held?.id !== event.pointerId) return;
      held.pointer = localPoint(event);
      if (Math.hypot(held.pointer.x - held.start.x, held.pointer.y - held.start.y) > 5) held.dragging = true;
    }

    function cancelHold() {
      if (!held) return;
      const grab = held;
      held = null;
      if (grab.dragging) patrol.release(grab.anchor, grab);
      if (canvas.hasPointerCapture(grab.id)) canvas.releasePointerCapture(grab.id);
      setCapture(false);
    }

    function onRelease(event) {
      if (held?.id !== event.pointerId) return;
      const pet = !held.dragging && event.type === 'pointerup';
      cancelHold();
      if (pet) {
        respondToPet();
        onPet();
      }
    }

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, onRelease);
    window.addEventListener('resize', resizeCanvas);

    function destroy() {
      clearTimeout(frameTimer);
      cancelHold();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.removeEventListener(event, onRelease);
      window.removeEventListener('resize', resizeCanvas);
      setRect(null, []);
    }

    return { setLayout, refreshSurfaces, respondToPet, destroy, setObstacles(next) { obstacles = next; },
      setDebug(value) { debug = value; }, snapshot: () => patrol?.snapshot() };
  }

  globalThis.SlothBrain = { createBrain };
})();
