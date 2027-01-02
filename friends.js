// Copyright (c) 2026 sapkan. All rights reserved.
export function normalizeCode(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, '')
    .slice(0, 10);
}
export function groupedCode(code) {
  const raw = String(code || '').toUpperCase();
  const id = normalizeCode(raw);
  return id.length === 10 ? id.slice(0, 5) + ' ' + id.slice(5) : raw;
}
function remaining(span, expires, now = Date.now()) {
  const n = Math.ceil((Number(expires) - now) / span);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}
export function minutesLeft(expires, now = Date.now()) {
  return remaining(60_000, expires, now);
}
export function hoursLeft(expires, now = Date.now()) {
  return remaining(3_600_000, expires, now);
}
export function friends({ root, scene, save, refresh, open }) {
  const el = (tag, text = '', css = '') => {
    const e = document.createElement(tag);
    e.className = css;
    e.textContent = text;
    return e;
  };
  const button = (label, fn, css = '') => {
    const b = el('button', label, css);
    b.type = 'button';
    b.onclick = fn;
    return b;
  };
  const line = (...kids) => {
    const row = el('div', '', 'friend-row');
    row.append(...kids);
    return row;
  };
  const input = (label, length) => {
    const box = el('input');
    box.placeholder = label;
    box.setAttribute('aria-label', label);
    box.maxLength = length;
    return box;
  };
  const notice = el('aside', '', 'friend-alert');
  const playdate = el('div', '', 'friend-playdate');
  const playTitle = el('h2');
  const stage = el('canvas', '', 'friend-stage');
  stage.width = 680;
  stage.height = 238;
  const caption = el('p', 'A little leaf for two', 'friend-playdate-line');
  playdate.append(playTitle, caption, stage);
  const ui = root.closest('#pet-ui');
  ui.append(notice, playdate);
  notice.hidden = playdate.hidden = true;
  let ready,
    state = {},
    active = false,
    busy = false,
    current,
    noticeKey,
    sceneTimer,
    untilTimer,
    lookTimer,
    paint,
    loading,
    paintQueue = Promise.resolve();
  const visiting = () => (state.people || []).some(p => ['visit', 'ready', 'active'].includes(p.status));
  const hidePlaydate = () => {
    playdate.hidden = true;
    stage.hidden = true;
  };
  const calls = async (op, code, note) => {
    if (busy && op === 'sync') return;
    busy = true;
    try {
      const result = await window.petHost.friends({ op, code, note });
      if (result) update(result);
    } finally {
      busy = false;
    }
  };
  const act = (label, op, p, css) => button(label, () => calls(op, p.code), css);
  function dropOff(p) {
    const blocked = !p.online || visiting();
    const b = act('Drop Off', 'visit', p, blocked ? 'soft' : '');
    if (blocked) {
      b.disabled = true;
      b.onclick = null;
    }
    return b;
  }
  function visitBar(p) {
    const wrap = el('div', '', 'friend-timer');
    const fill = el('div', '', 'friend-timer-fill');
    const left = Number(p.expires) - Date.now();
    fill.style.width = (Number.isFinite(left) ? Math.min(100, Math.max(0, left) / 1_800_000) * 100 : 0) + '%';
    wrap.append(fill);
    wrap.setAttribute('aria-hidden', 'true');
    return wrap;
  }
  function controls(p) {
    if (p.status === 'pending')
      return [
        p.sent
          ? line(el('span', 'Request sent'), act('Cancel', 'remove', p, 'soft'))
          : line(act('Accept', 'accept', p), act('Not Now', 'decline', p, 'soft')),
      ];
    if (p.status === 'visit' && !p.sent)
      return [line(act('Accept', 'welcome', p), act('Not Now', 'later', p, 'soft'))];
    if (p.status === 'friends') return [dropOff(p)];
    const visiting = p.status === 'active';
    const row = line(
      el(
        'span',
        visiting ? minutesLeft(p.expires) + ' min left' : p.sent ? 'Waiting for visit' : 'Waiting for arrival'
      ),
      act(visiting ? (p.sent ? 'Call Home' : 'End visit') : 'Cancel', 'home', p)
    );
    return visiting ? [row, visitBar(p)] : [row];
  }
  function appendControls(box, p) {
    box.append(...controls(p));
  }
  function lookOf(source) {
    return {
      equipped: source?.equipped && typeof source.equipped === 'object' ? source.equipped : {},
      fur: source?.fur,
      dye: source?.dye,
    };
  }
  async function drawPet(ctx, p, left, t, activity, progress, w) {
    const job = paintQueue.catch(() => {}).then(() => drawPetNow(ctx, p, left, t, activity, progress, w));
    paintQueue = job;
    return job;
  }
  async function drawPetNow(ctx, p, left, t, activity, progress, w) {
    loading ??= Promise.all([import('./slothy-fur.js'), import('./slothy-motion.js')]);
    const [{ coatRenderer }, { gamePose }] = await loading;
    const canvas = el('canvas');
    ready ??= coatRenderer(canvas, el('canvas'), { approved: true }).then(draw => ({ canvas, draw }));
    paint = await ready;
    const sleep = activity === 'sleep' ? Math.sin(progress * Math.PI) : 0;
    const game = gamePose(
      { view: { activity, sleepBlend: sleep, blink: Math.max(0, Math.cos(t * 1.23) * 18 - 17) } },
      { ...lookOf(p), time: t, intent: { progress } },
      true,
      0
    );
    game.crawlPose = [left ? 0 : 1, 0, 0, 0];
    const reach = activity === 'reach' ? Math.sin(progress * Math.PI) : 0;
    game.limbFlex = [0, reach * 1.15, 0, 0];
    game.paws = [2 + reach * 0.7, -1 - 1.4 * reach, -2, -1.2, -2, -1.6, 1.8, -1.3];
    const travel = activity === 'crawl' || activity === 'run';
    const stride = activity === 'run' ? 2 : 1;
    const envelope = Math.sin(progress * Math.PI) ** 2;
    const phase = progress * 8 * Math.PI;
    const offset = travel ? stride * 28 * envelope : 0;
    if (travel) {
      const swing = stride * envelope * Math.sin(phase);
      game.paws = [
        2 + swing,
        -1 - Math.max(0, swing),
        -2 - swing,
        -1.2 + Math.min(0, swing),
        -2 + swing,
        -1.6,
        1.8 - swing,
        -1.3,
      ];
      game.limbFlex = [swing * 0.38, -swing * 0.38, -swing * 0.28, swing * 0.28];
    }
    const speaking = activity === 'talk' && left === (Math.floor(progress * 4) % 2 === 0);
    const voice = speaking ? Math.sin(progress * Math.PI * 4) ** 2 : 0;
    if (speaking) game.gesture[3] = voice * (0.25 + 0.12 * Math.cos(phase * 4));
    paint.draw({ yaw: left ? -84 : 82, pitch: 0, size: w > 160 ? 112 : 70, pixelRatio: 2, game }, false);
    if (w === 100) {
      ctx.drawImage(
        paint.canvas,
        paint.canvas.width * 0.56,
        paint.canvas.height * 0.215,
        paint.canvas.width * 0.31,
        paint.canvas.width * 0.31,
        0,
        0,
        100,
        100
      );
      return;
    }
    // Keep each body in its own half of the stage so the pair does not overlap.
    ctx.drawImage(paint.canvas, left ? 4 + offset : 356 - offset, -28, 320, 250);
    if (speaking) {
      ctx.save();
      ctx.translate(left ? 232 : 446, 22 - 4 * voice);
      ctx.globalAlpha = voice;
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 30, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#345748';
      for (const x of [-11, 0, 11]) {
        ctx.beginPath();
        ctx.arc(x, 2 * Math.sin(phase * 2 + x / 10), 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  function portrait(p) {
    const c = el('canvas', '', 'friend-face');
    c.width = c.height = 100;
    if (root.offsetWidth && state.enabled)
      drawPet(c.getContext('2d'), p, true, 1, 'idle', 0, 100).catch(() => {
        c.hidden = true;
      });
    return c;
  }
  function bondMeter(p) {
    const wrap = el('div', '', 'friend-bond');
    wrap.append(el('span', '♥ Bond ' + (p.bond || 0)));
    const bar = el('div', '', 'friend-bond-bar');
    bar.setAttribute('aria-hidden', 'true');
    for (let n = 0; n < 5; n++) {
      const tick = el('span', '', n < (p.bond || 0) ? 'on' : '');
      bar.append(tick);
    }
    wrap.append(bar);
    return wrap;
  }
  function header() {
    const toggle = button('', () => calls(state.enabled ? 'off' : 'enable'), 'friend-switch');
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-checked', String(!!state.enabled));
    toggle.setAttribute('aria-label', state.enabled ? 'Friends on' : 'Friends off');
    return line(el('h2', 'Friends'), el('span', state.enabled ? 'On' : 'Off', 'friend-switch-label'), toggle);
  }
  function render() {
    if (document.activeElement?.matches('#friends-panel input') && root.contains(document.activeElement))
      return;
    root.replaceChildren(header());
    if (state.error)
      root.append(
        el('p', state.error),
        button('Try again', () => calls('sync'), 'soft')
      );
    if (!state.enabled) {
      root.append(
        el(
          'p',
          'Invite friends by code. Approved friends see your sloth’s name, outfit and online status. Notes stay on this computer.'
        )
      );
      return;
    }
    if (!state.code) return;
    const mine = save();
    const copy = button(
      'Copy',
      () => {
        window.petHost.copyFriendCode(state.code);
        copy.textContent = 'Copied';
      },
      'soft'
    );
    const card = el('div', '', 'friend-code');
    const who = el('div', '', 'friend-code-copy');
    who.append(el('div', mine.dna.name + '’s friend code', 'status'), el('strong', groupedCode(state.code)));
    card.append(portrait(mine), who, copy);
    const code = input('Enter a friend’s code', 11);
    const add = button('Add friend', () => {
      const id = normalizeCode(code.value);
      code.blur();
      if (id.length !== 10) {
        update({ ...state, error: 'Check the ten characters.' });
        return;
      }
      calls('add', id);
    });
    code.onkeydown = e => {
      if (e.key === 'Enter') add.click();
    };
    root.append(card, line(code, add));
    const incoming = state.people.filter(p => (p.status === 'pending' || p.status === 'visit') && !p.sent);
    const invited = state.people.filter(p => p.status === 'pending' && p.sent);
    const roster = state.people.filter(
      p =>
        p.status === 'friends' ||
        p.status === 'ready' ||
        p.status === 'active' ||
        (p.status === 'visit' && p.sent)
    );
    if (!state.people.length)
      root.append(
        el('p', 'Share your code with someone you know. They’ll need to accept before you can visit.')
      );
    for (const p of incoming) {
      const box = el('article', '', 'friend-request');
      const title = el('div');
      title.append(
        el(
          'strong',
          p.status === 'visit' ? 'Can ' + p.name + ' come over?' : p.name + ' wants to be friends'
        ),
        el(
          'div',
          p.status === 'visit'
            ? '30-minute playdate · Expires in ' + hoursLeft(p.expires) + 'h'
            : 'You can visit once you accept.',
          'status'
        )
      );
      box.append(line(portrait(p), title));
      appendControls(box, p);
      root.append(box);
    }
    for (const p of invited) {
      const box = el('article');
      box.append(line(portrait(p), el('strong', p.name), act('Cancel', 'remove', p, 'soft')));
      box.append(el('p', 'Request sent'));
      root.append(box);
    }
    if (roster.length) {
      const online = roster.filter(p => p.online).length;
      const heading = el('div', '', 'friend-list-head');
      heading.append(
        el('h3', mine.dna.name + '’s friends'),
        el('span', online ? online + ' online' : 'None online', 'status')
      );
      root.append(heading);
    }
    for (const p of roster) {
      const box = el('article'),
        menu = el('div', '', 'friend-row');
      menu.hidden = true;
      menu.append(act('Remove', 'remove', p, 'soft'), act('Block', 'block', p, 'soft'));
      const title = el('div', '', 'friend-identity');
      title.append(el('strong', p.name), el('div', p.online ? '● Online' : '○ Away', 'status'));
      if (p.status === 'friends') title.append(bondMeter(p));
      const more = button(
        '•••',
        () => {
          menu.hidden = !menu.hidden;
        },
        'soft'
      );
      more.setAttribute('aria-label', 'Manage ' + p.name);
      const actions = el('div', '', 'friend-actions');
      if (p.status === 'friends') actions.append(dropOff(p), more);
      else actions.append(more);
      box.append(line(portrait(p), title, actions), menu);
      if (p.status === 'visit' && p.sent) box.append(el('p', 'Your sloth stays home until accepted.'));
      if (p.status === 'ready')
        box.append(el('p', p.sent ? 'Waiting for the visit to start.' : 'Waiting for arrival.'));
      if (p.status === 'active') {
        box.append(
          el(
            'p',
            p.sent ? mine.dna.name + ' is visiting ' + p.name : p.name + ' is visiting ' + mine.dna.name
          )
        );
        appendControls(box, p);
      } else if (p.status !== 'friends') appendControls(box, p);
      const note = input('Add a private note', 80);
      note.value = p.note;
      const commit = () => {
        note.blur();
        calls('note', p.code, note.value);
      };
      note.onkeydown = e => {
        if (e.key === 'Enter') commit();
      };
      box.append(line(el('span', '🔒', 'friend-lock'), note, button('Save note', commit, 'soft')));
      root.append(box);
    }
    root.append(el('small', '🔒 Private notes stay on this computer.'));
  }
  const buffer = stage.cloneNode();
  async function animate() {
    const p = current;
    if (!p || !active) return;
    try {
      const t = (1_800_000 - (p.expires - Date.now())) / 1000;
      const moves = ['feed', 'talk', 'crawl', 'reach', 'talk', 'run', 'sleep'];
      if (p.bond >= 3) moves.push('happy');
      const step = Math.floor(Math.max(0, t) / 16) % moves.length;
      const progress = (t % 16) / 16,
        activity = moves[step];
      caption.textContent = {
        feed: 'A little leaf for two',
        talk: 'Catching up',
        crawl: 'A slow stroll',
        reach: 'High five',
        run: 'A little race',
        sleep: 'Nap time',
        happy: 'A little duet',
      }[activity];
      const c = buffer.getContext('2d');
      c.clearRect(0, 0, 680, 238);
      const mine = save();
      const host = p.sent ? p : mine;
      const guest = p.sent ? mine : p;
      for (const left of [true, false]) {
        await drawPet(c, left ? host : guest, left, t, activity, progress, 330);
        if (current !== p) return;
        if (p.bond >= 1) {
          c.font = 'bold 24px sans-serif';
          c.fillStyle = '#ff9568';
          c.fillText('♥', left ? 148 : 508, 118);
        }
      }
      if (activity === 'feed') {
        c.save();
        c.translate(340, 146 + Math.sin(progress * 6) * 6);
        c.rotate(-0.45);
        c.fillStyle = '#82af48';
        c.beginPath();
        c.ellipse(0, 0, 25, 10, 0, 0, 7);
        c.fill();
        c.restore();
      }
      if (active && current === p) {
        const out = stage.getContext('2d');
        out.globalCompositeOperation = 'copy';
        out.drawImage(buffer, 0, 0);
        playTitle.textContent = (host.dna?.name || host.name) + ' & ' + (guest.dna?.name || guest.name);
        playdate.hidden = false;
        stage.hidden = false;
        sceneTimer = setTimeout(animate, matchMedia('(prefers-reduced-motion: reduce)').matches ? 1500 : 125);
        refresh();
      }
    } catch {
      hidePlaydate();
      scene.style.visibility = '';
    }
  }
  function update(value) {
    if (!value) return;
    state = value;
    clearTimeout(sceneTimer);
    clearTimeout(untilTimer);
    clearTimeout(lookTimer);
    const people = (state.people || []).filter(
      p => ['friends', 'ready', 'active'].includes(p.status) || p.expires > Date.now()
    );
    state.people = people;
    render();
    current = people.find(p => p.status === 'active');
    // An active visit already has the playdate on screen. A second notice repeats it.
    const alert = current ? null : people.find(p => !p.sent && ['visit', 'pending'].includes(p.status));
    notice.hidden = !active || !alert || noticeKey === alert.code + alert.status + alert.until;
    if (!notice.hidden) {
      const title =
        alert.status === 'visit' ? 'Can ' + alert.name + ' come over?' : alert.name + ' wants to be friends';
      const body =
        alert.status === 'visit'
          ? '30-minute playdate · Expires in ' + hoursLeft(alert.expires) + 'h'
          : 'You can visit once you accept.';
      const heading = button(title, open, 'soft');
      heading.className = 'friend-alert-title';
      notice.replaceChildren(
        line(
          heading,
          button(
            '×',
            () => {
              noticeKey = alert.code + alert.status + alert.until;
              notice.hidden = true;
              refresh();
            },
            'soft'
          )
        ),
        el('p', body),
        ...controls(alert)
      );
    }
    const hangingOut = Boolean(current && active);
    scene.style.visibility = hangingOut ? 'hidden' : '';
    if (!hangingOut) hidePlaydate();
    else {
      const host = current.sent ? current : save();
      const guest = current.sent ? save() : current;
      playTitle.textContent = (host.dna?.name || host.name) + ' & ' + (guest.dna?.name || guest.name);
      playdate.hidden = false;
      stage.hidden = false;
      void animate();
    }
    if (state.enabled && people.some(p => ['visit', 'ready', 'active'].includes(p.status)))
      lookTimer = setTimeout(() => calls('sync'), 20000);
    const next = people.filter(p => p.expires > Date.now()).map(p => p.expires);
    if (next.length)
      untilTimer = setTimeout(
        () => {
          update(state);
          calls('sync');
        },
        Math.min(...next) - Date.now() + 20
      );
    refresh();
  }
  window.petHost.onFriends(update);
  window.addEventListener('offline', () => {
    if (current) void calls('home', current.code);
  });
  window.addEventListener('online', () => {
    if (state.enabled) void calls('sync');
  });
  void calls('view');
  return {
    show() {
      render();
      void calls('sync');
    },
    layout(v) {
      if (v === active) return;
      active = v;
      update(state);
    },
    notice,
    stage,
    playdate,
    away: () => Boolean(current && active),
  };
}
