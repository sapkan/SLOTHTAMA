// Copyright (c) 2026 sapkan. All rights reserved.
const assert = require('node:assert/strict');
const test = require('node:test');
const items = require('./items.json');
const { createShop, itemRect, placementAt, placedSurface } = require('./shop');

const branch = items.find(item => item.appearance === 'branch');
const area = { x: 30, y: 20, width: 600, height: 400 };

test('placement fractions use the work-area origin and clamp the preview inside it', () => {
  assert.deepEqual(placementAt(branch, { x: 330, y: 220 }, area), { x: 0.5, y: 0.5 });
  const rect = itemRect(branch, placementAt(branch, { x: -80, y: 900 }, area), area);
  assert.equal(rect.x, area.x);
  assert.equal(rect.y + rect.height, area.y + area.height);
  const tiny = { x: 0, y: 0, width: 50, height: 17 };
  assert.deepEqual(placementAt(branch, { x: -80, y: 900 }, tiny), { x: 0.5, y: 0.5 });
  assert.deepEqual(itemRect(branch, { x: 0.2, y: 0.9 }, tiny), tiny);
});

test('placed branches expose local endpoints with stable instance IDs across displays', () => {
  const placement = { id: '123', x: 0.5, y: 0.5 };
  const surface = placedSurface(branch, placement, area);
  const wide = placedSurface(branch, placement, { ...area, width: 1000 });
  assert.equal(surface.id, 'placed:123');
  assert.equal(wide.id, surface.id);
  assert.equal(surface.start.y, surface.end.y);
  assert.equal(wide.start.x - surface.start.x, 200);
  assert.equal(
    placedSurface(
      items.find(item => item.appearance === 'plant'),
      placement,
      area
    ),
    null
  );
});

class Element {
  constructor(document) {
    this.ownerDocument = document;
    this.children = [];
    this.listeners = new Map();
    this.attributes = new Map();
    this.style = {};
    this.classList = { add() {}, toggle() {} };
  }

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }
  setAttribute(name, value) {
    this.attributes.set(name, value);
  }
  append(...children) {
    this.children.push(...children);
  }
  replaceChildren(...children) {
    this.children = children;
  }
  getBoundingClientRect() {
    return { x: 13, y: 15, width: 220, height: 110 };
  }
  focus() {}
  fire(type, event) {
    return this.listeners.get(type)?.(event);
  }
  findLabel(label) {
    if (this.attributes.get('aria-label') === label) return this;
    return this.children.map(child => child.findLabel(label)).find(Boolean);
  }
}

function shopFixture() {
  const document = { createElement: () => new Element(document) };
  const [root, stage, controls] = Array.from({ length: 3 }, () => document.createElement());
  const actions = [];
  const dispatch = async action => {
    actions.push(action);
    return { ok: true };
  };
  const shop = createShop({
    root,
    stage,
    controls,
    items,
    dispatch,
    onRegionsChanged() {},
    onSurfacesChanged() {},
  });
  const layout = { active: true, displayId: '1', area };
  const save = { placed: [], inventory: { [branch.id]: 1 }, stats: { coins: 60 } };
  shop.update(save, layout);
  return { shop, root, stage, controls, actions, layout, save };
}

test('draft placement only dispatches on explicit confirmation', async () => {
  const { shop, root, stage, controls, actions } = shopFixture();
  const place = root.findLabel('Place Oak branch');
  place.fire('click');
  assert.equal(shop.isEditing(), true);
  assert.ok(shop.getRegions().includes(area));
  assert.deepEqual(shop.getSurfaces(), []);
  controls.children.find(button => button.textContent === 'Cancel').fire('click');
  assert.equal(shop.isEditing(), false);
  assert.deepEqual(actions, []);
  place.fire('click');
  stage.fire('pointerdown', { clientX: 330, clientY: 220, button: 0 });
  stage.fire('pointermove', { clientX: 480, clientY: 70 });
  await controls.children.find(button => button.textContent === 'Confirm').fire('click');
  assert.deepEqual(actions, [{ type: 'place', itemId: branch.id, x: 0.5, y: 0.5 }]);
  assert.equal(controls.hidden, true);
});

test('moving a placed item exposes only its committed surface until confirmation', async () => {
  const { shop, root, stage, controls, actions, save, layout } = shopFixture();
  shop.update({ ...save, placed: [{ id: 'first', itemId: branch.id, x: 0.3, y: 0.4 }] }, layout);
  const [original] = shop.getSurfaces();
  const move = root.findLabel('Move Oak branch');
  move.fire('click');
  stage.fire('pointerdown', { clientX: 330, clientY: 220, button: 0 });
  assert.deepEqual(shop.getSurfaces(), [original]);
  await controls.children.find(button => button.textContent === 'Confirm').fire('click');
  assert.deepEqual(actions, [{ type: 'move', id: 'first', x: 0.5, y: 0.5 }]);
  root.findLabel('Put away Oak branch').fire('click');
  await controls.children.find(button => button.textContent === 'Put away').fire('click');
  assert.deepEqual(actions[1], { type: 'remove', id: 'first' });
});

test('inactive displays clear placement, hit regions and committed surfaces', () => {
  const { shop, root, controls, actions, save, layout } = shopFixture();
  root.findLabel('Place Oak branch').fire('click');
  shop.update(save, { ...layout, active: false });
  assert.equal(shop.isEditing(), false);
  assert.equal(controls.hidden, true);
  assert.deepEqual(shop.getRegions(), []);
  assert.deepEqual(shop.getSurfaces(), []);
  assert.deepEqual(actions, []);
});

test('boutique previews freely, keeps furniture separate and equips purchased items by slot', async t => {
  const { shop, root: furniture, save } = shopFixture();
  const root = new Element(furniture.ownerDocument);
  const previews = [];
  const actions = [];
  const { create } = require('./boutique');
  globalThis.SlothAccessories = { icon: () => new Element(root.ownerDocument) };
  t.after(() => {
    delete globalThis.SlothAccessories;
  });
  const boutique = create({
    root,
    items,
    preview: item => previews.push(item?.id || null),
    dispatch: async action => {
      actions.push(action);
      return { ok: true };
    },
  });
  boutique.update(save);
  assert.equal(furniture.findLabel('Place Felt hat'), undefined);
  assert.equal(furniture.findLabel('Buy Knit scarf for 180 coins'), undefined);
  assert.equal(root.findLabel('Preview Oak branch'), undefined);
  const buy = root.findLabel('Buy Knit scarf for 180 coins');
  assert.equal(buy.disabled, true);
  boutique.set3D(true);
  const crown = root.findLabel('Preview Golden crown');
  for (const item of items.filter(i => i.slot)) {
    const preview = root.findLabel('Preview ' + item.name);
    const [rarity, type] = preview.children;
    assert.equal(rarity.textContent, item.rarity);
    assert.equal(type.className, 'bt-type');
    assert.match(
      type.textContent,
      /^\((Hat|Glasses|Neckwear|Top|Dress|Bottoms|Outerwear|Shoes|Accessory|Aura|Fur Color|Background)\)$/
    );
    if (item.slot === 'hat') assert.equal(type.textContent, '(Hat)');
    if (item.id === 'aurora') assert.equal(type.textContent, '(Aura)');
    if (item.id === 'raincoat') assert.equal(type.textContent, '(Outerwear)');
  }
  const crownCard = root.children
    .find(node => node.className === 'bt-grid')
    .children.find(card => card.children.includes(crown));
  const gap = crownCard.children.find(node => node.className === 'bt-shortfall');
  assert.equal(gap.textContent, (4500 - save.stats.coins).toLocaleString() + ' more coins');
  boutique.update({ ...save, stats: { coins: 4499 } });
  assert.equal(gap.textContent, '1 more coin');
  boutique.update({ ...save, stats: { coins: 4500 } });
  assert.equal(gap.hidden, true);
  boutique.update({ ...save, inventory: { crown: 1 } });
  assert.equal(gap.hidden, true);
  boutique.update(save);
  crown.fire('click');
  boutique.clear();
  assert.deepEqual(previews, ['crown', null]);
  assert.deepEqual(actions, []);
  boutique.update({ ...save, stats: { coins: 180 } });
  assert.equal(buy.disabled, false);
  await buy.fire('click');
  boutique.update({ ...save, inventory: { 'felt-hat': 1, 'knit-scarf': 1 } });
  await root.findLabel('Equip Knit scarf').fire('click');
  boutique.update({ ...save, equipped: { scarf: 'knit-scarf' }, inventory: { 'felt-hat': 1 } });
  await root.findLabel('Equip Felt hat').fire('click');
  await root.findLabel('Remove Knit scarf').fire('click');
  assert.deepEqual(actions, [
    { type: 'buy', itemId: 'knit-scarf' },
    { type: 'equip', itemId: 'knit-scarf' },
    { type: 'equip', itemId: 'felt-hat' },
    { type: 'unequip', slot: 'scarf' },
  ]);
  assert.equal(shop.isEditing(), false);
  assert.deepEqual(shop.getSurfaces(), []);
});

test('cosmetics cover each slot and meet the price bands', () => {
  const bands = { Common: [120, 180], Rare: [450, 750], Epic: [2500, 5000], Mythic: [2500, Infinity] };
  const catalog = items.filter(item => item.slot);
  for (const slot of ['hat', 'scarf', 'eyes', 'outfit', 'pants', 'shoes']) {
    const choices = catalog.filter(item => item.slot === slot);
    assert.ok(choices.length >= 4, slot);
    assert.ok(
      choices.some(item => item.price === 0),
      slot
    );
  }
  assert.deepEqual(
    new Set(catalog.map(item => item.slot)),
    new Set(['hat', 'scarf', 'eyes', 'held', 'aura', 'outfit', 'pants', 'shoes'])
  );
  assert.deepEqual(new Set(catalog.map(item => item.rarity)), new Set(Object.keys(bands)));
  for (const item of catalog) {
    if (['harbor', 'tide-cap', 'fern-wrap', 'kelp', 'dock-shorts', 'deck-shoes'].includes(item.id)) {
      assert.equal(item.price, 0, item.id);
      assert.equal(item.rarity, 'Common');
      continue;
    }
    const [low, high] = bands[item.rarity];
    assert.ok(item.price >= low && item.price <= high, item.id);
  }
});

test('rotation updates grip endpoints, keeps art within bounds and cancels cleanly', async () => {
  const { shop, root, stage, controls, actions, save, layout } = shopFixture();
  const placement = { id: 'left', itemId: branch.id, x: 0.5, y: 0.5, rotation: 30 };
  shop.update({ ...save, placed: [placement] }, layout);
  const [surface] = shop.getSurfaces();
  const [bounds] = shop.getRegions();
  const length = branch.width * (branch.surface.end.x - branch.surface.start.x);
  assert.ok(Math.abs(surface.angle - Math.PI / 6) < 1e-10);
  assert.ok(Math.abs(surface.end.y - surface.start.y - length / 2) < 1e-10);
  const bottomOffset = branch.height * (branch.surface.start.y - 0.5);
  assert.ok(Math.abs((surface.start.x + surface.end.x) / 2 - (330 - bottomOffset / 2)) < 1e-10);
  assert.ok(Math.abs(bounds.height - (branch.height * Math.cos(Math.PI / 6) + branch.width / 2)) < 1e-10);

  const rotate = controls.findLabel('Rotate item in degrees');
  root.findLabel('Move Oak branch').fire('click');
  assert.equal(rotate.value, '30');
  rotate.value = '-45';
  rotate.fire('input');
  assert.deepEqual(shop.getSurfaces(), [surface]);
  controls.children.find(button => button.textContent === 'Cancel').fire('click');
  assert.deepEqual(actions, []);
  root.findLabel('Move Oak branch').fire('click');
  assert.equal(rotate.value, '30');
  rotate.value = '-45';
  rotate.fire('input');
  stage.fire('pointerdown', { clientX: -1, clientY: -1, button: 0 });
  await controls.children.find(button => button.textContent === 'Confirm').fire('click');
  assert.equal(actions[0].rotation, -45);
  const margin = (branch.width + branch.height) / Math.sqrt(2) / 2;
  assert.ok(Math.abs(actions[0].x * area.width - margin) < 1e-10);
  assert.ok(Math.abs(actions[0].y * area.height - margin) < 1e-10);
});

test('dragging a placed item keeps the grabbed point under the finger', async () => {
  const { shop, stage, controls, actions, save, layout } = shopFixture();
  const placement = { id: 'perch', itemId: branch.id, x: 0.5, y: 0.5, rotation: -15 };
  shop.update({ ...save, placed: [placement] }, layout);
  shop.setEditMode(true);
  stage.children[0].fire('pointerdown', {
    button: 0,
    pointerId: 4,
    clientX: 299,
    clientY: 224,
    stopPropagation() {},
  });
  stage.fire('pointermove', { pointerId: 4, clientX: 359, clientY: 264 });
  stage.fire('pointerup', { pointerId: 4 });
  stage.fire('pointermove', { pointerId: 4, clientX: 480, clientY: 42 });
  await controls.children.find(button => button.textContent === 'Confirm').fire('click');
  assert.deepEqual(actions, [{ type: 'move', id: 'perch', x: 0.6, y: 0.6, rotation: -15 }]);
});

test('floor and stack contacts settle once, with consistent targets and edit hit boxes', async () => {
  const { shop, stage, root, controls, actions, save, layout } = shopFixture();
  const lower = { id: 'a', itemId: 'moss-cushion', x: 0.35, y: 0.5 };
  const upper = { id: 'b', itemId: 'honey-plush', x: 0.35, y: 0.1 };
  const light = { id: 'c', itemId: 'sun-patch', x: 0.35, y: 0.8 };
  shop.update({ ...save, placed: [upper, lower, light] }, layout);
  const positions = () => shop.getTargets();
  const start = positions();
  shop.stepItems(1 / 120);
  assert.ok(positions()[0].y > start[0].y);
  for (let i = 0; i < 500; i++) shop.stepItems(1 / 120);
  const end = positions();
  assert.deepEqual(end[2], start[2], 'light remains mounted');
  const [top, base] = shop.getRegions();
  assert.equal(base.y + base.height, area.y + area.height);
  assert.equal(top.y + top.height, base.y);
  assert.equal(top.y + top.height / 2, end[0].y);
  for (let i = 0; i < 500; i++) shop.stepItems(1 / 120);
  assert.deepEqual(positions(), end);
  await Promise.resolve();
  shop.stepItems(1 / 120);
  await Promise.resolve();
  root.findLabel('Move Honey bear').fire('click');
  assert.equal(parseFloat(stage.children.at(-1).style.top), top.y);
  controls.children.find(button => button.textContent === 'Cancel').fire('click');
  assert.ok(actions.every(action => action.type === 'move'));
  assert.ok(actions.some(action => action.id === 'b'));
  shop.update({ ...save, placed: [upper] }, layout);
  assert.deepEqual(positions()[0], end[0]);
  for (let i = 0; i < 500; i++) shop.stepItems(1 / 120);
  assert.equal(positions()[0].y, area.y + area.height - top.height / 2);
  shop.update(save, { ...layout, active: false });
  assert.deepEqual(positions(), []);
});

test('loose items stay on gentle inclines, slide on steep ones and stop under friction', () => {
  for (const angle of [0, 15, -45, 45]) {
    const { shop, save, layout } = shopFixture();
    const perch = { id: 'mount', itemId: branch.id, x: 0.5, y: 0.5, rotation: angle };
    const toy = { id: 'toy', itemId: 'moss-plush', x: 0.5, y: 0.1 };
    shop.update({ ...save, placed: [perch, toy] }, layout);
    const [mount, start] = shop.getTargets();
    for (let i = 0; i < 900; i++) shop.stepItems(1 / 120);
    const [stationary, end] = shop.getTargets();
    assert.deepEqual(stationary, mount);
    if (Math.abs(angle) < 20) {
      assert.equal(end.x, start.x);
      assert.ok(end.y < mount.y && end.y > start.y);
    } else {
      assert.equal(Math.sign(end.x - start.x), Math.sign(angle));
      const rect = shop.getRegions()[1];
      assert.equal(rect.y + rect.height, area.y + area.height);
      assert.ok(rect.x > area.x && rect.x + rect.width < area.x + area.width);
    }
    for (let i = 0; i < 60; i++) shop.stepItems(1 / 120);
    assert.deepEqual(shop.getTargets()[1], end);
  }
});

test('placed items drag without edit mode and a double click puts them away', async () => {
  const { shop, stage, actions, save, layout } = shopFixture();
  const toy = { id: 'toy', itemId: 'moss-plush', x: 0.4, y: 0.4 };
  shop.update({ ...save, placed: [toy] }, layout);
  const item = stage.children[0];
  item.fire('pointerdown', {
    button: 0,
    pointerId: 7,
    clientX: 270,
    clientY: 180,
    currentTarget: item,
    stopPropagation() {},
  });
  item.fire('pointermove', { pointerId: 7, clientX: 330, clientY: 220 });
  await item.fire('pointerup', { pointerId: 7 });
  assert.equal(actions[0].type, 'move');
  assert.equal(actions[0].id, 'toy');
  shop.update({ ...save, placed: [toy] }, layout);
  const again = stage.children[0];
  again.fire('pointerdown', {
    button: 0,
    pointerId: 8,
    clientX: 270,
    clientY: 180,
    currentTarget: again,
    stopPropagation() {},
  });
  await again.fire('pointerup', { pointerId: 8 });
  again.fire('pointerdown', {
    button: 0,
    pointerId: 9,
    clientX: 270,
    clientY: 180,
    currentTarget: again,
    stopPropagation() {},
  });
  await again.fire('pointerup', { pointerId: 9 });
  const putAway = stage.children.find(child => child.attributes.get('aria-label') === 'Put away Moss bear');
  assert.ok(putAway);
  await putAway.fire('click');
  assert.deepEqual(actions.at(-1), { type: 'remove', id: 'toy' });
  shop.update({ ...save, placed: [{ id: 'perch', itemId: branch.id, x: 0.5, y: 0.5 }] }, layout);
  const perch = stage.children[0];
  perch.fire('pointerdown', {
    button: 0,
    pointerId: 10,
    clientX: 330,
    clientY: 220,
    currentTarget: perch,
    stopPropagation() {},
  });
  perch.fire('pointermove', { pointerId: 10, clientX: 390, clientY: 250 });
  await perch.fire('pointerup', { pointerId: 10 });
  assert.equal(actions.at(-1).type, 'move');
  assert.equal(actions.at(-1).id, 'perch');
});

test('double click on the sloth does not put away an item underneath him', async () => {
  const document = { createElement: () => new Element(document) };
  const [root, stage, controls] = Array.from({ length: 3 }, () => document.createElement());
  const actions = [];
  const petEvents = [];
  let held;
  const shop = createShop({
    root,
    stage,
    controls,
    items,
    dispatch: async action => {
      actions.push(action);
      return { ok: true };
    },
    onRegionsChanged() {},
    onSurfacesChanged() {},
    overPet: () => true,
    onPetPointer(type, event) {
      petEvents.push(type);
      if (type === 'down') held = event.pointerId;
      if (type === 'owns') return held === event.pointerId;
      if (type === 'up') held = undefined;
    },
  });
  const layout = { active: true, displayId: '1', area };
  const toy = { id: 'toy', itemId: 'moss-plush', x: 0.4, y: 0.4 };
  shop.update({ placed: [toy], inventory: {}, stats: { coins: 60 } }, layout);
  const item = stage.children[0];
  for (const pointerId of [1, 2]) {
    item.fire('pointerdown', {
      button: 0,
      pointerId,
      clientX: 270,
      clientY: 180,
      currentTarget: item,
      stopPropagation() {},
    });
    await item.fire('pointerup', { pointerId });
  }
  assert.deepEqual(petEvents, ['down', 'owns', 'up', 'down', 'owns', 'up']);
  assert.equal(
    stage.children.some(child => child.attributes.get('aria-label') === 'Put away Moss bear'),
    false
  );
  assert.deepEqual(actions, []);
});

test('a released item keeps falling after the drop is saved', async () => {
  const { shop, stage, actions, save, layout } = shopFixture();
  const toy = { id: 'toy', itemId: 'moss-plush', x: 0.45, y: 0.35 };
  shop.update({ ...save, placed: [toy] }, layout);
  const item = stage.children[0];
  item.fire('pointerdown', {
    button: 0,
    pointerId: 11,
    clientX: 300,
    clientY: 160,
    currentTarget: item,
    stopPropagation() {},
  });
  item.fire('pointermove', { pointerId: 11, clientX: 360, clientY: 120 });
  await item.fire('pointerup', { pointerId: 11 });
  const dropped = actions.at(-1);
  assert.equal(dropped.type, 'move');
  shop.update({ ...save, placed: [{ ...toy, x: dropped.x, y: dropped.y }] }, layout);
  const start = shop.getTargets()[0];
  shop.stepItems(1 / 120);
  const flying = shop.getTargets()[0];
  assert.ok(flying.x !== start.x || flying.y !== start.y);
  for (let i = 0; i < 240; i++) shop.stepItems(1 / 120);
  const landed = shop.getTargets()[0];
  assert.ok(landed.y > start.y + 8);
});

test('a panel drag opens a draft, Done commits, and history preserves object identity and orientation', async () => {
  const { initialSave, applyAction } = require('./stats');
  const document = { createElement: () => new Element(document) };
  const [root, stage, controls] = Array.from({ length: 3 }, () => document.createElement());
  const layout = { active: true, displayId: '1', area };
  let save = initialSave(0);
  let counter = 0;
  let finished = 0;
  save.inventory[branch.id] = 2;
  const dispatch = async action => {
    save = applyAction(save, action, items, () => 'branch-' + ++counter);
    shop.update(save, layout);
    return { ok: true, save };
  };
  const shop = createShop({
    root,
    stage,
    controls,
    items,
    dispatch,
    onRegionsChanged() {},
    onSurfacesChanged() {},
    onDone() {
      finished++;
    },
  });
  shop.update(save, layout);
  const place = root.findLabel('Place Oak branch');
  const click = text => controls.children.find(button => button.textContent === text).fire('click');
  place.fire('pointerdown', { button: 0, pointerId: 5, clientX: 560, clientY: 260 });
  place.fire('pointermove', { pointerId: 5, clientX: 553, clientY: 260 });
  stage.fire('pointermove', { pointerId: 5, clientX: 210, clientY: 220 });
  stage.fire('pointerup', { pointerId: 5 });
  assert.ok(shop.isPlacing());
  assert.equal(save.placed.length, 0);
  click('Flip');
  assert.match(stage.children.at(-1).style.transform, /scaleX\(-1\)/);
  await click('Done');
  assert.equal(finished, 1);
  assert.equal(shop.isEditing(), false);
  assert.deepEqual(save.placed, [{ id: 'branch-1', itemId: branch.id, x: 0.3, y: 0.5, flipped: true }]);
  root.findLabel('Move Oak branch').fire('click');
  click('Duplicate');
  await click('Confirm');
  assert.equal(save.placed.length, 2);
  assert.equal(save.inventory[branch.id], undefined);
  assert.equal(save.stats.coins, 60);
  const before = save.placed;
  root.findLabel('Move Oak branch').fire('click');
  click('Delete');
  assert.equal(save.placed.length, 2);
  await click('Put away');
  assert.equal(save.placed.length, 1);
  assert.equal(shop.canUndo(), true);
  await shop.undo();
  assert.deepEqual(save.placed, before);
  await shop.undo();
  assert.equal(save.inventory[branch.id], 1);
  assert.equal(shop.canRedo(), true);
  await shop.redo();
  assert.deepEqual(save.placed, before);
  await shop.redo();
  assert.deepEqual(save.placed, [before[1]]);
  assert.equal(shop.canRedo(), false);
});
