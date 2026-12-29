// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  const config = typeof module === 'object' ? require('./config') : globalThis.SlothConfig;
  const { TIME_SCALE, STEP_SECONDS } = config;
  const HOUR = 3600 / TIME_SCALE;
  const WEEK = 7 * 24 * HOUR;
  const clamp = value => Math.min(1, Math.max(0, value));
  const point = p => (Number.isFinite(p?.x) && Number.isFinite(p?.y) ? p : undefined);

  // Temperaments are starting points in the same continuous trait space.
  const presets = {
    Curious: {
      sleepiness: 0.12,
      curiosity: 0.98,
      boldness: 0.71,
      affection: 0.66,
      appetite: 0.5,
      playfulness: 0.67,
      tidiness: 0.4,
    },
    Cheerful: {
      sleepiness: 0.07,
      curiosity: 0.68,
      boldness: 0.96,
      affection: 0.98,
      appetite: 0.65,
      playfulness: 0.94,
      tidiness: 0.56,
    },
    Shy: {
      sleepiness: 0.36,
      curiosity: 0.42,
      boldness: 0.09,
      affection: 0.4,
      appetite: 0.42,
      playfulness: 0.27,
      tidiness: 0.9,
    },
    Sleepy: {
      sleepiness: 0.98,
      curiosity: 0.32,
      boldness: 0.43,
      affection: 0.59,
      appetite: 0.32,
      playfulness: 0.19,
      tidiness: 0.38,
    },
  };
  for (const traits of Object.values(presets)) Object.freeze(traits);
  Object.freeze(presets);

  const duration = {
    look: 7,
    sniff: 6,
    blink: 2.8,
    yawn: 4.8,
    nod: 3.8,
    curl: 5.5,
    wake: 5,
    stretch: 7,
    idleReach: 10,
    happy: 5,
    shy: 6,
    scratch: 8,
    rake: 10,
    lick: 6,
    feed: 16,
    bask: 18,
    cling: 17,
    dig: 12,
    move: STEP_SECONDS * 4,
  };
  const defaultSettings = Object.freeze({
    personality: 'Curious',
    baby: true,
    weather: 'mild',
    weekly: false,
    sound: false,
  });
  const weatherOptions = ['mild', 'sunny', 'cold', 'rain'];

  // DNA selects existing gestures. Keep the rig's normalized trait interface.
  function temperament(profile) {
    const t = Object.fromEntries(Object.entries(profile.traits).map(([key, n]) => [key, clamp(n / 100)]));
    return Object.freeze({
      ...t,
      boldness: 0.55 * t.charisma + 0.45 * t.calmness,
      appetite: 1 - 0.7 * t.boujee,
      tidiness: 0.6 * t.boujee + 0.4 * t.clumsiness,
    });
  }

  function createBehavior({ random = Math.random, save } = {}) {
    let settings = save?.settings || defaultSettings;
    let wellness = save?.wellness;
    let dna = save?.dna,
      activeProfile,
      idleNap = false,
      selectedMeal;
    let traits, quirks, speedFactor;
    let activity = 'look',
      reason = '',
      elapsed = 0,
      length = 1;
    let target,
      request,
      whistle = false,
      weekly = false,
      sequence = [];
    let now = 0,
      nextVisit = WEEK,
      lastPet = 0,
      lastCall = -Infinity;
    let lastMove = -Infinity,
      lastReach = 0,
      lastApproach = -Infinity;
    let lastCare = -Infinity,
      careIndex = 0,
      lastMeal = -Infinity;
    let held = false,
      sleeping = false,
      waking = false;
    const drives = {
      energy: (save?.stats?.energy ?? 80) / 100,
      hunger: (save?.stats?.hunger ?? 20) / 100,
      affection: (save?.stats?.affection ?? 30) / 100,
      warmth: 0.66,
      curiosity: 0.65,
      comfort: 0.72,
    };
    // Keep the same individual preferences through a change of temperament.
    const preferenceBits = save?.preferences ?? Math.floor(16 * random());
    const preferences = {
      hand: preferenceBits & 1 ? 'left' : 'right',
      perch: preferenceBits & 2 ? 'oak-branch' : 'moss-cushion',
      plush: preferenceBits & 4 ? 'moss-plush' : 'honey-plush',
      nap: preferenceBits & 8 ? 'tucked' : 'loose',
    };
    function start(name, why, focus, seconds = duration[name]) {
      activity = name;
      elapsed = 0;
      length = seconds;
      reason = why;
      target = point(focus);
      if (name === 'move') lastMove = now;
      if (name === 'reach') {
        lastReach = now;
        length = 13 + quirks.hold;
        if (settings.sound && settings.baby && drives.affection < 0.5 && now - lastCall > 1800) {
          whistle = true;
          lastCall = now;
        }
      }
      if (name === 'feed') lastMeal = now;
    }

    function setTemperament(name) {
      activeProfile = dna?.seed || name;
      traits = dna ? temperament(dna) : presets[name] || presets.Curious;
      speedFactor = 0.65 + 0.22 * traits.curiosity + 0.13 * traits.boldness;
      quirks = Object.freeze({
        ...preferences,
        blinkRate: 0.8 + 0.65 * traits.sleepiness,
        hold: 2 + 3 * traits.affection,
      });
      if (sleeping || waking || weekly || activity === 'feed') return;
      if (traits.sleepiness > 0.8) start('yawn', 'Drowsy after resting');
      else if (traits.boldness < 0.2) start('shy', 'Taking a quiet moment to settle in');
      else if (traits.playfulness > 0.8) start('idleReach', 'Trying out a playful reach');
      else start('sniff', 'Exploring the surroundings');
    }
    setTemperament(settings.personality);

    function signal(type, focus) {
      const focusPoint = point(focus);
      const testCrawl = type === 'playtest-crawl' && focusPoint;
      if (globalThis.petHost?.playtest3D && (type === 'playtest-state' || testCrawl)) {
        const name = testCrawl ? 'move' : focus;
        if (!['sleep', 'reach'].includes(name) && !Object.hasOwn(duration, name)) return;
        sequence = [];
        request = undefined;
        selectedMeal = undefined;
        idleNap = false;
        sleeping = name === 'sleep';
        waking = false;
        if (name === 'wake') wake();
        else if (testCrawl) start(name, 'Preview crawl', focusPoint, config.REVERSE_SECONDS + duration.move);
        else start(name, 'Preview test state', undefined, sleeping ? 30 : duration[name]);
        return;
      }
      if (type === 'presence') {
        if (request?.type === 'idle') request = undefined;
        if (idleNap && sleeping) wake();
        idleNap = false;
        return;
      }
      if (type === 'idle' || type === 'nap') {
        if (type === 'idle' && sleeping) idleNap = true;
        if (!sleeping && request?.type !== 'feed') request = { type };
        return;
      }
      if (['brush', 'cloth', 'medicine', 'water'].includes(type)) {
        lastPet = now;
        drives.affection = clamp(drives.affection + 0.02);
        drives.comfort = clamp(drives.comfort + 0.16);
        // Gentle care does not interrupt a meal or a nap.
        if (!sleeping && !waking && activity !== 'feed' && request?.type !== 'feed') {
          request = { type, focus: focusPoint };
        }
        return;
      }
      if (type === 'groom') {
        lastPet = now;
        drives.affection = clamp(drives.affection + config.PET_AFFECTION / 100);
        drives.comfort = clamp(drives.comfort + 0.34);
        if (!sleeping && !waking && activity !== 'feed' && request?.type !== 'feed')
          request = { type, focus: focusPoint };
        return;
      }
      if (type === 'pet' || type === 'hand' || type === 'feed' || type === 'wake') {
        lastPet = now;
        if (type === 'feed') {
          drives.hunger = Math.max(0, drives.hunger - config.FEED_HUNGER / 100);
          request = { type, focus: focusPoint };
        } else {
          drives.affection = clamp(drives.affection + (type === 'hand' ? 0.35 : 0.16));
          if (request?.type !== 'feed') request = { type: 'pet', focus: focusPoint };
        }
      } else if (['approach', 'item', 'sound'].includes(type)) {
        if (sleeping || waking || request || (type === 'approach' && now - lastApproach < 12)) return;
        if (type === 'approach') lastApproach = now;
        drives.curiosity = clamp(drives.curiosity + 0.22 * traits.curiosity);
        request = { type, focus: focusPoint };
      }
    }

    // A nap and a wake-up are atomic sequences. Gestures run in real seconds;
    // the metabolic clock alone uses the accelerated day.
    function nap(idle = false) {
      idleNap = idle;
      sleeping = true;
      waking = false;
      sequence = ['yawn', 'nod', 'curl', 'sleep'];
      start('blink', idle ? 'Keeping your place' : 'Heavy eyelids');
    }
    function wake() {
      idleNap = false;
      waking = true;
      sleeping = false;
      sequence = ['stretch', 'yawn'];
      drives.energy = Math.max(drives.energy, 0.41);
      start('wake', 'Sleepy after waking');
    }

    function recoveryRate() {
      return 0.79 / (3.45 + 4.55 * traits.sleepiness);
    }
    function metabolism(dt) {
      const hours = dt / HOUR;
      const { sleepiness, appetite, affection, curiosity, tidiness } = traits;
      const recovery = recoveryRate();
      const fatigue = 0.65 / (4.25 - 1.65 * sleepiness);
      const energyRate = activity === 'sleep' ? recovery : sleeping || waking ? 0 : -fatigue;
      drives.energy = clamp(drives.energy + hours * energyRate);
      // Social and food needs use real hours. Left alone, the sloth
      // grazes and settles into companionship instead of losing trust.
      drives.hunger = Math.min(
        config.GRAZE_AT / 100,
        drives.hunger + (((dt / 3600) * config.HUNGER_PER_HOUR) / 100) * (0.75 + appetite * 0.5)
      );
      const resting = 0.3 + 0.1 * affection;
      drives.affection += (resting - drives.affection) * (1 - Math.exp(-dt / 86400));
      const cold = settings.weather === 'cold' || settings.weather === 'rain';
      const warm = ['bask', 'curl', 'sleep', 'cling'].includes(activity);
      const climate = warm ? 0.95 : cold ? 0.08 : settings.weather === 'sunny' ? 0.81 : 0.63;
      drives.warmth += (climate - drives.warmth) * (1 - Math.exp(-hours * 0.85));
      const exploring = ['sniff', 'look', 'move'].includes(activity);
      drives.curiosity = clamp(drives.curiosity + hours * (exploring ? -0.56 : 0.14 + 0.25 * curiosity));
      const grooming = ['lick', 'scratch', 'rake', 'cling'].includes(activity);
      drives.comfort = clamp(drives.comfort + hours * (grooming ? 0.93 : -0.08 - 0.13 * tidiness));
    }

    function choose(context) {
      const { cursor, items = [], kind } = context;
      const { curiosity, boldness, playfulness, affection, tidiness, appetite } = traits;
      const { warmth, comfort, energy, hunger } = drives;
      const recent = now - lastPet;
      const attentionDelay = 300 + 300 * (1 - affection);
      const perch = items.find(item => item.itemId === quirks.perch);
      const plush = settings.baby && items.find(item => item.itemId === quirks.plush);
      const sun = items.find(item => item.itemId === 'sun-patch');
      const cool = settings.weather === 'rain' || settings.weather === 'cold';
      const canMove = now - lastMove > 60 - 20 * curiosity + 70 * (traits.stubbornness || 0);
      const close = item =>
        !point(context.point) || Math.hypot(item.x - context.point.x, item.y - context.point.y) < 85;
      let best = -Infinity,
        choice;
      function consider(name, score, why, focus, seconds) {
        const utility = score + random() * 0.23 - (name === activity ? 0.55 : 0);
        if (utility > best) {
          best = utility;
          choice = [name, why, focus, seconds];
        }
      }
      consider('look', 0.36 + curiosity * 0.17, 'Watching quietly', cursor);
      consider('stretch', 0.34 + (1 - comfort) * 0.27, 'Loosening the shoulders');
      consider('idleReach', 0.16 + playfulness * 0.42, 'Feeling the air');
      consider(
        'sniff',
        0.14 + drives.curiosity * curiosity * 0.65,
        'Following a scent',
        perch || items[0] || cursor
      );
      if (wellness?.moment === 'medicine') consider('sniff', 0.76, 'A little under the weather…');
      if (wellness?.recoveringUntil) consider('blink', 0.94, 'Resting after medicine.');
      if (dna) {
        if (traits.sleepiness > 0.8) consider('yawn', 0.48, 'Five more minutes…');
        if (traits.calmness > 0.8) consider('blink', 0.49, 'All is quiet.');
        if (traits.clumsiness > 0.8) consider('rake', 0.51, 'Fluffing up my coat.');
        if (traits.stubbornness > 0.8) consider('curl', 0.51, 'This spot is mine.');
        if (traits.charisma > 0.8) consider('happy', 0.52, 'Are you watching?');
        if (traits.playfulness < 0.2) consider('look', 0.48, 'Just taking it in.', cursor);
      }
      if (canMove) {
        consider(
          'move',
          0.17 + drives.curiosity * 0.26 + curiosity * 0.38 + energy * 0.05,
          'Exploring the perch',
          perch
        );
      }
      if (now - lastCare > 180) {
        consider(
          ['scratch', 'rake', 'lick'][careIndex % 3],
          0.1 + tidiness * 0.27 + (1 - comfort) * 0.7,
          'Grooming the coat'
        );
      }
      if (recent > attentionDelay && now - lastReach > attentionDelay + 600) {
        consider(
          'reach',
          0.6 + (1 - drives.affection) * affection * 0.52 + boldness * 0.18,
          'Reaching out to say hello',
          cursor
        );
      }
      if (hunger > 0.52 && now - lastMeal > 110) {
        consider(
          'sniff',
          0.28 + hunger * appetite,
          'Nibbling on young leaves',
          items.find(i => i.itemId === 'potted-fern')
        );
      }
      if (cool || warmth < 0.4) consider('curl', warmScore(warmth), 'Conserving warmth', undefined, 17);
      if (sun || settings.weather === 'sunny') {
        const score = 0.53 + (1 - warmth) * 0.73;
        if (!sun || close(sun)) consider('bask', score, 'Warming up in the sun', sun);
        else if (canMove) consider('move', score, 'Seeking sunlight', sun);
      }
      if (plush && (drives.affection < 0.52 || comfort < 0.5)) {
        const score = 0.58 + (1 - drives.affection) * 0.37;
        if (close(plush)) consider('cling', score, 'Holding a favorite plush', plush);
        else if (canMove && kind === 'floor') consider('move', score, 'Looking for a familiar toy', plush);
      }
      start(...choice);
      if (['scratch', 'rake', 'lick'].includes(activity)) {
        lastCare = now;
        careIndex++;
      }
    }

    function warmScore(warmth) {
      return 0.64 + (1 - warmth) * 0.67;
    }

    function decide(context) {
      const finished = elapsed >= length;
      if (held || context.turning) return;
      if (request && sleeping && !['pet', 'feed', 'groom'].includes(request.type)) request = undefined;
      if (request && sleeping) {
        if (request.type === 'pet') request = undefined;
        wake();
        return;
      }
      if (sleeping || waking) {
        if (!finished || (idleNap && activity === 'sleep')) return;
        if (sequence.length) {
          const next = sequence.shift();
          const seconds =
            next === 'sleep' ? Math.max(5, ((0.92 - drives.energy) * HOUR) / recoveryRate()) : undefined;
          start(next, sleeping ? 'Recovering energy' : 'Waking up slowly', undefined, seconds);
          return;
        }
        if (sleeping) return wake();
        waking = false;
      }
      if (selectedMeal) {
        if (!finished) return;
        const meal = selectedMeal;
        selectedMeal = undefined;
        return start('feed', 'Only the tender tips, please.', meal.focus);
      }
      if (request) {
        const { type, focus } = request;
        request = undefined;
        if (type === 'idle' || type === 'nap') return nap(type === 'idle');
        if (type === 'medicine') return start('blink', 'Feeling a little better.', focus);
        if (type === 'water') return start('lick', 'A cool sip of water.', focus);
        if (type === 'brush' || type === 'cloth') return start('happy', 'That feels good.', focus);
        if (type === 'groom') return start('rake', 'Smoothing my coat.', focus);
        if (type === 'feed' && traits.boujee > 0.8) {
          selectedMeal = { focus };
          return start('sniff', 'Choosing the softest leaf.', focus);
        }
        if (type === 'feed') return start('feed', 'Eating young leaves', focus);
        if (type === 'pet') return start('happy', 'Enjoying your touch', focus);
        if (['feed', 'reach', 'dig'].includes(activity) && !finished) return;
        if (type === 'approach' && traits.grumpiness > 0.8)
          return start('shy', 'A little space, please.', focus);
        if (type === 'approach' && traits.grumpiness < 0.2) return start('happy', 'Hello again!', focus);
        if (type === 'approach' && traits.boldness < 0.3) return start('shy', 'Taking cover', focus);
        return start(
          traits.curiosity > 0.55 ? 'sniff' : 'look',
          type === 'sound' ? 'Listening closely' : 'Investigating nearby movement',
          focus
        );
      }
      if (drives.energy <= 0.22 && (finished || (activity === 'feed' && elapsed > 7))) return nap();
      if (!finished) return;
      if (settings.weekly && now >= nextVisit && !weekly) weekly = true;
      if (weekly === true) {
        if (activity === 'dig') {
          weekly = 'return';
          nextVisit = now + WEEK;
        } else if (context.kind === 'floor') {
          return start('dig', 'Checking the ground', undefined, 12 + 4 * (1 - traits.boldness));
        } else return start('move', 'Climbing down for a weekly visit');
      }
      if (weekly === 'return') {
        if (!['ceiling', 'branch'].includes(context.kind)) return start('move', 'Returning to the canopy');
        weekly = false;
      }
      choose(context);
    }

    function progress() {
      if (activity !== 'reach') return clamp(elapsed / length);
      if (elapsed <= 7.5) return (0.46 * elapsed) / 7.5;
      if (elapsed <= 7.5 + quirks.hold) return 0.46 + (0.19 * (elapsed - 7.5)) / quirks.hold;
      return 0.65 + 0.35 * clamp((elapsed - 7.5 - quirks.hold) / 5.5);
    }
    function snapshot() {
      return {
        activity,
        progress: progress(),
        drives: { ...drives },
        reason,
        traits,
        quirks,
        target,
        speedFactor: speedFactor * (wellness?.moment === 'medicine' ? 0.65 : 1),
        whistle,
        weekly,
      };
    }
    function step(dt, context = {}) {
      whistle = false;
      if (!Number.isFinite(dt) || dt <= 0) return snapshot();
      settings = context.save?.settings || settings;
      wellness = context.save?.wellness || wellness;
      dna = context.save?.dna || dna;
      if (activeProfile !== (dna?.seed || settings.personality)) setTemperament(settings.personality);
      if (!settings.weekly) weekly = false;
      if (!settings.baby && activity === 'cling') elapsed = length;
      if (context.held && !held && sleeping) wake();
      held = !!context.held;
      now += dt;
      if (!held && !context.turning) elapsed += dt;
      metabolism(dt);
      decide(context);
      return snapshot();
    }
    function checkpoint() {
      return {
        activity,
        reason,
        elapsed,
        length,
        now,
        nextVisit,
        lastPet,
        lastCall,
        lastMove,
        lastReach,
        lastApproach,
        lastCare,
        lastMeal,
        careIndex,
        idleNap,
        sleeping,
        waking,
        weekly,
        sequence,
        target,
        request,
        selectedMeal,
        drives: { ...drives },
      };
    }
    function restore(saved) {
      if (
        !saved ||
        (!Object.hasOwn(duration, saved.activity) && !['sleep', 'reach'].includes(saved.activity))
      )
        return;
      if (![saved.now, saved.elapsed, saved.length].every(Number.isFinite) || saved.length <= 0) return;
      ({ activity, elapsed, length, now } = saved);
      reason = typeof saved.reason === 'string' ? saved.reason.slice(0, 140) : '';
      target = point(saved.target);
      request = saved.request;
      selectedMeal = saved.selectedMeal;
      idleNap = Boolean(saved.idleNap);
      sleeping = Boolean(saved.sleeping);
      waking = Boolean(saved.waking);
      weekly = saved.weekly === 'return' ? 'return' : saved.weekly === true;
      sequence = Array.isArray(saved.sequence)
        ? saved.sequence.filter(name => name === 'sleep' || Object.hasOwn(duration, name)).slice(0, 5)
        : [];
      const number = (key, fallback) => (Number.isFinite(saved[key]) ? saved[key] : fallback);
      nextVisit = number('nextVisit', now + WEEK);
      lastPet = number('lastPet', now);
      lastCall = number('lastCall', -Infinity);
      lastMove = number('lastMove', -Infinity);
      lastReach = number('lastReach', -Infinity);
      lastApproach = number('lastApproach', -Infinity);
      lastCare = number('lastCare', -Infinity);
      lastMeal = number('lastMeal', -Infinity);
      careIndex = number('careIndex', 0);
      for (const key of Object.keys(drives)) drives[key] = clamp(numberFromDrive(key));
      function numberFromDrive(key) {
        return Number.isFinite(saved.drives?.[key]) ? saved.drives[key] : drives[key];
      }
    }
    return { step, signal, snapshot, checkpoint, restore };
  }
  // Seconds and relative weights. Amplitudes are in rig pixels or radians.
  // Keep these accents independent of the feeding, travel and sleep clocks.
  const moves = {
    tilt: { seconds: 4, weight: 4, cooldown: 12, tilt: 0.18 },
    grin: { seconds: 3, weight: 3, cooldown: 16, smile: 1 },
    viewer: { seconds: 5, weight: 2, cooldown: 24, face: 1, smile: 0.6 },
    glance: { seconds: 4, weight: 3, cooldown: 14, look: -0.95 },
    flick: { seconds: 3.6, weight: 3, cooldown: 10, flick: 1, cycles: 2 },
    flex: { seconds: 4.2, weight: 2, cooldown: 13, flex: 1, cycles: 2 },
    hello: { seconds: 9, gesture: 'wave', smile: 1, face: 1, tilt: 0.13 },
    welcome: { seconds: 8, smile: 1, face: 1, bob: 5, cycles: 2 },
    surprise: { seconds: 4, bob: 5, tilt: -0.14, face: 1 },
    sway: { seconds: 12, dance: 3, cycles: 1.5, sway: 14, tilt: 0.16, smile: 0.7 },
    shimmy: { seconds: 11, dance: 2, cycles: 2.5, sway: 8, bob: 3, tilt: -0.1, smile: 0.8 },
    wave: { seconds: 11, dance: 2, cycles: 2, gesture: 'wave', sway: 7, tilt: 0.12, smile: 0.8 },
    nod: { seconds: 9, dance: 2, cycles: 2, bob: 6, face: 1, smile: 1 },
    victory: { seconds: 9, cycles: 2, sway: 10, bob: 5, tilt: 0.21, smile: 1 },
    highFive: { seconds: 7, gesture: 'reach', smile: 1, tilt: 0.1 },
  };

  // Independent pose variations. Trait affinities affect selection, amplitude,
  // timing and rest intervals. Every pose uses the existing constrained rig.
  const personalityMoves = {
    canopySurvey: { trait: 'curiosity', family: 'look', seconds: 14, look: -0.65, face: 0.2, tilt: 0.08 },
    followLeaf: { trait: 'curiosity', family: 'look', seconds: 12, look: 0.85, bob: -3, cycles: 1 },
    inspectPaw: {
      trait: 'curiosity',
      family: 'reach',
      seconds: 16,
      gesture: 'idleReach',
      look: -0.5,
      tilt: -0.09,
    },
    scentBreeze: { trait: 'curiosity', family: 'sniff', seconds: 13, sniff: 0.8, bob: 2, look: 0.35 },
    listenLeft: { trait: 'curiosity', family: 'ear', seconds: 11, flick: 0.5, tilt: 0.19, look: -0.3 },
    peekBack: { trait: 'curiosity', family: 'look', seconds: 17, look: -1.1, face: 0.1, bob: -1 },
    toeFan: { trait: 'playfulness', family: 'paw', seconds: 12, flex: 0.85, bob: 1.5, cycles: 1.5 },
    slowJazz: { trait: 'playfulness', family: 'dance', seconds: 18, dance: 1, sway: 10, bob: 4, cycles: 2 },
    hammockRock: {
      trait: 'playfulness',
      family: 'dance',
      seconds: 20,
      dance: 1,
      sway: 15,
      tilt: 0.15,
      cycles: 1,
    },
    waveAndLean: { trait: 'playfulness', family: 'wave', seconds: 18, gesture: 'wave', sway: 6, smile: 0.7 },
    headFigureEight: {
      trait: 'playfulness',
      family: 'look',
      seconds: 16,
      look: 0.6,
      bob: 4,
      tilt: -0.13,
      cycles: 2,
    },
    tinyCelebration: {
      trait: 'playfulness',
      family: 'dance',
      seconds: 16,
      dance: 1,
      sway: 7,
      bob: 3,
      smile: 0.8,
      cycles: 1.5,
    },
    warmBlink: { trait: 'affection', family: 'blink', seconds: 12, blink: 0.95, face: 0.7, smile: 0.4 },
    cheekLean: { trait: 'affection', family: 'look', seconds: 15, tilt: 0.17, face: 0.8, smile: 0.75 },
    littleSalute: {
      trait: 'affection',
      family: 'wave',
      seconds: 17,
      gesture: 'wave',
      face: 0.45,
      blink: 0.25,
    },
    contentSigh: { trait: 'affection', family: 'breath', seconds: 18, bob: -2.5, blink: 0.6, tilt: -0.07 },
    openPalm: {
      trait: 'affection',
      family: 'reach',
      seconds: 20,
      gesture: 'idleReach',
      flex: 0.5,
      smile: 0.6,
    },
    settleClose: {
      trait: 'affection',
      family: 'breath',
      seconds: 17,
      sway: 3,
      face: 0.6,
      blink: 0.4,
      cycles: 0.5,
    },
    heavyLids: { trait: 'sleepiness', family: 'blink', seconds: 18, blink: 0.9, tilt: -0.12, bob: -1 },
    morningYawn: { trait: 'sleepiness', family: 'yawn', seconds: 20, yawn: 0.85, bob: 3, flex: 0.2 },
    sleepyNod: { trait: 'sleepiness', family: 'breath', seconds: 22, bob: -5, blink: 0.8, cycles: 0.5 },
    blanketStretch: {
      trait: 'sleepiness',
      family: 'stretch',
      seconds: 24,
      gesture: 'stretch',
      blink: 0.6,
      tilt: 0.09,
    },
    halfAwakeLook: { trait: 'sleepiness', family: 'look', seconds: 19, look: -0.45, blink: 0.55, face: 0.3 },
    drowsyGripFlex: { trait: 'sleepiness', family: 'paw', seconds: 21, flex: 0.4, bob: -1.5, blink: 0.45 },
    proudChin: { trait: 'charisma', family: 'look', seconds: 14, bob: 4, face: 0.9, smile: 0.9 },
    unhurriedBow: {
      trait: 'charisma',
      family: 'breath',
      seconds: 18,
      bob: -6,
      tilt: 0.1,
      smile: 0.7,
      cycles: 1,
    },
    royalWave: {
      trait: 'charisma',
      family: 'wave',
      seconds: 21,
      gesture: 'wave',
      face: 0.9,
      tilt: -0.1,
      smile: 0.7,
    },
    shoulderGroove: {
      trait: 'charisma',
      family: 'dance',
      seconds: 19,
      dance: 1,
      sway: 8,
      bob: -3,
      tilt: 0.13,
      cycles: 1.5,
    },
    deliberateGrin: { trait: 'charisma', family: 'smile', seconds: 16, smile: 1, face: 0.85, blink: 0.15 },
    casualPerchScan: { trait: 'charisma', family: 'look', seconds: 15, look: 0.75, tilt: 0.12, smile: 0.45 },
    bashfulGlance: { trait: 'grumpiness', family: 'look', seconds: 16, look: -0.8, tilt: -0.13, blink: 0.35 },
    privateThought: { trait: 'grumpiness', family: 'blink', seconds: 20, face: 0.15, blink: 0.8, look: 0.25 },
    turnAwayThenPeek: {
      trait: 'grumpiness',
      family: 'look',
      seconds: 22,
      look: -1.2,
      tilt: 0.05,
      cycles: 0.5,
    },
    quietEarFlick: { trait: 'grumpiness', family: 'ear', seconds: 14, flick: 0.85, look: -0.35, blink: 0.25 },
    reluctantSmile: {
      trait: 'grumpiness',
      family: 'smile',
      seconds: 23,
      smile: 0.5,
      face: 0.35,
      blink: 0.55,
    },
    measuredExhale: { trait: 'grumpiness', family: 'breath', seconds: 25, bob: -2, tilt: 0.05, blink: 0.3 },
    smoothChestFur: {
      trait: 'boujee',
      family: 'groom',
      seconds: 18,
      gesture: 'rake',
      look: -0.2,
      blink: 0.2,
    },
    examineManicure: {
      trait: 'boujee',
      family: 'reach',
      seconds: 21,
      gesture: 'idleReach',
      flex: 0.8,
      look: 0.4,
    },
    elegantStretch: {
      trait: 'boujee',
      family: 'stretch',
      seconds: 23,
      gesture: 'stretch',
      bob: 2,
      tilt: -0.06,
    },
    appraiseSurroundings: {
      trait: 'boujee',
      family: 'look',
      seconds: 17,
      look: 0.95,
      tilt: 0.07,
      blink: 0.3,
    },
    pleasedWithCoat: { trait: 'boujee', family: 'smile', seconds: 16, smile: 0.7, bob: 1.5, look: -0.25 },
    tidyWristCurl: { trait: 'boujee', family: 'paw', seconds: 15, flex: 0.65, tilt: 0.11, cycles: 1 },
    plantedAndPeaceful: { trait: 'calmness', family: 'breath', seconds: 26, sway: 2, bob: -1, blink: 0.35 },
    sunwardTilt: { trait: 'calmness', family: 'look', seconds: 24, tilt: 0.15, bob: 1, look: 0.15 },
    patientPawStretch: {
      trait: 'stubbornness',
      family: 'stretch',
      seconds: 28,
      gesture: 'stretch',
      flex: 0.35,
      blink: 0.2,
    },
    comfortableGrip: { trait: 'stubbornness', family: 'paw', seconds: 25, flex: 0.3, sway: 1.5, tilt: -0.05 },
    recoverSmallWobble: {
      trait: 'clumsiness',
      family: 'breath',
      seconds: 17,
      sway: 5,
      tilt: -0.18,
      bob: 2,
      cycles: 1.25,
    },
    balanceCheck: {
      trait: 'clumsiness',
      family: 'paw',
      seconds: 20,
      flex: 0.55,
      sway: -4,
      tilt: 0.1,
      cycles: 0.75,
    },
  };
  for (const move of Object.values(personalityMoves)) {
    move.weight = move.dance ? 0 : 1;
    move.cooldown = move.family === 'groom' ? 600 : 100 + move.seconds * 4;
  }
  Object.assign(moves, personalityMoves);

  function createExpression(random = Math.random) {
    let now = 0,
      start = 0,
      name,
      lastIdle,
      lastDance,
      lastTap = -Infinity;
    let nextIdle = 12 + random() * 12,
      nextDance = 180 + random() * 120,
      nextReaction = 0;
    const ready = new Map();
    const recent = [];
    let traits = {},
      lastFamily;
    const traitValue = key => clamp(traits[key] ?? 0.5);
    function weight(move, group) {
      const affinity = move.trait ? 0.08 + 7 * traitValue(move.trait) ** 3 : 0.35;
      return move[group] * affinity;
    }
    function pick(group, last) {
      const choices = Object.keys(moves).filter(
        key =>
          key !== last &&
          !recent.includes(key) &&
          moves[key][group] &&
          (!moves[key].trait || moves[key].family !== lastFamily) &&
          now >= (ready.get(key) || 0)
      );
      let roll = random() * choices.reduce((sum, key) => sum + weight(moves[key], group), 0);
      for (const key of choices) {
        roll -= weight(moves[key], group);
        if (roll <= 0) return key;
      }
    }
    function begin(key) {
      if (!key) return;
      name = key;
      start = now;
      const move = moves[key];
      nextIdle = now + move.seconds + 14 + random() * 20 + traitValue('calmness') * 12;
      recent.push(key);
      if (recent.length > 6) recent.shift();
      lastFamily = move.family;
      if (move.cooldown) {
        ready.set(key, now + move.cooldown);
        lastIdle = key;
      }
      if (move.dance || key === 'victory') {
        lastDance = key;
        nextDance = now + 180 + random() * 120 + traitValue('calmness') * 60;
      }
    }
    function signal(type) {
      if (type === 'pet' || type === 'hand') {
        const twice = now - lastTap < 0.48 && name !== 'victory';
        begin(twice ? 'victory' : type === 'hand' ? 'highFive' : pick('dance', lastDance));
        lastTap = now;
      } else if (type === 'hello' || type === 'welcome') begin(type);
      else if ((type === 'approach' || type === 'scroll') && !name && now >= nextReaction) {
        begin(type === 'scroll' ? 'surprise' : 'tilt');
        nextReaction = now + 8;
      }
    }
    function step(dt, nextContext = {}) {
      const { hanging, quiet, reducedMotion } = nextContext;
      traits = nextContext.traits || traits;
      if (!Number.isFinite(dt) || dt <= 0) return;
      now += dt;
      if (quiet || reducedMotion) {
        name = undefined;
        nextIdle = Math.max(nextIdle, now + 14);
        nextDance = Math.max(nextDance, now + 180);
        return;
      }
      if (name && now - start >= moves[name].seconds) name = undefined;
      if (!name && hanging && now >= nextDance) begin(pick('dance', lastDance));
      if (!name && now >= nextIdle) begin(pick('weight', lastIdle));
      if (!name) return;
      const move = moves[name];
      const t = (now - start) / move.seconds;
      const pulse = Math.sin(Math.PI * t) ** 2;
      const intensity = move.trait ? 0.65 + 0.35 * traitValue(move.trait) : 1;
      // Wind back before the beat, then let the head trail the body.
      const beat = 2 * Math.PI * (move.cycles || 1) * (t - 0.095);
      const wave = pulse * Math.sin(beat) * intensity;
      const trail = (move.cycles ? pulse * Math.sin(beat - 0.58) : pulse) * intensity;
      return {
        name,
        progress: t,
        gesture: move.gesture,
        blink: pulse * (move.blink || 0),
        yawn: pulse * (move.yawn || 0),
        sniff: pulse * (move.sniff || 0),
        sway: wave * (move.sway || 0),
        bob: trail * (move.bob || 0),
        tilt: trail * (move.tilt || 0),
        smile: pulse * (move.smile || 0),
        face: pulse * (move.face || 0),
        look: pulse * (move.look || 0),
        flick: wave * (move.flick || 0),
        flex: wave * (move.flex || 0),
      };
    }
    return { step, signal };
  }

  function greet(world, key) {
    let returning = false;
    try {
      returning = localStorage.getItem(key) === '1';
      localStorage.setItem(key, '1');
    } catch {
      // Storage can be disabled in an embedded preview.
    }
    world.signal(returning ? 'welcome' : 'hello');
  }

  const api = {
    personalityMoves,
    createExpression,
    greet,
    createBehavior,
    presets,
    defaultSettings,
    weatherOptions,
    duration,
  };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothBehavior = api;
})();
