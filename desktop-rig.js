(() => {
  'use strict';
  const { createRig } = typeof module === 'object' ? require('./study-rig') : SlothRig;
  const SCALE = .48;
  const WRIST_OFFSET = 12;
  const STRIDE_ORDER = [1, 2, 3, 0];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = (a, b) => Math.hypot(a.x-b.x, a.y-b.y);
  const smooth = t => t*t*t*(10+t*(-15+6*t));
  const lerp = (a, b, t) => a+(b-a)*t;

  function samePoint(a, b) {
    return distance(a, b) < .01;
  }

  // Walk outward from the patrol point along joined edges. The references
  // are surface-relative, so window motion also moves the planted claws.
  function along(route, index, position) {
    for (let i = 0; i < route.length; i++) {
      const edge = route[index];
      if (position >= 0 && position <= edge.length) break;
      const before = position < 0;
      const otherIndex = (index + (before ? -1 : 1) + route.length) % route.length;
      const other = route[otherIndex];
      if (!samePoint(before ? edge.start : edge.end, before ? other.end : other.start)) break;
      position += before ? other.length : -edge.length;
      index = otherIndex;
    }
    const edge = route[index];
    return { id: edge.id, s: clamp(position, 0, edge.length) };
  }

  // Start rounding an inside corner before the muzzle reaches the edge.
  // The patrol point still follows the rails. This moves only the
  // skeleton origin and basis, leaving each grip fixed in world space.
  function cornerPose(view, route, position, point, profile, d, n) {
    let anticipation;
    if (view.corner != null) {
      const t = view.corner;
      anticipation = 1 - 2*t*t*(3-2*t);
    } else {
      anticipation = view.direction * (smooth(clamp(1-(view.edge.length-position)/74,0,1)) -
        smooth(clamp(1-position/74,0,1)));
    }
    if (!anticipation && view.corner == null) return {point,d,n};
    const angle = anticipation * Math.PI/6;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const forward = {x:d.x*cos+n.x*sin,y:d.y*cos+n.y*sin};
    const dorsal = {x:n.x*cos-d.x*sin,y:n.y*cos-d.y*sin};
    const origin = {...point};
    const depth = dorsal.y<=0 ? lerp(85,43,-dorsal.y) : lerp(85,109,dorsal.y);
    for (const axis of ['x','y']) {
      const limits = route.map(edge => edge.start[axis]);
      const hip = (-55*profile*forward[axis]+depth*dorsal[axis])*SCALE;
      const head = (94*profile*forward[axis]+depth*dorsal[axis])*SCALE;
      const min = Math.min(hip-43*SCALE,head-41*SCALE);
      const max = Math.max(hip+43*SCALE,head+41*SCALE);
      origin[axis] = clamp(origin[axis], Math.min(...limits)-min, Math.max(...limits)-max);
    }
    return {point:origin,d:forward,n:dorsal};
  }

  function createDesktopRig() {
    const rig = createRig();
    let routeKey;
    let contacts = [];
    let reach;
    let order = 0;
    let previousTravel;
    let lastSpeed = 0;
    let lastAnchor;
    let clock = 0;
    let restTime = 0;
    let previousState;
    let previousGesture;
    let curlProgress = 0;
    let settleUntil = 0;
    let gestured = false;

    function reset() {
      routeKey = undefined;
      contacts = [];
      reach = undefined;
      previousTravel = undefined;
      lastSpeed = 0;
      lastAnchor = undefined;
      previousState = previousGesture = undefined;
      curlProgress = restTime = settleUntil = 0;
    }

    function step(view, dt, { cursor, sway = 0, pleased = false, reducedMotion = false, stats } = {}) {
      clock += dt;
      const { edge, state, direction } = view;
      let {d,n} = view;
      const profile = view.reversing == null ? 1 : Math.abs(Math.cos(view.reversing*Math.PI));
      if (state !== previousState || view.gesture !== previousGesture) {
        previousState = state;
        previousGesture = view.gesture;
        restTime = 0;
        gestured = false;
      }
      restTime += dt;
      const sleepy = state === 'sleep';
      curlProgress = clamp(curlProgress + dt*(sleepy ? .45 : -.47),0,1);
      const curl = smooth(curlProgress);
      const hanging = edge?.kind === 'branch' || edge?.kind === 'ceiling';
      const ground = edge?.kind === 'floor' || edge?.kind === 'window-top';
      let suspension = hanging ? 1 : ground ? 0 : .63;
      if (state === 'turn' && view.corner != null) {
        suspension = n.y>0 ? lerp(.63,1,n.y) : lerp(.63,0,-n.y);
      }
      const windowRoute = view.mode === 'WINDOW';
      const route = windowRoute ? view.gripSurfaces :
        view.surfaces.filter(surface => edge?.kind === 'branch' ? surface.id === edge.id : surface.kind !== 'branch');
      const activeIndex = route.findIndex(surface => surface.id === edge?.id);
      const attached = activeIndex >= 0 && state !== 'fall' && state !== 'held';
      const speed = Math.max(0, (view.travel-(previousTravel ?? view.travel))/dt);
      previousTravel = view.travel;
      if (speed > .01) lastSpeed = speed;
      const active = route[activeIndex];
      const position = attached ? active.length * clamp(view.distance/edge.length, 0, 1) : 0;
      let point = attached ? active.point(position) : view.point;
      if (attached && !windowRoute && edge.kind !== 'branch' && route.length === 4) {
        ({point,d,n} = cornerPose(view,route,position,point,profile,d,n));
        suspension = n.y>0 ? lerp(.63,1,n.y) : lerp(.63,0,-n.y);
      }
      const key = attached && (windowRoute ? 'window' : edge.kind === 'branch' ? edge.id : 'desktop');
      const acquired = key !== routeKey || (attached && (!lastAnchor ||
        !windowRoute && distance(point, lastAnchor) > 75 || contacts.some(ref => !route.some(surface => surface.id === ref.id)) ||
        (reach && !route.some(surface => surface.id === reach.next.id))));
      if (acquired) {
        routeKey = key;
        settleUntil = clock;
        reach = undefined;
        order = 0;
      }
      lastAnchor = point;
      const local = v => ({ x: (v.x*d.x+v.y*d.y)/SCALE, y: (v.x*n.x+v.y*n.y)/SCALE });
      const toLocal = v => local({ x: v.x-point.x, y: v.y-point.y });
      const toWorld = v => ({
        x: point.x+SCALE*(v.x*d.x+v.y*n.x),
        y: point.y+SCALE*(v.x*d.y+v.y*n.y),
      });
      function resolve(ref) {
        const surface = route.find(candidate => candidate.id === ref.id);
        return { point: toLocal(surface.point(ref.s)), normal: local({
          x: surface.n.x*SCALE, y: surface.n.y*SCALE,
        }) };
      }
      function restGrip(limb, lead = 0) {
        // Gather the feet at outside corners, where the grips are on
        // opposite sides of a convex angle. Reach out again after the pivot.
        const cornerDistance = Math.min(position, active.length-position);
        const gather = windowRoute ? .53+.47*smooth(clamp(cornerDistance/68,0,1)) : 1;
        const spread = (limb.offset+(limb.fore ? 13*(1-suspension) : 0))*profile;
        return along(route,activeIndex,position+spread*SCALE*direction*gather+lead);
      }
      function wrist(contact) {
        const { point, normal } = contact;
        return { x: point.x+normal.x*WRIST_OFFSET, y: point.y+normal.y*WRIST_OFFSET };
      }

      if (attached && acquired) contacts = rig.limbs.map(limb => restGrip(limb));
      if (attached && !reach && clock>=settleUntil && ['travel', 'turn'].includes(state)) {
        // Only advance one limb at a time. A planted limb keeps its exact
        // anchor until the next release, regardless of torso motion.
        for (let i = 0; i < STRIDE_ORDER.length; i++) {
          const index = STRIDE_ORDER[(order+i)%STRIDE_ORDER.length];
          const grip = contacts[index];
          const goal = restGrip(rig.limbs[index]);
          // A planted foot leads its shoulder at the start of stance.
          // Wait for the shoulder to overtake it before lifting again.
          if (state === 'travel' && grip.id === goal.id && (goal.s-grip.s)*direction <= 0) continue;
          const current = resolve(grip);
          const rest = resolve(goal);
          if (distance(current.point, rest.point)*SCALE <= (state === 'turn' ? 3 : 7)) continue;
          const next = state === 'turn' ? goal : restGrip(rig.limbs[index],13*direction);
          const duration = state === 'turn' ? .32 : clamp(4.3/Math.max(1,lastSpeed), .025, 1.15);
          reach = { index, next, age: 0, duration };
          order = (order+i+1)%STRIDE_ORDER.length;
          break;
        }
      } else if (attached && !reach && !reducedMotion && state === 'pause' &&
          !gestured && restTime>.35 && ['stretch','scratch'].includes(view.gesture)) {
        const index = view.gesture === 'stretch' ? 1 : 3;
        reach = { index, next: contacts[index], age: 0, duration: 4, gesture: view.gesture };
        gestured = true;
      }

      if (reach) {
        // A moving surface can interrupt rest. Shorten the return phase
        // enough to finish replanting before starting the next stride.
        if (state === 'travel' && lastSpeed>0) {
          const remaining=Math.max(dt,reach.duration-reach.age);
          reach.age += dt*Math.max(1,remaining*lastSpeed/5);
        } else reach.age += dt;
        if (reach.age >= reach.duration) {
          contacts[reach.index] = reach.next;
          settleUntil = clock+Math.min(.14,.6/Math.max(1,lastSpeed));
          reach = undefined;
        }
      }
      const targets = rig.limbs.map((limb, index) => {
        if (!attached) {
          const held = state === 'held';
          const x = held ? limb.offset*.94 : limb.offset*.82;
          const y = held ? (limb.fore ? 151 : 121) : 20;
          return { target: { x, y:y+(limb.far ? 0 : 10) } };
        }
        const contact = resolve(contacts[index]);
        const from = wrist(contact);
        if (reach?.index !== index) return { target: from, contact };
        const end = resolve(reach.next);
        const to = wrist(end);
        const t = clamp(reach.age/reach.duration, 0, 1);
        const lift = Math.sin(Math.PI*t)**2;
        const reachNormal = {
          x: lerp(contact.normal.x,end.normal.x,smooth(t)),
          y: lerp(contact.normal.y,end.normal.y,smooth(t)),
        };
        if (reach.gesture === 'stretch') {
          return { reachNormal, lift, target: { x: from.x+50*lift, y: from.y+27*lift } };
        }
        if (reach.gesture === 'scratch') {
          const chest = rig.spine[3].position;
          return { reachNormal, lift, target: {
            x: lerp(from.x,chest.x-21+Math.sin(t*29)*5,lift),
            y: lerp(from.y,chest.y-12+Math.cos(t*29)*4,lift),
          } };
        }
        return { reaching: true, reachNormal, lift: lift*.35, target: {
          x: lerp(from.x,to.x,smooth(t))+lerp(contact.normal.x,end.normal.x,t)*lift*13,
          y: lerp(from.y,to.y,smooth(t))+lerp(contact.normal.y,end.normal.y,t)*lift*13,
        } };
      });
      const depth = (state === 'held' ? 62 : state === 'fall' ? 55 : lerp(43,109,suspension)) -
        view.squash*4 - suspension*curl*20;
      const yawn = view.gesture === 'yawn' ? Math.sin(Math.PI*clamp((restTime-.4)/4.5,0,1))**2 : 0;
      const travelActivity = hanging ? 'hang' : ground ? 'crawl' : 'climb';
      const activity = state === 'travel' ? travelActivity :
        state === 'pause' ? view.gesture || 'look' : state;
      const gaze = cursor && distance(cursor,point)<280 ? toLocal(cursor) : undefined;
      // Paw release shifts a little weight onto the other three limbs.
      const balance = reach ? (rig.limbs[reach.index].fore ? -1 : 1)*Math.sin(Math.PI*reach.age/reach.duration)**2 : 0;
      const interest = clamp((stats?.affection ?? 30)/100,0,1);
      rig.step(dt, { targets, depth, reducedMotion, gaze, suspension, curl, yawn, profile,
        activity: pleased && !sleepy ? 'look' : activity,
        sway: reducedMotion ? 0 : (sway*.5+balance*3+Number(pleased)*interest*2)*profile,
        landed: acquired && state === 'land' });
      return { rig, point, d, n, toWorld };
    }

    return { step, reset };
  }

  const api = { createDesktopRig, SCALE };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothDesktopRig = api;
})();
