(() => {
  'use strict';

  const HOUR = 3600000;
  const RECOVERY = 60000;
  const colors = [
    { name:'Original', value:'#c39265', unlock:0 },
    { name:'Sage', value:'#739778', unlock:0 },
    { name:'Ocean', value:'#487b9b', unlock:0 },
    { name:'Rose', value:'#c67874', unlock:3 },
    { name:'Mulberry', value:'#79597f', unlock:10 },
    { name:'Honey', value:'#d59936', unlock:24 },
  ];
  const tools = {
    brush: { label:'Brush', prompt:'Brush away a leaf', done:'All brushed out.' },
    cloth: { label:'Washcloth', prompt:'Wipe away a spot', done:'Clean and cozy.' },
    water: { label:'Water', prompt:'Offer a sip', done:'That hit the spot.' },
    medicine: { label:'Medicine', prompt:'Give medicine', done:'Resting now. Thank you.' },
  };
  function clean(value,max,fallback=0) {
    return Number.isFinite(value) ? Math.max(0,Math.min(max,value)) : fallback;
  }
  function normalize(data) {
    return {
      leaves:Math.floor(clean(data?.leaves,3,2)), spots:Math.floor(clean(data?.spots,3,1)),
      leafTime:clean(data?.leafTime,1), spotTime:clean(data?.spotTime,1),
      thirst:clean(data?.thirst,100,42), strain:clean(data?.strain,1),
      recoveringUntil:Math.floor(clean(data?.recoveringUntil,Number.MAX_SAFE_INTEGER)),
      bond:Math.floor(clean(data?.bond,1000000)),
    };
  }

  // A full coat or severe thirst must persist for another 90 minutes
  // before sniffles set in. No loss of items, coins or bond while away.
  // Integrate from the instant a threshold is crossed, including offline.
  function advance(w, start, now, weather) {
    const hours = (now-start)/HOUR;
    if (hours<=0) return;
    const leafRate = 2;
    const spotRate = weather==='rain' ? 2 : 1;
    const waterRate = weather==='sunny' ? 30 : 22;
    const fullCoat = Math.max((3-w.leaves-w.leafTime)/leafRate,(3-w.spots-w.spotTime)/spotRate);
    const thirsty = (90-w.thirst)/waterRate;
    const safe = clean(Math.max((w.recoveringUntil-start)/HOUR,Math.min(fullCoat,thirsty)),hours);
    if (w.strain<1) w.strain=Math.min(1,Math.max(0,w.strain-safe)+(hours-safe)/1.5);
    if (now>=w.recoveringUntil) w.recoveringUntil=0;
    w.thirst=Math.min(100,w.thirst+hours*waterRate);
    w.leafTime+=hours*leafRate;
    w.spotTime+=hours*spotRate;
    w.leaves=Math.min(3,w.leaves+Math.floor(w.leafTime));
    w.spots=Math.min(3,w.spots+Math.floor(w.spotTime));
    w.leafTime%=1;
    w.spotTime%=1;
  }

  function needs(w) {
    return {brush:w.leaves, cloth:w.spots, water:Number(w.thirst>=25), medicine:Number(w.strain>=1)};
  }
  function tend(w, tool, now) {
    if (!Object.hasOwn(tools,tool) || !needs(w)[tool]) throw new Error('That tool is not needed right now.');
    switch (tool) {
      case 'brush': w.leaves--; w.leafTime=0; break;
      case 'cloth': w.spots--; w.spotTime=0; break;
      case 'water': w.thirst=0; break;
      case 'medicine':
        w.strain=0;
        w.recoveringUntil=now+RECOVERY;
        break;
    }
    if (!needs(w)[tool]) w.bond=Math.min(1000000,w.bond+1);
  }
  const api={colors, tools, normalize, advance, needs, tend, RECOVERY};
  if (typeof module==='object') module.exports=api;
  else globalThis.SlothWellness=api;
})();
