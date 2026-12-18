(() => {
  'use strict';
  const RAD = Math.PI / 180;
  const STEP = 1 / 120;
  const mix = (a,b,t) => a+(b-a)*t;
  const add = (a,b) => ({x:a.x+b.x,y:a.y+b.y});
  const sub = (a,b) => ({x:a.x-b.x,y:a.y-b.y});
  const mul = (a,k) => ({x:a.x*k,y:a.y*k});
  const length = a => Math.hypot(a.x,a.y);
  const unit = a => mul(a,1/(length(a)||1));
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  function forwardLimb(root, heading, flexion, upper, lower) {
    const joint=add(root,{x:upper*Math.cos(heading),y:upper*Math.sin(heading)});
    const angle=heading+flexion;
    return {joint,end:add(joint,{x:lower*Math.cos(angle),y:lower*Math.sin(angle)})};
  }

  // Flexion is zero for a straight limb; the side argument selects its bend plane.
  function solveIK(root, target, upper, lower, side, limits) {
    const delta = sub(target,root);
    const direction = length(delta) > 1e-8 ? unit(delta) : {x:0,y:-1};
    const atFlexion = f => Math.sqrt(upper*upper+lower*lower+2*upper*lower*Math.cos(f));
    const distance = clamp(length(delta),atFlexion(limits[1]),atFlexion(limits[0]));
    const along = (upper*upper-lower*lower+distance*distance)/(2*distance);
    const across = Math.sqrt(Math.max(0,upper*upper-along*along));
    const joint = add(root,add(mul(direction,along),mul({x:-direction.y,y:direction.x},side*across)));
    const flexion=Math.acos(clamp((distance*distance-upper*upper-lower*lower)/(2*upper*lower),-1,1));
    const heading=Math.atan2(joint.y-root.y,joint.x-root.x);
    return { ...forwardLimb(root,heading,-side*flexion,upper,lower), heading, flexion };
  }

  function node(name,parent,x,y) {
    return {name,parent,position:{x,y},rotation:0,velocity:0};
  }

  // Rest grips are in the same local units as the skeleton. The near/far
  // offset keeps the two sets of hooks readable in profile.
  const specs = [
    {id:'far rear', fore:false, far:true, side:1, offset:-42, upper:73, lower:70},
    {id:'far front', fore:true, far:true, side:-1, offset:125, upper:96, lower:94},
    {id:'near rear', fore:false, far:false, side:1, offset:-104, upper:73, lower:70},
    {id:'near front', fore:true, far:false, side:-1, offset:74, upper:96, lower:94},
  ];

  function createRig(random = Math.random) {
    const pelvis = node('Pelvis',null,-55,43);
    const spine = [pelvis];
    const rest = [[-23,46],[10,47],[42,45],[67,48],[94,52]];
    const names = ['Lower spine','Mid spine','Upper spine','Neck','Head'];
    for (const [i,name] of names.entries()) {
      spine.push(node(name,spine.at(-1),...rest[i]));
    }
    const links = [32,33,32,26,27];
    const particles = spine.map(joint => ({...joint.position,old:{...joint.position}}));
    const limbs = specs.map(spec => {
      const root = node(spec.fore?'Clavicle':'Hip',spine[spec.fore?3:0],0,0);
      const shoulder = node(spec.fore?'Shoulder':'Thigh',root,0,0);
      const upperBone = spec.fore ? node('Upper arm',shoulder,0,0) : shoulder;
      const hinge = node(spec.fore?'Elbow':'Knee',upperBone,0,0);
      const lowerBone = node(spec.fore?'Forearm':'Shin',hinge,0,0);
      const end = node(spec.fore?'Wrist':'Ankle',lowerBone,0,0);
      const claws = Array.from({length:3},(_,i)=>node('Hook claw '+(i+1),end,0,0));
      return {...spec,root,shoulder,upperBone,hinge,lowerBone,end,claws,
        limits:spec.fore?[12*RAD,146*RAD]:[18*RAD,143*RAD],
        wristLimit:(spec.fore?72:58)*RAD,target:{x:spec.offset,y:0},
        planted:false,wrist:0,wristVelocity:0};
    });
    for (const limb of limbs) {
      const angle=limb.limits[0];
      limb.maxReach=Math.hypot(limb.upper+limb.lower*Math.cos(angle),limb.lower*Math.sin(angle));
    }
    let clock = 0;
    let bodyX = 0;
    let bodyVX = 0;
    let bodyY = 43;
    let bodyVY = 0;
    let blinkAt = 3.5;
    let blink = 0;
    let yaw = .55;
    let yawVelocity = 0;
    let pitch = 0;
    let pitchVelocity = 0;
    let impact = 0;
    let breath = 0;
    let curl = 0;
    let yawn = 0;
    let activity = 'crawl';
    let profile = 1;
    let suspension = 0;
    let initialized = false;

    function updateSpine(dt, depth, sway, reducedMotion) {
      const movement = reducedMotion ? 0 : 1-curl*.92;
      const restX = movement*Math.sin(clock*.63)*1.8+sway;
      bodyVX += ((restX-bodyX)*18-bodyVX*7.5)*dt;
      bodyX += bodyVX*dt;
      const restY = depth + movement*(impact*1.6+Math.sin(clock*.65)*.9);
      bodyVY += ((restY-bodyY)*17-bodyVY*7.8)*dt;
      bodyY += bodyVY*dt;
      // In suspension the hind legs keep the hips nearer the branch.
      // Let the shoulders hang lower on the longer upper limbs.
      const slope = suspension*suspension*(1-curl*.6);
      const anchor = {x:bodyX-55,y:bodyY-11*slope};
      // The belly settles near the floor, but gravity bows the lumbar
      // region down from the hooks during suspension. Sleep tucks the chin.
      const sag = 13*suspension;
      const arch = (1-suspension)*10*curl;
      const guides = [
        [0,0], [32,3+sag*.7+arch+slope*9], [65,4+sag+arch+slope*17], [97,2+sag*.4+slope*24],
        [122-4*curl,5-8*suspension+slope*24+pitch*12-13*curl],
        [149-13*curl,9-15*suspension+slope*21+pitch*24-23*curl]
      ];
      if (!initialized) {
        for (const [i,p] of particles.entries()) {
          p.x = anchor.x+guides[i][0];
          p.y = anchor.y+guides[i][1];
          p.old = {x:p.x,y:p.y};
        }
        initialized = true;
      }
      particles[0].x = anchor.x;
      particles[0].y = anchor.y;
      for (let i=1;i<particles.length;i++) {
        const p = particles[i];
        const current = {x:p.x,y:p.y};
        const guide = guides[i];
        const lag = bodyVX*i*.016;
        p.x += (p.x-p.old.x)*.90+(anchor.x+guide[0]-lag-p.x)*43*dt*dt;
        p.y += (p.y-p.old.y)*.90+((anchor.y+guide[1]-p.y)*43+18*suspension)*dt*dt;
        p.old = current;
      }
      for (let pass=0;pass<5;pass++) for (let i=1;i<particles.length;i++) {
        const a=particles[i-1], b=particles[i];
        const delta=sub(b,a);
        let angle=Math.atan2(delta.y,delta.x);
        const guideAngle=Math.atan2(guides[i][1]-guides[i-1][1],guides[i][0]-guides[i-1][0]);
        const previousAngle=i>1 ? Math.atan2(a.y-particles[i-2].y,a.x-particles[i-2].x) : guideAngle;
        const limit=i>=4?29*RAD:44*RAD;
        angle=clamp(angle,previousAngle-limit,previousAngle+limit);
        angle=clamp(angle,guideAngle-limit,guideAngle+limit);
        const correction=sub(add(a,{x:Math.cos(angle)*links[i-1],y:Math.sin(angle)*links[i-1]}),b);
        const share=i===1?0:.19;
        b.x+=correction.x*(1-share); b.y+=correction.y*(1-share);
        a.x-=correction.x*share; a.y-=correction.y*share;
      }
      for (let i=0;i<spine.length;i++) {
        const p=particles[i];
        // Project the turn through a frontal view, preserving full link
        // lengths in the underlying spine even at mid-turn.
        const tuck = i<3 ? 0 : (i-2)*curl*.11;
        spine[i].position={x:p.x*profile*(1-tuck),y:p.y+curl*(i===5 ? 16 : 0)};
        if (i) spine[i].rotation=Math.atan2(p.y-particles[i-1].y,p.x-particles[i-1].x);
      }
    }

    function limbRoot(limb) {
      const body = spine[limb.fore?3:0].position;
      const along = limb.fore ? (limb.far?8:1) : (limb.far?10:-5);
      return add(body,{x:along*profile,y:limb.far?-7:2});
    }

    function translateBody(error) {
      bodyX+=error.x;
      bodyY+=error.y;
      for (const [i,joint] of spine.entries()) {
        joint.position=add(joint.position,error);
        const p=particles[i];
        p.x+=error.x;
        p.y+=error.y;
        p.old=add(p.old,error);
      }
    }

    function resolveReach() {
      // An out-of-plane bend can shorten a projected limb, but cannot
      // increase its reach. Move the spine only for overextended grips.
      for (let pass=0;pass<24;pass++) {
        let maxError=0;
        for (const limb of limbs) {
          if (!limb.planted && !limb.reaching) continue;
          const delta=sub(limb.target,limbRoot(limb));
          const excess=length(delta)-limb.maxReach;
          if (excess>.001) {
            translateBody(mul(unit(delta),excess));
            maxError=Math.max(maxError,excess);
          }
        }
        if (maxError<.001) return;
      }
    }

    function projectLimb(limb,root) {
      // The forearms splay out of the drawing plane while crawling. Solve
      // analytically in the bend plane, then project the elbow or knee.
      const delta=sub(limb.target,root);
      const span=length(delta);
      const {upper,lower,limits}=limb;
      const minReach = Math.hypot(upper+lower*Math.cos(limits[1]),lower*Math.sin(limits[1]));
      const reach=clamp(span,minReach,limb.maxReach);
      const along=(upper*upper-lower*lower+reach*reach)/(2*reach);
      const across=Math.sqrt(Math.max(0,upper*upper-along*along));
      const crawl=Math.tanh(delta.x/28)*.46;
      const lateral = limb.far ? .19 : limb.fore ? .63 : .69;
      const bend=mix(crawl,limb.side*lateral*profile,suspension);
      const normal=mul({x:-delta.y,y:delta.x},1/Math.hypot(span,5));
      const end=span>limb.maxReach ? add(root,mul(delta,reach/span)) : limb.target;
      const joint=add(add(root,mul(sub(end,root),along/reach)),mul(normal,across*bend));
      // The sloth leans on bent elbows on the ground. As the arm
      // reaches, the elbow swings out of plane and the forearm pulls in.
      if (limb.fore) {
        const support=(1-suspension)**2;
        const extension=clamp(delta.x/145,0,1);
        const elbowX=root.x+profile*(-31+extension*55);
        joint.x=mix(joint.x,elbowX,support);
        joint.y=mix(joint.y,18+(limb.far ? 4 : 0)+Math.max(0,end.y-12)*.5,support);
      }
      const flexion=Math.acos(clamp((reach*reach-upper*upper-lower*lower)/(2*upper*lower),-1,1));
      const heading=Math.atan2(joint.y-root.y,joint.x-root.x);
      return {joint,end,flexion,heading};
    }

    function solveLimbs(dt) {
      resolveReach();
      for (const limb of limbs) {
        const root=limbRoot(limb);
        limb.root.position=limb.root.parent.position;
        limb.shoulder.position=root;
        limb.upperBone.position=root;
        const solved=projectLimb(limb,root);
        limb.hinge.position=limb.lowerBone.position=solved.joint;
        limb.end.position=solved.end;
        limb.shoulder.rotation=solved.heading;
        limb.upperBone.rotation=solved.heading;
        limb.hinge.rotation=solved.flexion;
        const forearm=Math.atan2(solved.end.y-solved.joint.y,solved.end.x-solved.joint.x);
        const normal=limb.contact?.normal || limb.reachNormal;
        const hookAngle=normal ? Math.atan2(-normal.y,-normal.x) : -Math.PI/2;
        const desired=hookAngle-forearm;
        const relative=Math.atan2(Math.sin(desired),Math.cos(desired));
        const limit=limb.wristLimit;
        const target=clamp(relative,-limit,limit);
        limb.wristVelocity+=((target-limb.wrist)*28-limb.wristVelocity*11)*dt;
        limb.wrist=clamp(limb.wrist+limb.wristVelocity*dt,-limit,limit);
        limb.end.rotation=limb.wrist;
        const freeAngle=forearm+limb.wrist;
        // Uncurl a little at the top of the arc, matching the supporting
        // normal exactly on release and just before re-attachment.
        const turn=freeAngle-hookAngle;
        limb.handAngle=normal ? hookAngle+Math.atan2(Math.sin(turn),Math.cos(turn))*limb.lift : freeAngle;
        for (const [i,claw] of limb.claws.entries()) {
          claw.position=add(solved.end,{x:(i-1)*5,y:0});
          claw.rotation=limb.handAngle;
        }
      }
    }

    function step(dt, pose) {
      const { targets, depth, sway, gaze, landed, reducedMotion } = pose;
      clock+=dt;
      activity=pose.activity;
      profile=pose.profile;
      suspension=pose.suspension;
      if (!initialized) bodyY=depth;
      curl=pose.curl;
      yawn=reducedMotion ? 0 : pose.yawn;
      for (let i=0;i<limbs.length;i++) {
        const limb=limbs[i];
        const { target, contact }=targets[i];
        if (contact && !limb.planted) impact=.7;
        limb.reaching=targets[i].reaching;
        limb.reachNormal=targets[i].reachNormal;
        limb.lift=targets[i].lift || 0;
        limb.target=target;
        limb.contact=contact;
        limb.planted=Boolean(contact);
      }
      if (landed) impact=1;
      impact*=Math.exp(-dt*5);
      breath=reducedMotion ? 0 : Math.sin(clock*1.15)*(1-.8*curl);
      updateSpine(dt,depth,sway,reducedMotion);
      solveLimbs(dt);
      const head=spine[5].position;
      const look=gaze ? clamp(Math.atan2(gaze.x-head.x,160),-.37,1.1) : .55;
      const pitchGoal=gaze ? Math.atan2(gaze.y-head.y,Math.hypot(gaze.x-head.x,200)) : .02;
      const glance=(activity==='look' || activity==='scratch') ? .05 : .55;
      const idleTurn=reducedMotion ? 0 : .18*Math.sin(clock*.44)+.09*Math.sin(clock*.81);
      const desiredYaw=(mix(glance,look,gaze && !reducedMotion ? .45 : 0)+idleTurn)*(1-curl);
      yawVelocity+=((desiredYaw-yaw)*4-yawVelocity*4.2)*dt;
      yaw+=yawVelocity*dt;
      const desiredPitch=clamp((reducedMotion ? 0 : .48*pitchGoal)+.14*yawn-.22*curl,-.30,.30);
      pitchVelocity+=((desiredPitch-pitch)*5-pitchVelocity*4.4)*dt;
      pitch+=pitchVelocity*dt;
      for (let i=3;i<=5;i++) {
        spine[i].pitch=pitch*[.18,.29,.53][i-3];
        spine[i].yaw=yaw*profile*[.23,.35,.42][i-3];
      }
      if (clock>blinkAt+.8) blinkAt=clock+5+random()*6;
      const eyelids=clock>=blinkAt ? Math.sin(clamp((clock-blinkAt)/.8,0,1)*Math.PI)**2 : 0;
      blink=Math.max(curl,yawn*.85,reducedMotion ? 0 : eyelids);
    }

    return {spine,limbs,step,
      get view(){return {breath,blink,yaw:yaw*profile,pitch,curl,yawn,activity,profile};}};
  }

  const api={STEP,RAD,solveIK,createRig};
  if(typeof module==='object') module.exports=api;
  else globalThis.SlothRig=api;
})();
