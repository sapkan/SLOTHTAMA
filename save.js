const { randomUUID } = require('node:crypto');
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
  let save = advance(normalizeSave(readSave(file), startedAt, items), startedAt);

  function get() {
    return structuredClone(save);
  }

  function commit(next) {
    writeSave(file, next);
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

  return { get, dispatch, flush };
}

module.exports = { openSave };
