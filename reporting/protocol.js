// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const MAX_SCREENSHOT = 2 * 1024 * 1024;
const MAX_BACKUP = 8 * 1024 * 1024;
const MAX_REQUEST = 14 * 1024 * 1024;
const PNG_HEADER = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function redact(value, maximum = 3000, username = '') {
  if (typeof value !== 'string') return '';
  // Strip familiar forms on both ends of the reporting connection. Users
  // still review text and attachments since free form text can be sensitive.
  let result = value
    .slice(0, maximum * 2)
    .replace(/\p{Cc}/gu, char => (['\t', '\r', '\n'].includes(char) ? char : ''))
    .replace(/\b(?:https?|file):\/\/[^\s'")<>]+/gi, '[link]')
    .replace(/[A-Z]:[\\/][^\r\n"')<>]+/gi, '[path]')
    .replace(/\\\\[^\r\n"')<>]+/g, '[path]')
    .replace(
      /(^|[\s("'=])~?\/(?:home|users|tmp|var\/folders|workspace|private|mnt|run\/user)\/[^\r\n"')<>]+/gim,
      '$1[path]'
    )
    .replace(/(^|[\s("'=])\/(?:[^\s/)"':<>]+\/)+[^\s)"':<>]*/gm, '$1[path]')
    .replace(/\b(?:User(?:name)?|Home)\s*[:=]\s*[^\s,;]+/gi, '[account]')
    .replace(/\b[A-Z0-9._+%-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[address]')
    .replace(/\b(?:Bearer\s+|(?:password|token|api[_ -]?key)\s*[:=]\s*)[^\s,;]+/gi, '[credential]');
  if (username?.trim()) {
    const escaped = username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp('\\b' + escaped + '\\b', 'gi'), '[account]');
  }
  return result.trim().slice(0, maximum);
}

function version(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9.+-]{0,63}$/i.test(value) ? value : 'unknown';
}

function describeDiagnostics(value, username) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const range = (number, minimum, maximum) =>
    Number.isFinite(number) && number >= minimum && number <= maximum;
  const displays = Array.isArray(value.displays)
    ? value.displays.slice(0, 12).flatMap(display => {
        if (!range(display?.width, 1, 32000) || !range(display?.height, 1, 32000)) return [];
        return [
          {
            width: Math.round(display.width),
            height: Math.round(display.height),
            scaleFactor: range(display.scaleFactor, 0.25, 12) ? display.scaleFactor : 1,
          },
        ];
      })
    : [];
  const recentErrors = Array.isArray(value.recentErrors)
    ? value.recentErrors
        .slice(-15)
        .map(error => redact(error, 400, username))
        .filter(Boolean)
    : [];
  return {
    os: redact(value.os, 100, username),
    displays,
    recentErrors,
    saveIntegrity: ['verified', 'recovery needed', 'unavailable'].includes(value.saveIntegrity)
      ? value.saveIntegrity
      : 'unavailable',
  };
}

function decodeAttachment(input, maximum, label) {
  const value = input?.data;
  if (typeof value !== 'string' || !value.length || value.length > Math.ceil(maximum / 3) * 4) {
    throw new Error(label + ' is missing or exceeds its size limit.');
  }
  const bytes = Buffer.from(value, 'base64');
  if (!bytes.length || bytes.length > maximum || bytes.toString('base64') !== value) {
    throw new Error(label + ' is malformed or exceeds its size limit.');
  }
  return bytes;
}

function screenshot(input) {
  if (input == null) return null;
  const bytes = decodeAttachment(input, MAX_SCREENSHOT, 'Screenshot');
  if (
    bytes.length < 33 ||
    !bytes.subarray(0, 8).equals(PNG_HEADER) ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString('ascii', 12, 16) !== 'IHDR'
  ) {
    throw new Error('Screenshot must be a PNG.');
  }
  const width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20);
  if (!width || !height || width > 4096 || height > 4096)
    throw new Error('Screenshot dimensions exceed the limit.');
  return { data: input.data };
}

function backup(input) {
  if (input == null) return null;
  const bytes = decodeAttachment(input, MAX_BACKUP, 'Sloth backup');
  let saved;
  try {
    saved = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new Error('Sloth backup must be a .sloth file.');
  }
  if (
    saved?.type !== 'SLOTHTAMA' ||
    saved.version !== 1 ||
    typeof saved.state !== 'object' ||
    saved.state === null ||
    typeof saved.checksum !== 'string'
  ) {
    throw new Error('Sloth backup must be a .sloth file.');
  }
  return { data: input.data };
}

function normalizeReport(input, username = '') {
  if (typeof input !== 'object' || input === null || Array.isArray(input) || !UUID.test(input.id)) {
    throw new Error('The report is malformed.');
  }
  if (!['manual', 'automatic'].includes(input.kind)) throw new Error('The report type is invalid.');
  if (typeof input.description !== 'string' || input.description.length > 3000) {
    throw new Error('Enter a description of up to 3,000 characters.');
  }
  const description = redact(input.description, 3000, username);
  if (!description) throw new Error('Enter a description before sending.');
  const manual = input.kind === 'manual';
  if (!manual && (input.screenshot != null || input.backup != null)) {
    throw new Error('Automatic reports cannot include attachments.');
  }
  return {
    id: input.id,
    kind: input.kind,
    severity: manual ? 'report' : input.severity === 'crash' ? 'crash' : 'error',
    description,
    appVersion: version(input.appVersion),
    contentVersion: version(input.contentVersion),
    diagnostics: describeDiagnostics(input.diagnostics, username),
    screenshot: manual ? screenshot(input.screenshot) : null,
    backup: manual ? backup(input.backup) : null,
  };
}

module.exports = { MAX_SCREENSHOT, MAX_BACKUP, MAX_REQUEST, UUID, redact, normalizeReport };
