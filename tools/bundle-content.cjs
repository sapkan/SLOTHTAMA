// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { createContentBundle, CONTENT_ENVELOPE_BYTES } = require('../content-update');
const { writeAtomic } = require('../save');

const usage =
  'Usage: node tools/bundle-content.cjs --version VERSION --min-shell VERSION --max-shell VERSION --output FILE';
try {
  const { values } = parseArgs({
    options: {
      version: { type: 'string' },
      'min-shell': { type: 'string' },
      'max-shell': { type: 'string' },
      output: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(usage);
  } else {
    if (!values.version || !values['min-shell'] || !values['max-shell'] || !values.output)
      throw new Error(usage);
    const envKey = process.env.SLOTH_CONTENT_SIGNING_KEY;
    const keyFile = process.env.SLOTH_CONTENT_SIGNING_KEY_FILE;
    if (Boolean(envKey) === Boolean(keyFile)) {
      throw new Error('Set exactly one of SLOTH_CONTENT_SIGNING_KEY or SLOTH_CONTENT_SIGNING_KEY_FILE.');
    }
    const bundle = createContentBundle({
      source: path.resolve(__dirname, '..'),
      contentVersion: values.version,
      minShellVersion: values['min-shell'],
      maxShellVersion: values['max-shell'],
      privateKey: envKey || fs.readFileSync(keyFile),
    });
    if (Buffer.byteLength(JSON.stringify(bundle)) + 1 > CONTENT_ENVELOPE_BYTES) {
      throw new Error('Reduce the size of optional media before publishing this content.');
    }
    const output = path.resolve(values.output);
    if (fs.existsSync(output)) throw new Error('Choose a new output filename.');
    writeAtomic(output, bundle);
    console.log('Prepared signed content version ' + bundle.manifest.contentVersion + '.');
  }
} catch (error) {
  // Avoid printing private-key parse errors, command-line argument values
  // from parseArgs, or local signing paths into build logs.
  const expected = error.code === undefined && typeof error.message === 'string';
  console.error(
    expected
      ? error.message
      : 'Content bundle failed. Check the arguments, signing configuration and destination.'
  );
  process.exitCode = 1;
}
