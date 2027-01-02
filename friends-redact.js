// Copyright (c) 2026 sapkan. All rights reserved.
function redact(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/\b[a-f0-9]{64}\b/gi, '[redacted]')
    .replace(/("(?:authorization|credential|secret|local)"\s*:\s*")[^"]*"/gi, '$1[redacted]"');
}
function redactLog(value) {
  return redact(value).replace(/\b[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}\b/g, '[code]');
}
module.exports = { redact, redactLog };
