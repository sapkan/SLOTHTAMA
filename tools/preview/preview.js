(async () => {
  'use strict';
  const $=id=>document.getElementById(id);
  const all=selector=>Array.from(document.querySelectorAll(selector));
  const canvas=$('animal');
  const ctx=canvas.getContext('2d');
  const items=await fetch('items.json').then(r=>r.json());
  const bark=SlothShop.paintItem(document,items.find(item=>item.id==='oak-branch'));
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const {tools,needs,normalize,colors,tend}=SlothWellness;
  const save={settings:SlothBehavior.defaultSettings,stats:{energy:90,hunger:30,affection:55}};
  const equips={};
  let world,wellness,feedback,pose,point,stage,perch,scale,selected,drag,debug=false,previous=0;
  let dye='Original';
  const logo=$('logo').getContext('2d');
  logo.setTransform(1.52,0,0,-1.52,60,60);
  SlothPortrait.draw(logo,{view:{yaw:0,pitch:0,blink:0,curl:0,yawn:0},spine:Array.from({length:6},()=>({position:{x:0,y:0}}))},
    {d:{x:1,y:0},n:{x:0,y:-1},reducedMotion:true});

  // The web preview borrows the desktop simulation, with an enlarged
  // logical viewport. No purchases, disk writes or desktop IPC occur.
  function resize() {
    const width=canvas.clientWidth, height=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio); canvas.height=Math.round(height*ratio);
    scale=Math.min(width/300,height/220);
    stage={x:0,y:0,width:width/scale,height:height/scale-20};
    perch={x:stage.width/2,y:stage.height*.35};
    if (!world) world=SlothPhysics.createWorld({area:stage,save});
    else world.setArea(stage);
    const half=122*(.86-.14);
    world.setBranches([{id:'oak',start:{x:perch.x-half,y:perch.y},end:{x:perch.x+half,y:perch.y}}]);
  }
  function place(mode,initial=false) {
    const p=mode==='branch' ? perch : {x:perch.x,y:stage.height*(mode==='ground'?.96:.49)};
    world.hold(p);
    if(mode!=='carry') world.release(p);
    if(initial) {
      world.advance(1,{save});
      pose=world.advance(1,{save});
    }
  }
  function render(now) {
    if(now-previous<32) return requestAnimationFrame(render);
    const seconds=Math.min((now-previous)/1000,.12);
    previous=now;
    pose=world.advance(seconds,{save,cursor:point,reducedMotion:motion.matches})||pose;
    const {n,d,rig,route,point:origin}=pose;
    const mode=route.state==='held'?'carry':route.edge.kind==='branch'?'branch':route.edge.kind==='floor'?'ground':'';
    for (const button of modes) {
      const pressed=String(mode===button.dataset.place);
      if(button.getAttribute('aria-pressed')!==pressed) button.setAttribute('aria-pressed',pressed);
    }
    ctx.resetTransform();
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const zoom=canvas.width/stage.width;
    ctx.scale(zoom,zoom);
    // Extend hardwood beyond the contact interval. Its underside is
    // exactly the same fractional rail as the desktop branch.
    ctx.drawImage(bark,perch.x-122,perch.y-45*.76,244,45);
    ctx.translate(origin.x,origin.y);
    const size=SlothDesktopRig.SCALE;
    ctx.transform(d.x*size,d.y*size,n.x*size,n.y*size,0,0);
    SlothArt.draw(ctx,rig,{n,d,debug,time:pose.time,kind:route.edge.kind,state:route.state,
      intent:pose.intent,reducedMotion:motion.matches,equipped:equips,dye,wellness,feedback});
    requestAnimationFrame(render);
  }

  function local(event) {
    const box=canvas.getBoundingClientRect();
    return {x:(event.clientX-box.left)/scale,y:(event.clientY-box.top)/scale};
  }
  function hit(event) {
    if (!pose) return false;
    const p=local(event);
    return [...pose.rig.spine,...pose.rig.limbs.flatMap(l=>[l.end,l.hinge])].some(b=>{
      const anchor=pose.toWorld(b.position);
      return Math.hypot(p.x-anchor.x,p.y-anchor.y)<26;
    });
  }
  function describe(text) {
    $('message').textContent=text;
  }
  const buttons={};
  function kit() {
    const jobs=needs(wellness);
    const captions={
      brush:jobs.brush ? jobs.brush===1 ? '1 leaf' : jobs.brush+' leaves' : 'Tidy',
      cloth:jobs.cloth ? jobs.cloth===1 ? '1 spot' : jobs.cloth+' spots' : 'Clean',
      water:jobs.water ? 'Offer a sip' : 'Hydrated',
      medicine:jobs.medicine ? 'Sniffles' : wellness.recoveringUntil ? 'Resting' : 'Healthy',
    };
    for(const [id,button] of Object.entries(buttons)) {
      button.disabled=!jobs[id];
      button.setAttribute('aria-pressed',String(selected===id));
      button.querySelector('small').textContent=captions[id];
    }
    $('health').textContent=jobs.medicine?'Sniffles':wellness.recoveringUntil?'Recovering':'Bond '+wellness.bond;
    canvas.style.cursor=selected ? SlothTending.cursor(selected) : '';
  }
  function choose(tool) {
    selected=tool;
    describe(tool ? tools[tool].prompt+'. Tap the sloth to use it.' : 'Select a tool, then tap the sloth.');
    kit();
  }
  function use() {
    const tool=selected;
    tend(wellness,tool,Date.now());
    world.signal(tool,point);
    SlothAudio.play('tap');
    const left=needs(wellness)[tool];
    feedback={start:performance.now(),tool,index:left};
    if (!left) selected=null;
    kit();
    describe(left ? 'One down. '+left+' more to go.' : tools[tool].done+' +1 bond');
    if (tool==='medicine') setTimeout(()=>{
      if(wellness.recoveringUntil<=Date.now()) {
        wellness.recoveringUntil=0;
        kit();
      }
    },SlothWellness.RECOVERY+50);
  }
  for(const [id,tool] of Object.entries(tools)) {
    const b=document.createElement('button');
    b.append(SlothTending.icon(id),tool.label,document.createElement('small'));
    b.onclick=()=>choose(id===selected ? null : id);
    buttons[id]=b;
    $('tools').append(b);
  }
  SlothTending.bind(canvas,()=>selected,use,hit);
  canvas.addEventListener('pointerdown',event=>{
    if (event.button!==0 || !hit(event) || drag) return;
    point=local(event);
    drag={start:point,id:event.pointerId};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    point=local(event);
    if (drag?.id!==event.pointerId) return;
    if(Math.hypot(point.x-drag.start.x,point.y-drag.start.y)>3) drag.active=true;
    if(drag.active) world.hold(point);
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(name,event=>{
    if (event.pointerId!==drag?.id) return;
    if(drag.active) world.release(point);
    else if(name==='pointerup') world.signal('pet',point);
    drag=null;
  });
  const modes=all('[data-place]');
  for(const button of modes) button.onclick=()=>place(button.dataset.place);
  for(const button of all('[data-action]')) button.onclick=()=>{
    choose(null);
    const action=button.dataset.action;
    if (action==='feed') {wellness.leaves=Math.min(3,wellness.leaves+1);kit();}
    if (pose.route.state==='held') place('ground');
    world.signal(action,point);
    describe({pet:'A little love goes a long way.',feed:'A snack of young leaves.',nap:'Settling in for a nap…'}[action]);
  };
  $('sniffles').onclick=()=>{
    wellness.strain=1;
    wellness.recoveringUntil=0;
    choose('medicine');
  };
  for(const button of all('[data-pane]')) button.onclick=()=>{
    choose(null);
    for(const option of all('[data-pane]')) {
      option.setAttribute('aria-pressed',String(option===button));
      $(option.dataset.pane).hidden=option!==button;
    }
  };
  function rack() {
    const category=$('category').value;
    $('rack').replaceChildren();
    $('dyes').hidden=category!=='outfit';
    for(const item of items.filter(i=>i.slot===category)) {
      const button=document.createElement('button');
      const price=document.createElement('small');
      price.textContent=item.price.toLocaleString()+' coins';
      button.append(SlothAccessories.icon(item),item.name,price);
      button.setAttribute('aria-pressed',String(equips[item.slot]===item.id));
      button.title=item.description;
      button.onclick=()=>{
        if (equips[item.slot]===item.id) delete equips[item.slot];
        else equips[item.slot]=item.id;
        for(const b of $('rack').children) b.setAttribute('aria-pressed',String(b===button&&!!equips[item.slot]));
      };
      $('rack').append(button);
    }
  }
  for(const [id,label] of Object.entries({outfit:'Outfits',hat:'Headwear',eyes:'Eyewear',scarf:'Neckwear',held:'Held items',aura:'Auras',habitat:'Habitats'})){
    $('category').add(new Option(label,id));
  }
  for (const color of colors) {
    const button=document.createElement('button');
    button.style.backgroundColor=color.value;
    button.title=color.name;
    button.setAttribute('aria-label',color.name);
    button.onclick=()=>{
      dye=color.name;
      if(!equips.outfit) {equips.outfit='moss-knit';rack();}
      for(const b of $('dyes').children) b.textContent=b===button?'✓':'';
    };
    $('dyes').append(button);
  }
  $('category').onchange=rack;
  $('bones').onclick=()=>{
    debug=!debug;
    $('bones').setAttribute('aria-pressed',String(debug));
  };
  $('restart').onclick=()=>location.reload();
  function volume(){
    $('sound').setAttribute('aria-pressed',String(SlothAudio.muted));
    $('sound').title=SlothAudio.muted?'Unmute sound':'Mute sound';
    $('sound').setAttribute('aria-label',$('sound').title);
  }
  $('sound').onclick=()=>{SlothAudio.toggle();volume();};
  document.addEventListener('click',event=>{if(event.target.closest('button')) SlothAudio.play('tap');});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')choose(null);});
  wellness=normalize();
  save.wellness=wellness;
  $('dyes').firstElementChild.textContent='✓';
  volume();
  kit();
  rack();
  resize();
  place('branch',true);
  new ResizeObserver(resize).observe(canvas);
  requestAnimationFrame(render);
})();
