(() => {
  function mood({ energy, hunger, affection }) {
    if (hunger >= 70) return 'Hungry';
    if (energy <= 25) return 'Sleepy';
    if (affection >= 75) return 'Trusting';
    if (energy >= 65 && hunger < 40) return 'Well rested';
    return 'Content';
  }

  function createHud({ root, dispatch }) {
    const summary = document.createElement('div');
    summary.className = 'sloth-stat-summary';
    const title = document.createElement('h2');
    const gauges = new Map();
    const readings = document.createElement('div');
    readings.className = 'sloth-stat-readings';

    for (const label of ['Energy', 'Hunger', 'Affection', 'Warmth', 'Curiosity', 'Comfort']) {
      const row = document.createElement('label');
      const caption = document.createElement('span');
      caption.textContent = label;
      const meter = document.createElement('meter');
      meter.max = 100;
      const value = document.createElement('span');
      value.className = 'sloth-stat-value';
      value.setAttribute('aria-hidden', 'true');
      row.className = `sloth-stat-row sloth-stat-${label.toLowerCase()}`;
      row.append(caption, meter, value);
      readings.append(row);
      gauges.set(label.toLowerCase(), { meter, value });
    }

    const coins = document.createElement('p');
    coins.className = 'sloth-stat-coins';
    summary.append(title, coins);
    const feedback = document.createElement('p');
    feedback.className = 'sloth-stat-feedback';
    feedback.setAttribute('role', 'status');
    const actions = document.createElement('div');
    actions.className = 'sloth-stat-actions';
    const buttons = [];
    const feedCost = globalThis.SlothConfig.FEED_COST;

    for (const [type, label, message] of [
      ['feed', `Feed · ${feedCost} coins`, 'Your sloth had a snack.'],
      ['pet', 'Pet', 'Your sloth enjoyed the attention.'],
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', async () => {
        for (const control of buttons) control.disabled = true;
        feedback.textContent = '';
        try {
          const result = await dispatch({ type });
          if (result?.save) update(result.save);
          feedback.textContent = result?.ok ? message : result?.error || 'Could not update the sloth.';
        } catch {
          feedback.textContent = 'Could not update the sloth.';
        } finally {
          for (const control of buttons) control.disabled = false;
        }
      });
      buttons.push(button);
      actions.append(button);
    }

    const { presets, defaultSettings, weatherOptions } = globalThis.SlothBehavior;
    const preferences = document.createElement('div');
    preferences.className = 'sloth-preferences';
    const fields = new Map();
    let busy = false;
    let latest = defaultSettings;
    let current;
    let nextSync = performance.now() + globalThis.SlothConfig.SAVE_TICK_MS;
    function syncFields() {
      for (const [key, control] of fields) {
        if (control.type === 'checkbox') control.checked = latest[key];
        else control.value = latest[key];
        control.disabled = busy || (key === 'sound' && !latest.baby);
      }
    }

    function preference(key, label, values) {
      const row = document.createElement('label');
      const control = document.createElement(values ? 'select' : 'input');
      if (values) {
        for (const value of values) {
          const option = document.createElement('option');
          option.value = value;
          option.textContent = value[0].toUpperCase() + value.slice(1);
          control.append(option);
        }
      } else control.type = 'checkbox';
      control.name = key;
      fields.set(key,control);
      row.append(label,control);
      preferences.append(row);
      control.addEventListener('change', async () => {
        if (busy) return;
        const value = values ? control.value : control.checked;
        busy = true;
        for (const field of fields.values()) field.disabled = true;
        feedback.textContent = '';
        try {
          const result = await dispatch({type:'settings',settings:{[key]:value}});
          if (result?.save) update(result.save);
          if (!result?.ok) feedback.textContent = result?.error || 'Could not save settings.';
        } catch {
          feedback.textContent = 'Could not save settings.';
        } finally {
          busy = false;
          syncFields();
        }
      });
    }
    preference('personality','Personality',Object.keys(presets));
    preference('weather','Weather',weatherOptions);
    preference('baby','Baby sloth');
    preference('sound','Quiet baby whistles');
    preference('weekly','Weekly ground visits');

    root.classList.add('sloth-stats');
    root.replaceChildren(summary, readings, actions, feedback, preferences);

    function update(save) {
      if (!save?.stats) return;
      latest = save.settings || defaultSettings;
      if (!busy) syncFields();
      if (!current) display(save.stats,1);
      coins.textContent = `${save.stats.coins.toLocaleString()} ${save.stats.coins === 1 ? 'coin' : 'coins'}`;
    }

    function display(values, scale) {
      for (const [key, { meter, value }] of gauges) {
        const amount = Math.round(values[key] == null ? 50 : values[key]*scale);
        if (meter.value !== amount || !value.textContent) {
          meter.value = amount;
          value.textContent = `${amount}%`;
        }
      }
      const label = mood({
        energy: values.energy * scale,
        hunger: values.hunger * scale,
        affection: values.affection * scale,
      });
      if (title.textContent !== label) title.textContent = label;
    }
    function live(snapshot) {
      if (!snapshot?.drives) return;
      current = snapshot.drives;
      display(current,100);
      const now = performance.now();
      if (now >= nextSync) {
        nextSync = now + globalThis.SlothConfig.SAVE_TICK_MS;
        void dispatch({type:'drives', energy:current.energy, affection:current.affection});
      }
    }
    return { update, live };
  }

  globalThis.SlothHud = { createHud };
})();
