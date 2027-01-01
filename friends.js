// Copyright (c) 2026 sapkan. All rights reserved.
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
  const notice = el('aside', '', 'friend-alert'),
    stage = el('canvas', '', 'friend-stage');
  stage.width = 680;
  stage.height = 238;
  const ui = root.closest('#pet-ui');
  ui.append(notice, stage);
  notice.hidden = stage.hidden = true;
  let ready,
    state = {},
    active = false,
    busy = false,
    current,
    noticeKey,
    sceneTimer,
    untilTimer,
    paint,
    loading;
  const calls = async (op, code, note) => {
    if (busy && op === 'sync') return;
    busy = true;
    try {
      const result = await window.petHost.friends({ op, code, note });
      if (op === 'view' || result?.enabled === false) update(result);
    } finally {
      busy = false;
    }
  };
  const act = (label, op, p, css) => button(label, () => calls(op, p.code), css);
  function controls(p) {
    if (p.status === 'pending')
      return p.sent
        ? line(el('span', 'Request sent'), act('Cancel', 'remove', p, 'soft'))
        : line(act('Accept', 'accept', p), act('Not Now', 'decline', p, 'soft'));
    if (p.status === 'visit' && !p.sent)
      return line(act('Accept', 'welcome', p), act('Not Now', 'later', p, 'soft'));
    if (p.status === 'friends') return act('Drop Off', 'visit', p, p.online ? '' : 'soft');
    const visiting = p.status === 'active';
    return line(
      el(
        'span',
        visiting
          ? Math.max(0, Math.ceil((p.expires - Date.now()) / 60000)) + ' min left'
          : p.sent
            ? 'Waiting for visit'
            : 'Waiting for arrival'
      ),
      act(visiting ? (p.sent ? 'Call Home' : 'End visit') : 'Cancel', 'home', p)
    );
  }
  async function drawPet(ctx, p, left, t, activity, progress, w) {
    loading ??= Promise.all([import('./slothy-fur.js'), import('./slothy-motion.js')]);
    const [{ coatRenderer }, { gamePose }] = await loading;
    const canvas = el('canvas');
    ready ??= coatRenderer(canvas, el('canvas'), { approved: true }).then(draw => ({ canvas, draw }));
    paint = await ready;
    const sleep = activity === 'sleep' ? Math.sin(progress * Math.PI) : 0;
    const game = gamePose(
      { view: { activity, sleepBlend: sleep, blink: Math.max(0, Math.cos(t * 1.23) * 18 - 17) } },
      { ...p, time: t, intent: { progress } },
      true,
      0
    );
    game.crawlPose = [left ? 0 : 1, 0, 0, 0];
    game.limbFlex = [0, 0, 0, 0];
    const reach = activity === 'reach' ? Math.sin(progress * Math.PI) : 0;
    game.paws = [2 + reach * 2, -1 - 5 * reach, -2, -1.2, -2, -1.6, 1.8, -1.3];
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
    ctx.drawImage(paint.canvas, left ? -46 : 292, -42, 432, 304);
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
  function render() {
    if (document.activeElement?.matches('#friends-panel input') && root.contains(document.activeElement))
      return;
    root.replaceChildren(
      line(
        el('h2', 'Friends'),
        button(
          state.enabled ? 'Turn off' : 'Turn on',
          () => calls(state.enabled ? 'off' : 'enable'),
          state.enabled ? 'soft' : ''
        )
      )
    );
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
    const copy = button(
      'Copy',
      () => {
        window.petHost.copyFriendCode(state.code);
        copy.textContent = 'Copied';
      },
      'soft'
    );
    const code = input('Friend code', 10);
    const add = button('Add friend', () => {
      const id = code.value.trim();
      code.blur();
      calls('add', id);
    });
    code.onkeydown = e => {
      if (e.key === 'Enter') add.click();
    };
    root.append(line(portrait(save()), el('strong', 'Your code · ' + state.code), copy), line(code, add));
    if (!state.people.length)
      root.append(
        el('p', 'Share your code with someone you know. They’ll need to accept before you can visit.')
      );
    for (const p of state.people) {
      const box = el('article'),
        pending = p.status === 'pending',
        menu = el('div', '', 'friend-row');
      menu.hidden = true;
      menu.append(act('Remove', 'remove', p, 'soft'), act('Block', 'block', p, 'soft'));
      const title = el('div');
      title.append(
        el('strong', p.name),
        el(
          'div',
          pending
            ? p.sent
              ? 'Invited'
              : 'Friend request'
            : (p.online ? '● Online' : 'Away') + ' · ♥ Bond ' + p.bond,
          'status'
        )
      );
      const more = button(
        '•••',
        () => {
          menu.hidden = !menu.hidden;
        },
        'soft'
      );
      more.setAttribute('aria-label', 'Manage ' + p.name);
      box.append(line(portrait(p), title, more), menu);
      if (p.status === 'visit')
        box.append(
          el(
            'p',
            p.sent
              ? 'Your sloth stays home until accepted.'
              : '30-minute playdate · Expires in ' + Math.ceil((p.expires - Date.now()) / 3600000) + 'h'
          )
        );
      box.append(controls(p));
      if (!pending) {
        const note = input('Add a private note', 80);
        note.value = p.note;
        const commit = () => {
          note.blur();
          calls('note', p.code, note.value);
        };
        note.onkeydown = e => {
          if (e.key === 'Enter') commit();
        };
        box.append(line(note, button('Save note', commit, 'soft')));
      }
      root.append(box);
    }
    root.append(
      el(
        'small',
        'Notes stay here. Finish a visit for one bond point per friend each day. Bond 1 unlocks matching heart pins. Bond 3 adds a duet.'
      )
    );
  }
  const buffer = stage.cloneNode();
  async function animate() {
    const p = current;
    if (!p || p.sent || !active) return;
    try {
      const t = (1800000 - (p.expires - Date.now())) / 1000;
      const step = Math.floor(Math.max(0, t) / 16) % (p.bond >= 3 ? 4 : 3);
      const progress = (t % 16) / 16,
        activity = ['feed', 'reach', 'sleep', 'happy'][step];
      const c = buffer.getContext('2d');
      c.clearRect(0, 0, 680, 238);
      for (const left of [true, false]) {
        await drawPet(c, left ? p : save(), left, t, activity, progress, 330);
        if (current !== p) return;
        if (p.bond >= 1) {
          c.font = 'bold 24px sans-serif';
          c.fillStyle = '#ff9568';
          c.fillText('♥', left ? 135 : 522, 128);
        }
      }
      if (step === 0) {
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
        stage.hidden = false;
        sceneTimer = setTimeout(animate, matchMedia('(prefers-reduced-motion: reduce)').matches ? 1500 : 125);
        refresh();
      }
    } catch {
      stage.hidden = true;
      scene.style.visibility = '';
      calls('home', p.code);
    }
  }
  function update(value) {
    if (!value) return;
    state = value;
    clearTimeout(sceneTimer);
    clearTimeout(untilTimer);
    const people = (state.people || []).filter(p => p.status === 'friends' || p.expires > Date.now());
    state.people = people;
    render();
    current = people.find(p => p.status === 'active');
    const alert = current || people.find(p => !p.sent && ['visit', 'pending'].includes(p.status));
    notice.hidden = !active || !alert || noticeKey === alert.code + alert.status + alert.until;
    if (!notice.hidden) {
      const title =
        alert === current
          ? alert.sent
            ? 'Visiting ' + alert.name
            : alert.name + ' is here'
          : alert.status === 'visit'
            ? alert.name + ' wants to visit for 30 minutes'
            : alert.name + ' wants to be friends';
      notice.replaceChildren(
        line(
          button(title, open, 'soft'),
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
        controls(alert)
      );
    }
    scene.style.visibility = current ? 'hidden' : '';
    if (!current || current.sent || !active) stage.hidden = true;
    if (current && active) void animate();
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
    away: () => !!current,
  };
}
