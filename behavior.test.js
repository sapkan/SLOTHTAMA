// Copyright (c) 2026 sapkan. All rights reserved.
const assert = require('node:assert/strict');
const test = require('node:test');
const { createBehavior, defaultSettings } = require('./behavior');
const { TIME_SCALE } = require('./config');
const { initialSave } = require('./stats');

function pet(personality, options = {}) {
  let seed = 357;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  const save = initialSave(123);
  delete save.dna; // Legacy temperament fixture.
  save.settings = { ...defaultSettings, personality, ...options };
  return createBehavior({ save, random });
}

test('10,000 sloth-hours per personality give different sleep and exploration budgets', t => {
  const hoursPerProfile = 10000;
  const ticks = Math.round((hoursPerProfile * 3600) / TIME_SCALE);
  function budget(personality) {
    const animal = pet(personality);
    let sleeping = 0,
      moving = 0;
    const visited = new Set();
    for (let i = 0; i < ticks; i++) {
      const { activity } = animal.step(1, { kind: 'branch' });
      visited.add(activity);
      if (activity === 'move') moving++;
      if (activity === 'sleep') sleeping++;
    }
    const sleepHours = (sleeping / ticks) * 24;
    const awakeMotion = moving / (ticks - sleeping);
    t.diagnostic(
      personality +
        ' sleeps ' +
        sleepHours.toFixed(2) +
        ' h/day and moves ' +
        (100 * awakeMotion).toFixed(1) +
        '% of awake time'
    );
    assert.ok(awakeMotion < 0.35);
    for (const action of [
      'reach',
      'blink',
      'yawn',
      'nod',
      'curl',
      'wake',
      'stretch',
      'rake',
      'scratch',
      'lick',
    ]) {
      assert.ok(visited.has(action), action);
    }
    return { sleepHours, awakeMotion };
  }
  const curious = budget('Curious');
  const cheerful = budget('Cheerful');
  const sleepy = budget('Sleepy');
  const shy = budget('Shy');
  assert.ok(curious.sleepHours > 8.5 && curious.sleepHours < 11);
  assert.ok(sleepy.sleepHours > 14 && sleepy.sleepHours < 16.5);
  assert.ok(sleepy.sleepHours > Math.max(curious.sleepHours, cheerful.sleepHours) + 3);
  assert.ok(curious.awakeMotion > shy.awakeMotion);
});

test('different first reactions, infrequent attention reaches and quiet optional baby call', () => {
  const shy = pet('Shy');
  const curious = pet('Curious');
  const cursor = { x: 50, y: 150 };
  for (const animal of [shy, curious]) animal.signal('approach', cursor);
  assert.equal(shy.step(0.1).activity, 'shy');
  assert.equal(curious.step(0.1).activity, 'sniff');
  for (const [baby, sound] of [
    [false, true],
    [true, false],
    [true, true],
  ]) {
    const animal = pet('Cheerful', { baby, sound });
    let calls = 0,
      first,
      reach;
    for (let i = 0; i < 24000; i++) {
      const intent = animal.step(0.1, { cursor });
      if (intent.whistle) calls++;
      if (intent.activity === 'reach') {
        first ??= i;
        if (intent.progress > 0.46) {
          reach = i;
          assert.deepEqual(intent.target, cursor);
          break;
        }
      }
    }
    assert.ok(reach - first >= 74);
    assert.equal(calls, Number(baby && sound));
    animal.signal('hand', cursor);
    assert.equal(animal.step(0.01).activity, 'happy');
  }
});

test('mid-meal sleepiness follows a sequence, then petting wakes the sloth gently', () => {
  const save = initialSave(0);
  delete save.dna;
  save.stats.energy = 22;
  const animal = createBehavior({ save });
  animal.signal('feed');
  const sequence = [];
  for (let i = 0; i < 400; i++) {
    const { activity } = animal.step(0.1);
    if (activity !== sequence.at(-1)) sequence.push(activity);
    if (activity === 'sleep') break;
  }
  assert.deepEqual(sequence, ['feed', 'blink', 'yawn', 'nod', 'curl', 'sleep']);
  animal.signal('wake');
  assert.equal(animal.step(0.1).activity, 'wake');
  assert.equal(animal.step(5).activity, 'stretch');
  assert.equal(animal.step(7).activity, 'yawn');
});

test('weather and favorite plush influence intent while position stays under physics control', () => {
  function activities(animal, items) {
    const seen = new Set();
    for (let i = 0; i < 95; i++) {
      const intent = animal.step(1, { kind: 'floor', items, point: { x: 5, y: 5 } });
      seen.add(intent.activity);
    }
    return seen;
  }
  const petWithToy = pet('Shy');
  const toy = { x: 5, y: 5, itemId: petWithToy.snapshot().quirks.plush };
  assert.ok(activities(petWithToy, [toy]).has('cling'));
  assert.ok(!activities(pet('Shy', { baby: false }), [toy]).has('cling'));
  assert.ok(activities(pet('Shy', { weather: 'rain' }), []).has('curl'));
  assert.ok(activities(pet('Shy', { weather: 'sunny' }), []).has('bask'));
});

test('weekly visits request a descent, dig only on the floor and end on return', () => {
  const animal = pet('Curious', { weekly: true });
  let intent;
  for (let i = 0; i < (7 * 24 * 3600) / TIME_SCALE + 500; i++) {
    intent = animal.step(1, { kind: 'ceiling' });
    if (intent.weekly) break;
  }
  assert.equal(intent.weekly, true);
  assert.equal(intent.activity, 'move');
  for (let i = 0; i < 20; i++) {
    intent = animal.step(1, { kind: 'floor' });
    if (intent.activity === 'dig') break;
  }
  assert.equal(intent.activity, 'dig');
  for (let i = 0; i < 20; i++) {
    intent = animal.step(1, { kind: 'floor' });
    if (intent.weekly === 'return') break;
  }
  assert.equal(intent.weekly, 'return');
  for (let i = 0; i < 20; i++) {
    intent = animal.step(1, { kind: 'ceiling' });
    if (!intent.weekly) break;
  }
  assert.equal(intent.weekly, false);
});

test('interrupted reaches pause through turns and grabs, preserving preferred hand and hold time', () => {
  const animal = pet('Cheerful');
  let intent;
  for (let i = 0; i < 24000; i++) {
    intent = animal.step(0.1);
    if (intent.activity === 'reach' && intent.progress > 0.35) break;
  }
  assert.equal(intent.activity, 'reach');
  assert.equal(animal.step(1, { turning: true }).progress, intent.progress);
  assert.equal(animal.step(1, { held: true }).progress, intent.progress);
  assert.ok(animal.step(0.1).progress > intent.progress);
  assert.ok(intent.quirks.hold >= 2 && intent.quirks.hold <= 5);
  assert.equal(intent.quirks.hand, animal.snapshot().quirks.hand);
});

function seeded(override = {}) {
  const traits = Object.fromEntries(
    [
      'calmness',
      'grumpiness',
      'sleepiness',
      'boujee',
      'clumsiness',
      'affection',
      'curiosity',
      'stubbornness',
      'playfulness',
      'charisma',
    ].map(name => [name, 50])
  );
  return { dna: { seed: '123abc', traits: { ...traits, ...override } } };
}

test('DNA governs reactions and only a new seed changes personality', () => {
  const save = seeded({ grumpiness: 93, boujee: 90 });
  const mind = createBehavior({ save });
  mind.signal('approach');
  assert.equal(mind.step(0.1).activity, 'shy');
  mind.signal('feed');
  assert.equal(mind.step(0.1).activity, 'sniff');
  assert.equal(mind.step(6).activity, 'feed');
  const next = seeded({ grumpiness: 8 });
  assert.equal(mind.step(17, { save: next }).traits.grumpiness, 0.93);
  next.dna.seed = 'abc123';
  mind.signal('approach');
  assert.equal(mind.step(0.1, { save: next }).activity, 'happy');
});

test('idle sleep lasts until presence, voluntary naps respect gentle wake', () => {
  const mind = createBehavior({ save: seeded() });
  mind.signal('idle');
  for (let i = 0; i < 900; i++) mind.step(1);
  assert.equal(mind.snapshot().activity, 'sleep');
  mind.signal('presence');
  assert.equal(mind.step(0.1).activity, 'wake');
  for (let i = 0; i < 20; i++) mind.step(1);
  mind.signal('groom');
  assert.equal(mind.step(0.1).activity, 'rake');
  mind.signal('nap');
  assert.equal(mind.step(0.1).activity, 'blink');
  mind.signal('presence');
  assert.equal(mind.step(3).activity, 'yawn');
});

test('a whole workday without clicks keeps affection and hunger comfortable', () => {
  for (const personality of ['Cheerful', 'Shy', 'Curious', 'Sleepy']) {
    const mind = pet(personality, { sound: true });
    mind.signal('pet');
    let calls = 0;
    const first = mind.step(0.1).drives.affection;
    for (let second = 0; second < 8 * 3600; second++) {
      if (mind.step(1).whistle) calls++;
      if (second === 180) assert.ok(mind.snapshot().drives.affection > first - 0.01);
    }
    assert.ok(mind.snapshot().drives.affection >= 0.3);
    assert.ok(mind.snapshot().drives.hunger < 0.5);
    assert.ok(calls <= 16);
  }
});

test('comfort brushing lets a sleeping sloth keep resting', () => {
  const mind = pet('Sleepy');
  mind.signal('idle');
  for (let i = 0; i < 50; i++) mind.step(1);
  assert.equal(mind.snapshot().activity, 'sleep');
  const before = mind.snapshot().drives.affection;
  mind.signal('groom');
  assert.equal(mind.step(0.1).activity, 'sleep');
  assert.ok(mind.snapshot().drives.affection > before);
});

test('expressive idles vary, random dances require a grip and have a separate cooldown', () => {
  const { createExpression } = require('./behavior');
  const player = createExpression(() => 0.25);
  let last,
    priorIdle,
    priorDance = -Infinity;
  const dances = [];
  const catalog = require('./behavior').personalityMoves;
  for (let i = 0; i < 12000; i++) {
    const t = i / 4;
    const move = player.step(0.25, { hanging: t >= 60 });
    if (move && move.name !== last) {
      if (['shimmy', 'sway', 'wave', 'nod'].includes(move.name) || catalog[move.name]?.dance) {
        assert.ok(t >= 60 && t - priorDance >= 180);
        priorDance = t;
        dances.push(move.name);
      } else {
        assert.notEqual(move.name, priorIdle);
        priorIdle = move.name;
      }
    }
    last = move?.name;
  }
  assert.ok(dances.length >= 3);
  assert.ok(new Set(dances).size > 1);
});

test('taps interrupt idles immediately, double taps celebrate, quiet and reduced motion suppress accents', () => {
  const player = require('./behavior').createExpression(() => 0);
  for (const name of ['hello', 'welcome']) {
    player.signal(name);
    assert.equal(player.step(0.1).name, name);
  }
  player.signal('pet');
  assert.equal(player.step(0.2).name, 'sway');
  player.signal('pet');
  assert.equal(player.step(0.2).name, 'victory');
  assert.equal(player.step(6).name, 'victory');
  player.signal('hand');
  assert.equal(player.step(0.1).name, 'highFive');
  assert.equal(player.step(0.1, { quiet: true }), undefined);
  player.signal('pet');
  assert.equal(player.step(0.1, { reducedMotion: true }), undefined);
});

test('48 distinct physical variations are reachable and DNA traits change the behavior distribution', () => {
  const { personalityMoves, createExpression } = require('./behavior');
  const names = Object.keys(personalityMoves);
  assert.ok(names.length >= 40);
  const poses = names.map(name => {
    const { trait, family, cooldown, weight, ...pose } = personalityMoves[name];
    assert.ok(trait && family && cooldown >= 100 && weight >= 0);
    assert.ok(pose.seconds >= 10);
    return JSON.stringify(pose);
  });
  assert.equal(new Set(poses).size, names.length, 'Every variation has its own physical configuration');
  const seen = new Set();
  const affinityCounts = {};
  for (const trait of new Set(names.map(name => personalityMoves[name].trait))) {
    let seed = 9821;
    const player = createExpression(() => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    });
    const traits = Object.fromEntries(names.map(name => [personalityMoves[name].trait, 0.02]));
    traits[trait] = 0.98;
    let prior, previousFamily;
    const last = new Map();
    let matching = 0,
      total = 0;
    for (let i = 0; i < 24000; i++) {
      const move = player.step(0.5, { traits, hanging: true });
      if (move && move.name !== prior && personalityMoves[move.name]) {
        const config = personalityMoves[move.name];
        assert.ok(i * 0.5 - (last.get(move.name) ?? -Infinity) >= config.cooldown);
        assert.notEqual(previousFamily, config.family);
        previousFamily = config.family;
        last.set(move.name, i * 0.5);
        seen.add(move.name);
        total++;
        matching += Number(config.trait === trait);
      } else if (move && !personalityMoves[move.name]) previousFamily = undefined;
      prior = move?.name;
    }
    affinityCounts[trait] = matching / total;
    const baseline = names.filter(name => personalityMoves[name].trait === trait).length / names.length;
    assert.ok(affinityCounts[trait] > baseline * 2, trait + ' should favor its own actions');
  }
  assert.equal(seen.size, names.length, 'Every variation was exercised');
});

test('attention requests never occur in the first five minutes and grooming has a three-minute cooldown', () => {
  const animal = pet('Cheerful');
  let previous;
  let lastGroom = -Infinity;
  for (let i = 0; i < 2400; i++) {
    const intent = animal.step(0.5, { cursor: { x: 50, y: 100 } });
    if (i < 600) assert.notEqual(intent.activity, 'reach');
    if (intent.activity !== previous && ['scratch', 'rake', 'lick'].includes(intent.activity)) {
      assert.ok(i * 0.5 - lastGroom >= 180);
      lastGroom = i * 0.5;
    }
    previous = intent.activity;
  }
});
