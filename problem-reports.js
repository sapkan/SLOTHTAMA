// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { writeAtomic } = require('./save');
const { normalizeReport, redact, UUID } = require('./reporting/protocol');
const { version: shellVersion } = require('./package.json');

const MAX_REPORTS = 20;
const MAX_QUEUE_BYTES = 32 * 1024 * 1024;
const FIRST_RETRY_MS = 30_000;
const MAX_RETRY_MS = 60 * 60_000;
const REQUEST_TIMEOUT_MS = 20_000;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

function endpointUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.hash && !url.search)
      return url.href;
  } catch {}
}

function createReports({
  directory,
  endpoint,
  diagnostics = () => null,
  onStatus = () => {},
  fetchImpl = globalThis.fetch,
  appVersion = shellVersion,
  contentVersion,
}) {
  const url = endpointUrl(endpoint);
  const settings = path.join(directory, 'settings.json');
  const queue = path.join(directory, 'queue');
  const filename = id => path.join(queue, id + '.json');
  let automatic = false;
  let username = '';
  let timer;
  let active;
  let inFlight;
  let stopped = false;
  let lastError = '';
  let backoff = FIRST_RETRY_MS;
  const recent = new Set();
  try {
    username = os.userInfo().username;
  } catch {}
  try {
    automatic = readJson(settings)?.automatic === true;
  } catch {
    lastError = 'Saved reporting preferences could not be read.';
  }

  function list() {
    try {
      return fs
        .readdirSync(queue, { withFileTypes: true })
        .filter(entry => entry.isFile() && entry.name.endsWith('.json') && UUID.test(entry.name.slice(0, -5)))
        .map(entry => {
          const file = path.join(queue, entry.name);
          const { size, mtimeMs } = fs.statSync(file);
          return { file, size, mtimeMs };
        })
        .sort((left, right) => left.mtimeMs - right.mtimeMs);
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  function status() {
    let pending = 0;
    let error = lastError;
    try {
      pending = list().length;
    } catch {
      error = 'The reporting queue could not be read.';
    }
    return { available: Boolean(url), automatic, pending, lastError: error };
  }

  function publish() {
    onStatus(status());
  }

  function normalize(input, kind = 'manual', severity) {
    const supplied = input?.includeDiagnostics === true ? diagnostics() : null;
    return normalizeReport(
      {
        id: randomUUID(),
        kind,
        severity,
        description: input?.description,
        appVersion: supplied?.appVersion || appVersion,
        contentVersion:
          supplied?.contentVersion ||
          (typeof contentVersion === 'function' ? contentVersion() : contentVersion),
        diagnostics: supplied,
        screenshot: input?.screenshot,
        backup: input?.backup,
      },
      username
    );
  }

  function prepare(input) {
    return normalize(input);
  }

  function schedule(after) {
    if (!url || stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      void retry();
    }, after);
    timer.unref?.();
  }

  function enqueue(report) {
    if (!url || stopped) throw new Error('Reporting is unavailable in this build.');
    let entries;
    try {
      entries = list();
    } catch {
      throw new Error('The reporting queue could not be read.');
    }
    const size = Buffer.byteLength(JSON.stringify(report), 'utf8');
    if (
      entries.length >= MAX_REPORTS ||
      entries.reduce((sum, entry) => sum + entry.size, size) + 1 > MAX_QUEUE_BYTES
    ) {
      throw new Error('The reporting queue is full. Try again after pending reports have been sent.');
    }
    // The same durable file commit used by saves. Success means the
    // report can survive a process exit, including during offline use.
    try {
      writeAtomic(filename(report.id), report);
    } catch {
      throw new Error('Could not store the report. Check the available disk space.');
    }
    publish();
    schedule(0);
    return { queued: true, id: report.id };
  }

  function submit(input) {
    return enqueue(normalize(input));
  }

  function setAutomatic(enabled) {
    if (typeof enabled !== 'boolean') throw new Error('The reporting preference must be a boolean.');
    try {
      writeAtomic(settings, { automatic: enabled });
    } catch {
      throw new Error('Could not save your reporting preference.');
    }
    automatic = enabled;
    if (!enabled) {
      if (inFlight?.kind === 'automatic') active?.abort();
      try {
        for (const entry of list()) {
          if (readJson(entry.file)?.kind === 'automatic') fs.rmSync(entry.file, { force: true });
        }
      } catch {
        lastError = 'Some pending reports could not be cleared.';
      }
    }
    publish();
    return status();
  }

  function capture(error, { fatal = false } = {}) {
    if (!automatic || !url || stopped) return false;
    try {
      const description = redact(
        error instanceof Error ? error.stack || error.message : error,
        2000,
        username
      );
      if (!description || recent.has(description) || recent.size >= 6) return false;
      enqueue(normalize({ description, includeDiagnostics: true }, 'automatic', fatal ? 'crash' : 'error'));
      recent.add(description);
      return true;
    } catch {
      return false;
    }
  }

  async function drain() {
    let retryAfter;
    try {
      for (const entry of list()) {
        if (stopped) break;
        let report;
        try {
          report = normalizeReport(readJson(entry.file), username);
        } catch {
          fs.rmSync(entry.file, { force: true });
          lastError = 'A damaged queued report was removed.';
          continue;
        }
        if (report.kind === 'automatic' && !automatic) {
          fs.rmSync(entry.file, { force: true });
          continue;
        }
        inFlight = report;
        active = new AbortController();
        const timeout = setTimeout(() => active?.abort(), REQUEST_TIMEOUT_MS);
        timeout.unref?.();
        try {
          const response = await fetchImpl(url, {
            method: 'POST',
            redirect: 'error',
            signal: active.signal,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(report),
          });
          if (response.status === 202) {
            fs.rmSync(entry.file, { force: true });
            lastError = '';
            backoff = FIRST_RETRY_MS;
          } else if ([400, 413, 415, 422].includes(response.status)) {
            fs.rmSync(entry.file, { force: true });
            lastError = 'The server rejected a queued report.';
          } else {
            retryAfter = backoff;
            lastError = 'Reports are waiting for the server.';
          }
          await response.body?.cancel?.().catch(() => {});
        } catch {
          if (!stopped && !(report.kind === 'automatic' && !automatic)) {
            retryAfter = backoff;
            lastError = 'Reports are waiting for an internet connection.';
          }
        } finally {
          clearTimeout(timeout);
          inFlight = undefined;
          active = undefined;
        }
        if (retryAfter) break;
      }
    } catch {
      retryAfter = backoff;
      lastError = 'The reporting queue could not be updated.';
    }
    if (retryAfter && !stopped) {
      backoff = Math.min(MAX_RETRY_MS, backoff * 2);
      schedule(retryAfter);
    } else if (!stopped) {
      // A report can be queued while the previous drain is awaiting HTTPS.
      try {
        if (list().length) schedule(0);
      } catch {}
    }
    publish();
    return status();
  }

  let draining;
  function retry() {
    clearTimeout(timer);
    if (!url || stopped) return Promise.resolve(status());
    if (!draining)
      draining = drain().finally(() => {
        draining = undefined;
      });
    return draining;
  }

  function close() {
    stopped = true;
    clearTimeout(timer);
    active?.abort();
  }

  schedule(1000);
  return { status, prepare, submit, setAutomatic, capture, retry, close };
}

module.exports = { createReports };
