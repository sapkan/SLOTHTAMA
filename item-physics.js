(() => {
  function createItemPhysics() { return { step(dt,items,area) {} }; }
  const api = { createItemPhysics };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothItemPhysics = api;
})();
