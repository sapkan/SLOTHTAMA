// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  const byId = id => document.getElementById(id);
  const form = byId('report');
  const submit = form.querySelector('[type=submit]');
  const automatic = byId('automatic');
  const status = byId('status');
  const invoke = request => window.petHost.reportRequest(request);

  function display(state) {
    submit.disabled = !state.available;
    automatic.disabled = !state.available;
    automatic.checked = state.automatic;
    status.textContent = !state.available
      ? 'Report delivery is unavailable in this build.'
      : state.lastError ||
        (state.pending ? state.pending + ' report(s) waiting to send.' : 'Ready to send a report.');
  }

  async function perform(button, action) {
    button.disabled = true;
    try {
      await action();
    } catch {
      status.textContent = 'This step could not be completed. Try again.';
    } finally {
      button.disabled = false;
    }
  }

  byId('capture').onclick = event =>
    perform(event.currentTarget, async () => {
      const result = await invoke({ type: 'capture' });
      if (result.error) {
        status.textContent = result.error;
        return;
      }
      byId('screenshot').src = result.preview;
      byId('with-screenshot').checked = false;
      byId('review').hidden = false;
    });
  byId('choose-backup').onclick = event =>
    perform(event.currentTarget, async () => {
      const result = await invoke({ type: 'choose-backup' });
      if (result.error) {
        status.textContent = result.error;
        return;
      }
      if (result.selected) {
        byId('review-backup').hidden = false;
        byId('with-backup').checked = false;
      }
    });
  form.onsubmit = event => {
    event.preventDefault();
    void perform(submit, async () => {
      const result = await invoke({
        type: 'submit',
        description: byId('description').value,
        includeDiagnostics: byId('diagnostics').checked,
        screenshot: byId('with-screenshot').checked,
        backup: byId('with-backup').checked,
      });
      if (result.error) {
        status.textContent = result.error;
        return;
      }
      form.reset();
      byId('screenshot').removeAttribute('src');
      byId('review').hidden = byId('review-backup').hidden = true;
      status.textContent = 'Report queued. It will send when the reporting service is reachable.';
    });
  };
  automatic.onchange = () =>
    perform(automatic, async () => {
      const state = await invoke({ type: 'automatic', enabled: automatic.checked });
      display(state);
      status.textContent =
        state.error || 'Preference saved. Restart to apply it to local native crash dumps.';
    });
  invoke({ type: 'status' }).then(display, error => {
    status.textContent = error.message;
  });
})();
