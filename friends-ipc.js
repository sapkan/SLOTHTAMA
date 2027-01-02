// Copyright (c) 2026 sapkan. All rights reserved.
const OPS = [
  'sync',
  'off',
  'enable',
  'view',
  'note',
  'add',
  'accept',
  'decline',
  'block',
  'remove',
  'visit',
  'later',
  'welcome',
  'home',
];
const CODE_OPS = ['add', 'accept', 'decline', 'block', 'remove', 'visit', 'later', 'welcome', 'home', 'note'];
function normalizeCode(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, '')
    .slice(0, 10);
}
function validateFriendsInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Request unavailable.' };
  if (Object.keys(input).some(key => !['op', 'code', 'note'].includes(key)))
    return { error: 'Request unavailable.' };
  if (!OPS.includes(input.op)) return { error: 'Request unavailable.' };
  if (input.code !== undefined && (typeof input.code !== 'string' || input.code.length > 16))
    return { error: 'Check the ten characters.' };
  if (CODE_OPS.includes(input.op) && normalizeCode(input.code).length !== 10)
    return { error: 'Check the ten characters.' };
  if (
    input.note !== undefined &&
    input.note !== null &&
    (typeof input.note !== 'string' || input.note.length > 80)
  )
    return { error: 'Request unavailable.' };
  return { ok: true };
}
function validateDispatch(action) {
  if (!action || typeof action !== 'object' || Array.isArray(action)) return false;
  if (typeof action.type !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(action.type)) return false;
  try {
    return JSON.stringify(action).length <= 8000;
  } catch {
    return false;
  }
}
function validateUpdate(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) return false;
  if (!['check', 'restart', 'apply'].includes(request.type)) return false;
  if (request.type !== 'apply') return Object.keys(request).every(key => key === 'type');
  if (typeof request.version !== 'string' || request.version.length > 64) return false;
  if (!request.checkpoint || typeof request.checkpoint !== 'object') return false;
  try {
    return JSON.stringify(request).length <= 12000;
  } catch {
    return false;
  }
}
function validateRecovery(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) return false;
  if (!['export', 'import', 'identity'].includes(request.type)) return false;
  if (request.type !== 'identity') return Object.keys(request).every(key => key === 'type');
  return typeof request.code === 'string' && request.code.length > 0 && request.code.length <= 100;
}
function validateReport(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  if (typeof input.type !== 'string' || input.type.length > 32) return false;
  if (input.type === 'submit')
    return typeof input.description === 'string' && input.description.length <= 3000;
  return ['status', 'automatic', 'capture', 'choose-backup'].includes(input.type);
}
module.exports = {
  validateFriendsInput,
  validateDispatch,
  validateUpdate,
  validateRecovery,
  validateReport,
};
