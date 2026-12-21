// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { randomBytes, createHash, createHmac } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { MAX_REQUEST, normalizeReport } = require('./protocol');

const DAY = 86_400_000;
const RETENTION = 30 * DAY;
const MAX_REPORTS = 500;
const MAX_INBOX_BYTES = 128 * 1024 * 1024;
const REQUESTS_PER_MINUTE = 8;
const GLOBAL_REQUESTS_PER_MINUTE = 120;
const MAX_ACTIVE_UPLOADS = 3;
const DELIVERY_INTERVAL = 60_000;

function openInbox(directory) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, 'inbox.sqlite');
  const lock = fs.openSync(file, 'a', 0o600);
  fs.closeSync(lock);
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=FULL;
    PRAGMA auto_vacuum=INCREMENTAL;
    PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS groups (
      fingerprint TEXT PRIMARY KEY, appVersion TEXT NOT NULL, contentVersion TEXT NOT NULL,
      severity TEXT NOT NULL, reports INTEGER NOT NULL, affected INTEGER NOT NULL,
      lastSeen INTEGER NOT NULL, discordSent INTEGER NOT NULL DEFAULT 0,
      githubSent INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY, received INTEGER NOT NULL, fingerprint TEXT NOT NULL,
      bytes INTEGER NOT NULL, payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  return db;
}

function problemKey(report) {
  // Group anonymous matching symptoms by build. Cap the text considered
  // for automatic faults to their message and first few stack frames.
  const message = report.description
    .toLowerCase()
    .split('\n')
    .slice(0, 4)
    .join(' ')
    .replace(/\b\d+\b/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
  return createHash('sha256')
    .update(JSON.stringify([report.kind, report.appVersion, report.contentVersion, report.severity, message]))
    .digest('hex');
}

function weekOf(time) {
  const date = new Date(time);
  const offset = (date.getUTCDay() + 6) % 7;
  return new Date(time - offset * DAY).toISOString().slice(0, 10);
}

function privateWebhook(value) {
  if (!value) return null;
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    !['discord.com', 'canary.discord.com', 'ptb.discord.com'].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/api\/webhooks\/\d+\/[\w-]+$/.test(url.pathname)
  ) {
    throw new Error('Provide a valid server-side Discord webhook.');
  }
  return url.href;
}

function createNotifier({
  db,
  discordWebhook,
  issueRepo,
  issueToken,
  fetchImpl = globalThis.fetch,
  now = Date.now,
  log = console,
}) {
  const discord = privateWebhook(discordWebhook);
  if (Boolean(issueRepo) !== Boolean(issueToken) || (issueRepo && !/^[\w.-]+\/[\w.-]+$/.test(issueRepo))) {
    throw new Error('GitHub delivery needs the repository owner/name and a server-side issue token.');
  }
  const github = issueRepo ? 'https://api.github.com/repos/' + issueRepo + '/issues' : null;
  const pending = db.prepare(`
    SELECT * FROM groups WHERE (discordSent=0 AND ?) OR (githubSent=0 AND ?)
    ORDER BY lastSeen DESC LIMIT 10
  `);
  const deliveredDiscord = db.prepare('UPDATE groups SET discordSent=1 WHERE fingerprint=?');
  const deliveredGithub = db.prepare('UPDATE groups SET githubSent=1 WHERE fingerprint=?');
  const getState = db.prepare('SELECT value FROM state WHERE key=?');
  const setState = db.prepare(
    'INSERT INTO state (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'
  );
  const recent = db.prepare(`
    SELECT g.fingerprint, g.appVersion, g.contentVersion, g.severity, g.affected, COUNT(r.id) AS reports
    FROM reports r JOIN groups g ON r.fingerprint=g.fingerprint
    WHERE r.received>=? AND r.received<? GROUP BY g.fingerprint ORDER BY reports DESC LIMIT 8
  `);
  function summary(group) {
    return [
      group.severity + ' · ' + group.reports + ' reports',
      'Affected users estimate: ' + group.affected + ' distinct network sources',
      'App ' + group.appVersion + ' · Content ' + group.contentVersion,
      'Reference ' + group.fingerprint.slice(0, 16),
    ].join('\n');
  }

  async function post(url, payload, headers = {}) {
    const response = await fetchImpl(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(payload),
    });
    await response.body?.cancel?.().catch(() => {});
    if (!response.ok) throw new Error('The notification service returned HTTP ' + response.status + '.');
  }

  async function sendGroup(group) {
    if (!group.discordSent && discord) {
      try {
        await post(discord, {
          content: 'Slothy! problem report\n' + summary(group),
          allowed_mentions: { parse: [] },
        });
        deliveredDiscord.run(group.fingerprint);
      } catch {
        log.warn('Discord delivery failed. The notification will retry.');
      }
    }
    if (!group.githubSent && github) {
      try {
        await post(
          github,
          {
            title: 'Slothy! ' + group.severity + ' report in ' + group.appVersion,
            body:
              summary(group) +
              '\n\nReport details are available to the owner through the private reporting inbox.',
          },
          {
            accept: 'application/vnd.github+json',
            authorization: 'Bearer ' + issueToken,
            'x-github-api-version': '2022-11-28',
          }
        );
        deliveredGithub.run(group.fingerprint);
      } catch {
        log.warn('GitHub issue delivery failed. The notification will retry.');
      }
    }
  }

  async function sendDigest(at) {
    if (!discord) return;
    const week = weekOf(at);
    if (getState.get('digest')?.value === week) return;
    const weekStart = Date.parse(week);
    const groups = recent.all(weekStart - 7 * DAY, weekStart);
    if (!groups.length) {
      setState.run('digest', week);
      return;
    }
    try {
      let content = 'Slothy! weekly digest · ' + week;
      for (const group of groups) {
        const line = '\n\n' + summary(group);
        if (content.length + line.length > 1900) break;
        content += line;
      }
      await post(discord, {
        content,
        allowed_mentions: { parse: [] },
      });
      setState.run('digest', week);
    } catch {
      log.warn('Weekly digest delivery failed. The notification will retry.');
    }
  }

  let running;
  let closed = false;
  async function send() {
    if (closed) return;
    for (const group of pending.all(Number(Boolean(discord)), Number(Boolean(github)))) {
      if (closed) return;
      await sendGroup(group);
    }
    if (!closed) await sendDigest(now());
  }
  return {
    flush() {
      if (!running)
        running = send().finally(() => {
          running = undefined;
        });
      return running;
    },
    async close() {
      closed = true;
      await running;
    },
  };
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_REQUEST) {
        parts.length = 0;
        reject(Object.assign(new Error('Report is too large.'), { status: 413 }));
      } else parts.push(chunk);
    });
    request.once('error', reject);
    request.once('aborted', () => reject(new Error('Report upload was interrupted.')));
    request.once('end', () => {
      if (size <= MAX_REQUEST) resolve(Buffer.concat(parts, size).toString('utf8'));
    });
  });
}

function createReceiver({
  directory,
  discordWebhook,
  issueRepo,
  issueToken,
  trustedProxy,
  fetchImpl,
  now = Date.now,
  log = console,
  automaticDelivery = true,
}) {
  const db = openInbox(directory);
  let notifier;
  try {
    notifier = createNotifier({ db, discordWebhook, issueRepo, issueToken, fetchImpl, now, log });
  } catch (error) {
    db.close();
    throw error;
  }
  const secret = randomBytes(32);
  const sources = new Map();
  const affectedByProblem = new Map();
  let rateMinute = -1;
  let totalRequests = 0;
  let nextPrune = 0;
  let activeUploads = 0;

  const byId = db.prepare('SELECT id FROM reports WHERE id=?');
  const allSize = db.prepare('SELECT COUNT(*) AS total, SUM(bytes) AS bytes FROM reports');
  const insert = db.prepare('INSERT INTO reports (id,received,fingerprint,bytes,payload) VALUES (?,?,?,?,?)');
  const group = db.prepare(`
    INSERT INTO groups (fingerprint,appVersion,contentVersion,severity,reports,affected,lastSeen)
    VALUES (?,?,?,?,1,?,?) ON CONFLICT(fingerprint) DO UPDATE SET
      reports=reports+1, affected=MAX(affected,excluded.affected), lastSeen=excluded.lastSeen
  `);
  const pruneReports = db.prepare('DELETE FROM reports WHERE received<?');
  const pruneGroups = db.prepare('DELETE FROM groups WHERE lastSeen<?');

  function prune(at) {
    if (at < nextPrune) return;
    nextPrune = at + 60_000;
    pruneReports.run(at - RETENTION);
    pruneGroups.run(at - RETENTION);
    db.exec('PRAGMA incremental_vacuum(50); PRAGMA wal_checkpoint(TRUNCATE);');
    for (const [key, entry] of affectedByProblem)
      if (entry.since < at - 7 * DAY) affectedByProblem.delete(key);
  }

  function sourceOf(request) {
    const remote = request.socket.remoteAddress || 'unknown';
    if (remote !== trustedProxy) return remote;
    // The configured TLS proxy must replace this header with one address.
    const reported = request.headers['x-real-ip'];
    return net.isIP(reported || '') ? reported : remote;
  }

  function allow(source, at) {
    const minute = Math.floor(at / 60_000);
    if (rateMinute !== minute) {
      rateMinute = minute;
      totalRequests = 0;
      sources.clear();
    }
    const count = sources.get(source) || 0;
    if (totalRequests >= GLOBAL_REQUESTS_PER_MINUTE || count >= REQUESTS_PER_MINUTE) return false;
    totalRequests++;
    sources.set(source, count + 1);
    return true;
  }

  function store(report, source, at) {
    if (byId.get(report.id)) return;
    const payload = JSON.stringify(report),
      bytes = Buffer.byteLength(payload);
    const current = allSize.get();
    if (current.total >= MAX_REPORTS || current.bytes + bytes > MAX_INBOX_BYTES) {
      throw Object.assign(new Error('Report inbox is at capacity. Try again later.'), { status: 503 });
    }
    const fingerprint = problemKey(report);
    let estimate = affectedByProblem.get(fingerprint);
    if (!estimate) {
      estimate = { since: at, seen: new Set() };
      affectedByProblem.set(fingerprint, estimate);
    }
    // Addresses never go to SQLite or a third party. The in-memory count is
    // an approximate lower bound where multiple users share a network.
    if (estimate.seen.size < 500) estimate.seen.add(source);
    db.exec('BEGIN IMMEDIATE');
    try {
      insert.run(report.id, at, fingerprint, bytes, payload);
      group.run(
        fingerprint,
        report.appVersion,
        report.contentVersion,
        report.severity,
        estimate.seen.size,
        at
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  async function serve(request, response) {
    if (request.method === 'GET' && request.url === '/health')
      return sendJson(response, 200, { ready: true });
    if (request.method !== 'POST' || request.url !== '/v1/reports')
      return sendJson(response, 404, { error: 'Not found.' });
    const at = now();
    const source = createHmac('sha256', secret).update(sourceOf(request)).digest('hex');
    if (!allow(source, at)) return sendJson(response, 429, { error: 'Too many reports. Try again later.' });
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
      return sendJson(response, 415, { error: 'Send a JSON report.' });
    }
    if (Number(request.headers['content-length']) > MAX_REQUEST)
      return sendJson(response, 413, { error: 'Report is too large.' });
    if (activeUploads >= MAX_ACTIVE_UPLOADS)
      return sendJson(response, 503, { error: 'The report inbox is busy. Try again later.' });

    let report;
    activeUploads++;
    try {
      report = normalizeReport(JSON.parse(await readBody(request)));
    } catch (error) {
      return sendJson(response, error.status || 400, {
        error: error.status === 413 ? 'Report is too large.' : 'Invalid report.',
      });
    } finally {
      activeUploads--;
    }
    try {
      prune(at);
      store(report, source, at);
      sendJson(response, 202, { accepted: true });
    } catch (error) {
      if (error.status !== 503) log.error('The report inbox could not accept a submission.');
      return sendJson(response, 503, { error: 'Could not store the report. Try again later.' });
    }
  }

  const server = http.createServer(
    {
      requestTimeout: 15_000,
      headersTimeout: 10_000,
      connectionsCheckingInterval: 1000,
      keepAliveTimeout: 5000,
      maxHeaderSize: 8192,
    },
    (request, response) => {
      void serve(request, response).catch(() => {
        if (!response.headersSent) sendJson(response, 503, { error: 'Reporting is unavailable.' });
        else response.end();
      });
    }
  );
  // Drop idle connections as well as enforcing the overall request timeout.
  server.on('connection', socket => socket.setTimeout(15_000, () => socket.destroy()));

  async function maintenance() {
    try {
      prune(now());
      await notifier.flush();
    } catch {
      log.error('Reporting maintenance failed. It will retry.');
    }
  }
  const timer = automaticDelivery
    ? setInterval(() => {
        void maintenance();
      }, DELIVERY_INTERVAL)
    : null;
  timer?.unref();
  return {
    server,
    flush: maintenance,
    async close() {
      clearInterval(timer);
      if (server.listening) await new Promise(resolve => server.close(resolve));
      await notifier.close();
      db.close();
    },
  };
}

if (require.main === module) {
  const env = process.env;
  if (!env.SLOTH_REPORT_DIRECTORY) throw new Error('Set SLOTH_REPORT_DIRECTORY to a private directory.');
  const receiver = createReceiver({
    directory: env.SLOTH_REPORT_DIRECTORY,
    discordWebhook: env.SLOTH_DISCORD_WEBHOOK,
    issueRepo: env.SLOTH_ISSUE_REPO,
    issueToken: env.SLOTH_ISSUE_TOKEN,
    trustedProxy: env.SLOTH_REPORT_TRUSTED_PROXY,
  });
  const port = Number(env.SLOTH_REPORT_PORT || 8787);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error('Invalid reporting port.');
  receiver.server.listen(port, '127.0.0.1', () => {
    console.log('Reporting inbox ready on loopback port ' + port + '.');
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void receiver.close());
}

module.exports = { createReceiver };
