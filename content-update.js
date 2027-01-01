// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash, createPrivateKey, createPublicKey, randomUUID, sign, verify } = require('node:crypto');
const { writeAtomic } = require('./save');

const CONTENT_ENVELOPE_BYTES = 64 * 1024 * 1024;
const MAX_CONTENT_BYTES = 46 * 1024 * 1024;
const MAX_FILE_BYTES = 24 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 128 * 1024;
const MAX_FILES = 500;
const MARKER = '.sloth-content.json';

const REQUIRED_CONTENT = Object.freeze([
  'index.html',
  'items.json',
  'config.js',
  'pet.css',
  'hud.css',
  'shop.css',
  'care.css',
  'boutique.css',
  'behavior.js',
  'item-physics.js',
  'physics.js',
  'surfaces.js',
  'pose.js',
  'patrol.js',
  'clips.js',
  'hud.js',
  'shop.js',
  'study-rig.js',
  'coat.js',
  'portrait.js',
  'study-art.js',
  'desktop-rig.js',
  'pet.js',
  'reveal.js',
  'audio.js',
  'wellness.js',
  'wardrobe.js',
  'accessories.js',
  'tending.js',
  'care.js',
  'boutique.js',
  'vendor/qrcode.js',
  'recovery-ui.js',
  'renderer.js',
  'assets/glade.svg',
]);
const OPTIONAL_CONTENT = Object.freeze({
  'assets/accessories': /^[a-z0-9_-]{1,64}\.(?:png|webp)$/,
  'assets/audio': /^(?:hover|tap|tab|purchase)\.wav$/,
  'app/assets/sloth': /^(?:clips\.json|[a-z0-9_-]{1,64}\.webm)$/,
});

// A content update may include the complete desktop renderer. Older signed
// bundles without this group remain valid.
const MODEL_CONTENT = Object.freeze([
  'friends.js',
  'slothy-approved.js',
  'slothy-clothes.js',
  'slothy-fur.js',
  'slothy-motion.js',
  'slothy-placement.js',
  'slothy-playable.js',
  'slothy-render-worker.js',
  'assets/slothy3d/approved/animal.bin',
  'assets/slothy3d/approved/animal-lite.bin',
  'assets/slothy3d/approved/groom.bin',
]);
const wardrobeFiles = ['fashion.js', 'assets/slothy3d/approved/textiles.webp'];
const modelFiles = new Set(MODEL_CONTENT);
const required = new Set(REQUIRED_CONTENT);
const fields = ['contentVersion', 'minShellVersion', 'maxShellVersion', 'buildDate', 'files'];
const versionPattern =
  /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const numeric = /^\d+$/;

function parseVersion(value) {
  const match = typeof value === 'string' && value.length <= 72 && versionPattern.exec(value);
  if (!match) throw new Error('Invalid content or shell version.');
  const prerelease = match[4]?.split('.') || [];
  if (prerelease.some(part => /^0\d+$/.test(part))) throw new Error('Invalid numeric prerelease identifier.');
  return { core: match.slice(1, 4).map(Number), prerelease };
}

function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (let i = 0; i < a.core.length; i++) {
    if (a.core[i] !== b.core[i]) return Math.sign(a.core[i] - b.core[i]);
  }
  if (!a.prerelease.length || !b.prerelease.length)
    return Math.sign(b.prerelease.length) - Math.sign(a.prerelease.length);
  for (let i = 0; i < Math.min(a.prerelease.length, b.prerelease.length); i++) {
    const x = a.prerelease[i];
    const y = b.prerelease[i];
    if (x === y) continue;
    const xNumeric = numeric.test(x);
    const yNumeric = numeric.test(y);
    if (xNumeric !== yNumeric) return xNumeric ? -1 : 1;
    if (xNumeric && x.length !== y.length) return Math.sign(x.length - y.length);
    return x < y ? -1 : 1;
  }
  return Math.sign(a.prerelease.length - b.prerelease.length);
}

function onlyKeys(value, keys) {
  return (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key))
  );
}

function allowed(name) {
  const dir = path.posix.dirname(name);
  return (
    required.has(name) ||
    modelFiles.has(name) ||
    wardrobeFiles.includes(name) ||
    (Object.hasOwn(OPTIONAL_CONTENT, dir) &&
      OPTIONAL_CONTENT[dir].test(path.posix.basename(name)) &&
      name === dir + '/' + path.posix.basename(name))
  );
}

function canonicalManifest(manifest) {
  if (!onlyKeys(manifest, fields)) throw new Error('Malformed content manifest.');
  const { contentVersion, minShellVersion, maxShellVersion, buildDate, files } = manifest;
  parseVersion(contentVersion);
  if (compareVersions(minShellVersion, maxShellVersion) > 0)
    throw new Error('Invalid shell compatibility range.');
  if (
    typeof buildDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(buildDate) ||
    !Number.isFinite(Date.parse(buildDate)) ||
    new Date(buildDate).toISOString() !== buildDate
  ) {
    throw new Error('Invalid content build date.');
  }
  if (!files || typeof files !== 'object' || Array.isArray(files))
    throw new Error('Missing content file hashes.');
  const names = Object.keys(files).sort();
  if (names.length > MAX_FILES || !REQUIRED_CONTENT.every(file => Object.hasOwn(files, file))) {
    throw new Error('The content manifest has a missing required file or too many files.');
  }
  if (
    names.some(
      name => !allowed(name) || typeof files[name] !== 'string' || !/^[a-f0-9]{64}$/.test(files[name])
    )
  ) {
    throw new Error('The content manifest contains a disallowed file or invalid hash.');
  }
  const modelCount = names.filter(name => modelFiles.has(name)).length;
  if (modelCount && modelCount !== MODEL_CONTENT.length) {
    throw new Error('The content manifest has an incomplete desktop 3D model.');
  }
  if (
    wardrobeFiles.some(name => names.includes(name)) &&
    (!modelCount || !wardrobeFiles.every(name => names.includes(name)))
  ) {
    throw new Error('Incomplete wardrobe content.');
  }
  return Buffer.from(
    JSON.stringify({
      contentVersion,
      minShellVersion,
      maxShellVersion,
      buildDate,
      files: Object.fromEntries(names.map(name => [name, files[name]])),
    })
  );
}

function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function decodeBase64(text, limit) {
  if (typeof text !== 'string' || text.length > 4 * Math.ceil(limit / 3))
    throw new Error('Content file exceeds its size limit.');
  const bytes = Buffer.from(text, 'base64');
  if (bytes.length > limit || bytes.toString('base64') !== text)
    throw new Error('Malformed base64 content or signature.');
  return bytes;
}

function verifyManifest(manifest, signature, key, shellVersion) {
  const canonical = canonicalManifest(manifest);
  const bytes = decodeBase64(signature, 64);
  if (key?.asymmetricKeyType !== 'ed25519' || bytes.length !== 64 || !verify(null, canonical, key, bytes)) {
    throw new Error('Content signature verification failed.');
  }
  if (
    compareVersions(shellVersion, manifest.minShellVersion) < 0 ||
    compareVersions(shellVersion, manifest.maxShellVersion) > 0
  ) {
    throw new Error('This content is incompatible with the installed shell.');
  }
  return canonical;
}

function decodeEnvelope(envelope, key, shellVersion) {
  if (Buffer.isBuffer(envelope) || typeof envelope === 'string') {
    if (Buffer.byteLength(envelope) > CONTENT_ENVELOPE_BYTES)
      throw new Error('Content download is too large.');
    envelope = JSON.parse(envelope.toString());
  }
  if (!onlyKeys(envelope, ['manifest', 'signature', 'files'])) throw new Error('Malformed content envelope.');
  const { manifest, signature, files } = envelope;
  const canonical = verifyManifest(manifest, signature, key, shellVersion);
  const names = Object.keys(manifest.files);
  if (!onlyKeys(files, names)) throw new Error('Content files do not match the signed manifest.');
  let size = 0;
  const decoded = new Map();
  for (const name of names) {
    const data = decodeBase64(files[name], Math.min(MAX_FILE_BYTES, MAX_CONTENT_BYTES - size));
    if (hash(data) !== manifest.files[name])
      throw new Error('Content hash verification failed for ' + name + '.');
    decoded.set(name, data);
    size += data.length;
  }
  return { manifest, signature, canonical, decoded };
}

function fileAt(folder, name) {
  return path.join(folder, ...name.split('/'));
}

function boundedRead(file, limit) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.size > limit) throw new Error('An unexpected or oversized file was found.');
  return fs.readFileSync(file);
}

function ensureDirectory(directory) {
  if (!fs.lstatSync(directory).isDirectory()) throw new Error('Expected a regular content directory.');
}

function syncDirectory(directory) {
  if (process.platform === 'win32') return;
  const fd = fs.openSync(directory, 'r');
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function writeDurable(file, bytes) {
  const fd = fs.openSync(file, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, bytes);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function directoriesFor(names) {
  const dirs = new Set();
  for (const name of names) {
    for (let dir = path.posix.dirname(name); dir !== '.'; dir = path.posix.dirname(dir)) dirs.add(dir);
  }
  return dirs;
}

function verifyDirectory(root, version, key, shellVersion) {
  const folder = path.join(root, version);
  ensureDirectory(root);
  ensureDirectory(folder);
  const { manifest, signature } = JSON.parse(boundedRead(path.join(folder, MARKER), MAX_MANIFEST_BYTES));
  const canonical = verifyManifest(manifest, signature, key, shellVersion);
  if (manifest.contentVersion !== version) throw new Error('Unexpected version directory.');
  const names = Object.keys(manifest.files);
  const expected = new Set([MARKER, ...names]);
  const dirs = directoriesFor(names);
  let total = 0;
  function checkTree(directory, prefix = '') {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const name = prefix + entry.name;
      const file = path.join(directory, entry.name);
      if (entry.isDirectory() && dirs.has(name)) {
        checkTree(file, name + '/');
      } else if (entry.isFile() && expected.delete(name)) {
        if (name !== MARKER) {
          const bytes = boundedRead(file, Math.min(MAX_FILE_BYTES, MAX_CONTENT_BYTES - total));
          if (hash(bytes) !== manifest.files[name])
            throw new Error('Stored content failed hash verification.');
          total += bytes.length;
        }
      } else {
        throw new Error('Unexpected entry in the installed content.');
      }
    }
  }
  checkTree(folder);
  if (expected.size) throw new Error('Installed content is missing files.');
  return canonical;
}

const emptyPointer = () => ({ good: null, previous: null, pending: null, rejected: null });
const pointerKeys = Object.keys(emptyPointer());
function newer(a, b) {
  if (b && (!a || compareVersions(b, a) > 0)) return b;
  return a;
}

function openContentStore({
  root,
  bundledPath,
  shellVersion,
  bundledVersion = shellVersion,
  publicKey,
  fault = () => {},
}) {
  parseVersion(shellVersion);
  parseVersion(bundledVersion);
  let key,
    state = emptyPointer(),
    reason;
  let staged = null;
  const pointer = path.join(root, 'pointer.json');

  function persist(next) {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    ensureDirectory(root);
    writeAtomic(pointer, next, (step, file) => fault('pointer-' + step, file));
    state = next;
  }

  function checkStored(version) {
    verifyDirectory(root, version, key, shellVersion);
  }

  function isUsable(version) {
    if (!version || compareVersions(version, bundledVersion) <= 0) return false;
    try {
      checkStored(version);
      return true;
    } catch {
      return false;
    }
  }

  try {
    if (publicKey) key = publicKey.type === 'public' ? publicKey : createPublicKey(publicKey);
    if (key && key.asymmetricKeyType !== 'ed25519')
      throw new Error('Expected an Ed25519 content public key.');
    if (key && fs.existsSync(pointer)) {
      ensureDirectory(root);
      const recorded = JSON.parse(boundedRead(pointer, 4096));
      if (!onlyKeys(recorded, pointerKeys)) throw new Error('Malformed content pointer.');
      for (const field of pointerKeys) if (recorded[field] !== null) parseVersion(recorded[field]);

      // A restart before health acceptance is treated as an interrupted
      // activation. Preserve the last accepted selection and block retries.
      let rejected = newer(recorded.rejected, recorded.pending);
      if (recorded.pending) reason = 'An interrupted content update was rolled back.';
      const goodValid = isUsable(recorded.good);
      const previous = isUsable(recorded.previous) ? recorded.previous : null;
      const good = goodValid ? recorded.good : previous;
      if (recorded.good && !goodValid) {
        rejected = newer(rejected, recorded.good);
        reason = 'Content could not be verified. Loaded the last trusted copy.';
      }
      const next = { good, previous: goodValid ? previous : null, pending: null, rejected };
      state = next;
      if (JSON.stringify(next) !== JSON.stringify(recorded)) persist(next);
    }
  } catch {
    key = key?.asymmetricKeyType === 'ed25519' ? key : null;
    reason ||= 'Content settings could not be read. Loaded the bundled content.';
  }

  function select() {
    const version = state.pending || state.good;
    const selection = {
      version: version || bundledVersion,
      path: version ? path.join(root, version) : bundledPath,
      pending: Boolean(state.pending),
    };
    if (reason) selection.reason = reason;
    return selection;
  }

  function trimOldDirectories() {
    const keep = new Set([state.good, state.previous, state.pending, staged]);
    try {
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (
          !entry.isDirectory() ||
          keep.has(entry.name) ||
          (!versionPattern.test(entry.name) && !/^\.stage-[a-f0-9-]{36}$/.test(entry.name))
        )
          continue;
        fs.rmSync(path.join(root, entry.name), { recursive: true, force: true });
      }
    } catch {
      // Cleanup is opportunistic. A failed removal cannot affect selection.
    }
  }

  function requireNextVersion(version) {
    for (const floor of [bundledVersion, state.good, state.rejected]) {
      if (floor && compareVersions(version, floor) <= 0) {
        throw new Error('Content must be newer than the installed and rejected versions.');
      }
    }
  }

  function stage(envelope) {
    if (!key) throw new Error('Signed content updates are not configured.');
    const { manifest, signature, canonical, decoded } = decodeEnvelope(envelope, key, shellVersion);
    const version = manifest.contentVersion;
    requireNextVersion(version);
    if (state.pending || (staged && compareVersions(version, staged) < 0)) {
      throw new Error('A pending or newer content update is already staged.');
    }
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    ensureDirectory(root);
    const destination = path.join(root, version);
    if (fs.existsSync(destination)) {
      if (!verifyDirectory(root, version, key, shellVersion).equals(canonical)) {
        throw new Error('A version cannot be reused for different content.');
      }
    } else {
      const folder = path.join(root, '.stage-' + randomUUID());
      fs.mkdirSync(folder, { mode: 0o700 });
      try {
        const dirs = [...directoriesFor(decoded.keys())].sort((a, b) => a.length - b.length);
        for (const dir of dirs) fs.mkdirSync(fileAt(folder, dir), { mode: 0o700 });
        for (const [name, bytes] of decoded) {
          fault('content-write', name);
          writeDurable(fileAt(folder, name), bytes);
        }
        writeDurable(
          path.join(folder, MARKER),
          Buffer.from(JSON.stringify({ manifest: JSON.parse(canonical), signature }))
        );
        for (const dir of dirs.reverse()) syncDirectory(fileAt(folder, dir));
        syncDirectory(folder);
        fault('content-rename', destination);
        fs.renameSync(folder, destination);
        syncDirectory(root);
      } finally {
        fs.rmSync(folder, { recursive: true, force: true });
      }
    }
    staged = version;
    trimOldDirectories();
    return version;
  }

  function activate(version) {
    requireNextVersion(version);
    if (state.pending || version !== staged) throw new Error('Choose the currently staged content version.');
    checkStored(version);
    persist({ ...state, pending: version });
    reason = undefined;
    staged = null;
    return select();
  }

  function accept() {
    if (state.pending) {
      checkStored(state.pending);
      persist({ ...state, good: state.pending, previous: state.good, pending: null });
      trimOldDirectories();
    }
    return select();
  }

  function reject(version) {
    parseVersion(version);
    const pending = state.pending === version;
    if (state.good === version || state.previous === version)
      throw new Error('Select a candidate rather than trusted content.');
    const rejected = newer(state.rejected, version);
    const next = { ...state, pending: pending ? null : state.pending, rejected };
    try {
      persist(next);
    } catch (error) {
      if (!pending) throw error;
      // Restore the last good content immediately even if the device is
      // full. The unaccepted pointer on disk triggers recovery on restart.
      state = next;
    }
    if (staged === version) staged = null;
    if (pending) reason = 'The content update was rolled back. Loaded the last trusted copy.';
    trimOldDirectories();
    return select();
  }

  function rollback() {
    return state.pending ? reject(state.pending) : select();
  }

  return { select, stage, activate, accept, rollback, reject };
}

function createContentBundle({
  source,
  contentVersion,
  minShellVersion,
  maxShellVersion,
  buildDate = new Date().toISOString(),
  privateKey,
}) {
  const key = privateKey?.type === 'private' ? privateKey : createPrivateKey(privateKey);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('An Ed25519 content-signing key is required.');
  const files = {};
  const hashes = {};
  const names = [...REQUIRED_CONTENT];
  ensureDirectory(source);
  names.push(...[...MODEL_CONTENT, ...wardrobeFiles].filter(name => fs.existsSync(fileAt(source, name))));
  for (const [dir, pattern] of Object.entries(OPTIONAL_CONTENT)) {
    const folder = fileAt(source, dir);
    if (!fs.existsSync(folder)) continue;
    ensureDirectory(folder);
    names.push(
      ...fs
        .readdirSync(folder)
        .filter(name => pattern.test(name))
        .map(name => dir + '/' + name)
    );
  }
  for (const dir of directoriesFor(names)) ensureDirectory(fileAt(source, dir));
  let total = 0;
  for (const name of names.sort()) {
    const data = boundedRead(fileAt(source, name), Math.min(MAX_FILE_BYTES, MAX_CONTENT_BYTES - total));
    files[name] = data.toString('base64');
    hashes[name] = hash(data);
    total += data.length;
  }
  const manifest = { contentVersion, minShellVersion, maxShellVersion, buildDate, files: hashes };
  const signature = sign(null, canonicalManifest(manifest), key).toString('base64');
  return { manifest, signature, files };
}

module.exports = {
  openContentStore,
  createContentBundle,
  canonicalManifest,
  parseVersion,
  compareVersions,
  REQUIRED_CONTENT,
  MODEL_CONTENT,
  CONTENT_ENVELOPE_BYTES,
};
