(() => {
  // Packaged overrides are optional. The default voice is a short filtered
  // wooden tap with a quieter second resonance on purchases.
  let context,
    lastHover = -Infinity;
  const samples = new Map();
  const key = location.protocol === 'file:' ? 'silent' : 'slothy-demo-muted';
  let muted = false;
  try {
    const previous = localStorage.getItem(key);
    const legacy = previous === null && key !== 'silent' ? localStorage.getItem('silent') : null;
    muted = (previous ?? legacy) === 'true';
    if (legacy !== null) localStorage.setItem(key, String(muted));
  } catch {
    // In a restricted frame the preference lasts for the current session.
  }
  function play(type) {
    if (muted || !window.AudioContext) return;
    const now = performance.now();
    if (type === 'hover' && now - lastHover < 95) return;
    if (type === 'hover') lastHover = now;
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
    const rate = 0.95 + Math.random() * 0.1;
    const sample = samples.get(type);
    if (sample?.readyState >= 2) {
      sample.volume = 0.12;
      sample.playbackRate = rate;
      sample.currentTime = 0;
      sample.play().catch(() => {});
      return;
    }
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 940;
    filter.connect(context.destination);
    for (const offset of type === 'purchase' ? [0, 0.095] : [0]) {
      const t = context.currentTime + offset;
      const voice = context.createOscillator();
      const gain = context.createGain();
      voice.type = 'triangle';
      const hz = ({ hover: 345, tab: 495, purchase: 530 }[type] || 400) * rate * (offset ? 1.5 : 1);
      voice.frequency.setValueAtTime(hz, t);
      voice.frequency.exponentialRampToValueAtTime(hz * 0.68, t + 0.052);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(type === 'hover' ? 0.011 : 0.03, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      voice.connect(gain).connect(filter);
      voice.start(t);
      voice.stop(t + 0.14);
    }
  }
  globalThis.SlothAudio = {
    play,
    get muted() {
      return muted;
    },
    toggle() {
      muted = !muted;
      try {
        localStorage.setItem(key, String(muted));
      } catch {}
    },
    configure(files) {
      for (const [name, path] of Object.entries(files)) samples.set(name, new Audio(path));
    },
  };
})();
