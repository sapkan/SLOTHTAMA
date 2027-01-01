// Copyright (c) 2026 sapkan. All rights reserved.
const { randomUUID, createHash, createHmac } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { advance, applyAction, normalizeSave } = require('./stats');
const economy = require('./economy');
const wellness = require('./wellness');
const identity = require('./identity');
const appVersion = require('./package.json').version;
const SNAPSHOT_ACTIONS = 12;
const BACKUPS = 4;
const MAX_BACKUP_BYTES = 8 * 1024 * 1024;
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const exists = name => fs.existsSync(name);
const stamp = seq => String(seq).padStart(16, '0');

function seal(body) {
  return { ...body, checksum: sha(body) };
}
function unseal(record) {
  if (!record || typeof record !== 'object') return;
  const { checksum, ...body } = record;
  if (sha(body) === checksum) return body;
}
function read(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}
function syncDirectory(directory) {
  // Windows does not expose directory fsync through Node. The temporary
  // file is flushed before rename on every platform.
  if (process.platform === 'win32') return;
  const fd = fs.openSync(directory, 'r');
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}
function writeAtomic(file, value, step = () => {}) {
  const dir = path.dirname(file);
  const made = fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (made) syncDirectory(path.dirname(made));
  const temp = file + '.tmp-' + randomUUID();
  const bytes = JSON.stringify(value) + '\n';
  try {
    const fd = fs.openSync(temp, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, bytes, 'utf8');
      step('write', file);
      fs.fsyncSync(fd);
      step('fsync', file);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, file);
    step('rename', file);
    syncDirectory(dir);
    if (fs.readFileSync(file, 'utf8') !== bytes) throw Error('Save verification failed.');
    step('verify', file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}
function validVitals(state) {
  return (
    state?.version === 1 &&
    Number.isSafeInteger(state.updatedAt) &&
    state.updatedAt >= 0 &&
    state.stats &&
    ['energy', 'hunger', 'affection'].every(
      k => Number.isFinite(state.stats[k]) && state.stats[k] >= 0 && state.stats[k] <= 100
    ) &&
    Number.isSafeInteger(state.stats.coins) &&
    state.stats.coins >= 0
  );
}
function validState(state, archived = false) {
  return (
    validVitals(state) &&
    state.inventory &&
    !Array.isArray(state.inventory) &&
    typeof state.inventory === 'object' &&
    Array.isArray(state.placed) &&
    /^(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(state.dna?.seed) &&
    Number.isSafeInteger(state.dna.generatorVersion) &&
    state.dna.generatorVersion >= 1 &&
    typeof state.dna.name === 'string' &&
    state.dna.name.trim().length > 0 &&
    (state.dna.generatorVersion !== 1 || economy.validTraits(state.dna.traits)) &&
    /^[\da-f-]{36}$/.test(state.dna.slothId || '') &&
    (state.sanctuary === undefined ||
      (!archived &&
        Array.isArray(state.sanctuary) &&
        state.sanctuary.every(entry => validState(entry, true))))
  );
}
function recordAt(file) {
  const value = unseal(read(file));
  if (value?.format === 1 && Number.isSafeInteger(value.seq) && value.seq >= 0 && validState(value.state))
    return value;
}
function readBundle(content) {
  if (typeof content !== 'string' || Buffer.byteLength(content) > MAX_BACKUP_BYTES)
    throw Error('This sloth file is too large.');
  let bundle;
  try {
    bundle = unseal(JSON.parse(content));
  } catch {}
  if (
    bundle?.type !== 'SLOTHTAMA' ||
    bundle.version !== 1 ||
    !validState(bundle.state) ||
    !Array.isArray(bundle.journal) ||
    bundle.journal.length > 64 ||
    bundle.journal.some(entry => !validState(unseal(entry)?.state))
  )
    throw Error('This sloth file is damaged or unsupported.');
  return bundle;
}
function openSave(file, { items = [], now = Date.now, fault, keepUnavailable = false } = {}) {
  const clock = typeof now === 'function' ? now : () => now;
  const startedAt = clock();
  const slots = [file, file + '.slot-b'];
  const pointer = file + '.current';
  const folder = file + '.journal';
  const backups = file + '.backups';
  const list = dir =>
    exists(dir)
      ? fs
          .readdirSync(dir)
          .filter(name => /^\d{16}\.json$/.test(name))
          .sort()
          .map(name => path.join(dir, name))
      : [];
  let records = [],
    archives = [],
    unreadable = false;
  try {
    records = list(folder);
    archives = list(backups);
  } catch {
    unreadable = true;
  }
  const anchor = unseal(read(pointer));
  const order =
    Number.isInteger(anchor?.slot) && [0, 1].includes(anchor.slot) ? [anchor.slot, 1 - anchor.slot] : [0, 1];
  let recovered = order
    .map(index => recordAt(slots[index]))
    .filter(Boolean)
    .sort((a, b) => b.seq - a.seq)[0];
  let slot = slots.findIndex(name => recordAt(name)?.seq === recovered?.seq);
  if (!recovered) slot = 1;
  // Records store after-images so replay is independent of the current
  // catalogue, random number generator, and wall clock.
  for (const name of [...records, ...archives]) {
    const entry = recordAt(name);
    if (entry && (!recovered || entry.seq > recovered.seq)) recovered = entry;
  }
  function legacy() {
    let key;
    try {
      key = fs.readFileSync(file + '.key');
    } catch {}
    for (const name of [file, file + '.bak']) {
      const raw = read(name);
      if (!validVitals(raw)) continue;
      if (!key && !raw.checksum && !raw.dna && !exists(file + '.key')) return { state: raw, source: raw };
      if (key && raw.checksum) {
        const { checksum, ...body } = raw;
        const signature = createHmac('sha256', key).update(JSON.stringify(body)).digest('hex');
        if (checksum === signature) return { state: body, source: raw };
      }
    }
  }
  // A stale pre-migration mirror must never replace a damaged modern save.
  const modern = [slots[1], pointer, folder, backups].some(exists);
  const migration = recovered || modern ? undefined : legacy();
  const old = migration?.state;
  const existing = modern || [file, file + '.bak', file + '.key', file + '.legacy'].some(exists);
  let readOnly = unreadable || (!recovered && !old && existing) || recovered?.state.dna.generatorVersion > 1;
  let issue = readOnly ? 'Your save needs recovery. Import a backup or enter a Recovery Code.' : '';
  if (
    !issue &&
    recovered &&
    recovered.seq < Math.max(anchor?.seq ?? 0, Number(path.basename(records.at(-1) || '0', '.json')))
  ) {
    issue = 'Recovered an earlier verified save. A newer copy could not be read.';
  }
  let seq = Math.max(
    recovered?.seq ?? -1,
    ...[...records, ...archives].map(name => Number(path.basename(name, '.json')))
  );
  let checkpointSeq = anchor?.seq ?? -1;
  let lastSaved = recovered?.savedAt ?? 0;
  const previous = recovered?.state || old;
  let save;
  try {
    save = advance(normalizeSave(previous, startedAt, items, { keepUnavailable }), startedAt);
  } catch {
    readOnly = true;
    issue = 'This save could not be migrated. Your original files are available for recovery.';
    save = normalizeSave(undefined, startedAt, items);
  }
  const away =
    previous && startedAt - previous.updatedAt >= 60000
      ? {
          minutes: Math.min(480, Math.floor((startedAt - previous.updatedAt) / 60000)),
          hunger: Math.max(0, Math.round(save.stats.hunger - previous.stats.hunger)),
        }
      : null;
  const get = () => structuredClone(save);
  const status = () => ({ issue, readOnly, lastSaved, away });

  function checkpoint(entry) {
    const nextSlot = 1 - slot;
    writeAtomic(slots[nextSlot], entry, fault);
    writeAtomic(pointer, seal({ slot: nextSlot, seq: entry.seq }), fault);
    slot = nextSlot;
    const backup = path.join(backups, stamp(entry.seq) + '.json');
    writeAtomic(backup, entry, fault);
    if (!recordAt(backup)) throw Error('The backup could not be verified.');
    const copies = list(backups).filter(name => recordAt(name));
    for (const name of copies.slice(0, -BACKUPS)) fs.rmSync(name, { force: true });
    const floor = recordAt(copies.at(-2) || backup)?.seq;
    for (const name of list(folder).slice(0, -64)) {
      if (Number(path.basename(name, '.json')) < floor) fs.rmSync(name, { force: true });
    }
    checkpointSeq = entry.seq;
  }
  function commit(next, kind, force = false) {
    const at = clock();
    let index = seq + 1;
    while (exists(path.join(folder, stamp(index) + '.json'))) index++;
    const entry = seal({
      format: 1,
      seq: index,
      savedAt: at,
      kind,
      state: { ...next, lastSimTimestamp: next.updatedAt },
    });
    const destination = path.join(folder, stamp(index) + '.json');
    try {
      writeAtomic(destination, entry, fault);
    } catch (error) {
      // A rename can succeed before a directory sync or verification fails.
      // Reconcile that record before any later flush can overwrite its state.
      if (!exists(destination)) throw error;
      try {
        syncDirectory(folder);
        if (fs.readFileSync(destination, 'utf8') !== JSON.stringify(entry) + '\n') throw error;
      } catch {
        readOnly = true;
        issue = 'Saving paused. Reopen Slothy! to check the latest copy before making more changes.';
        throw error;
      }
    }
    save = entry.state;
    seq = entry.seq;
    lastSaved = at;
    issue = '';
    if (force || seq - checkpointSeq >= SNAPSHOT_ACTIONS) {
      try {
        checkpoint(entry);
      } catch {
        issue = 'Your actions are saved. Retrying the backup shortly.';
      }
    }
    return get();
  }
  if (!readOnly && !recovered) {
    try {
      if (old && !exists(file + '.legacy')) writeAtomic(file + '.legacy', migration.source, fault);
      commit(save, old ? 'migration' : 'adopt', true);
    } catch {
      readOnly = true;
      issue = 'Could not prepare local storage. Your original files are safe.';
    }
  }
  function dispatch(action) {
    if (readOnly) return { ok: false, error: issue, save: get() };
    let next;
    try {
      next = applyAction(advance(save, clock()), action, items, randomUUID, { keepUnavailable });
    } catch (error) {
      return { ok: false, error: error.message, save: get() };
    }
    try {
      return { ok: true, save: commit(next, action.type) };
    } catch {
      if (!readOnly) issue = 'Could not save. Check available disk space and try again.';
      return { ok: false, error: issue, save: get() };
    }
  }
  function flush() {
    if (readOnly) return get();
    try {
      return commit(advance(save, clock()), 'snapshot', true);
    } catch (error) {
      if (!readOnly) issue = 'Could not save. Retrying shortly.';
      throw error;
    }
  }
  function presence(seconds) {
    if (readOnly || !Number.isFinite(seconds) || seconds <= 0) return;
    const at = clock();
    if (at < save.updatedAt) return;
    const next = advance(save, at);
    // The pet still spends time with you after the daily coin cap.
    economy.presence(next, seconds, at);
    wellness.presence(next.wellness, seconds, at);
    try {
      return commit(next, 'presence');
    } catch (error) {
      if (!readOnly) issue = 'Could not save active time. Retrying shortly.';
      throw error;
    }
  }
  function bundle(friendsKey) {
    if (readOnly) throw Error(issue);
    const body = { type: 'SLOTHTAMA', version: 1, appVersion, state: get(), journal: [] };
    if (friendsKey) body.friendsKey = friendsKey;
    // Full save states can contain a large Sanctuary. Include as many
    // recent records as will fit, preserving the entire current state.
    let bytes = Buffer.byteLength(JSON.stringify(seal(body))) + 1; // writeAtomic appends a newline
    if (bytes > MAX_BACKUP_BYTES)
      throw Error('This sloth’s current save is too large for a portable backup.');
    for (const name of list(folder).slice(-64).reverse()) {
      const record = read(name);
      if (!validState(unseal(record)?.state)) continue;
      bytes += Buffer.byteLength(JSON.stringify(record)) + Number(body.journal.length > 0);
      if (bytes > MAX_BACKUP_BYTES) break;
      body.journal.push(record);
    }
    body.journal.reverse();
    return JSON.stringify(seal(body));
  }
  function importState(state) {
    if (!validState(state) || state.dna.generatorVersion !== 1)
      throw Error('This sloth file is unsupported.');
    const next = normalizeSave(state, clock(), items, { keepUnavailable });
    if (!readOnly) {
      // Store a durable, independent rescue copy before a deliberate switch.
      writeAtomic(file + '.before-import-' + randomUUID() + '.sloth', JSON.parse(bundle()), fault);
    }
    if (readOnly) {
      const rescue = file + '.recovery-' + randomUUID();
      fs.mkdirSync(rescue, { recursive: true, mode: 0o700 });
      for (const name of [file, ...slots.slice(1), pointer, file + '.key', file + '.bak', folder, backups]) {
        if (exists(name))
          fs.cpSync(name, path.join(rescue, path.basename(name)), {
            recursive: true,
            errorOnExist: true,
            force: false,
          });
      }
      syncDirectory(rescue);
    }
    const result = commit(next, 'import', true);
    readOnly = false;
    return result;
  }
  function restoreIdentity(code) {
    const { seed, quirks, createdAt } = identity.readCode(code);
    const at = clock();
    const next = normalizeSave(undefined, at, items);
    next.dna = economy.profile(at, { seed, born: createdAt });
    next.dna.quirks = quirks;
    next.preferences = next.dna.quirks;
    return importState(next);
  }
  return {
    get,
    status,
    dispatch,
    flush,
    presence,
    bundle,
    importState,
    restoreIdentity,
    setItems(next) {
      items = next;
    },
  };
}

module.exports = { openSave, readBundle, writeAtomic, MAX_BACKUP_BYTES };
