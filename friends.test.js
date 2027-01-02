// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const source = readFileSync(require.resolve('./friends.js'), 'utf8');
const model = import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

test('friend codes stay grouped for copying without changing the stored value', async () => {
  const { groupedCode, normalizeCode } = await model;
  assert.equal(groupedCode('3D7JKMNPQR'), '3D7JK MNPQR');
  assert.equal(groupedCode('3d7jk mnpqr'), '3D7JK MNPQR');
  assert.equal(groupedCode('short'), 'SHORT');
  assert.equal(groupedCode(), '');
  assert.equal(normalizeCode('3d7jk mnpqr'), '3D7JKMNPQR');
  assert.equal(normalizeCode('3D7JK-MNPQR'), '3D7JKMNPQR');
  assert.equal(normalizeCode('ABCDEFGHJK extra'), 'ABCDEFGHJK');
});

test('visit timers round remaining time up and never go negative', async () => {
  const { hoursLeft, minutesLeft } = await model;
  const now = Date.parse('2027-01-01T20:00:00Z');
  assert.equal(minutesLeft(now + 1, now), 1);
  assert.equal(minutesLeft(now + 59_000, now), 1);
  assert.equal(minutesLeft(now + 1_800_000, now), 30);
  assert.equal(minutesLeft(now - 1000, now), 0);
  assert.equal(minutesLeft(undefined, now), 0);
  assert.equal(hoursLeft(now + 1, now), 1);
  assert.equal(hoursLeft(now + 86_400_000, now), 24);
  assert.equal(hoursLeft('soon', now), 0);
});

function mockDom() {
  class El {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase();
      this.children = [];
      this.className = '';
      this.textContent = '';
      this.hidden = false;
      this.disabled = false;
      this.style = {};
      this.attributes = {};
      this.onclick = null;
      this.onkeydown = null;
      this.value = '';
      this.width = 0;
      this.height = 0;
      this.maxLength = 0;
      this.type = '';
      this.offsetWidth = 0;
    }
    append(...nodes) {
      for (const node of nodes) {
        if (node && typeof node === 'object') {
          node.parent = this;
          this.children.push(node);
        }
      }
    }
    replaceChildren(...nodes) {
      this.children = [];
      this.append(...nodes);
    }
    setAttribute(key, value) {
      this.attributes[key] = String(value);
    }
    closest(sel) {
      return sel === '#pet-ui' ? this._ui : null;
    }
    matches() {
      return false;
    }
    contains() {
      return false;
    }
    blur() {}
    cloneNode() {
      const copy = new El(this.tagName);
      copy.width = this.width;
      copy.height = this.height;
      return copy;
    }
    getContext() {
      return {
        drawImage() {},
        clearRect() {},
        save() {},
        restore() {},
        beginPath() {},
        ellipse() {},
        fill() {},
        translate() {},
        rotate() {},
        fillText() {},
        font: '',
        fillStyle: '',
        globalCompositeOperation: '',
      };
    }
  }
  const ui = new El('div');
  const root = new El('section');
  root._ui = ui;
  const scene = new El('canvas');
  global.document = { createElement: tag => new El(tag), activeElement: null };
  global.matchMedia = () => ({ matches: true });
  global.window = { addEventListener() {}, petHost: null };
  return { ui, root, scene };
}

function textOf(node) {
  return [node.textContent, ...(node.children || []).map(textOf)].filter(Boolean).join(' ');
}

function find(node, check) {
  if (check(node)) return node;
  for (const child of node.children || []) {
    const hit = find(child, check);
    if (hit) return hit;
  }
}

function findAll(node, check, found = []) {
  if (check(node)) found.push(node);
  for (const child of node.children || []) findAll(child, check, found);
  return found;
}

test('Friends panel groups codes, rejects incomplete paste, and disables Drop Off while away', async () => {
  const { friends } = await model;
  const { root, scene } = mockDom();
  const sent = [];
  const state = {
    enabled: true,
    code: '3D7JKMNPQR',
    people: [
      {
        code: 'FGHJKMNPQR',
        name: 'Fig',
        status: 'friends',
        online: true,
        bond: 4,
        note: '',
      },
      {
        code: 'MNPRSTUVWX',
        name: 'Moss',
        status: 'friends',
        online: false,
        bond: 2,
        note: '',
      },
    ],
  };
  window.petHost = {
    friends: async input => {
      sent.push(input);
      return state;
    },
    onFriends: () => {},
    copyFriendCode: code => sent.push({ op: 'copy', code }),
  };
  const social = friends({
    root,
    scene,
    save: () => ({ dna: { name: 'Pip' }, equipped: { outfit: 'harbor' } }),
    refresh: () => {},
    open: () => {},
  });
  await Promise.resolve();
  const copy = find(root, node => node.tagName === 'BUTTON' && node.textContent === 'Copy');
  copy.onclick();
  assert.deepEqual(
    sent.filter(item => item.op === 'copy'),
    [{ op: 'copy', code: '3D7JKMNPQR' }]
  );
  assert.match(textOf(root), /3D7JK MNPQR/);
  assert.match(textOf(root), /Pip’s friend code/);
  assert.match(textOf(root), /Fig/);
  assert.match(textOf(root), /Moss/);
  const drops = findAll(root, node => node.tagName === 'BUTTON' && node.textContent === 'Drop Off');
  assert.equal(drops.length, 2);
  assert.equal(drops[0].disabled, false);
  assert.equal(drops[1].disabled, true);
  const before = sent.length;
  drops[1].onclick?.();
  assert.equal(sent.length, before);
  const field = find(root, node => node.tagName === 'INPUT' && node.maxLength === 11);
  field.value = '3d7jk mn';
  find(root, node => node.textContent === 'Add friend').onclick();
  assert.equal(sent.length, before);
  assert.match(textOf(root), /Check the ten characters/);
  find(root, node => node.tagName === 'INPUT' && node.maxLength === 11).value = 'fghjk mnpqr';
  find(root, node => node.textContent === 'Add friend').onclick();
  assert.deepEqual(sent.at(-1), { op: 'add', code: 'FGHJKMNPQR', note: undefined });
  social.layout(true);
});

test('Accept keeps a ready visit on the roster and blocks a second Drop Off', async () => {
  const { friends } = await model;
  const { root, scene } = mockDom();
  const sent = [];
  let push;
  const ready = {
    enabled: true,
    code: '3D7JKMNPQR',
    people: [
      {
        code: 'FGHJKMNPQR',
        name: 'Fig',
        status: 'ready',
        sent: false,
        online: true,
        bond: 1,
        note: '',
        expires: Date.now() + 1_800_000,
      },
      {
        code: 'MNPRSTUVWX',
        name: 'Moss',
        status: 'friends',
        online: true,
        bond: 2,
        note: '',
      },
    ],
  };
  window.petHost = {
    friends: async input => {
      sent.push(input);
      return ready;
    },
    onFriends: fn => {
      push = fn;
    },
    copyFriendCode() {},
  };
  friends({
    root,
    scene,
    save: () => ({ dna: { name: 'Pip' }, equipped: { outfit: 'harbor' } }),
    refresh: () => {},
    open: () => {},
  });
  await Promise.resolve();
  assert.match(textOf(root), /Waiting for arrival/);
  assert.match(textOf(root), /Fig/);
  const drops = findAll(root, node => node.tagName === 'BUTTON' && node.textContent === 'Drop Off');
  assert.equal(drops.length, 1);
  assert.equal(drops[0].disabled, true);
  const before = sent.length;
  drops[0].onclick?.();
  assert.equal(sent.length, before);
  push({
    ...ready,
    people: [{ ...ready.people[0], status: 'active', expires: Number.NaN }, ready.people[1]],
  });
  const fill = find(root, node => node.className === 'friend-timer-fill');
  assert.equal(fill.style.width, '0%');
  assert.match(textOf(root), /0 min left/);
  push({ enabled: false });
});

test('an active playdate hides the roaming sloth and does not open a second notice', async () => {
  const { friends } = await model;
  const { root, scene } = mockDom();
  let push;
  window.petHost = {
    friends: async () => ({ enabled: true, code: '3D7JKMNPQR', people: [] }),
    onFriends: fn => {
      push = fn;
    },
    copyFriendCode() {},
  };
  const social = friends({
    root,
    scene,
    save: () => ({ dna: { name: 'Pip' }, equipped: {} }),
    refresh: () => {},
    open: () => {},
  });
  social.layout(true);
  await Promise.resolve();
  push({
    enabled: true,
    code: '3D7JKMNPQR',
    people: [
      {
        code: 'FGHJKMNPQR',
        name: 'Fig',
        status: 'active',
        sent: false,
        online: true,
        bond: 1,
        expires: Date.now() + 1_800_000,
      },
    ],
  });
  assert.equal(social.away(), true);
  assert.equal(scene.style.visibility, 'hidden');
  const notice = social.notice;
  assert.equal(notice.hidden, true);
  assert.equal(social.playdate.hidden, false);
  push({ enabled: true, code: '3D7JKMNPQR', people: [] });
  assert.equal(social.away(), false);
  assert.equal(scene.style.visibility, '');
  assert.equal(social.playdate.hidden, true);
});
