import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from './worker.mjs';
export function local() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('schema.sql', import.meta.url), 'utf8'));
  return {
    prepare: s => ({
      bind: (...args) => {
        const st = db.prepare(s);
        return {
          first: () => st.get(...args),
          all: () => ({ results: st.all(...args) }),
          run: () => ({ meta: st.run(...args) }),
        };
      },
    }),
    batch: qs => qs.map(q => q.run()),
  };
}
test('two installations, consent, cancellation, leases, bond, decline, blocks and limits', async () => {
  const DB = local();
  let now = Date.now();
  const user = (id, name) => async (op, code) => {
    const res = await handle(
      new Request('https://test/friends', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + id.repeat(64) },
        body: JSON.stringify({ op, name, code }),
      }),
      { DB },
      now
    );
    return res.json();
  };
  const a = user('a', 'Pip'),
    b = user('b', 'Fig');
  const A = (await a('restart')).code,
    B = (await b('restart')).code;
  assert.notEqual(A, B);
  assert.match(A, /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/);
  const denied = await handle(
    new Request('https://test/friends', {
      method: 'POST',
      headers: { Authorization: 'Bearer invalid-credential' },
    }),
    { DB }
  );
  assert.equal(denied.status, 401);
  assert.ok((await user('c', 'Pip')('home', A)).error);
  assert.equal(
    (await a('add', B.slice(0, 5).toLowerCase() + ' ' + B.slice(5))).people[0].status,
    'pending'
  );
  assert.ok((await a('accept', B)).error);
  await b('decline', A);
  now += 86400001;
  await a('add', B);
  await b('accept', A);
  const state = async () => (await a('sync')).people[0];
  assert.equal((await state()).status, 'friends');
  await a('visit', B);
  now += 86400001;
  assert.equal((await state()).online, false);
  assert.ok((await b('welcome', A)).error);
  await a('visit', B);
  await b('later', A);
  assert.equal((await state()).status, 'friends');
  const play = async () => {
    await a('visit', B);
    const host = await b('welcome', A);
    assert.equal(host.people[0].status, 'ready');
    assert.equal((await state()).status, 'active');
  };
  await play();
  await a('home', B);
  assert.equal((await state()).status, 'friends');
  await play();
  await a('restart');
  assert.equal((await state()).status, 'friends');
  await play();
  now += 400000;
  assert.equal((await state()).status, 'friends');
  now = Math.ceil(now / 86400000) * 86400000;
  for (let n = 0; n < 2; n++) {
    await play();
    for (let j = 0; j < 6; j++) {
      now += 300000;
      await b('sync');
      await state();
    }
    assert.equal((await state()).bond, 1);
    assert.equal((await b('sync')).people[0].bond, 1);
  }
  await b('block', A);
  assert.ok((await a('add', B)).error);
  for (let j = 0; j < 22; j++) await a('add', B);
  assert.match((await a('add', B)).error, /limit/);
});

test('Friends API rejects missing credentials, foreign accepts, and deletes on off', async () => {
  const DB = local();
  const post = (secret, body, headers = {}) =>
    handle(
      new Request('https://test/friends', {
        method: 'POST',
        headers: {
          ...(secret ? { Authorization: 'Bearer ' + secret } : {}),
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify(body),
      }),
      { DB }
    );
  const missing = await post('', { op: 'sync', name: 'Pip' });
  assert.equal(missing.status, 401);
  assert.equal((await missing.json()).error, 'Invalid credential');
  const origin = await post('a'.repeat(64), { op: 'restart', name: 'Pip' }, { Origin: 'https://evil.example' });
  assert.equal(origin.status, 403);
  const pip = await (await post('a'.repeat(64), { op: 'restart', name: 'Pip' })).json();
  const fig = await (await post('b'.repeat(64), { op: 'restart', name: 'Fig' })).json();
  assert.match(pip.code, /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/);
  assert.equal(new Set([pip.code, fig.code]).size, 2);
  assert.doesNotMatch(pip.code, /[01IOL]/);
  await post('a'.repeat(64), { op: 'add', name: 'Pip', code: fig.code });
  const stolen = await post('a'.repeat(64), { op: 'accept', name: 'Pip', code: fig.code });
  assert.equal(stolen.status, 403);
  const outsider = await post('c'.repeat(64), { op: 'restart', name: 'Nim' });
  const outsiderBody = await outsider.json();
  const foreign = await post('c'.repeat(64), { op: 'accept', name: 'Nim', code: pip.code });
  assert.equal(foreign.status, 403);
  assert.equal(outsiderBody.code.length, 10);
  await post('b'.repeat(64), { op: 'accept', name: 'Fig', code: pip.code });
  const off = await post('a'.repeat(64), { op: 'off', name: 'Pip' });
  assert.equal(off.status, 200);
  assert.equal((await DB.prepare('SELECT count(*) AS n FROM pets WHERE code=?').bind(pip.code).first()).n, 0);
  assert.equal(
    (await DB.prepare('SELECT count(*) AS n FROM pairs WHERE a=? OR b=?').bind(pip.code, pip.code).first()).n,
    0
  );
});
