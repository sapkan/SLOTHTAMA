// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  const flavors = {
    Calmness: ['On alert', 'Easygoing', 'Zen master'],
    Grumpiness: ['Sunny sweetheart', 'Selective', 'Perpetual side-eye'],
    Sleepiness: ['Wide-eyed', 'Likes a snooze', 'Perma-nap'],
    Boujee: ['Humble', 'Discerning', 'Demands luxury'],
    Clumsiness: ['Graceful', 'A little wobbly', 'Drops everything'],
    Affection: ['Aloof', 'Friendly', 'Clingy cuddler'],
    Curiosity: ['Unbothered', 'Inquisitive', 'Screen-watcher'],
    Stubbornness: ['Compliant', 'Independent', 'Rooted in place'],
    Playfulness: ['Stoic', 'Lighthearted', 'Goofy'],
    Charisma: ['Wallflower', 'Charming', 'Main character'],
  };
  const actions = [
    ['pet', 'Pet', 5, 'M12 21 3 12C-2 4 7 1 12 7c5-6 14-3 9 5Z'],
    ['feed', 'Feed', 16, 'M5 18C-1 5 14 7 21 3c0 12-5 19-16 15Zm-2 3 12-11'],
    ['groom', 'Groom', 10, 'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0C19 11 15 7 12 2Zm-4 13q0 3 3 3'],
    ['nap', 'Nap', 18, 'M21 15A10 10 0 0 1 9 3a9.5 9.5 0 1 0 12 12Z'],
  ];

  function create({ root, dnaRoot, dispatch, onTool }) {
    let current,
      pending = false,
      messageUntil = 0,
      resetSeed;
    const { needs, tools, colors } = SlothWellness;
    let selected,
      feedback,
      expiry,
      lastIntent,
      lastDraw = 0,
      soothing = false;
    // The close-up is another view of the same live rig. It remains
    // clickable even if the desktop pet is under the dock or at an edge.
    root.innerHTML = `
      <div class="care-top"><strong class="care-name"></strong><span class="care-bond"></span><b></b></div>
      <div class="care-scene">
        <button class="care-view" aria-label="Pet your sloth"><canvas width="680" height="260"></canvas></button>
        <div class="care-thought" role="status"></div>
      </div>
      <div class="care-actions"></div>
      <div class="care-kit"></div>
      <details class="care-progress">
        <summary><strong>Time together</strong><span class="care-reward"></span></summary>
        <div class="care-top"><span class="care-days"></span><b></b></div>
        <progress max="14400" aria-label="Daily active presence"></progress>
        <div class="care-next"></div>
        <div class="care-note">Petting builds bond. Your sloth can groom, graze and rest on its own.</div>
      </details>`;
    const thought = root.querySelector('.care-thought');
    const controls = root.querySelector('.care-actions');
    const kit = root.querySelector('.care-kit');
    const scene = root.querySelector('.care-view');
    const closeup = scene.querySelector('canvas');
    const buttons = {};
    function notify(text) {
      thought.textContent = text;
      messageUntil = Date.now() + 3300;
    }
    function sharedMoment(type, before, after) {
      const { name, traits } = after.dna;
      const tool =
        type === 'groom' && ['brush', 'cloth'].includes(before.wellness.moment)
          ? before.wellness.moment
          : type;
      if (Object.hasOwn(tools, tool) || tool === 'groom') {
        feedback = { tool: tool === 'groom' ? 'brush' : tool, start: performance.now() };
      }
      const response =
        tools[tool]?.done ||
        {
          pet:
            traits.sleepiness > 75
              ? 'settles into your hand.'
              : traits.playfulness > 75
                ? 'wiggles a little closer.'
                : traits.curiosity > 75
                  ? 'looks up at you.'
                  : 'leans into your touch.',
          nap: 'curls up beside you.',
          feed: 'savors a tender leaf.',
          groom: 'relaxes under the brush.',
        }[tool];
      const color = colors.find(c => c.unlock === after.wellness.bond && c.unlock > before.wellness.bond);
      const bond = after.wellness.bond > before.wellness.bond;
      const bonus = after.economy.bonus && !before.economy.bonus;
      notify(
        (tools[tool] ? '' : name + ' ') +
          response +
          (color ? ' · ' + color.name + ' dye unlocked' : bond ? ' · +1 bond' : '') +
          (bonus ? ' · +15 coins' : '')
      );
    }
    function describe() {
      if (!current || Date.now() < messageUntil) return;
      const w = current.wellness;
      const text = selected
        ? (soothing ? 'Brush for comfort' : tools[selected].prompt) + ' · Tap here or on your desktop'
        : w.moment === 'medicine'
          ? 'A few sniffles. Rest or medicine will help.'
          : w.recoveringUntil > Date.now()
            ? 'Resting after a little medicine.'
            : w.moment === 'brush'
              ? 'A leaf caught in the fur. It’ll shake loose.'
              : w.moment === 'cloth'
                ? 'A muddy little adventure. The spot will wear off.'
                : w.moment === 'water'
                  ? 'A quiet moment for a sip of water.'
                  : lastIntent?.activity === 'sleep'
                    ? 'Just a little longer…'
                    : lastIntent?.reason || 'A quiet moment together.';
      if (thought.textContent !== text) thought.textContent = text;
    }
    function cleanCoat(w) {
      return w.moment !== 'brush' && w.moment !== 'cloth';
    }
    function choose(tool) {
      clearTimeout(expiry);
      selected = tool;
      soothing = tool === 'brush' && cleanCoat(current.wellness);
      messageUntil = 0;
      if (tool) expiry = setTimeout(() => choose(), 45000);
      for (const [id, b] of Object.entries(buttons)) b.setAttribute('aria-pressed', String(id === tool));
      scene.setAttribute(
        'aria-label',
        soothing ? 'Brush for comfort' : tool ? tools[tool].prompt : 'Pet your sloth'
      );
      scene.style.cursor = tool ? SlothTending.cursor(tool) : '';
      onTool(tool);
      describe();
    }
    async function use() {
      if (!selected || pending || !current) return;
      pending = true;
      const action = soothing ? { type: 'groom' } : { type: 'tend', tool: selected };
      choose();
      try {
        const result = await dispatch(action);
        if (!result?.ok) {
          notify(result?.error || 'Care unavailable. Try again.');
          return;
        }
        update(result.save);
      } finally {
        pending = false;
      }
    }
    for (const [id, tool] of Object.entries(tools)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'care-' + id;
      b.setAttribute('aria-pressed', 'false');
      const strong = document.createElement('strong');
      strong.textContent = tool.label;
      b.append(strong, document.createElement('small'));
      b.prepend(SlothTending.icon(id));
      b.onclick = () => choose(id === selected ? undefined : id);
      buttons[id] = b;
      kit.append(b);
    }
    // This button also has a keyboard activation path. Mouse and touch
    // strokes are handled on pointerdown, before the browser's click.
    let usedTool = false;
    scene.addEventListener(
      'pointerdown',
      () => {
        usedTool = !!selected;
      },
      true
    );
    SlothTending.bind(scene, () => selected, use);
    scene.onclick = event => {
      if (event.detail && usedTool) return;
      if (selected) use();
      else controls.querySelector('button').click();
    };
    function paint(rig, options, canvas = closeup, zoom = 1) {
      if (performance.now() - lastDraw < 40) return;
      lastDraw = performance.now();
      if (globalThis.SlothyPlayable?.closeup(canvas, zoom)) return;
      const c = canvas.getContext('2d');
      c.resetTransform();
      c.clearRect(0, 0, canvas.width, canvas.height);
      // Fit the live pose, including headwear and reaching limbs, without
      // advancing the rig a second time or changing its orientation.
      const { d, n, equipped } = options;
      let left = Infinity,
        top = Infinity,
        right = -Infinity,
        bottom = -Infinity;
      function include({ position }, radius) {
        const x = d.x * position.x + n.x * position.y;
        const y = d.y * position.x + n.y * position.y;
        left = Math.min(left, x - radius);
        right = Math.max(right, x + radius);
        top = Math.min(top, y - radius);
        bottom = Math.max(bottom, y + radius);
      }
      for (const bone of rig.spine) include(bone, 55);
      if (equipped?.hat || equipped?.aura === 'halo')
        include(rig.spine[5], equipped.hat === 'witch' ? 108 : 78);
      for (const limb of rig.limbs) {
        include(limb.hinge, 26);
        include(limb.end, limb.fore && equipped?.held ? 60 : 28);
      }
      const scale = zoom * Math.min(2.15, canvas.width / (right - left), canvas.height / (bottom - top));
      const x = (canvas.width - (left + right) * scale) / 2;
      const y = (canvas.height - (top + bottom) * scale) / 2;
      c.save();
      c.transform(d.x * scale, d.y * scale, n.x * scale, n.y * scale, x, y);
      if (
        ['branch', 'ceiling', 'wall'].includes(options.kind) &&
        !['fall', 'held', 'turn'].includes(options.state)
      ) {
        c.fillStyle = '#785c3e';
        c.fillRect(-700, -11, 1400, 16);
        c.fillStyle = '#a48453';
        c.fillRect(-700, -11, 1400, 6);
      }
      SlothArt.draw(c, rig, { ...options, debug: false });
      c.restore();
      const head = rig.spine[5].position;
      SlothBrain.sleepLetters(
        c,
        {
          x: x + scale * (d.x * head.x + n.x * head.y),
          y: y + scale * (d.y * head.x + n.y * head.y),
        },
        scale,
        rig.view,
        options,
        { x: 0, y: 0, width: canvas.width, height: canvas.height }
      );
    }
    for (const [type, label, seconds, path] of actions) {
      const button = document.createElement('button');
      const cost = type === 'feed' ? SlothConfig.FEED_COST : 0;
      button.type = 'button';
      button.title = cost ? label + ' · ' + cost + ' coins' : label;
      button.innerHTML = `<svg viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="20" pathLength="100"/>
        <path transform="translate(10,10)" d="${path}"/></svg>${label}`;
      if (cost) button.insertAdjacentHTML('beforeend', '<small>−' + cost + '</small>');
      button.onclick = async () => {
        if (pending || !current) return;
        pending = true;
        button.disabled = true;
        try {
          const result = await dispatch({ type });
          if (!result?.ok) {
            notify(result?.error || 'Care unavailable. Try again.');
            button.disabled = false;
            return;
          }
          if (result.save) update(result.save);
          // Cooldowns only animate the UI, never the sloth or its rig.
          button
            .querySelector('circle')
            .animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], seconds * 1000);
          setTimeout(() => {
            button.disabled = false;
          }, seconds * 1000);
        } catch {
          notify('Care unavailable. Try again.');
          button.disabled = false;
        } finally {
          pending = false;
        }
      };
      controls.append(button);
    }

    dnaRoot.innerHTML = `
      <div class="dna-profile">
        <div class="care-top"><strong></strong><b></b></div>
        <div class="dna-lineage"></div>
      </div>
      <div class="dna-list"></div>
      <button class="dna-reset">Reset Sloth DNA · 3,000 coins</button>
      <div role="dialog" aria-labelledby="rebirth-title" hidden>
        <strong id="rebirth-title">Reset Sloth DNA?</strong>
        <p>Your current sloth moves to the Sanctuary and can be restored anytime. A new sloth costs 3,000 coins.</p>
        <p role="status"></p>
        <button class="dna-cancel">Keep this DNA</button>
        <button class="dna-confirm">Continue</button>
      </div>`;
    const list = dnaRoot.querySelector('.dna-list');
    const rows = Object.entries(flavors).map(([name, labels]) => {
      const row = document.createElement('label');
      const span = document.createElement('span');
      span.textContent = name;
      row.append(
        span,
        document.createElement('small'),
        document.createElement('b'),
        document.createElement('progress')
      );
      row.querySelector('progress').max = 100;
      list.append(row);
      return { row, labels, key: name.toLowerCase() };
    });

    const reset = dnaRoot.querySelector('.dna-reset');
    const dialog = dnaRoot.querySelector('[role=dialog]');
    const confirm = dialog.querySelector('.dna-confirm');
    const cancel = dialog.querySelector('.dna-cancel');
    const status = dialog.querySelector('[role=status]');
    function showDialog(open) {
      dialog.hidden = !open;
      list.hidden = reset.hidden = open;
      resetSeed = undefined;
      confirm.textContent = 'Continue';
      status.textContent = open && current.stats.coins < 3000 ? 'You need 3,000 coins to reset.' : '';
      confirm.disabled = open && current.stats.coins < 3000;
      (open ? cancel : reset).focus();
    }
    reset.onclick = () => showDialog(true);
    cancel.onclick = () => showDialog(false);
    dialog.onkeydown = event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        showDialog(false);
      }
    };
    confirm.onclick = async () => {
      if (!resetSeed) {
        resetSeed = current.dna.seed;
        status.textContent = 'Confirm adoption and send your current sloth to the Sanctuary.';
        confirm.textContent = 'Spend 3,000 coins and reset';
        cancel.focus();
        return;
      }
      cancel.disabled = confirm.disabled = true;
      try {
        const result = await dispatch({ type: 'rebirth', seed: resetSeed, confirmed: true });
        if (!result?.ok) status.textContent = result?.error || 'Reset unavailable.';
        else {
          if (result.save) update(result.save);
          showDialog(false);
        }
      } catch {
        status.textContent = 'Reset unavailable.';
      } finally {
        cancel.disabled = confirm.disabled = false;
      }
    };

    function update(save) {
      if (!save?.dna || !save.economy) return;
      const { dna, stats, economy } = save;
      const { checkins, seconds, bonus } = economy;
      const changed = current?.dna.seed !== dna.seed;
      if (changed) {
        choose();
        lastIntent = feedback = undefined;
      }
      current = save;
      root.querySelector('.care-name').textContent = dna.name;
      const w = save.wellness;
      const jobs = needs(w);
      const nextColor = colors.find(c => c.unlock > w.bond);
      root.querySelector('.care-bond').textContent = 'Bond ' + w.bond;
      root.querySelector('.care-reward').textContent = nextColor
        ? nextColor.name + ' dye at ' + nextColor.unlock + ' bond'
        : 'All dyes earned';
      const labels = { brush: '1 leaf', cloth: '1 spot', water: 'Offer sip', medicine: 'Sniffles' };
      const finished = {
        brush: 'Tidy',
        cloth: 'Clean',
        water: 'Hydrated',
        medicine: w.recoveringUntil > save.updatedAt ? 'Resting' : 'Healthy',
      };
      for (const [id, b] of Object.entries(buttons)) {
        const comfort = id === 'brush' && cleanCoat(w);
        b.disabled = !comfort && !jobs[id];
        b.querySelector('small').textContent = comfort ? 'For fun' : jobs[id] ? labels[id] : finished[id];
        b.title = comfort
          ? 'A soft brush, even when clean'
          : jobs[id]
            ? tools[id].prompt + ' on your sloth'
            : finished[id];
      }
      if (selected && (soothing ? !cleanCoat(w) : !jobs[selected])) choose();
      describe();
      root.querySelector('.care-top b').textContent = stats.coins.toLocaleString() + ' coins';
      const mins = Math.max(0, Math.floor((Date.now() - dna.born) / 60000));
      const days = Math.floor(mins / 1440);
      root.querySelector('.care-days').textContent = days
        ? days + (days === 1 ? ' day' : ' days') + ' together'
        : 'First day together';
      root.querySelector('.care-progress b').textContent = checkins * 5 + (bonus ? 15 : 0) + ' coins today';
      root.querySelector('progress').value = checkins * 1800 + seconds;
      root.querySelector('.care-next').textContent =
        checkins === 8
          ? 'All presence coins earned today.'
          : '+5 coins in ' + Math.ceil((1800 - seconds) / 60) + ' active min';
      const age =
        mins >= 1440 ? Math.floor(mins / 1440) + 'd' : mins >= 60 ? Math.floor(mins / 60) + 'h' : mins + 'm';
      dnaRoot.querySelector('.dna-lineage').textContent =
        'Generation ' + dna.generation + ' · Age ' + age + ' · #' + dna.seed.slice(0, 6).toUpperCase();
      if (!changed) return;
      if (!dialog.hidden) showDialog(false);
      dnaRoot.querySelector('strong').textContent = dna.tier + ' DNA';
      dnaRoot.querySelector('b').textContent = 'Roll score ' + dna.score + '/100';
      for (const { key, row, labels } of rows) {
        const value = dna.traits[key];
        row.querySelector('progress').value = value;
        row.querySelector('b').textContent = value;
        row.querySelector('small').textContent = labels[value < 34 ? 0 : value < 67 ? 1 : 2];
      }
    }
    function live(intent) {
      lastIntent = intent;
      describe();
    }
    return {
      update,
      live,
      paint,
      use,
      sharedMoment,
      cancel() {
        if (selected) choose();
      },
      get tool() {
        return selected;
      },
      get feedback() {
        return feedback && performance.now() - feedback.start < 800 ? feedback : null;
      },
    };
  }
  globalThis.SlothCare = { create };
})();
