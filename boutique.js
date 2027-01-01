// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  const animated = new Set(['aurora', 'witch', 'crown']);
  // A garment's display type can be more specific than its legacy save slot.
  const typeBySlot = {
    hat: 'Hat',
    eyes: 'Glasses',
    scarf: 'Neckwear',
    outfit: 'Top',
    pants: 'Bottoms',
    shoes: 'Shoes',
    held: 'Accessory',
    aura: 'Aura',
    habitat: 'Background',
  };
  const outerwear = new Set(['raincoat', 'trail', 'berry', 'star-cloak', 'royal']);
  const typeOf = item => (outerwear.has(item.id) ? 'Outerwear' : typeBySlot[item.slot]);
  const categories = [
    'All items',
    'Hat',
    'Glasses',
    'Neckwear',
    'Top',
    'Bottoms',
    'Outerwear',
    'Shoes',
    'Accessory',
    'Aura',
    'Background',
    'My collection',
  ];

  const { colors, furs, rooms } = typeof module === 'object' ? require('./wellness') : SlothWellness;
  function create({ root, items, dispatch, preview }) {
    function element(tag, name, text = '') {
      const node = root.ownerDocument.createElement(tag);
      node.className = name;
      node.textContent = text;
      return node;
    }

    let save;
    let selected = null;
    let pending = false;
    const header = element('div', 'bt-header');
    const count = element('strong', 'bt-count');
    const coins = element('span', 'bt-coins');
    const filter = element('select', 'bt-filter');
    filter.setAttribute('aria-label', 'Boutique category');
    for (const name of categories) filter.append(element('option', '', name));
    filter.addEventListener('change', clear);
    const status = element('p', 'bt-status');
    status.setAttribute('role', 'status');
    const grid = element('div', 'bt-grid');
    header.append(count, coins);
    root.classList.add('sloth-boutique');
    const dressing = element('section', 'bt-wardrobe');
    const title = element('h2', '', 'Wardrobe');
    const random = element('button', 'bt-fast', 'Randomize');
    random.title = 'Mix free and collected clothes without spending coins';
    const display = element('canvas', 'look-preview');
    display.width = 680;
    display.height = 320;
    display.setAttribute('aria-label', 'Live outfit preview');
    const options = element('div', 'bt-colors');
    const notice = element('p', 'bt-notice');
    notice.setAttribute('role', 'status');
    function choice(label, key, values) {
      const field = element('label', '', label);
      const select = element('select', 'bt-filter');
      select.setAttribute('aria-label', label);
      for (const value of values) select.append(element('option', '', value));
      select.addEventListener('change', () => {
        const value = select.value;
        void changeLook(
          { type: 'appearance', [key]: value },
          key === 'room' ? value + ' background applied.' : ''
        );
      });
      field.append(select);
      options.append(field);
      return select;
    }
    const fur = choice('Fur color', 'fur', furs);
    const room = choice('Preview background', 'room', rooms);
    const sceneNote = element('p', 'bt-scene-note', 'Backgrounds appear here and in Care.');
    room.setAttribute('aria-describedby', 'wardrobe-scene-note');
    sceneNote.id = 'wardrobe-scene-note';
    display.setAttribute('aria-describedby', sceneNote.id);
    const looks = element('details', 'bt-looks');
    const summary = element('summary', '', 'Saved outfits');
    const form = element('form', 'bt-save-form');
    const name = element('input', 'bt-look-name');
    name.setAttribute('aria-label', 'Outfit name');
    name.placeholder = 'Name this outfit';
    name.required = true;
    name.maxLength = 32;
    const submit = element('button', 'bt-fast', 'Save outfit');
    submit.type = 'submit';
    form.append(name, submit);
    const saved = element('div', 'bt-saved');
    looks.append(summary, form, saved);
    dressing.append(title, random, options, display, sceneNote, notice);
    random.addEventListener('click', () => changeLook({ type: 'randomize' }, 'New look · no coins spent'));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (await changeLook({ type: 'save-look', name: name.value }, 'Outfit saved.')) name.value = '';
    });
    let renderedLooks;
    function showLooks() {
      const list = save.looks || [];
      const key = JSON.stringify(list.map(look => look.name));
      if (key === renderedLooks) return;
      renderedLooks = key;
      summary.textContent = list.length ? 'Saved outfits (' + list.length + ')' : 'Save an outfit';
      saved.replaceChildren();
      for (const look of list) {
        const row = element('div', 'bt-look');
        const wear = element('button', 'bt-fast', look.name);
        wear.setAttribute('aria-label', 'Wear ' + look.name);
        wear.addEventListener('click', () =>
          changeLook({ type: 'wear-look', name: look.name }, 'Wearing ' + look.name)
        );
        const remove = element('button', 'bt-remove', 'Delete');
        remove.setAttribute('aria-label', 'Delete saved outfit ' + look.name);
        remove.addEventListener('click', () => {
          if (window.confirm('Delete “' + look.name + '” from saved outfits? You keep every piece.')) {
            void changeLook({ type: 'forget-look', name: look.name }, 'Outfit deleted.');
          }
        });
        row.append(wear, remove);
        saved.append(row);
      }
    }
    async function changeLook(action, success = '') {
      if (pending || !save) return false;
      pending = true;
      clear();
      try {
        const result = await dispatch(action);
        if (result?.save) save = result.save;
        notice.textContent = result?.ok ? success : result?.error || 'Could not save this outfit.';
        return !!result?.ok;
      } catch {
        notice.textContent = 'Could not save. Please try again.';
        return false;
      } finally {
        pending = false;
        render();
      }
    }
    const shortcuts = element('div', 'bt-shortcuts');
    const cloth = element('button', 'bt-fast', 'Top');
    const ownedTab = element('button', 'bt-fast', 'Owned');
    function toggle(category) {
      filter.value = filter.value === category ? 'All items' : category;
      clear();
    }
    cloth.addEventListener('click', () => toggle('Top'));
    ownedTab.addEventListener('click', () => toggle('My collection'));
    shortcuts.append(filter, cloth, ownedTab);
    const fabric = element('div', 'bt-fabric');
    const selection = element('strong', 'bt-shade');
    const palette = element('div', 'bt-palette');
    const dyes = colors.map(color => {
      const swatch = element('button', 'bt-swatch');
      swatch.style.backgroundColor = color.value;
      swatch.setAttribute('aria-label', color.name + ' dye');
      swatch.addEventListener('click', async () => {
        if (pending || swatch.disabled) return;
        const result = await dispatch({ type: 'dye', color: color.name });
        if (result?.save) save = result.save;
        render(result?.error);
      });
      palette.append(swatch);
      return { color, swatch };
    });
    fabric.append(selection, palette);
    root.append(header, dressing, shortcuts, fabric, status, grid);

    const cards = items
      .filter(item => item.slot)
      .map(item => {
        const card = element('article', 'bt-card');
        const badge = element('span', 'bt-badge bt-' + item.rarity, item.rarity);
        const type = typeOf(item);
        const typeBadge = element('span', 'bt-type', '(' + type + ')');
        const show = element('button', 'bt-preview');
        const art = globalThis.SlothAccessories.icon(item);
        art.setAttribute('aria-hidden', 'true');
        const caption = element('span', 'bt-caption');
        show.type = 'button';
        show.title = item.description;
        show.setAttribute('aria-label', 'Preview ' + item.name);
        show.setAttribute('aria-description', item.rarity + ', ' + type + '. ' + item.description);
        show.append(badge, typeBadge, art);
        if (animated.has(item.id)) {
          const film = element('span', 'bt-film bt-film-' + item.id);
          film.setAttribute('aria-hidden', 'true');
          show.append(film);
        }
        show.append(element('strong', '', item.name), caption);
        const shortfall = element('span', 'bt-shortfall');
        shortfall.hidden = true;
        show.addEventListener('click', () => {
          if (pending) return;
          trial = undefined;
          selected = selected === item ? null : item;
          notice.textContent = selected ? 'Equip this piece to save it in an outfit.' : '';
          preview(selected);
          render();
        });
        const action = element('button', 'bt-action');
        action.type = 'button';
        action.addEventListener('click', () => transact(item));
        card.append(show, action, shortfall);
        grid.append(card);
        return { item, card, show, caption, action, shortfall };
      });

    if (typeof module === 'object') require('./fashion');
    const fashion = globalThis.SlothFashion;
    function option(label, value) {
      const entry = element('option', '', label);
      entry.value = value;
      return entry;
    }
    const collection = element('select', 'bt-filter');
    collection.setAttribute('aria-label', 'Boutique collection');
    collection.append(option('All collections', ''));
    for (const group of fashion.collections) collection.append(option(group.category, group.key));
    const studio = element('section', 'bt-studio');
    const tryLook = element('button', 'bt-fast');
    const restore = element('button', 'bt-fast', 'End try-on');
    const fitting = element('div', 'bt-mix');
    const help = element(
      'p',
      'bt-status',
      'Mix pieces freely. Try-on spends no coins and leaves saved outfits untouched.'
    );
    const pickers = new Map();
    let trial;
    let in3D = false;
    function showTrial(next) {
      selected = null;
      trial = next;
      preview(next ? { ensemble: next } : null);
      notice.textContent = '';
      render();
    }
    for (const [slot, label] of Object.entries(fashion.slots)) {
      const field = element('label', '', label);
      const select = element('select', 'bt-filter');
      select.append(option('None', ''));
      for (const group of fashion.collections) {
        const piece = group.pieces[slot];
        select.append(option(piece.name, piece.id));
      }
      const stock = element('optgroup', '');
      stock.label = 'Current catalog';
      for (const item of items.filter(i => i.slot === slot)) stock.append(option(item.name, item.id));
      if (stock.children.length) select.append(stock);
      select.addEventListener('change', () => showTrial(fashion.change(trial, slot, select.value)));
      field.append(select);
      pickers.set(slot, select);
      fitting.append(field);
    }
    const group = () => fashion.collections.find(g => g.key === collection.value);
    collection.addEventListener('change', () => {
      filter.value = 'All items';
      clear();
    });
    tryLook.addEventListener('click', () => {
      if (!in3D || !group()) return;
      showTrial(fashion.look(group()));
    });
    restore.addEventListener('click', () => showTrial(null));
    studio.append(collection, tryLook, fitting, help, restore);
    dressing.append(studio, looks);
    function set3D(active) {
      in3D = !!active;
      if (!in3D && trial) clear();
      else render();
    }

    function worn(item) {
      return save.equipped?.[item.slot] === item.id;
    }
    function owned(item) {
      return worn(item) || save.inventory[item.id] > 0;
    }

    function render(message) {
      if (!save) return;
      fur.value = save.fur || furs[0];
      room.value = save.room || rooms[0];
      random.disabled = fur.disabled = room.disabled = pending;
      const current = group();
      tryLook.hidden = !current || !in3D;
      tryLook.disabled = pending;
      tryLook.textContent = current ? 'Try ' + current.name : '';
      fitting.hidden = restore.hidden = help.hidden = !trial;
      if (trial) for (const [slot, picker] of pickers) picker.value = trial[slot] || '';
      submit.disabled = pending || !!selected || !!trial;
      submit.title = trial
        ? 'End try-on to save your current outfit'
        : selected
          ? 'Equip the previewed item before saving'
          : 'Save the current outfit';
      showLooks();

      let collected = 0;
      cloth.setAttribute('aria-pressed', String(filter.value === 'Top'));
      ownedTab.setAttribute('aria-pressed', String(filter.value === 'My collection'));
      const tryingOutfit = selected?.slot === 'outfit';
      fabric.hidden = filter.value !== 'Top' && !tryingOutfit && !save.equipped?.outfit;
      const dye = save.dye || 'Original';
      selection.textContent = 'Fabric · ' + dye;
      const bond = save.wellness?.bond || 0;
      for (const { color, swatch } of dyes) {
        const locked = color.unlock > bond;
        swatch.disabled = pending || locked;
        swatch.setAttribute('aria-pressed', String(dye === color.name));
        swatch.title = locked ? color.name + ' · unlock at ' + color.unlock + ' bond' : color.name;
        swatch.textContent = locked ? String(color.unlock) : dye === color.name ? '✓' : '';
      }
      coins.textContent = save.stats.coins.toLocaleString() + ' coins';
      for (const { item, card, show, caption, action, shortfall } of cards) {
        const have = owned(item);
        const trying = selected === item;
        const wearing = worn(item);
        const locked = !have && (item.rarity === 'Epic' || item.rarity === 'Mythic');
        if (have) collected++;
        card.hidden =
          (current && !current.catalog.includes(item.id)) ||
          (filter.value === 'My collection'
            ? !have
            : filter.value !== 'All items' && filter.value !== typeOf(item));
        const showcase = in3D && animated.has(item.id);
        card.classList.toggle('bt-showcase', showcase);
        card.classList.toggle('bt-locked', locked && !trying && !showcase);
        const gap = locked ? Math.max(0, item.price - save.stats.coins) : 0;
        shortfall.hidden = !gap;
        shortfall.textContent = gap ? gap.toLocaleString() + ' more ' + (gap === 1 ? 'coin' : 'coins') : '';
        show.setAttribute('aria-pressed', String(trying));
        show.disabled = pending || wearing;
        caption.textContent = wearing ? 'Equipped' : trying ? 'End preview' : 'Preview';
        const label = wearing ? 'Remove' : have ? 'Equip' : item.price ? 'Buy' : 'Collect free';
        const priced = !have && item.price > 0;
        action.textContent = priced ? 'Buy · ' + item.price.toLocaleString() : label;
        action.setAttribute(
          'aria-label',
          label + ' ' + item.name + (priced ? ' for ' + item.price + ' coins' : '')
        );
        action.disabled = pending || (!have && save.stats.coins < item.price);
      }
      count.textContent = collected + ' of ' + cards.length + ' collected';
      if (!cards.some(({ card }) => !card.hidden)) {
        status.textContent = 'No pieces match these filters. Try All items or All collections.';
      } else if (!collected && filter.value === 'My collection') {
        status.textContent = 'Your first purchase will appear here.';
      } else if (selected) {
        const gap = owned(selected) ? 0 : selected.price - save.stats.coins;
        status.textContent =
          'Trying ' + selected.name + (gap > 0 ? ' · ' + gap.toLocaleString() + ' coins to go' : '');
      } else {
        status.textContent =
          message ||
          (filter.value === 'Top'
            ? 'Try on an outfit. Petting builds bond and unlocks dyes.'
            : 'Tap an item to preview it on your sloth.');
      }
    }

    function clear(message) {
      if (selected || trial) preview(null);
      trial = undefined;
      selected = null;
      notice.textContent = '';
      render(typeof message === 'string' ? message : '');
    }

    async function transact(item) {
      if (pending || (!owned(item) && save.stats.coins < item.price)) return;
      const action = worn(item)
        ? { type: 'unequip', slot: item.slot }
        : { type: owned(item) ? 'equip' : 'buy', itemId: item.id };
      pending = true;
      render();
      let result;
      try {
        result = await dispatch(action);
        if (result?.save) save = result.save;
      } catch {
        result = { ok: false };
      } finally {
        pending = false;
      }
      const verb = { buy: 'Collected', equip: 'Equipped', unequip: 'Removed' };
      clear(
        result?.ok
          ? verb[action.type] + ' ' + item.name
          : result?.error || 'Could not save. Please try again.'
      );
    }

    function update(next) {
      save = next;
      if (selected && worn(selected)) clear();
      else render();
    }
    return { update, clear, display, set3D };
  }

  globalThis.SlothBoutique = { create };
  if (typeof module !== 'undefined') module.exports = { create };
})();
