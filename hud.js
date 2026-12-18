(() => {
  function mood({ energy, hunger, affection }) {
    if (hunger >= 70) return 'Hungry';
    if (energy <= 25) return 'Sleepy';
    if (affection >= 75) return 'Trusting';
    if (energy >= 65 && hunger < 40) return 'Curious';
    return 'Content';
  }

  function createHud({ root, dispatch }) {
    const summary = document.createElement('div');
    summary.className = 'sloth-stat-summary';
    const title = document.createElement('h2');
    const gauges = new Map();
    const readings = document.createElement('div');
    readings.className = 'sloth-stat-readings';

    for (const label of ['Energy', 'Hunger', 'Affection']) {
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

    root.classList.add('sloth-stats');
    root.replaceChildren(summary, readings, actions, feedback);

    function update(save) {
      if (!save?.stats) return;
      for (const [key, { meter, value }] of gauges) {
        const amount = Math.round(save.stats[key]);
        meter.value = amount;
        value.textContent = `${amount}%`;
      }
      title.textContent = mood(save.stats);
      coins.textContent = `${save.stats.coins.toLocaleString()} ${save.stats.coins === 1 ? 'coin' : 'coins'}`;
    }

    return { update };
  }

  globalThis.SlothHud = { createHud };
})();
