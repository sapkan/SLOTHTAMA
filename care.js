(() => {
  'use strict';

  const flavors = {
    Calmness:['On alert','Easygoing','Zen master'],
    Grumpiness:['Sunny sweetheart','Selective','Perpetual side-eye'],
    Sleepiness:['Wide-eyed','Likes a snooze','Perma-nap'],
    Boujee:['Humble','Discerning','Demands luxury'],
    Clumsiness:['Graceful','A little wobbly','Drops everything'],
    Affection:['Aloof','Friendly','Clingy cuddler'],
    Curiosity:['Unbothered','Inquisitive','Screen-watcher'],
    Stubbornness:['Compliant','Independent','Rooted in place'],
    Playfulness:['Stoic','Lighthearted','Goofy'],
    Charisma:['Wallflower','Charming','Main character'],
  };
  const actions = [
    ['pet','Pet',5,'M12 21 3 12C-2 4 7 1 12 7c5-6 14-3 9 5Z'],
    ['feed','Feed',16,'M5 18C-1 5 14 7 21 3c0 12-5 19-16 15Zm-2 3 12-11'],
    ['groom','Groom',10,'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0C19 11 15 7 12 2Zm-4 13q0 3 3 3'],
    ['nap','Nap',18,'M21 15A10 10 0 0 1 9 3a9.5 9.5 0 1 0 12 12Z'],
  ];

  function create({root,dnaRoot,dispatch}) {
    let current, pending = false, messageUntil = 0, resetSeed;
    // Templates contain only static labels and icon paths. Save data is text.
    root.innerHTML = `
      <div class="care-top"><strong>Daily care</strong><b></b></div>
      <p class="care-thought" role="status">A quiet moment together.</p>
      <div class="care-actions"></div>
      <div class="care-progress">
        <div class="care-top"><strong></strong><b></b></div>
        <progress max="14400" aria-label="Daily active presence"></progress>
        <div class="care-next"></div><div class="care-streak"></div>
      </div>`;
    const thought = root.querySelector('.care-thought');
    const controls = root.querySelector('.care-actions');
    function notify(text) {
      thought.textContent = text;
      messageUntil = Date.now()+3800;
    }
    for (const [type,label,seconds,path] of actions) {
      const button = document.createElement('button');
      const cost = type === 'feed' ? SlothConfig.FEED_COST : 0;
      button.type = 'button';
      button.title = cost ? label+' · '+cost+' coins' : label;
      button.innerHTML = `<svg viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="20" pathLength="100"/>
        <path transform="translate(10,10)" d="${path}"/></svg>${label}`;
      if (cost) button.insertAdjacentHTML('beforeend','<small>−'+cost+'</small>');
      button.onclick = async () => {
        if (pending || !current) return;
        pending = true;
        button.disabled = true;
        try {
          const bonus = !current.economy.bonus;
          const result = await dispatch({type});
          if (!result?.ok) {
            notify(result?.error || 'Care unavailable. Try again.');
            button.disabled = false;
            return;
          }
          if (result.save) update(result.save);
          if (bonus && current.economy.bonus) notify('First care today · +15 coins');
          // Cooldowns only animate the UI, never the sloth or its rig.
          button.querySelector('circle').animate([{strokeDashoffset:100},{strokeDashoffset:0}],seconds*1000);
          setTimeout(()=>{ button.disabled = false; },seconds*1000);
        } catch {
          notify('Care unavailable. Try again.');
          button.disabled = false;
        } finally { pending = false; }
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
        <p>Your current personality traits will be permanently lost. A new roll costs 3,000 coins and may be less rare.</p>
        <p role="status"></p>
        <button class="dna-cancel">Keep this DNA</button>
        <button class="dna-confirm">Continue</button>
      </div>`;
    const list = dnaRoot.querySelector('.dna-list');
    const rows = Object.entries(flavors).map(([name,labels])=>{
      const row = document.createElement('label');
      row.innerHTML = `<span>${name}</span><small></small><b></b><progress max="100"></progress>`;
      list.append(row);
      return {row,labels,key:name.toLowerCase()};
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
    reset.onclick = ()=> showDialog(true);
    cancel.onclick = ()=> showDialog(false);
    dialog.onkeydown = event=>{
      if (event.key === 'Escape') {
        event.stopPropagation();
        showDialog(false);
      }
    };
    confirm.onclick = async () => {
      if (!resetSeed) {
        resetSeed = current.dna.seed;
        status.textContent = 'Final confirmation. This cannot be undone.';
        confirm.textContent = 'Spend 3,000 coins and reset';
        cancel.focus();
        return;
      }
      cancel.disabled = confirm.disabled = true;
      try {
        const result = await dispatch({type:'rebirth',seed:resetSeed,confirmed:true});
        if (!result?.ok) status.textContent = result?.error || 'Reset unavailable.';
        else {
          if (result.save) update(result.save);
          showDialog(false);
        }
      } catch {
        status.textContent = 'Reset unavailable.';
      } finally { cancel.disabled = confirm.disabled = false; }
    };

    function update(save) {
      if (!save?.dna || !save.economy) return;
      const {dna,stats,economy} = save;
      const {checkins,seconds,bonus,streak} = economy;
      const changed = current?.dna.seed !== dna.seed;
      current = save;
      root.querySelector('.care-top b').textContent = stats.coins.toLocaleString()+' coins';
      root.querySelector('.care-progress strong').textContent = 'Check-ins · '+checkins+'/8';
      root.querySelector('.care-progress b').textContent = (checkins*5 + (bonus ? 15 : 0))+' / 55 earned';
      root.querySelector('progress').value = checkins*1800+seconds;
      root.querySelector('.care-next').textContent = checkins === 8 ? 'Check-ins complete · Resets at 00:00 UTC'
        : '+5 coins in '+Math.ceil((1800-seconds)/60)+' active min';
      root.querySelector('.care-streak').textContent = (bonus ? 'Care bonus earned' : '+15 for first care')+' · '+streak+' day streak';
      const mins = Math.max(0,Math.floor((Date.now()-dna.born)/60000));
      const age = mins >= 1440 ? Math.floor(mins/1440)+'d' : mins >= 60 ? Math.floor(mins/60)+'h' : mins+'m';
      dnaRoot.querySelector('.dna-lineage').textContent = 'Generation '+dna.generation+' · Age '+age+' · #'+dna.seed.slice(0,6).toUpperCase();
      if (!changed) return;
      if (!dialog.hidden) showDialog(false);
      dnaRoot.querySelector('strong').textContent = dna.tier+' DNA';
      dnaRoot.querySelector('b').textContent = 'Roll score '+dna.score+'/100';
      for (const {key,row,labels} of rows) {
        const value = dna.traits[key];
        row.querySelector('progress').value = value;
        row.querySelector('b').textContent = value;
        row.querySelector('small').textContent = labels[value<34 ? 0 : value<67 ? 1 : 2];
      }
    }
    function live(intent) {
      if (!intent?.reason || Date.now()<messageUntil) return;
      const text = intent.activity === 'sleep' ? 'Just a little longer…' : intent.reason;
      if (thought.textContent !== text) thought.textContent = text;
    }
    return {update,live};
  }
  globalThis.SlothCare = {create};
})();
