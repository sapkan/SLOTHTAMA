// Copyright (c) 2026 sapkan. All rights reserved.
const SITE_CSP =
  "default-src 'none'; style-src 'self'; img-src 'self' data:; script-src 'self'; media-src 'self'; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const DEMO_CSP =
  "default-src 'none'; img-src 'self' data:; script-src 'self'; style-src 'self'; media-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const PERMISSIONS =
  'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()';

function siteHeaders(pathname) {
  const demo = /(?:^|\/)demo(?:\/|$)/.test(pathname);
  const demoDocument = /(?:^|\/)demo\/?$/.test(pathname) || /(?:^|\/)demo\/index\.html$/.test(pathname);
  return {
    'Content-Security-Policy': demoDocument ? DEMO_CSP : SITE_CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': PERMISSIONS,
    'X-Frame-Options': demoDocument ? 'SAMEORIGIN' : 'DENY',
    ...(demo ? { 'Access-Control-Allow-Origin': '*' } : {}),
  };
}

module.exports = { siteHeaders, SITE_CSP, DEMO_CSP };
