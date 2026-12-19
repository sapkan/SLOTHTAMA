const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('./physics');
const C = require('./config');
const {initialSave} = require('./stats');
const area={x:0,y:0,width:1920,height:1080};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const radians=degrees=>degrees*Math.PI/180;
function seeded(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}
test('quaternion paths cross the signed-angle seam and respect double cover',()=>{
  const q = F.quat(radians(179));
  const end = F.quat(radians(-179));
  const mid = F.slerp(q,end,.5);
  assert.ok(Math.abs(F.angleBetween(q,mid)-radians(1))<1e-10);
  const opposite = {w:-q.w,z:-q.z};
  assert.ok(Math.abs(F.angleBetween(q,F.slerp(q,opposite,.8)))<1e-10);
});

test('20,000 seeded ticks bound transfers, gravity, turn rate, grip and head motion', t=>{
  const random=seeded(3490);
  const save=initialSave(7);
  const world=F.createWorld({area,random,save});
  const branch={id:'oak',start:{x:780,y:390},end:{x:930,y:435}};
  world.setBranches([branch]);
  const states=new Set();
  let previous;
  const max={speed:0,spin:0,roll:0,accel:0,limb:0};
  const spots=[{x:1740,y:30},{x:1920,y:555},{x:814,y:400},{x:420,y:570},{x:0,y:350}];
  for(let i=0;i<20000;i++) {
    const j=i%1350;
    if (j===10) world.hold(spots[Math.floor(i/1350)%spots.length]);
    if (j===100) world.release(spots[Math.floor(i/1350)%spots.length]);
    if (i>7000 && i%193===0) {
      const p={x:random()*1920,y:random()*1080};
      world.hold(p);
      if (random()<.65) world.release(p);
    }
    if (i>7000 && i%193===37) world.release({x:random()*1920,y:random()*1080});
    if (i%509===0) world.signal(['pet','approach','item','feed'][i%4],spots[i%5]);
    if (i%751===0) world.hold({x:Infinity,y:NaN});
    if (i%963===0) world.setBranches(random()<.8 ? [branch] : []);
    world.advance(F.STEP,{save});
    const p=world.snapshot();
    states.add(p.support);
    const label=i+' '+p.support;
    assert.ok(p.worldUp,label);
    const ground=['floor','window-top'].includes(p.route.edge.kind);
    assert.ok(p.speed<=(ground?C.MAX_GROUND_BLPS:C.MAX_TREE_BLPS)*C.BODY_LENGTH+1e-6,label);
    if (['ON_GROUND','HANGING_BELOW','VERTICAL_CLIMB','CURLED_REST'].includes(p.support)) {
      assert.ok(p.grips>=3,label);
      for(const limb of p.rig.limbs) if(limb.contact) {
        const grip=p.toWorld(limb.contact.point);
        assert.ok(p.route.surfaces.some(s=>distance(grip,s.point(s.project(grip)))<.01),label);
        assert.ok(distance(limb.target,limb.end.position)<.04,label);
      }
    }
    for (const node of [...p.rig.spine,...p.rig.limbs.flatMap(l=>[l.hinge,l.end,l.shoulder])]) {
      assert.ok(Number.isFinite(node.position.x+node.position.y),label);
    }
    if (previous) {
      max.speed=Math.max(max.speed,distance(previous.point,p.point)/F.STEP);
      max.accel=Math.max(max.accel,distance(p.velocity,previous.velocity)/F.STEP);
      max.spin=Math.max(max.spin,Math.abs(F.angleBetween(previous.orientation,p.orientation))/F.STEP);
      max.roll=Math.max(max.roll,Math.abs(previous.rig.view.roll-p.rig.view.roll)/F.STEP);
      max.limb=Math.max(max.limb,...p.rig.limbs.map((l,k)=>distance(p.toWorld(l.end.position),previous.toWorld(previous.rig.limbs[k].end.position))));
      assert.ok(max.speed<=C.MAX_CARRY_SPEED+.0001,label);
      assert.ok(max.accel<=C.MAX_ACCELERATION+.0001,label);
      assert.ok(max.spin<=C.MAX_SPIN+.0001,label);
      assert.ok(Math.abs(previous.spin-p.spin)<=C.MAX_ANGULAR_ACCEL*F.STEP+1e-8,label);
      assert.ok(max.roll<=C.MAX_HEAD_RATE+.0001,label);
    }
    previous=p;
  }
  t.diagnostic(JSON.stringify(max));
  for(const state of ['ON_GROUND','HELD','FALLING','VERTICAL_CLIMB','HANGING_BELOW']) assert.ok(states.has(state),state);
  world.hold({x:600,y:450});
  world.release({x:600,y:450});
  for(let i=0;i<4;i++) world.advance(1);
  assert.equal(world.snapshot().support,'ON_GROUND');
});

test('fixed-step state agrees across frame rates, sleep and wake keep face upright',()=>{
  const save=initialSave(1);
  save.stats.energy=6;
  const outcomes=[24,60].map(fps=>{
    const world=F.createWorld({area,save,random:seeded(10)});
    let sleep=false, awake=false;
    for(let i=0;i<35*fps;i++) {
      if (i===23*fps) world.signal('pet');
      const p=world.advance(1/fps,{save});
      assert.ok(p.worldUp);
      sleep ||= p.support==='CURLED_REST' && p.intent.activity==='sleep';
      awake ||= sleep && p.intent.activity==='wake';
    }
    assert.ok(sleep && awake);
    return world.snapshot().rig.spine.map(p=>p.position);
  });
  assert.deepEqual(outcomes[0],outcomes[1]);
});

test('an isolated perch connects to the ground and back without a free fall',()=>{
  const {createPatrol}=require('./patrol');
  const route=createPatrol({area,random:seeded(2)});
  const perch={id:'oak',start:{x:320,y:850},end:{x:480,y:865}};
  const hand={x:413,y:860};
  route.setBranches([perch]);
  route.hold(hand);
  route.release(hand);
  let weekly=true;
  const visited=[];
  for(let i=0;i<1800;i++) {
    const v=route.step(i*100,.1,[],{speed:8,weekly,sign:weekly===true ? 1 : -1});
    assert.notEqual(v.state,'fall');
    assert.ok(Number.isFinite(v.d.x+v.n.y));
    if(v.edge.id!==visited.at(-1)) visited.push(v.edge.id);
    if(v.edge.kind==='floor' && v.distance>56) weekly='return';
    if(weekly==='return' && v.edge.kind==='branch') weekly=false;
    if(!weekly && !v.trip) break;
  }
  assert.deepEqual(visited,['oak','vine','vine-floor','vine','oak']);
});
