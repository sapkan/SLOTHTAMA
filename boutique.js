(function () {
  'use strict';

  const categories = {
    'All items': null,
    'Headwear': ['hat'],
    'Neckwear': ['scarf'],
    'Eyewear': ['eyes'],
    'Held items': ['held'],
    'Habitat skins': ['habitat'],
    'Aura effects': ['aura'],
    'My collection': null,
  };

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
    for (const name of Object.keys(categories)) filter.append(element('option', '', name));
    filter.addEventListener('change', clear);
    const status = element('p', 'bt-status');
    status.setAttribute('role', 'status');
    const grid = element('div', 'bt-grid');
    header.append(count, coins);
    root.classList.add('sloth-boutique');
    root.append(header, filter, status, grid);

    const cards = items.filter(item => item.slot).map(item => {
      const card = element('article', 'bt-card');
      const badge = element('span', 'bt-badge bt-' + item.rarity, item.rarity);
      const show = element('button', 'bt-preview');
      const art = globalThis.SlothAccessories.icon(item);
      art.setAttribute('aria-hidden', 'true');
      const caption = element('span', 'bt-caption');
      show.type = 'button';
      show.title = item.description;
      show.setAttribute('aria-label', 'Preview ' + item.name);
      show.append(badge, art, element('strong', '', item.name), caption);
      show.addEventListener('click', () => {
        if (pending) return;
        selected = selected === item ? null : item;
        preview(selected);
        render();
      });
      const action = element('button', 'bt-action');
      action.type = 'button';
      action.addEventListener('click', () => transact(item));
      card.append(show, action);
      grid.append(card);
      return { item, card, show, caption, action };
    });

    function worn(item) { return save.equipped?.[item.slot] === item.id; }
    function owned(item) { return worn(item) || save.inventory[item.id] > 0; }

    function render(message) {
      if (!save) return;
      const slots = categories[filter.value];
      let collected = 0;
      coins.textContent = save.stats.coins.toLocaleString() + ' coins';
      for (const { item, card, show, caption, action } of cards) {
        const have = owned(item);
        const trying = selected === item;
        const wearing = worn(item);
        const locked = !have && (item.rarity === 'Epic' || item.rarity === 'Mythic');
        if (have) collected++;
        card.hidden = filter.value === 'My collection' ? !have : !!slots && !slots.includes(item.slot);
        card.classList.toggle('bt-locked', locked && !trying);
        show.setAttribute('aria-pressed', String(trying));
        show.disabled = pending || wearing;
        caption.textContent = wearing ? 'Equipped' : trying ? 'End preview' : 'Preview';
        const label = wearing ? 'Remove' : have ? 'Equip' : 'Buy';
        action.textContent = have ? label : 'Buy · ' + item.price.toLocaleString();
        action.setAttribute('aria-label', label + ' ' + item.name + (have ? '' : ' for ' + item.price + ' coins'));
        action.disabled = pending || (!have && save.stats.coins < item.price);
      }
      count.textContent = collected + ' of ' + cards.length + ' collected';
      if (!collected && filter.value === 'My collection') {
        status.textContent = 'Your first purchase will appear here.';
      } else if (selected) {
        const gap = owned(selected) ? 0 : selected.price - save.stats.coins;
        status.textContent = 'Trying ' + selected.name + (gap > 0 ? ' · ' + gap.toLocaleString() + ' coins to go' : '');
      } else {
        status.textContent = message || 'Tap an item to preview it on your sloth.';
      }
    }

    function clear(message) {
      if (selected) preview(null);
      selected = null;
      render(typeof message === 'string' ? message : '');
    }

    async function transact(item) {
      if (pending || (!owned(item) && save.stats.coins < item.price)) return;
      const action = worn(item) ? { type: 'unequip', slot: item.slot }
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
      clear(result?.ok ? verb[action.type] + ' ' + item.name : result?.error || 'Could not save. Please try again.');
    }

    function update(next) {
      save = next;
      if (selected && worn(selected)) clear();
      else render();
    }
    return { update, clear };
  }

  globalThis.SlothBoutique = { create };
  if (typeof module !== 'undefined') module.exports = { create };
})();
