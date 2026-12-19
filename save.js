const { randomUUID, randomBytes, createHmac } = require('node:crypto');
const economy = require('./economy');
const fs = require('node:fs');
const path = require('node:path');
const { advance, applyAction, normalizeSave } = require('./stats');

function readSave(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return null;
    throw error;
  }
}

function writeSave(file, save) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporaryFile = `${file}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporaryFile, `${JSON.stringify(save, null, 2)}\n`, {
      flag: 'wx',
      mode: 0o600,
    });
    fs.renameSync(temporaryFile, file);
  } finally {
    fs.rmSync(temporaryFile, { force: true });
  }
}

function openSave(file, { items = [], now = Date.now } = {}) {
  const clock = typeof now === 'function' ? now : () => now;
  const startedAt = clock();
  const keyFile = file + '.key';
  const backup = file + '.bak';
  const firstRun = !fs.existsSync(keyFile);
  if (firstRun) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(keyFile, randomBytes(32), { flag: 'wx', mode: 0o600 });
  }
  // Local tamper detection only. Keep the key and signed mirror alongside the
  // save when moving to another machine. Neither is exposed to the renderer.
  const key = fs.readFileSync(keyFile);
  if (key.length !== 32) throw new Error('Invalid save key.');
  const sign = data => createHmac('sha256', key).update(JSON.stringify(data)).digest('hex');
  function verified(data) {
    if (!data || !data.checksum) return null;
    const { checksum, ...body } = data;
    return checksum === sign(body) ? body : null;
  }

  const raw = readSave(file);
  const valid = verified(raw);
  const legacy = firstRun && raw?.version === 1 && !('checksum' in raw || 'dna' in raw || 'economy' in raw);
  const source = legacy ? raw : valid || verified(readSave(backup));
  if (!valid && !legacy && fs.existsSync(file)) {
    fs.copyFileSync(file, file + '.rejected-' + randomUUID());
    console.warn('Save integrity check failed.', source ? 'Recovered signed backup.' : 'Original quarantined.');
  }
  let save = advance(normalizeSave(source, startedAt, items), startedAt);
  if (!valid) commit(save); // Persist first generation even before interacting.

  function get() {
    return structuredClone(save);
  }

  function commit(next) {
    const signed = { ...next, checksum: sign(next) };
    writeSave(file, signed);
    try {
      writeSave(backup, signed);
    } catch (error) {
      console.warn('Could not refresh save backup:', error.message);
    }
    save = next;
    return get();
  }

  function dispatch(action) {
    try {
      const next = applyAction(advance(save, clock()), action, items, randomUUID);
      return { ok: true, save: commit(next) };
    } catch (error) {
      return { ok: false, error: error.message, save: get() };
    }
  }

  function flush() {
    return commit(advance(save, clock()));
  }

  // Only main supplies active time. A renderer action cannot mint check-ins.
  function presence(seconds) {
    const now = clock();
    const next = advance(save, now);
    if (economy.presence(next, seconds, now)) return commit(next);
  }

  return { get, dispatch, flush, presence };
}

module.exports = { openSave };
