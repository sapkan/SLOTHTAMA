const test = require('node:test');
const assert = require('node:assert/strict');
const { createDesktopRig, SCALE } = require('./desktop-rig');
const { createPatrol } = require('./patrol');
const { perimeter, windowSurfaces } = require('./surfaces');

const area = { x: 8, y: 28, width: 3840, height: 2160 };
const dt = 1/120;
const gap = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

function verify(animation, surfaces) {
  const { rig, toWorld } = animation;
  const planted = rig.limbs.filter(limb => limb.planted);
  assert.ok(planted.length >= 3, 'One limb at most should be released');
  for (const limb of planted) {
    const point = toWorld(limb.contact.point);
    assert.ok(surfaces.some(edge => gap(point,edge.point(edge.project(point))) < .001),
      'The claw must hook the actual bounded surface');
    assert.ok(SCALE*gap(limb.end.position,limb.target)<.02, 'The wrist must meet its claw');
    assert.ok(limb.hinge.rotation>=limb.limits[0]-1e-8 && limb.hinge.rotation<=limb.limits[1]+1e-8);
    assert.ok(Math.abs(limb.wrist)<=limb.wristLimit);
  }
  return planted.length;
}

test('desktop gait keeps planted claws fixed while stepping and turning a corner', () => {
  const patrol = createPatrol({ area, random: () => .8 });
  const driver = createDesktopRig();
  const edges = perimeter(area);
  const grip = edges[1].point(edges[1].length-10);
  patrol.hold(grip);
  patrol.release(grip);
  let prior = [];
  let reachedCeiling = false;
  let sawLift = false;
  let sawTurn = false;
  for (let i=0;i<950;i++) {
    const view = patrol.step(i*dt*1000,dt);
    const animation = driver.step(view,dt);
    sawLift ||= verify(animation,edges)===3;
    sawTurn ||= view.state==='turn';
    reachedCeiling ||= view.edge.kind==='ceiling';
    const current = animation.rig.limbs.map(limb => limb.planted && animation.toWorld(limb.contact.point));
    for (const [index,point] of current.entries()) {
      if (point && prior[index]) assert.ok(gap(point,prior[index])<.001, 'An unreleased claw must stay put');
    }
    prior = current;
  }
  assert.ok(sawLift && sawTurn && reachedCeiling);
});

test('window corners track the latest geometry with three or more grips', () => {
  const driver = createDesktopRig();
  const patrol = createPatrol({ area, random: () => .8, speedFor: () => 120 });
  const base = { id:'window', foreground:true, x:700, y:650, width:490, height:500 };
  let reached = false;
  let sawWindowCorner = false;
  for (let i=0;i<120*65;i++) {
    const window = { ...base, x:base.x+Math.cos(i*.017)*14, y:base.y+Math.sin(i*.017)*19 };
    const view = patrol.step(i*dt*1000,dt,[window]);
    const animation = driver.step(view,dt);
    if (view.state === 'fall') assert.equal(animation.rig.limbs.filter(limb=>limb.planted).length,0);
    if (view.mode === 'WINDOW') {
      reached = true;
      sawWindowCorner ||= view.state === 'turn';
      verify(animation,windowSurfaces(window,area));
    }
  }
  assert.ok(reached && sawWindowCorner);
});

test('crawl stays low and turns through a frontal view before moving back', () => {
  const driver = createDesktopRig();
  const patrol = createPatrol({ area, random: () => .1 });
  const edges = perimeter(area);
  let previous;
  let frontal = false;
  let turned = false;
  for (let i=0;i<120*15;i++) {
    const view = patrol.step(i*dt*1000,dt);
    const pose = driver.step(view,dt);
    const { rig, toWorld } = pose;
    verify(pose,edges);
    const head = toWorld(rig.spine[5].position);
    const hips = toWorld(rig.spine[0].position);
    if (previous) assert.ok(gap(previous,head)<1,'Head crosses the shoulders gradually');
    previous = head;
    if (view.state === 'turn') {
      frontal ||= Math.abs(head.x-hips.x)<1 && Math.abs(rig.view.yaw)<.02;
    } else {
      assert.ok((head.x-hips.x)*view.direction>0);
      assert.ok(rig.spine[0].position.y<51);
      turned ||= view.direction<0;
    }
  }
  assert.ok(frontal && turned);
});

test('rotated branch supports stretching, scratching, yawning, sleep and waking', () => {
  const driver = createDesktopRig();
  const patrol = createPatrol({ area, random: () => .5 });
  const branch = { id:'oak', start:{x:440,y:400}, end:{x:555,y:430} };
  const midpoint = {x:498,y:415};
  patrol.setBranches([branch]);
  patrol.hold(midpoint);
  patrol.release(midpoint);
  const visited = new Set();
  let woke = false;
  let previous = [];
  for (let i=0;i<120*80;i++) {
    const now = i*dt*1000;
    const view = patrol.step(now,dt);
    assert.equal(view.edge.id,'oak');
    const pose = driver.step(view,dt);
    const { rig, toWorld } = pose;
    const count = verify(pose,[view.edge]);
    const current = rig.limbs.map(limb=>limb.planted && toWorld(limb.contact.point));
    for (const [j,point] of current.entries()) {
      if (point && previous[j]) assert.ok(gap(point,previous[j])<.001);
    }
    previous = current;
    if (view.state==='travel') {
      assert.ok(rig.spine[0].position.y>85);
      visited.add('hang');
    }
    if (count===3 && ['stretch','scratch'].includes(view.gesture)) visited.add(view.gesture);
    if (rig.view.yawn>.9) visited.add('yawn');
    if (rig.view.curl>.95 && !woke) {
      assert.equal(view.state,'sleep');
      assert.ok(rig.view.blink>.95);
      assert.equal(count,4);
      patrol.wake(now);
      assert.equal(patrol.snapshot().state,'pause');
      woke=true;
    } else if (woke && rig.view.curl===0) visited.add('awake');
    if (visited.size===5) break;
  }
  assert.deepEqual(visited,new Set(['hang','stretch','scratch','yawn','awake']));
});
