// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const READY_TIMEOUT_MS = 12000;
const TRIAL_MS = 120000;

// Only main can activate content. The renderer supplies an optional pose
// checkpoint when it is ready to give up the current view.
function createContentSession({
  store,
  beforeSwitch,
  reload,
  windows,
  notify,
  readyTimeout = READY_TIMEOUT_MS,
  trialTime = TRIAL_MS,
}) {
  let available,
    expires = Infinity,
    trial,
    timer,
    message = '';

  function publish() {
    notify(status());
  }

  function status() {
    return { available: Date.now() < expires ? available : undefined, testing: Boolean(trial), message };
  }

  function offer(version, metadata = {}) {
    if (trial) return;
    available = version;
    expires = metadata.expiresAt ?? Infinity;
    message = 'A content update is ready.';
    publish();
  }

  function cancelTimer() {
    clearTimeout(timer);
    timer = undefined;
  }

  function rollback(reason) {
    if (!trial) return false;
    const { checkpoint } = trial;
    trial = available = undefined;
    cancelTimer();
    message = reason;
    try {
      store.rollback();
    } catch {
      message += ' Reopen the app if recovery needs another attempt.';
    }
    reload(checkpoint, { fallback: true });
    publish();
    return true;
  }

  function apply(version, checkpoint) {
    if (!available || version !== available || trial || Date.now() >= expires) return false;
    // A save failure leaves both overlays and the active bundle as they were.
    beforeSwitch(version);
    store.activate(version);
    trial = { version, checkpoint, ready: new Set() };
    available = undefined;
    message = 'Checking the new content…';
    cancelTimer();
    timer = setTimeout(
      () => rollback('The content update took too long to start. The previous version was restored.'),
      readyTimeout
    );
    timer.unref?.();
    publish();
    try {
      reload(checkpoint);
    } catch {
      rollback('The content update could not load. The previous version was restored.');
    }
    return true;
  }

  function ready(id, version) {
    if (!trial || trial.version !== version) return;
    trial.ready.add(id);
    reconcile(version);
  }

  function reconcile(version) {
    if (!trial || trial.version !== version) return;
    const ids = windows();
    const healthy = ids.length && ids.every(id => trial.ready.has(id));
    if (!healthy) {
      if (trial.observing) {
        cancelTimer();
        trial.observing = false;
        timer = setTimeout(
          () => rollback('A display did not restart. The previous content was restored.'),
          readyTimeout
        );
        timer.unref?.();
      }
      return;
    }
    if (trial.observing) return;
    trial.observing = true;
    cancelTimer();
    timer = setTimeout(() => {
      // A monitor can be replaced while the observation timer is running.
      // Never certify a renderer that has not reported ready.
      const active = windows();
      if (!active.length || active.some(id => !trial.ready.has(id))) {
        rollback('A display did not finish loading. The previous content was restored.');
        return;
      }
      try {
        store.accept();
      } catch {
        rollback('The content update could not be committed. The previous version was restored.');
        return;
      }
      trial = undefined;
      message = 'Content updated.';
      publish();
    }, trialTime);
    timer.unref?.();
  }

  return {
    offer,
    apply,
    ready,
    reconcile,
    invalidate() {
      available = undefined;
      if (trial) return rollback('The release was withdrawn. The previous content was restored.');
      message = '';
      publish();
    },
    failed(version) {
      return (
        version === trial?.version &&
        rollback('The content update crashed. The previous version was restored.')
      );
    },
    status,
    close: cancelTimer,
  };
}

module.exports = { createContentSession };
