// Copyright (c) 2026 sapkan. All rights reserved.
const path = require('node:path');

function required(name) {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(name + ' is required for a signed build.');
  return value;
}

const config = {
  extraMetadata: {
    slothyBuild: {
      commit: require('node:child_process')
        .execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' })
        .trim(),
      builtAt: new Date().toISOString(),
    },
  },
  extends: path.join(__dirname, '..', 'electron-builder.yml'),
  publish: { provider: 'github', owner: 'sapkan', repo: 'SLOTHTAMA', releaseType: 'draft' },
};
const sign = process.env.SLOTH_SIGN_RELEASE === '1';

if (!sign) {
  process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
  // Apple silicon requires a local code signature even for unsigned tests.
  // This does not establish publisher identity or perform notarization.
  config.mac = { identity: '-', hardenedRuntime: false, notarize: false };
} else if (process.platform === 'darwin') {
  for (const name of [
    'CSC_LINK',
    'CSC_KEY_PASSWORD',
    'APPLE_API_KEY',
    'APPLE_API_KEY_ID',
    'APPLE_API_ISSUER',
  ]) {
    required(name);
  }
  config.forceCodeSigning = true;
  config.mac = { notarize: true };
} else if (process.platform === 'win32') {
  for (const name of ['AZURE_TENANT_ID', 'AZURE_CLIENT_ID', 'AZURE_CLIENT_SECRET']) required(name);
  config.forceCodeSigning = true;
  config.win = {
    azureSignOptions: {
      endpoint: required('SLOTH_AZURE_SIGN_ENDPOINT'),
      codeSigningAccountName: required('SLOTH_AZURE_SIGN_ACCOUNT'),
      certificateProfileName: required('SLOTH_AZURE_SIGN_PROFILE'),
      publisherName: required('SLOTH_WIN_PUBLISHER'),
    },
  };
}

module.exports = config;
