// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  const node = typeof module === 'object';
  const config = node ? require('./config') : globalThis.SlothConfig;
  const S = node ? require('./surfaces') : globalThis.SlothSurfaces;
  const F = node ? require('./physics') : globalThis.SlothPhysics;
  const {
    URGENT_MULT,
    CORNER_SECONDS,
    WINDOW_STABLE_MS,
    SWITCH_STABLE_MS,
    RECT_SMOOTH_MS,
    ALERT_MS,
    LAND_PAUSE_MS,
    BODY_THICKNESS,
    GRAB_DISTANCE,
    SLEEP_MS,
  } = config;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
  const tangent = (surface, sign) => ({ x: surface.d.x * sign, y: surface.d.y * sign });

  function shortestDirection(route, surface, distance, goal, goalDistance) {
    let prefix = 0;
    let start = 0;
    let end = 0;
    for (const edge of route) {
      if (edge.id === surface.id) start = prefix + distance;
      if (edge.id === goal.id) end = prefix + goalDistance;
      prefix += edge.length;
    }
    const forward = (end - start + prefix) % prefix;
    return forward <= prefix / 2 ? 1 : -1;
  }

  function createPatrol({
    area,
    display = area,
    now = 0,
    random = Math.random,
    speedFor,
    hasAlert = false,
    thickness = BODY_THICKNESS,
  }) {
    let edges = S.perimeter(area);
    let branches = [];
    let edge = edges[0];
    let distance = Math.min(95, edge?.length / 2 || 0);
    let point = edge?.point(distance) || { x: area.x, y: area.y };
    let n = edge?.n || S.UP;
    let d = edge?.d || S.RIGHT;
    let direction = 1;
    let mode = 'DESKTOP';
    let state = 'travel';
    let travel = 0;
    let turn, body, target, smoothed, candidateId;
    let reversal;
    let gesture;
    let restCount = 0;
    let sleepAfterRest = false;
    let candidateSince = now;
    let waitUntil = 0;
    let wanderAt = now + 7000 + random() * 9000;
    let dropPoint;
    let airNormal = S.UP;
    let airDirection = S.RIGHT;
    let airTime = 0;
    let pendingTarget;
    let heldMode;
    let squash = 0;
    let airborneFloor;
    let phaseTime = now;
    let request;
    let trip;

    // An isolated placed perch has no wall. Give it a continuous route
    // down a hanging vine and back via the very same three supports.
    function vineRoute(branch) {
      const foot = { x: branch.end.x, y: area.y + area.height };
      return [
        branch,
        S.surface('vine', branch.end, foot, S.LEFT, 1, 'wall'),
        S.surface('vine-floor', foot, { x: area.x, y: foot.y }, S.UP, 1, 'floor'),
      ];
    }

    function setEdge(next, s) {
      edge = next;
      distance = clamp(s, 0, next.length);
      point = next.point(distance);
      n = next.n;
      d = tangent(next, direction);
    }

    function arch(rect) {
      return S.windowSurfaces(rect, area, thickness);
    }

    function setArea(next, nextDisplay = next) {
      area = next;
      display = nextDisplay;
      edges = S.perimeter(area);
      if (trip) trip = vineRoute(trip[0]);
      const replacement = (
        mode === 'WINDOW' && smoothed ? arch(smoothed) : trip || [...edges, ...branches]
      ).find(item => item.id === edge?.id);
      if (replacement && !body && state !== 'held') {
        const fraction = edge.length ? distance / edge.length : 0;
        setEdge(replacement, mode === 'DESKTOP' && !trip ? replacement.length * fraction : distance);
      } else if (!replacement && mode === 'DESKTOP' && edges.length && !body && state !== 'held') {
        setEdge(edges[0], edges[0].project(point));
      }
      if (
        edges.length &&
        (point.x < area.x ||
          point.x > area.x + area.width ||
          point.y < area.y ||
          point.y > area.y + area.height)
      ) {
        trip = turn = body = reversal = pendingTarget = target = smoothed = undefined;
        mode = 'DESKTOP';
        state = 'travel';
        setEdge(edges[0], edges[0].project(point));
      }
    }

    function setBranches(next) {
      branches = S.fromPlaced(next);
      if (trip) {
        const perch = branches.find(b => b.id === trip[0].id);
        if (!perch) return beginFall(phaseTime);
        trip = vineRoute(perch);
        if (state !== 'turn')
          setEdge(
            trip.find(s => s.id === edge.id),
            distance
          );
        return;
      }
      if (edge?.kind !== 'branch' || state === 'held' || state === 'fall') return;
      const replacement = branches.find(item => item.id === edge.id);
      if (replacement) setEdge(replacement, distance);
      else beginFall(phaseTime);
    }

    function eligible(rect) {
      return rect && !S.fullscreenLike(rect, display, area) && arch(rect).length > 0;
    }

    function beginUrgent(rect, now) {
      if (!edges.length) return;
      if (!edges.some(item => item.id === edge?.id)) {
        pendingTarget = rect;
        beginFall(now);
        return;
      }
      pendingTarget = null;
      target = { ...rect };
      smoothed = { ...rect };
      const top = arch(smoothed).find(item => item.id === 'window-top');
      const ceiling = edges.find(item => item.id === 'ceiling');
      dropPoint = S.dropX(top, point.x);
      const nextDirection = shortestDirection(
        edges,
        edge,
        distance,
        ceiling,
        ceiling.project({ x: dropPoint, y: area.y })
      );
      if (direction !== nextDirection) reverse();
      gesture = undefined;
      sleepAfterRest = false;
      turn = null;
      mode = 'URGENT_CLIMB';
      state = hasAlert ? 'alert' : 'travel';
      waitUntil = now + ALERT_MS;
    }

    function beginFall(now, destination = 'floor', vx = 0, vy = 0) {
      trip = turn = reversal = gesture = undefined;
      sleepAfterRest = false;
      airNormal = n;
      airDirection = d;
      airTime = 0;
      mode = destination === 'window' ? 'DROP' : 'RETURN';
      state = 'fall';
      if (mode === 'RETURN') {
        target = null;
        smoothed = null;
      }
      body = { ...point, vx, vy };
      airborneFloor = destination;
      waitUntil = now;
    }

    function updateTarget(obstacles, now, dt) {
      const selected = S.selectTarget(obstacles, display);
      const usable = eligible(selected) ? selected : null;
      if (selected?.id !== candidateId) {
        candidateId = selected?.id;
        candidateSince = now;
      }

      if (target) {
        const latest = obstacles.find(item => item.id === target.id);
        const stillValid =
          latest &&
          S.selectTarget([latest], display) &&
          eligible(latest) &&
          (mode !== 'WINDOW' || arch(latest).some(surface => surface.id === edge?.id));
        if (!stillValid) {
          pendingTarget = null;
          if (state === 'held') {
            target = null;
            smoothed = null;
            heldMode = 'DESKTOP';
          } else beginFall(now);
          return;
        }
        if (
          selected &&
          selected.id !== target.id &&
          selected.foreground &&
          now - candidateSince >= SWITCH_STABLE_MS
        ) {
          pendingTarget = usable;
          if (state !== 'held') beginFall(now);
          return;
        }
        target = latest;
        const t = 1 - Math.exp((-dt * 1000) / RECT_SMOOTH_MS);
        for (const key of ['x', 'y', 'width', 'height']) smoothed[key] = mix(smoothed[key], latest[key], t);
      } else if (
        !trip &&
        (!request || (request.speed > 0 && !request.weekly)) &&
        mode === 'DESKTOP' &&
        !reversal &&
        edge?.kind !== 'branch' &&
        usable &&
        now - candidateSince >= WINDOW_STABLE_MS &&
        !['held', 'land', 'turn'].includes(state)
      ) {
        beginUrgent(usable, now);
      }
      if (!usable || pendingTarget?.id !== usable.id) pendingTarget = null;
    }

    // Fold from profile to a frontal view while the feet step around.
    // Change the tangent when it has no projected length, then unfold.
    function reverse() {
      reversal = { start: direction, elapsed: 0, duration: request ? config.REVERSE_SECONDS : 3.6 };
    }

    function rest(now) {
      restCount++;
      const branch = edge.kind === 'branch';
      sleepAfterRest = branch ? restCount % 4 === 2 : restCount % 4 === 0;
      gesture = sleepAfterRest ? 'yawn' : ['look', 'stretch', 'scratch'][restCount % 3];
      state = 'pause';
      waitUntil = now + (gesture === 'look' ? 3000 : 5400);
      wanderAt = waitUntil + (branch ? 3500 : 12000 + random() * 12000);
    }

    function wake(now = phaseTime) {
      if (state !== 'sleep' && !sleepAfterRest) return;
      state = 'pause';
      gesture = 'look';
      sleepAfterRest = false;
      waitUntil = now + 2400;
      wanderAt = waitUntil + (edge.kind === 'branch' ? 4000 : 14000);
    }

    function turnTo(next, seconds, nextDistance) {
      const delta = Math.atan2(n.x * next.n.y - n.y * next.n.x, n.x * next.n.x + n.y * next.n.y);
      if (Math.abs(delta) < 1e-6) {
        setEdge(next, nextDistance);
        return;
      }
      // Keep the claws on the corner. The body center traces the rounded arc.
      turn = { fromN: n, fromD: d, delta, nextId: next.id, nextDistance, time: 0, seconds };
      state = 'turn';
    }

    function walk(route, dt, now) {
      const current = route.find(item => item.id === edge?.id);
      if (!current) {
        if (mode === 'WINDOW') beginFall(now);
        return;
      }
      const activeTurn = turn;
      if (activeTurn) {
        edge = current;
        distance = direction > 0 ? current.length : 0;
        point = current.point(distance);
        activeTurn.time += dt;
        const fraction = Math.min(1, activeTurn.time / activeTurn.seconds);
        const eased = fraction * fraction * (3 - 2 * fraction);
        n = F.rotateToward(activeTurn.fromN, activeTurn.delta, eased);
        d = F.rotateToward(activeTurn.fromD, activeTurn.delta, eased);
        if (fraction === 1) {
          const next = route.find(item => item.id === activeTurn.nextId);
          turn = null;
          state = 'travel';
          if (next) setEdge(next, direction > 0 ? 0 : next.length);
        }
        return;
      }
      setEdge(current, distance);

      const limit = direction > 0 ? current.length : 0;
      // Turn inward with feet still spaced on the branch or open ledge.
      const index = route.indexOf(current) + direction;
      const openEnd = trip ? !trip[index] : current.kind === 'branch' || (mode === 'WINDOW' && !route[index]);
      let end = openEnd ? limit - direction * Math.min(current.length * 0.31, 45) : limit;
      if (openEnd && (end - distance) * direction < 0) end = distance;
      const urgent = mode === 'URGENT_CLIMB';
      const atDrop = urgent && current.kind === 'ceiling';
      if (atDrop) {
        const top = arch(smoothed).find(item => item.id === 'window-top');
        if (!top) return beginFall(now);
        dropPoint = S.dropX(top, dropPoint);
        end = current.project({ x: dropPoint, y: area.y });
        if ((end - distance) * direction < 0) {
          reverse();
          return;
        }
      }
      const speed = request
        ? request.speed
        : (speedFor?.(current, area.width) || current.speed) * (urgent ? URGENT_MULT : 1);
      const advance = Math.min(Math.abs(end - distance), speed * dt);
      setEdge(current, distance + advance * direction);
      travel += advance;
      if (Math.abs(end - distance) < 1e-5) {
        if (atDrop) return beginFall(now, 'window');
        if (openEnd) {
          reverse();
        } else {
          const next = route[(index + route.length) % route.length];
          turnTo(next, request ? config.PIVOT_SECONDS : CORNER_SECONDS, direction > 0 ? 0 : next.length);
        }
      } else if (!request && !urgent && now >= wanderAt) {
        if (random() < 0.24 && current.kind !== 'branch') {
          reverse();
          wanderAt = now + 12000;
        } else rest(now);
      }
    }

    function advanceFall(dt, now) {
      const top = airborneFloor === 'window' && arch(smoothed).find(item => item.id === 'window-top');
      if (airborneFloor === 'window' && (!top || body.x < top.start.x || body.x > top.end.x))
        return beginFall(now);
      const floor = top ? top.start.y : area.y + area.height;
      airTime += dt;
      const full = Math.sqrt((Math.max(1, floor - body.y) * 2) / (area.height * 1.65)) + airTime;
      const t = Math.min(1, airTime / Math.max(0.16, full * 0.55));
      const delta = Math.atan2(
        airNormal.x * S.UP.y - airNormal.y * S.UP.x,
        airNormal.x * S.UP.x + airNormal.y * S.UP.y
      );
      n = F.rotateToward(airNormal, delta, t);
      d = F.rotateToward(airDirection, delta, t);
      const landed = F.fall(body, area.height, floor, dt, !request && !top);
      body.x = clamp(body.x, area.x, area.x + area.width);
      point = { x: body.x, y: Math.min(floor, body.y) };
      if (!landed) return;
      body = null;
      const landing = top || edges[0];
      if (!landing) return;
      direction = d.x < 0 ? -1 : 1;
      mode = top ? 'WINDOW' : 'DESKTOP';
      state = 'land';
      wanderAt = now + 14000;
      waitUntil = now + LAND_PAUSE_MS;
      squash = 1;
      setEdge(landing, landing.project(point));
    }

    function step(now, dt, obstacles = [], motion) {
      request = motion;
      phaseTime = now;
      if (!edges.length) return snapshot();
      updateTarget(obstacles, now, dt);
      if (request && !body && state === 'travel' && !reversal && mode !== 'URGENT_CLIMB') {
        if (request.weekly && mode === 'WINDOW') beginFall(now);
        else if (request.weekly === true && edge.kind === 'branch' && !trip) {
          trip = vineRoute(edge);
          if (direction < 0) reverse();
        } else if (trip && !request.weekly && edge.kind === 'branch' && distance < edge.length - 20)
          trip = null;
        else if (trip && !request.weekly && edge.kind !== 'branch' && direction > 0) reverse();
        else if (request.sign && request.sign !== direction && request.speed > 0) reverse();
      }
      if (state === 'held') return snapshot();
      if (body) advanceFall(dt, now);
      else if (reversal && state !== 'alert') {
        const current = mode === 'WINDOW' ? arch(smoothed).find(item => item.id === edge.id) : edge;
        if (!current) {
          beginFall(now);
          return snapshot();
        }
        reversal.elapsed += dt;
        if (reversal.elapsed >= reversal.duration / 2) direction = -reversal.start;
        setEdge(current, distance);
        if (reversal.elapsed >= reversal.duration) reversal = undefined;
      } else if (['alert', 'pause', 'land', 'sleep'].includes(state)) {
        if (state === 'land') squash = Math.max(0, squash - dt * 5);
        if (mode === 'WINDOW') {
          const same = arch(smoothed).find(item => item.id === edge?.id);
          if (same) setEdge(same, distance);
          else beginFall(now);
        }
        if (!body && now >= waitUntil) {
          if (state === 'sleep') wake(now);
          else if (sleepAfterRest) {
            state = 'sleep';
            gesture = undefined;
            waitUntil = now + SLEEP_MS;
          } else {
            state = 'travel';
            gesture = undefined;
            if (mode === 'DESKTOP' && pendingTarget) beginUrgent(pendingTarget, now);
          }
        }
      } else {
        const route =
          mode === 'WINDOW' && smoothed
            ? arch(smoothed)
            : trip || (edge?.kind === 'branch' ? branches : edges);
        walk(route, dt, now);
      }
      return snapshot();
    }

    // The pointer touches the back. The route tracks the point beneath
    // the paws, so a floor pickup and return share one upright frame.
    function underPaws(anchor, size) {
      const margin = Math.min(72 * size, area.width / 2);
      return {
        x: clamp(anchor.x, area.x + margin, area.x + area.width - margin),
        y: clamp(anchor.y + 46 * size, area.y + Math.min(68 * size, area.height), area.y + area.height),
      };
    }
    let handSide;
    function hold(anchor, side, size = 1) {
      if (state !== 'held') {
        handSide = side && Math.abs(d.x) > 0.1 ? -Math.sign(d.x) : side;
        heldMode = mode === 'WINDOW' && target ? 'WINDOW' : 'DESKTOP';
        if (heldMode === 'DESKTOP') pendingTarget = target = smoothed = null;
      }
      trip = turn = body = reversal = gesture = undefined;
      sleepAfterRest = false;
      state = 'held';
      point = underPaws(anchor, size);
      n = S.UP;
      d = handSide === 1 ? S.LEFT : S.RIGHT;
    }

    function release(anchor, velocity = {}, size = 1, obstacles) {
      point = underPaws(anchor, size);
      const selected = obstacles && S.selectTarget(obstacles, display);
      const window = obstacles ? (eligible(selected) ? selected : null) : heldMode === 'WINDOW' && smoothed;
      const route = [...(window ? arch(window) : []), ...branches, ...edges.slice(1)];
      const grip = F.nearestGrip(route, anchor, GRAB_DISTANCE);
      if (grip) {
        const s = grip.surface.project(anchor);
        const branch = grip.surface.kind === 'branch';
        mode = window && grip.surface.id.startsWith('window-') ? 'WINDOW' : 'DESKTOP';
        if (mode === 'DESKTOP') pendingTarget = target = smoothed = null;
        else {
          target = { ...window };
          smoothed = { ...window };
          pendingTarget = null;
        }
        if (branch) {
          pendingTarget = target = smoothed = null;
          restCount = 0;
          wanderAt = phaseTime + 2700;
        } else wanderAt = phaseTime + 8500;
        state = 'travel';
        direction = branch && s > grip.surface.length * 0.65 ? -1 : 1;
        // Preserve the direction of the face at a horizontal catch.
        // Wall catches instead keep the same side of the body visible.
        if (handSide) {
          const { n, d } = grip.surface;
          direction =
            Math.abs(d.x) > 0.1 ? -handSide * Math.sign(d.x) : handSide * Math.sign(d.x * n.y - d.y * n.x);
        }
        setEdge(grip.surface, s);
      } else beginFall(phaseTime, 'floor', velocity.vx || 0, velocity.vy || 0);
    }

    function snapshot() {
      return {
        mode,
        trip,
        state: reversal && state === 'travel' ? 'turn' : state,
        reversing: reversal && reversal.elapsed / reversal.duration,
        corner: turn && turn.time / turn.seconds,
        gesture,
        edge,
        distance,
        direction,
        travel,
        point,
        n,
        d,
        squash,
        obstacle: target,
        gripSurfaces: mode === 'WINDOW' && target ? arch(target) : [],
        surfaces: mode === 'WINDOW' && smoothed ? arch(smoothed) : trip || [...edges, ...branches],
      };
    }

    function checkpoint() {
      if (
        !edge ||
        turn ||
        reversal ||
        body ||
        !['travel', 'pause', 'sleep'].includes(state) ||
        !['DESKTOP', 'WINDOW'].includes(mode)
      )
        return null;
      return {
        edge: edge.id,
        fraction: edge.length ? distance / edge.length : 0,
        direction,
        state,
        windowId: mode === 'WINDOW' ? target?.id : undefined,
        trip: trip?.[0].id,
        wait: Math.max(0, waitUntil - phaseTime),
        wander: Math.max(0, wanderAt - phaseTime),
        gesture,
      };
    }

    function restore(saved, obstacles) {
      if (!saved || !Number.isFinite(saved.fraction)) return false;
      const window = obstacles.find(rect => saved.windowId && rect.id === saved.windowId && eligible(rect));
      const perch = branches.find(branch => branch.id === saved.trip);
      const path = window ? arch(window) : perch ? vineRoute(perch) : [...edges, ...branches];
      const next = path.find(surface => surface.id === saved.edge);
      if (!next) return false;
      mode = window ? 'WINDOW' : 'DESKTOP';
      smoothed = window ? { ...window } : undefined;
      target = window;
      trip = perch ? path : undefined;
      direction = saved.direction === -1 ? -1 : 1;
      setEdge(next, saved.fraction * next.length);
      state = ['pause', 'sleep'].includes(saved.state) ? saved.state : 'travel';
      waitUntil = Number.isFinite(saved.wait) ? clamp(saved.wait, 0, SLEEP_MS) : 0;
      wanderAt = Number.isFinite(saved.wander) ? clamp(saved.wander, 0, 60000) : 8500;
      gesture = typeof saved.gesture === 'string' ? saved.gesture : undefined;
      return true;
    }

    return { step, snapshot, setArea, setBranches, hold, release, wake, checkpoint, restore };
  }

  const api = { createPatrol, shortestDirection };
  if (node) module.exports = api;
  else globalThis.SlothPatrol = api;
})();
