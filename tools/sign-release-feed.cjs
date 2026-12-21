#!/usr/bin/env node
// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';
const { createPrivateKey, sign } = require('node:crypto');
const { readFileSync, statSync } = require('node:fs');
const { policyBytes, validatePolicy } = require('../release-updates');

try {
  const [input] = process.argv.slice(2);
  if (!input || process.argv.length !== 3)
    throw new Error('Usage: node tools/sign-release-feed.cjs policy.json');
  if (statSync(input).size > 32 * 1024) throw new Error('The policy must fit in 32 KiB.');
  const payload = JSON.parse(readFileSync(input, 'utf8'));
  validatePolicy(payload);
  let key;
  try {
    key = createPrivateKey(process.env.SLOTH_CONTENT_SIGNING_KEY || '');
  } catch {
    throw new Error('Provide the Ed25519 private key through SLOTH_CONTENT_SIGNING_KEY.');
  }
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('The configured key must be Ed25519.');
  const signature = sign(null, policyBytes(payload), key).toString('base64');
  process.stdout.write(JSON.stringify({ payload, signature }) + '\n');
} catch (error) {
  process.stderr.write(
    (error instanceof SyntaxError ? 'The input must be valid JSON.' : error.message) + '\n'
  );
  process.exitCode = 1;
}
