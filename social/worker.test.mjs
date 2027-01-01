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
