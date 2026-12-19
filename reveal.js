(() => {
  const defaults={REVEAL_RADIUS_PX:140,HIDE_RADIUS_PX:190,DWELL_MS:100,GRACE_MS:900,FADE_MS:200,TOUCH_IDLE_MS:8000};
  function createReveal() {return {update(now,event){},nextAt(){},snapshot(){}};}
  const api={createReveal,defaults};
  if (typeof module==='object') module.exports=api;
  else globalThis.SlothReveal=api;
})();
