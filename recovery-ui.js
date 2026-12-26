// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  function create(root, dispatch) {
    const card = document.createElement('section');
    card.className = 'recovery-card';
    card.innerHTML = `
      <h2>Adoption Certificate</h2>
      <div class="sloth-name"></div>
      <div class="certificate-id"></div>
      <form class="rename-sloth" novalidate>
        <label>Name <input aria-label="Sloth name" aria-describedby="rename-feedback" maxlength="36" required></label>
        <div class="rename-actions">
          <button type="submit">Rename</button>
          <button type="button">Cancel</button>
        </div>
        <span id="rename-feedback" class="rename-feedback" role="status"></span>
      </form>
      <details class="recovery-code">
        <summary>Show Recovery Code</summary>
        <canvas width="160" height="160" aria-label="QR code for this sloth"></canvas>
        <code></code>
        <p>Keep this code to restore identity. Download a backup to keep everything.</p>
      </details>
      <div class="backup-buttons"><button class="backup-out">Download my sloth</button><button class="backup-in">Import backup</button></div>
      <details>
        <summary>Restore identity from Recovery Code</summary>
        <form class="restore-code"><label>Recovery Code <input required maxlength="100" autocomplete="off"></label><button>Continue</button></form>
      </details>
      <details class="sanctuary"><summary>Sanctuary</summary><div class="sanctuary-list"></div></details>
      <div class="backup-reminder"><span>Keep a backup of your sloth.</span><button class="remind-off">Dismiss reminders</button></div>
      <p class="recovery-feedback" role="status"></p>`;
    root.append(card);
    const find = selector => card.querySelector(selector);
    const form = find('.rename-sloth');
    const input = form.querySelector('input');
    const feedback = find('.rename-feedback');
    const cancel = form.querySelector('button[type=button]');
    const code = find('.recovery-code');
    const info = find('.recovery-feedback');
    const restore = find('.restore-code');
    let save,
      state,
      busy = false,
      certificateFor;
    const run = async (task, message = info) => {
      if (busy) return;
      busy = true;
      try {
        const result = await task();
        message.textContent =
          result?.error ||
          (result?.exported
            ? 'Backup downloaded.'
            : result?.restored
              ? 'Your sloth is ready.'
              : result?.ok
                ? 'Saved.'
                : '');
        if (result?.exported) {
          localStorage.setItem('sloth-backup-at', String(Date.now()));
          update(save, state);
        }
        return result;
      } catch {
        message.textContent = 'Could not complete this step. Try again.';
      } finally {
        busy = false;
      }
    };
    function resetName() {
      input.value = save.dna.name;
      input.removeAttribute('aria-invalid');
      feedback.textContent = '';
    }
    cancel.onclick = resetName;
    input.oninput = () => {
      input.removeAttribute('aria-invalid');
      feedback.textContent = '';
    };
    function revealEditor() {
      if (form.contains(document.activeElement)) form.scrollIntoView({ block: 'nearest' });
    }
    input.addEventListener('focus', revealEditor);
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      const name = input.value.trim();
      if (!name || name.length > input.maxLength) {
        input.setAttribute('aria-invalid', 'true');
        feedback.textContent = 'Choose a name from 1 to 36 characters.';
        input.focus();
        revealEditor();
        return;
      }
      input.readOnly = cancel.disabled = true;
      const result = await run(() => dispatch({ type: 'rename', name }), feedback);
      if (result?.ok) input.value = result.save?.dna.name ?? name;
      input.readOnly = cancel.disabled = false;
      revealEditor();
    };
    restore.onsubmit = event => {
      event.preventDefault();
      void run(() => petHost.recovery({ type: 'identity', code: restore.querySelector('input').value }));
    };
    find('.backup-out').onclick = () => run(() => petHost.recovery({ type: 'export' }));
    find('.backup-in').onclick = () => run(() => petHost.recovery({ type: 'import' }));
    find('.remind-off').onclick = () => {
      localStorage.setItem('sloth-backup-reminder-off', '1');
      update(save, state);
    };

    async function drawCode() {
      if (!code.open || !save || state?.readOnly || certificateFor === save.dna.slothId) return;
      const id = save.dna.slothId;
      const text = await petHost.certificate();
      if (!text || save.dna.slothId !== id) return;
      certificateFor = id;
      code.querySelector('code').textContent = text;
      const qr = qrcode(0, 'M');
      qr.addData(text, 'Alphanumeric');
      qr.make();
      const canvas = code.querySelector('canvas'),
        ctx = canvas.getContext('2d');
      const count = qr.getModuleCount(),
        size = Math.floor(canvas.width / (count + 8));
      const offset = Math.floor((canvas.width - count * size) / 2);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#1d342a';
      for (let row = 0; row < count; row++)
        for (let col = 0; col < count; col++) {
          if (qr.isDark(row, col)) ctx.fillRect(offset + col * size, offset + row * size, size, size);
        }
    }
    code.ontoggle = () =>
      drawCode().catch(() => {
        info.textContent = 'Could not show the Recovery Code.';
      });

    let archiveKey;
    function update(next, status) {
      if (!next) return;
      const nameChanged = save?.dna.slothId !== next.dna.slothId || save?.dna.name !== next.dna.name;
      save = next;
      state = status;
      const safe = Boolean(status?.readOnly);
      form.hidden = code.hidden = find('.backup-out').hidden = safe;
      find('.sloth-name').textContent = safe ? 'Recover your companion' : next.dna.name;
      find('.certificate-id').textContent = safe
        ? 'Choose a backup or enter a Recovery Code.'
        : 'Sloth ID ' + next.dna.slothId;
      if (nameChanged || safe) resetName();
      const sanctuary = find('.sanctuary'),
        list = find('.sanctuary-list');
      const archive = Array.isArray(next.sanctuary) ? next.sanctuary : [];
      sanctuary.hidden = safe || !archive.length;
      const key =
        next.dna.slothId + JSON.stringify(archive.map(entry => [entry.dna?.slothId, entry.dna?.name]));
      if (key !== archiveKey) {
        archiveKey = key;
        list.replaceChildren();
        for (const entry of archive) {
          if (!entry.dna) continue;
          const button = document.createElement('button');
          button.textContent = 'Restore ' + entry.dna.name;
          button.onclick = () => {
            if (
              window.confirm(
                'Bring ' + entry.dna.name + ' back? Your current sloth will move to the Sanctuary.'
              )
            ) {
              return run(() =>
                dispatch({ type: 'sanctuary-restore', id: entry.dna.slothId, confirmed: true })
              );
            }
          };
          list.append(button);
        }
      }
      const last = Number(localStorage.getItem('sloth-backup-at')) || next.dna.createdAt;
      find('.backup-reminder').hidden =
        safe ||
        Date.now() - last < 7 * 86400000 ||
        Boolean(localStorage.getItem('sloth-backup-reminder-off'));
      void drawCode().catch(() => {
        info.textContent = 'Could not show the Recovery Code.';
      });
    }
    return { update };
  }
  globalThis.SlothRecovery = { create };
})();
