// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  const config = typeof module === 'object' ? require('./config') : globalThis.SlothConfig;
  const { presets, defaultSettings, weatherOptions } =
    typeof module === 'object' ? require('./behavior') : globalThis.SlothBehavior;
  const economy = require('./economy');
  const wellness = require('./wellness');
  const HOUR_MS = 3600000;
  const WEARABLE_SLOTS = ['hat', 'scarf', 'eyes', 'held', 'habitat', 'aura', 'outfit', 'pants', 'shoes'];

  function validSetting(key, value) {
    if (key === 'personality') return typeof value === 'string' && Object.hasOwn(presets, value);
    if (key === 'weather') return weatherOptions.includes(value);
    return ['sound', 'weekly', 'baby'].includes(key) && typeof value === 'boolean';
  }

  function initialSave(now, raw) {
    const dna = economy.profile(now, raw?.dna);
    return {
      version: 1,
      updatedAt: now,
      dna,
      economy: economy.ledger(raw?.economy),
      wellness: wellness.normalize(raw?.wellness, raw?.updatedAt),
      dye: 'Original',
      fur: 'Natural',
      room: 'Glade',
      looks: [],
      stats: {
        energy: config.START_ENERGY,
        hunger: config.START_HUNGER,
        affection: config.START_AFFECTION,
        coins: config.START_COINS,
      },
      settings: { ...defaultSettings },
      preferences: dna.quirks,
      inventory: {},
      equipped: {},
      placed: [],
    };
  }

  function percentage(value, fallback = 0) {
    return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : fallback;
  }

  function count(value, fallback = 0) {
    return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
  }

  function knownItems(items) {
    return new Map(items.map(item => [item.id, item]));
  }

  function validFraction(value) {
    return Number.isFinite(value) && value >= 0 && value <= 1;
  }

  function validRotation(degrees) {
    return Number.isFinite(degrees) && Math.abs(degrees) <= 45;
  }

  function placement(id, itemId, { x, y, rotation, flipped }) {
    const result = { id, itemId, x, y };
    if (flipped === true) result.flipped = true;
    if (rotation && validRotation(rotation)) result.rotation = rotation;
    return result;
  }

  function normalizeSave(raw, now, items = [], { keepUnavailable = false } = {}) {
    if (raw?.version !== 1) {
      const save = initialSave(now);
      save.preferences = save.dna.quirks;
      return save;
    }
    const save = { ...raw, ...initialSave(now, raw) };

    if (wellness.colors.some(c => c.name === raw.dye && c.unlock <= save.wellness.bond)) save.dye = raw.dye;
    save.preferences = save.dna.quirks;
    if (Number.isFinite(raw.updatedAt) && raw.updatedAt >= 0) save.updatedAt = raw.updatedAt;
    for (const key of ['energy', 'hunger', 'affection']) {
      save.stats[key] = percentage(raw.stats?.[key], save.stats[key]);
    }
    if (Number.isInteger(raw.preferences) && raw.preferences >= 0 && raw.preferences < 16) {
      save.preferences = raw.preferences;
      if (!raw.dna?.generatorVersion) save.dna.quirks = raw.preferences;
    }
    for (const key of Object.keys(defaultSettings)) {
      if (validSetting(key, raw.settings?.[key])) save.settings[key] = raw.settings[key];
    }
    save.stats.coins = count(raw.stats?.coins, save.stats.coins);
    const catalog = knownItems(items);
    // Installed content can roll back while the save still contains
    // inventory from a newer catalog. Keep those IDs out of the UI
    // until the content that paints them is available again.
    const unavailable = id =>
      keepUnavailable && typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(id) && !catalog.has(id);
    save.inventory = Object.fromEntries(
      Object.entries(raw.inventory || {}).filter(
        ([itemId, quantity]) => (catalog.has(itemId) || unavailable(itemId)) && count(quantity) > 0
      )
    );
    function outfit(source) {
      const equipped = {};
      for (const slot of WEARABLE_SLOTS) {
        const itemId = source?.[slot];
        if (catalog.get(itemId)?.slot === slot || unavailable(itemId)) equipped[slot] = itemId;
      }
      return equipped;
    }
    save.equipped = outfit(raw.equipped);
    if (wellness.furs.includes(raw.fur)) save.fur = raw.fur;
    if (wellness.rooms.includes(raw.room)) save.room = raw.room;
    if (Array.isArray(raw.looks)) {
      for (const look of raw.looks.slice(0, 12)) {
        if (
          typeof look?.name !== 'string' ||
          !look.name.trim() ||
          look.name.length > 32 ||
          save.looks.some(saved => saved.name === look.name)
        )
          continue;
        save.looks.push({
          name: look.name,
          equipped: outfit(look.equipped),
          dye: wellness.colors.some(c => c.name === look.dye && c.unlock <= save.wellness.bond)
            ? look.dye
            : 'Original',
          fur: wellness.furs.includes(look.fur) ? look.fur : 'Natural',
          room: wellness.rooms.includes(look.room) ? look.room : 'Glade',
        });
      }
    }

    const ids = new Set();
    for (const item of Array.isArray(raw.placed) ? raw.placed : []) {
      if (
        !item ||
        typeof item.id !== 'string' ||
        !item.id ||
        ids.has(item.id) ||
        (!catalog.has(item.itemId) && !unavailable(item.itemId)) ||
        catalog.get(item.itemId)?.slot ||
        !validFraction(item.x) ||
        !validFraction(item.y)
      )
        continue;
      ids.add(item.id);
      save.placed.push(placement(item.id, item.itemId, item));
    }
    return save;
  }

  function copySave(save) {
    return {
      ...save,
      dna: { ...save.dna, traits: { ...save.dna.traits } },
      economy: { ...save.economy },
      stats: { ...save.stats },
      wellness: { ...save.wellness },
      settings: { ...defaultSettings, ...save.settings },
      inventory: { ...save.inventory },
      equipped: { ...save.equipped },
      placed: save.placed.map(item => ({ ...item })),
    };
  }

  function advance(save, now) {
    const next = copySave(save);
    if (!Number.isFinite(now) || now <= save.updatedAt) return next;
    const start = Math.max(save.updatedAt, now - config.OFFLINE_CAP_MS);
    const hours = (now - start) / HOUR_MS;
    economy.rollover(next, now);
    wellness.advance(next.wellness, now);
    next.updatedAt = now;
    next.stats.energy = percentage(
      Math.max(Math.min(25, save.stats.energy), save.stats.energy - hours * config.ENERGY_PER_HOUR)
    );
    const appetite = presets[next.settings.personality].appetite;
    next.stats.hunger = Math.min(
      config.GRAZE_AT,
      save.stats.hunger + hours * config.HUNGER_PER_HOUR * (0.75 + 0.5 * appetite)
    );
    return next;
  }

  function requirePosition(action) {
    if (!validFraction(action.x) || !validFraction(action.y)) {
      throw new Error('Choose a position inside the work area.');
    }
    if (action.flipped !== undefined && typeof action.flipped !== 'boolean') {
      throw new Error('Invalid flip setting.');
    }
    if (action.rotation !== undefined && !validRotation(action.rotation)) {
      throw new Error('Choose a rotation between −45° and 45°.');
    }
  }

  function addInventory(inventory, itemId) {
    const previous = Object.hasOwn(inventory, itemId) ? inventory[itemId] : 0;
    if (previous === Number.MAX_SAFE_INTEGER) throw new Error('Inventory is full for this item.');
    Object.defineProperty(inventory, itemId, {
      value: previous + 1,
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }

  function takeInventory(inventory, itemId) {
    if (!Object.hasOwn(inventory, itemId) || !count(inventory[itemId])) {
      throw new Error('This item is not in your inventory.');
    }
    if (--inventory[itemId] === 0) delete inventory[itemId];
  }

  function spendTime(next) {
    // Petting, sharing a snack or settling for a nap also builds trust.
    if (!next.economy.bonus) wellness.connect(next.wellness);
    economy.care(next);
  }

  // Exchange the entire outfit on the transaction copy. No slot can
  // bypass ownership, even when a backup contains an unavailable look.
  function wear(next, equipped, items) {
    const catalog = knownItems(items);
    for (const slot of WEARABLE_SLOTS) {
      const id = equipped[slot];
      const previous = next.equipped[slot];
      if (previous === id) continue;
      if (previous) addInventory(next.inventory, previous);
      if (id) {
        const item = catalog.get(id);
        if (item?.slot !== slot) throw Error('This outfit needs a piece that is unavailable.');
        if (item.price !== 0 || next.inventory[id]) takeInventory(next.inventory, id);
        next.equipped[slot] = id;
      } else delete next.equipped[slot];
    }
  }

  function randomize(next, items) {
    const pick = choices => choices[Math.floor(Math.random() * choices.length)];
    const outfit = { ...next.equipped };
    for (const slot of ['outfit', 'pants', 'shoes', 'hat', 'eyes', 'scarf', 'held']) {
      const choices = items.filter(
        item =>
          item.slot === slot &&
          (item.price === 0 || next.inventory[item.id] || next.equipped[slot] === item.id)
      );
      if (['hat', 'eyes', 'scarf', 'held'].includes(slot)) choices.push(null);
      outfit[slot] = pick(choices)?.id;
    }
    wear(next, outfit, items);
    next.fur = pick(wellness.furs.filter(fur => fur !== next.fur));
    next.dye = pick(wellness.colors.filter(c => c.unlock <= next.wellness.bond)).name;
  }

  function applyAction(save, action, items, makeId, options) {
    const next = copySave(save);
    switch (action?.type) {
      case 'randomize':
        randomize(next, items);
        return next;
      case 'appearance':
        if (wellness.furs.includes(action.fur)) next.fur = action.fur;
        else if (wellness.rooms.includes(action.room)) next.room = action.room;
        else throw Error('Choose a fur color or background.');
        return next;
      case 'save-look': {
        const name = typeof action.name === 'string' ? action.name.trim() : '';
        if (!name || name.length > 32) throw Error('Choose an outfit name up to 32 characters.');
        if (next.looks.some(look => look.name === name)) throw Error('That outfit name is already taken.');
        if (next.looks.length >= 12) throw Error('Remove a saved outfit to make room for another.');
        const { equipped, dye, fur, room } = next;
        next.looks = [...next.looks, { name, equipped: { ...equipped }, dye, fur, room }];
        return next;
      }
      case 'wear-look':
      case 'forget-look': {
        const look = next.looks.find(entry => entry.name === action.name);
        if (!look) throw Error('Choose a saved outfit.');
        if (action.type === 'forget-look') {
          next.looks = next.looks.filter(entry => entry !== look);
          return next;
        }
        wear(next, look.equipped, items);
        next.dye = look.dye;
        next.fur = look.fur;
        next.room = look.room;
        return next;
      }
      case 'redeem-code':
        if (typeof action.code !== 'string' || action.code.trim() !== 'dobbychompx2')
          throw new Error('That code didn’t match. Check it and try again.');
        next.stats.coins = Math.min(Number.MAX_SAFE_INTEGER, next.stats.coins + 3000);
        return next;
      case 'tend':
        wellness.tend(next.wellness, action.tool, next.updatedAt);
        next.stats.affection = percentage(next.stats.affection + 2);
        economy.care(next);
        return next;
      case 'dye': {
        const shade = wellness.colors.find(c => c.name === action.color);
        if (!shade || shade.unlock > next.wellness.bond) throw new Error('This fabric color is locked.');
        next.dye = shade.name;
        return next;
      }
      case 'rebirth':
        economy.rebirth(next, action);
        return next;
      case 'notes':
        if (action.slothId !== undefined && action.slothId !== next.dna.slothId) {
          throw Error('Open the sloth whose notes you were editing.');
        }
        if (typeof action.text !== 'string' || action.text.length > 3000)
          throw Error('Notes can have up to 3,000 characters.');
        next.notes = action.text;
        return next;
      case 'rename':
        if (typeof action.name !== 'string' || !action.name.trim() || action.name.trim().length > 36) {
          throw Error('Choose a name from 1 to 36 characters.');
        }
        next.dna.name = action.name.trim();
        return next;
      case 'sanctuary-restore': {
        const archive = Array.isArray(next.sanctuary) ? next.sanctuary : [];
        const index = archive.findIndex(entry => entry.dna?.slothId === action.id);
        if (index < 0 || action.confirmed !== true) throw Error('Choose a sloth from the Sanctuary.');
        const current = { ...next };
        delete current.sanctuary;
        const restored = normalizeSave(archive[index], next.updatedAt, items, options);
        return {
          ...restored,
          updatedAt: next.updatedAt,
          sanctuary: [...archive.filter((_, i) => i !== index), current],
        };
      }
      case 'nap':
        next.stats.energy = percentage(next.stats.energy + 10);
        spendTime(next);
        return next;
      case 'groom':
      case 'pet':
        next.stats.affection = percentage(next.stats.affection + config.PET_AFFECTION);
        if (action.type === 'groom' && ['brush', 'cloth'].includes(next.wellness.moment)) {
          wellness.tend(next.wellness, next.wellness.moment, next.updatedAt);
          economy.care(next);
        } else spendTime(next);
        return next;
      case 'drives':
        if (![action.energy, action.affection].every(validFraction))
          throw new Error('Check the sloth drives.');
        next.stats.energy = action.energy * 100;
        next.stats.affection = action.affection * 100;
        return next;
      case 'settings': {
        const patch = action.settings;
        if (
          !patch ||
          typeof patch !== 'object' ||
          Array.isArray(patch) ||
          !Object.entries(patch).every(([key, value]) => validSetting(key, value))
        ) {
          throw new Error('Check the sloth settings.');
        }
        Object.assign(next.settings, patch);
        return next;
      }
      case 'tick':
        return next;
      case 'feed':
        if (next.stats.hunger === 0) throw new Error('The sloth is already full.');
        if (next.stats.coins < config.FEED_COST) throw new Error('You need more coins to feed the sloth.');
        next.stats.coins -= config.FEED_COST;
        next.stats.hunger = percentage(next.stats.hunger - config.FEED_HUNGER);
        spendTime(next);
        return next;
      case 'buy': {
        const item = knownItems(items).get(action.itemId);
        if (!item || !Number.isSafeInteger(item.price) || item.price < 0) {
          throw new Error('This item is unavailable.');
        }
        if (
          item.slot &&
          item.price === 0 &&
          (next.inventory[item.id] || next.equipped[item.slot] === item.id)
        ) {
          throw new Error('This gift is already in your collection.');
        }
        if (next.stats.coins < item.price) throw new Error('You need more coins for this item.');
        next.stats.coins -= item.price;
        addInventory(next.inventory, item.id);
        return next;
      }
      case 'equip': {
        const item = knownItems(items).get(action.itemId);
        if (!WEARABLE_SLOTS.includes(item?.slot)) throw new Error('Choose a wearable item.');
        const previous = next.equipped[item.slot];
        if (previous === item.id) throw new Error('The sloth is already wearing this item.');
        takeInventory(next.inventory, item.id);
        if (previous) addInventory(next.inventory, previous);
        next.equipped[item.slot] = item.id;
        return next;
      }
      case 'unequip': {
        const { slot } = action;
        if (!WEARABLE_SLOTS.includes(slot) || !next.equipped[slot]) {
          throw new Error('Choose an item the sloth is wearing.');
        }
        addInventory(next.inventory, next.equipped[slot]);
        delete next.equipped[slot];
        return next;
      }
      case 'place': {
        const item = knownItems(items).get(action.itemId);
        if (!item) throw new Error('This item is unavailable.');
        if (item.slot) throw new Error('Choose Wear to put this item on the sloth.');
        requirePosition(action);
        // A quoted copy purchase and its placement succeed or fail together.
        if (action.buyFor !== undefined) {
          if (action.buyFor !== item.price || !Number.isSafeInteger(item.price) || item.price < 0) {
            throw new Error('Check the current price.');
          }
          if (next.stats.coins < item.price) throw new Error('You need more coins for a copy.');
          next.stats.coins -= item.price;
        } else takeInventory(next.inventory, item.id);
        // Restore the same identity and drawing order when replaying an edit.
        const id = action.restoreId ?? makeId();
        if (typeof id !== 'string' || !id || next.placed.some(item => item.id === id)) {
          throw new Error('Could not create a unique placement.');
        }
        const index =
          Number.isSafeInteger(action.index) && action.index >= 0 ? action.index : next.placed.length;
        next.placed.splice(index, 0, placement(id, item.id, action));
        return next;
      }
      case 'move':
      case 'remove': {
        const index = next.placed.findIndex(item => item.id === action.id);
        if (index < 0) throw new Error('That placed item could not be found.');
        if (action.type === 'move') {
          requirePosition(action);
          next.placed[index] = placement(action.id, next.placed[index].itemId, action);
        } else {
          const [item] = next.placed.splice(index, 1);
          addInventory(next.inventory, item.itemId);
        }
        return next;
      }
      default:
        throw new Error('Unknown sloth action.');
    }
  }

  const api = { initialSave, normalizeSave, advance, applyAction };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothStats = api;
})();
