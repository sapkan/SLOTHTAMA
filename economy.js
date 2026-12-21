// Copyright (c) 2026 sapkan. All rights reserved.
const identity = require('./identity');
const { createHash } = require('node:crypto');

const TRAITS = [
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
];
const PERIOD = 1800;
const LIMIT = 8;
const REWARD = 5;
const BONUS = 15;
const RESET_PRICE = 3000;
const day = ms => Math.floor(ms / 86400000); // UTC, independent of DST or local timezone.

// Distribution of the sum of ten distances from neutral. Both extremes
// contribute equally. Each total's percentile is the fraction strictly below it.
function percentiles() {
  let probabilities = [1];
  for (let index = 0; index < TRAITS.length; index++) {
    const next = Array(probabilities.length + 50).fill(0);
    probabilities.forEach((p, sum) => {
      next[sum] += p / 101;
      for (let d = 1; d <= 50; d++) next[sum + d] += (2 * p) / 101;
    });
    probabilities = next;
  }
  let below = 0;
  return probabilities.map(p => {
    const rank = Math.floor(below * 100);
    below += p;
    return Math.min(99, rank);
  });
}
const scores = percentiles();

function validTraits(traits) {
  return TRAITS.every(key => Number.isInteger(traits?.[key]) && traits[key] >= 0 && traits[key] <= 100);
}

function profile(now, previous) {
  const restoring =
    typeof previous?.seed === 'string' && /^(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(previous.seed);
  const seed = restoring ? previous.seed : identity.newSeed();
  const born = restoring && Number.isSafeInteger(previous.born) && previous.born >= 0 ? previous.born : now;
  const generation =
    Number.isSafeInteger(previous?.generation) && previous.generation > 0 ? previous.generation : 1;
  if (
    restoring &&
    previous.generatorVersion === 1 &&
    typeof previous.name === 'string' &&
    validTraits(previous.traits)
  ) {
    return structuredClone(previous);
  }
  const traits = {};
  let sum = 0;
  for (const key of TRAITS) {
    // Reject the incomplete final bucket so every integer 0..100 is equally likely.
    let value,
      counter = 0;
    do {
      value = createHash('sha256')
        .update(seed + ':' + key + ':' + counter++)
        .digest()
        .readUInt16BE();
    } while (value >= 65536 - (65536 % 101));
    traits[key] = value % 101;
    sum += Math.abs(traits[key] - 50);
  }
  const score = scores[sum];
  const tier = score >= 99 ? 'Mythic' : score >= 95 ? 'Epic' : score >= 75 ? 'Rare' : 'Common';
  return { ...identity.generate(seed, born), seed, traits, score, tier, born, generation };
}

function ledger(raw) {
  const checkins = Number.isSafeInteger(raw?.checkins) ? Math.max(0, Math.min(LIMIT, raw.checkins)) : 0;
  const seconds =
    checkins < LIMIT && Number.isFinite(raw?.seconds) && raw.seconds >= 0 && raw.seconds < PERIOD
      ? raw.seconds
      : 0;
  const streak = Number.isSafeInteger(raw?.streak) && raw.streak > 0 ? raw.streak : 0;
  return { checkins, seconds, bonus: raw?.bonus === true, streak };
}

// These helpers operate on a private transaction copy, never on a committed save.
function rollover(next, now) {
  const days = day(now) - day(next.updatedAt);
  if (days <= 0) return;
  const { bonus, streak } = next.economy;
  next.economy = ledger({ streak: days === 1 && bonus ? streak : 0 });
}

function presence(next, seconds, now) {
  if (!Number.isFinite(seconds) || seconds <= 0 || now < next.updatedAt) return false;
  const book = next.economy;
  if (book.checkins >= LIMIT) return false;
  // A heartbeat spanning midnight credits only the part in the new day.
  book.seconds += Math.min(seconds, (now % 86400000) / 1000);
  const earned = Math.min(LIMIT - book.checkins, Math.floor(book.seconds / PERIOD));
  book.checkins += earned;
  book.seconds = book.checkins === LIMIT ? 0 : book.seconds % PERIOD;
  next.stats.coins = Math.min(Number.MAX_SAFE_INTEGER, next.stats.coins + earned * REWARD);
  return true;
}

function care(next) {
  if (next.economy.bonus) return;
  next.economy.bonus = true;
  next.economy.streak++;
  next.stats.coins = Math.min(Number.MAX_SAFE_INTEGER, next.stats.coins + BONUS);
}

function rebirth(next, action) {
  if (action.seed !== next.dna.seed || action.confirmed !== true)
    throw new Error('Confirm the current DNA reset.');
  if (next.stats.coins < RESET_PRICE) throw new Error('DNA reset costs 3,000 coins.');
  const archived = structuredClone(next);
  delete archived.sanctuary;
  next.sanctuary = [...(next.sanctuary || []), archived];
  next.stats.coins -= RESET_PRICE;
  next.dna = profile(next.updatedAt, { generation: next.dna.generation + 1 });
  next.preferences = next.dna.quirks;
}

module.exports = { profile, validTraits, ledger, rollover, presence, care, rebirth };
