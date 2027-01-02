import test from 'node:test';
import assert from 'node:assert/strict';
import { getPlatformProxy } from 'wrangler';
import worker from './worker.mjs';
import { readFileSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { client } from '../friends-client.js';
test('two desktop profiles use the Worker and isolated D1, including offline and restart', async () => {
  const mf = await getPlatformProxy({ configPath: 'social/local.jsonc', persist: false });
  try {
    const db = mf.env.DB;
    await db.exec(readFileSync('social/schema.sql', 'utf8'));
    const dir = mkdtempSync(join(tmpdir(), 'friends-'));
    let offline = false,
      requests = 0;
    const looks = {
      pip: { dna: { name: 'Pip' }, equipped: { hat: 'tide-cap', outfit: 'harbor' }, fur: 'Honey', dye: 'Rose' },
      fig: {
        dna: { name: 'Fig' },
        equipped: { pants: 'plum-quilt', shoes: 'deck-shoes', outfit: 'star-cloak', held: 'coffee' },
        fur: 'Ash',
        dye: 'Original',
      },
    };
    const vault = {
      isEncryptionAvailable: () => true,
      getSelectedStorageBackend: () => 'gnome_libsecret',
      encryptString: value => Buffer.from('os:' + value),
      decryptString: buf => Buffer.from(buf).toString().slice(3),
    };
    const install = (id, name) =>
      client(
        join(dir, id),
        vault,
        () => {
          looks[id].dna.name = name;
          return looks[id];
        },
        async (url, init) => {
          requests++;
          assert.ok(!init.body.includes('Private text'));
          if (offline) throw Error();
          return worker.fetch(new Request(url, init), mf.env);
        }
      );
    let a = install('pip', 'Pip');
    const b = install('fig', 'Fig');
    const ask = async (c, op = 'sync', code, note) => {
      const result = await c.request({ op, code, note });
      assert.ok(!result.error, result.error);
      return result;
    };
    await ask(a);
    assert.equal(requests, 0);
    const { code: A } = await ask(a, 'enable'),
      { code: B } = await ask(b, 'enable');
    assert.ok(A && B && A !== B);
    await ask(a, 'add', B.slice(0, 5).toLowerCase() + ' ' + B.slice(5));
    await ask(b, 'accept', A);
    const seenByFig = (await ask(b)).people[0];
    const seenByPip = (await ask(a)).people[0];
    assert.deepEqual(seenByFig.equipped, looks.pip.equipped);
    assert.equal(seenByFig.fur, 'Honey');
    assert.equal(seenByFig.dye, 'Rose');
    assert.deepEqual(seenByPip.equipped, looks.fig.equipped);
    assert.equal(seenByPip.fur, 'Ash');
    looks.pip.equipped = { hat: 'witch', outfit: 'berry' };
    looks.pip.dye = 'Original';
    assert.deepEqual((await ask(a)).people[0].equipped, looks.fig.equipped);
    assert.deepEqual((await ask(b)).people[0].equipped, looks.pip.equipped);
    assert.equal((await ask(b)).people[0].dye, 'Original');
    await ask(a, 'note', B, 'Private text');
    assert.equal((await ask(a)).people[0].note, 'Private text');
    assert.equal((await ask(b)).people[0].note, '');
    await ask(a, 'visit', B);
    await ask(b, 'welcome', A);
    assert.equal((await ask(a)).people[0].status, 'active');
    assert.equal((await ask(b)).people[0].status, 'active');
    a = install('pip', 'Pippin');
    assert.equal((await ask(a)).code, A);
    const p = (await ask(b)).people[0];
    assert.equal(p.status, 'friends');
    assert.equal(p.name, 'Pippin');
    await ask(a, 'visit', B);
    await ask(b, 'welcome', A);
    await ask(a);
    offline = true;
    const down = await a.request({ op: 'sync' });
    assert.match(down.error, /offline/);
    assert.equal(down.people[0].status, 'active');
    offline = false;
    assert.equal((await ask(a)).people[0].status, 'active');
    await ask(a, 'off');
    const n = requests;
    await ask(a);
    assert.equal(n, requests);
    if (process.platform !== 'win32') assert.equal(statSync(join(dir, 'pip')).mode & 0o077, 0);
    const pip = readFileSync(join(dir, 'pip'), 'utf8');
    const pipKey = readFileSync(join(dir, 'pip.key'), 'utf8');
    assert.doesNotMatch(pip, /[a-f0-9]{64}/);
    assert.doesNotMatch(pipKey, /[a-f0-9]{64}/);
    assert.equal(JSON.parse(pip).key.local, undefined);
  } finally {
    await mf.dispose();
  }
});
