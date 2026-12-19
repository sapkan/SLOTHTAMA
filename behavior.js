(() => {
  function createBehavior({random, save}) {
    return { step(dt,context) {}, signal(type,point) {}, snapshot() {} };
  }
  const api = { createBehavior };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothBehavior = api;
})();
