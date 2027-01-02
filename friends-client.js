// Copyright (c) 2026 sapkan. All rights reserved.
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const { writeAtomic } = require('./save');
function friendsEndpoint() {
  const fallback = 'https://slothy-friends.jcarkana.workers.dev/friends';
  const value = process.env.SLOTHY_FRIENDS_URL;
  if (!value) return fallback;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return url.href;
  } catch {
    /* Keep the shipped Friends host when the override is not a URL. */
  }
  return fallback;
}
const endpoint = friendsEndpoint();
function normalizeCode(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, '')
    .slice(0, 10);
}
function client(file, vault, profile, transport = fetch) {
  const read = () => JSON.parse(fs.readFileSync(file, 'utf8'));
  const backupFile = file + '.key';
  let data,
    locked = false;
  try {
    data = read();
  } catch {
    locked = fs.existsSync(file);
    data = { enabled: false, notes: {} };
    if (!locked && fs.existsSync(backupFile)) {
      try {
        const backup = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
        if (typeof backup?.cipher === 'string') data.key = { cipher: backup.cipher };
      } catch {
        locked = true;
      }
    }
  }
  let cache = { enabled: false },
    restart = true,
    tail = Promise.resolve();
  function save() {
    writeAtomic(file, data);
  }
  function keystoreReady() {
    const backend = vault.getSelectedStorageBackend?.();
    return vault.isEncryptionAvailable() && backend !== 'basic_text' && backend !== 'unknown';
  }
  function wrap(value) {
    return { cipher: vault.encryptString(value).toString('base64') };
  }
  function persistCipher(key) {
    data.key = key;
    save();
    writeAtomic(backupFile, { cipher: key.cipher });
  }
  function secret() {
    if (data.key?.local) {
      if (!keystoreReady()) throw Error('keystore');
      persistCipher(wrap(data.key.local));
    }
    if (!data.key?.cipher) {
      if (!keystoreReady()) throw Error('keystore');
      persistCipher(wrap(randomBytes(32).toString('hex')));
    } else if (!fs.existsSync(backupFile)) writeAtomic(backupFile, { cipher: data.key.cipher });
    const key = vault.decryptString(Buffer.from(data.key.cipher, 'base64'));
    if (!/^[a-f0-9]{64}$/.test(key)) throw Error();
    return key;
  }
  function view() {
    return { ...cache, people: (cache.people || []).map(p => ({ ...p, note: data.notes[p.code] || '' })) };
  }
  async function run({ op, code, note }) {
    if (typeof code === 'string') code = normalizeCode(code);
    if (locked)
      return { enabled: false, error: 'Friends data could not be read. Restore your local backup.' };
    if (op === 'view') return view();
    if (data.pendingOff && op !== 'off') {
      try {
        const pending = await transport(endpoint, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(8500),
          headers: { Authorization: 'Bearer ' + secret(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ op: 'off', name: profile().dna.name }),
        });
        if (pending.ok) {
          delete data.pendingOff;
          save();
        }
      } catch {
        /* Keep the deletion pending until the Friends API accepts it. */
      }
    }
    if (op === 'enable') {
      if (data.pendingOff)
        return {
          enabled: false,
          error: 'Friends is still deleting the previous online data. Try again later.',
        };
      try {
        secret();
      } catch {
        return {
          enabled: false,
          error: 'Friends needs your OS keystore. Sign in to this computer and try again.',
        };
      }
      data.enabled = true;
      save();
      op = 'sync';
    }
    if (!data.enabled && op !== 'off') return { enabled: false };
    if (op === 'off' && !data.key?.cipher && !data.key?.local) {
      data.enabled = false;
      delete data.pendingOff;
      save();
      return { enabled: false };
    }
    if (op === 'note' && typeof note === 'string' && cache.people?.some(p => p.code === code)) {
      data.notes[code] = note.trim().slice(0, 80);
      save();
      return view();
    }
    if (op === 'off') {
      data.enabled = false;
      data.pendingOff = true;
      save();
      restart = true;
      cache = { enabled: false };
    }
    const { dna, equipped, fur, dye } = profile();
    const command = op === 'sync' && restart ? 'restart' : op;
    let credential;
    try {
      credential = secret();
    } catch {
      if (op === 'off') return cache;
      return {
        enabled: false,
        error: 'Friends needs your OS keystore. Sign in to this computer and try again.',
      };
    }
    const res = await transport(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8500),
      headers: { Authorization: 'Bearer ' + credential, 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: command, code, name: dna.name, equipped, fur, dye }),
    });
    if (op === 'off') {
      if (res.ok) {
        delete data.pendingOff;
        save();
      }
      return cache;
    }
    let result;
    try {
      result = await res.json();
    } catch {
      return { ...view(), enabled: true, error: 'Friends is offline. Try again later.' };
    }
    if (!res.ok) {
      if (res.status === 401) restart = true;
      return { ...view(), enabled: true, error: result.error || 'Request unavailable.' };
    }
    if (!Array.isArray(result.people)) throw Error();
    if (['remove', 'block'].includes(op)) {
      delete data.notes[code];
      save();
    }
    restart = false;
    cache = {
      enabled: true,
      code: result.code,
      people: result.people.map(p => ({ ...p, expires: Date.now() + Math.max(0, p.until - result.now) })),
    };
    return view();
  }
  return {
    request(input) {
      tail = tail
        .then(() => run(input))
        .catch(() => {
          cache = {
            ...cache,
            enabled: data.enabled,
            error: data.enabled ? 'Friends is offline. Try again later.' : '',
          };
          return view();
        });
      return tail;
    },
    backup: () => data.key?.cipher,
    restore(cipher) {
      if (data.key || typeof cipher !== 'string' || cipher.length > 4096) return;
      try {
        if (/^[a-f0-9]{64}$/.test(vault.decryptString(Buffer.from(cipher, 'base64')))) {
          data.key = { cipher };
          save();
        }
      } catch {
        /* Backups from another OS account cannot unlock this device key. */
      }
    },
  };
}
module.exports = { client };
