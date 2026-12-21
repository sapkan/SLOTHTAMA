// Copyright (c) 2026 sapkan. All rights reserved.
const { createHash, randomBytes } = require('node:crypto');

// Version 1 uses SHA-256 as a counter-based generator. Each concern uses
// a separate label, and each draw hashes seed + ":" + label + ":" + counter.
// Existing trait labels and sampling live in economy.js and are frozen for v1.
const VERSION = 1;
const BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const names = Object.freeze([
  'Dot',
  'Fern',
  'Fig',
  'Juniper',
  'Miso',
  'Moss',
  'Nori',
  'Olive',
  'Pebble',
  'Pip',
  'Poppy',
  'Wren',
]);
function digest(seed, label) {
  return createHash('sha256')
    .update(seed + ':' + label + ':0')
    .digest();
}
function generate(seed, createdAt) {
  const bytes = digest(seed, 'identity-id').subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const slug = bytes.toString('hex');
  return {
    slothId: [
      slug.slice(0, 8),
      slug.slice(8, 12),
      slug.slice(12, 16),
      slug.slice(16, 20),
      slug.slice(20),
    ].join('-'),
    createdAt,
    generatorVersion: VERSION,
    name: names[digest(seed, 'identity-name').readUInt16BE() % names.length],
    quirks: digest(seed, 'identity-quirks')[0] & 15,
    baseLook: { coat: 'brown-throated', tone: digest(seed, 'identity-coat')[0] % 3 },
  };
}
function newSeed() {
  return randomBytes(16).toString('hex');
}

function encode(buffer) {
  let bits = 0,
    value = 0,
    output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += BASE32[(value >>> bits) & 31];
    }
  }
  if (bits) output += BASE32[(value << (5 - bits)) & 31];
  return output;
}
function recoveryCode(dna) {
  const bytes = Buffer.from(dna.seed, 'hex');
  const metadata = Buffer.alloc(6);
  metadata[0] = VERSION;
  metadata[1] = dna.quirks ?? generate(dna.seed, 0).quirks;
  metadata.writeUInt32BE(Math.min(0xffffffff, Math.floor((dna.createdAt || 0) / 1000)), 2);
  const payload = Buffer.concat([metadata, bytes]);
  const checksum = createHash('sha256').update(payload).digest().subarray(0, 3);
  return encode(Buffer.concat([payload, checksum]))
    .match(/.{1,5}/g)
    .join('-');
}
function readCode(code) {
  if (typeof code !== 'string' || code.length > 100) throw Error('Check the recovery code.');
  const text = code.toUpperCase().replace(/[-\s]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  const result = [];
  let bits = 0,
    value = 0;
  for (const letter of text) {
    const i = BASE32.indexOf(letter);
    if (i < 0) throw Error('Check the recovery code.');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      result.push((value >>> bits) & 255);
    }
  }
  const raw = Buffer.from(result);
  if (![25, 41].includes(raw.length) || raw[0] !== VERSION || encode(raw) !== text)
    throw Error('Check the recovery code.');
  const seed = raw.subarray(6, -3).toString('hex');
  const quirks = raw[1];
  const createdAt = raw.readUInt32BE(2) * 1000;
  if (quirks > 15 || recoveryCode({ seed, quirks, createdAt }).replace(/-/g, '') !== text)
    throw Error('One or more letters in the recovery code are incorrect.');
  return { seed, quirks, createdAt };
}
module.exports = { generate, newSeed, recoveryCode, readCode };
