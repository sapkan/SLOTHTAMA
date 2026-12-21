// Copyright (c) 2026 sapkan. All rights reserved.
const { writeFileSync } = require('node:fs');
const { createPublicKey } = require('node:crypto');
const path = require('node:path');

function endpoint(name) {
  const value = process.env[name]?.trim();
  if (!value) return '';
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error(name + ' must be a public HTTPS URL without credentials, a query or a fragment.');
  }
  return url.href;
}

const pem = process.env.SLOTH_UPDATE_PUBLIC_KEY?.trim();
let publicKey = '';
if (pem) {
  if (!/^-----BEGIN PUBLIC KEY-----[\r\n]+[A-Za-z0-9+/=\r\n]+-----END PUBLIC KEY-----$/.test(pem)) {
    throw new Error('SLOTH_UPDATE_PUBLIC_KEY must contain only a PEM public key.');
  }
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Expected an Ed25519 public key.');
  publicKey = key.export({ format: 'pem', type: 'spki' });
}

const channel = process.env.SLOTH_RELEASE_CHANNEL || 'stable';
if (!['beta', 'stable'].includes(channel)) throw new Error('Unknown release channel.');
const feedUrl = endpoint('SLOTH_UPDATE_FEED_URL');
if (Boolean(feedUrl) !== Boolean(publicKey)) {
  throw new Error('Provide both the public update key and feed URL, or leave both blank.');
}
const shellUpdates = process.env.SLOTH_SIGN_RELEASE === '1' && Boolean(publicKey && feedUrl);
const reportUrl = endpoint('SLOTH_REPORT_URL');
const config = { publicKey, feedUrl, reportUrl, channel, shellUpdates };
const target = process.argv[2] || path.resolve(__dirname, '..', 'release-public.json');
writeFileSync(target, JSON.stringify(config, null, 2) + '\n');
