// Copyright (c) 2026 sapkan. All rights reserved.
const { createHash, createPublicKey, randomBytes, verify } = require('node:crypto');
const { createReadStream, readFileSync } = require('node:fs');
const { stat } = require('node:fs/promises');
const path = require('node:path');
const { writeAtomic } = require('./save');
const { CONTENT_ENVELOPE_BYTES, compareVersions, parseVersion } = require('./content-update');

const POLICY_LIMIT = 64 * 1024;
const INSTALLER_LIMIT = 512 * 1024 * 1024;
const DAY = 24 * 60 * 60 * 1000;
const CHANNELS = new Set(['beta', 'stable']);
const EXTENSIONS = { darwin: '.zip', linux: '.appimage', win32: '.exe' };

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The feed is signed as sorted-key UTF-8 JSON. Keep the producer and
// verifier on the same implementation.
function policyBytes(payload) {
  function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (!object(value)) return value;
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, canonical(value[key])])
    );
  }
  return Buffer.from(JSON.stringify(canonical(payload)));
}

function validVersion(version) {
  try {
    parseVersion(version);
    return true;
  } catch {
    return false;
  }
}

function newer(candidate, current) {
  return validVersion(candidate) && validVersion(current) && compareVersions(candidate, current) > 0;
}

function secureUrl(value, base) {
  const url = new URL(value, base);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.hash ||
    (base && url.origin !== base.origin)
  ) {
    throw new Error('Update URLs must use the configured HTTPS origin.');
  }
  return url;
}

function validArtifact(artifact) {
  return (
    object(artifact) &&
    typeof artifact.fileName === 'string' &&
    /^[A-Za-z0-9][A-Za-z0-9._ -]{0,179}$/.test(artifact.fileName) &&
    typeof artifact.sha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(artifact.sha256)
  );
}

function validatePolicy(payload) {
  const { issuedAt, expiresAt } = payload || {};
  const issued = Date.parse(issuedAt);
  const expires = Date.parse(expiresAt);
  if (
    !object(payload) ||
    !CHANNELS.has(payload.channel) ||
    typeof issuedAt !== 'string' ||
    !Number.isFinite(issued) ||
    typeof expiresAt !== 'string' ||
    !Number.isFinite(expires) ||
    expires <= issued ||
    expires - issued > 30 * DAY ||
    typeof payload.disabled !== 'boolean' ||
    !Number.isInteger(payload.rollout) ||
    payload.rollout < 0 ||
    payload.rollout > 100
  ) {
    throw new Error('The signed update policy is invalid.');
  }
  const flags = payload.flags;
  if (
    flags !== undefined &&
    (!object(flags) ||
      Object.keys(flags).some(
        flag => !['content', 'shell'].includes(flag) || typeof flags[flag] !== 'boolean'
      ))
  )
    throw new Error('The signed update policy flags are invalid.');
  if (
    payload.minimumShellVersion !== undefined &&
    (!validVersion(payload.minimumShellVersion) ||
      payload.minimumSeverity !== 'critical' ||
      typeof payload.minimumReason !== 'string' ||
      !payload.minimumReason.trim() ||
      payload.minimumReason.length > 240)
  ) {
    throw new Error('A minimum version requires a critical security reason.');
  }
  if (
    payload.content !== undefined &&
    (!object(payload.content) ||
      !validVersion(payload.content.version) ||
      typeof payload.content.url !== 'string' ||
      !payload.content.url ||
      payload.content.url.length > 2048)
  ) {
    throw new Error('The signed content offer is invalid.');
  }
  const shell = payload.shell;
  if (
    shell !== undefined &&
    (!object(shell) ||
      !validVersion(shell.version) ||
      !(
        validArtifact(shell) ||
        (object(shell.artifacts) &&
          Object.keys(shell.artifacts).length > 0 &&
          Object.entries(shell.artifacts).every(
            ([key, artifact]) =>
              /^(win32|darwin|linux)-(x64|arm64|universal)$/.test(key) && validArtifact(artifact)
          ))
      ))
  ) {
    throw new Error('The signed installer offer is invalid.');
  }
  return { issued, expires };
}

function verifyPolicy(envelope, publicKey, now, channel) {
  if (
    !object(envelope) ||
    !object(envelope.payload) ||
    typeof envelope.signature !== 'string' ||
    !/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature)
  ) {
    throw new Error('The update policy signature is missing or malformed.');
  }
  const key = typeof publicKey === 'string' ? createPublicKey(publicKey) : publicKey;
  const bytes = policyBytes(envelope.payload);
  if (
    key?.asymmetricKeyType !== 'ed25519' ||
    !verify(null, bytes, key, Buffer.from(envelope.signature, 'base64'))
  ) {
    throw new Error('The update policy signature could not be verified.');
  }
  const { issued, expires } = validatePolicy(envelope.payload);
  if (envelope.payload.channel !== channel || issued > now + 5 * 60 * 1000 || expires <= now) {
    throw new Error('The update policy has expired, is premature, or belongs to another channel.');
  }
  return {
    payload: envelope.payload,
    issued,
    expires,
    digest: createHash('sha256').update(bytes).digest('hex'),
  };
}

async function fetchJson(fetchImpl, url, limit, signal, timeout) {
  const response = await fetchImpl(url, {
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
    headers: { accept: 'application/json' },
  });
  if (!response.ok || !response.body || response.redirected || (response.url && response.url !== url.href)) {
    await response.body?.cancel();
    throw new Error('The update service could not deliver the requested resource.');
  }
  const declared = response.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > limit)) {
    await response.body.cancel();
    throw new Error('The update download exceeds its size limit.');
  }

  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) throw new Error('The update download exceeds its size limit.');
      chunks.push(Buffer.from(next.value));
    }
    if (declared !== null && !response.headers.get('content-encoding') && size !== Number(declared)) {
      throw new Error('Incomplete update download.');
    }
    return JSON.parse(Buffer.concat(chunks, size).toString('utf8'));
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

function rememberPolicy(file, channel, policy) {
  let existing;
  try {
    existing = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const seed = existing?.seed || randomBytes(16).toString('hex');
  if (!/^[a-f0-9]{32}$/.test(seed)) throw new Error('The saved update state is invalid.');
  const remembered = existing?.channels?.[channel];
  if (
    remembered &&
    (remembered.issued > policy.issued ||
      (remembered.issued === policy.issued && remembered.digest !== policy.digest))
  ) {
    throw new Error('An older or conflicting update policy was refused.');
  }
  if (!remembered || remembered.issued < policy.issued) {
    writeAtomic(file, {
      seed,
      channels: {
        ...existing?.channels,
        [channel]: { issued: policy.issued, digest: policy.digest },
      },
    });
  }
  const bucket = createHash('sha256').update(`${channel}:${seed}`).digest().readUInt32BE() / 2 ** 32;
  return bucket * 100 < policy.payload.rollout;
}

async function verifyInstaller(file, artifact) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.basename(file) !== artifact.fileName) {
    throw new Error('The downloaded installer name differs from the signed offer.');
  }
  const details = await stat(file);
  if (!details.isFile() || details.size > INSTALLER_LIMIT || details.size === 0) {
    throw new Error('The downloaded installer is not a bounded regular file.');
  }
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(file)) {
    size += chunk.length;
    if (size > INSTALLER_LIMIT) throw new Error('The installer grew beyond the size limit.');
    hash.update(chunk);
  }
  if (hash.digest('hex') !== artifact.sha256) throw new Error('The installer differs from the signed offer.');
}

function nameFromMetadata(value) {
  if (typeof value !== 'string' || value.length > 2048) return '';
  const url = new URL(value, 'https://github.com/sapkan/SLOTHTAMA/releases/');
  if (url.protocol !== 'https:' || url.origin !== 'https://github.com' || url.username || url.password)
    return '';
  return decodeURIComponent(url.pathname.split('/').at(-1));
}

function createUpdates({
  configuration,
  appVersion,
  profilePath,
  content,
  onStatus = () => {},
  onContentReady = () => {},
  autoUpdater,
  isPackaged,
  platform = process.platform,
  execPath = process.env.APPIMAGE || process.execPath,
  arch = process.arch,
  fetchImpl = globalThis.fetch,
  now = Date.now,
}) {
  const config = configuration || {};
  const channel = config.channel || 'stable';
  let feedUrl;
  let publicKey;
  let canCheck = false;
  try {
    if (
      config.feedUrl &&
      config.publicKey &&
      profilePath &&
      validVersion(appVersion) &&
      CHANNELS.has(channel) &&
      typeof fetchImpl === 'function'
    ) {
      feedUrl = secureUrl(config.feedUrl);
      publicKey = createPublicKey(config.publicKey);
      canCheck = publicKey.asymmetricKeyType === 'ed25519';
    }
  } catch {
    // Missing or invalid owner-provided configuration leaves updates dormant.
  }

  const controller = new AbortController();
  const policyFile = profilePath && path.join(profilePath, 'release-update-state.json');
  let closed = false;
  let checking;
  let restarting = false;
  let ready;
  let shellToken;
  let minimum;
  let minimumExpiry;
  let stagedVersion;
  let stagedExpiry;
  const shellConfigured =
    canCheck &&
    isPackaged &&
    config.shellUpdates === true &&
    autoUpdater &&
    Object.hasOwn(EXTENSIONS, platform) &&
    (platform !== 'linux' || (path.isAbsolute(execPath) && /\.appimage$/i.test(execPath)));

  function status(message, extra = {}) {
    const state = { message, shellReady: !!ready, minimum, ...extra };
    if (!closed) onStatus(state);
    return state;
  }

  function onUpdaterError() {
    restarting = false;
    ready = undefined;
    status('The installer update could not be applied.');
  }
  if (shellConfigured) {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.disableWebInstaller = true;
    autoUpdater.disableDifferentialDownload = true;
    autoUpdater.channel = channel === 'stable' ? 'latest' : 'beta';
    autoUpdater.allowDowngrade = false;
    autoUpdater.allowPrerelease = channel === 'beta';
    autoUpdater.on('error', onUpdaterError);
  }

  async function shellOffer(offer, expires) {
    const artifact =
      offer.artifacts?.[`${platform}-${arch}`] ||
      (platform === 'darwin' && offer.artifacts?.['darwin-universal']) ||
      offer;
    const extension = EXTENSIONS[platform];
    if (!validArtifact(artifact) || !artifact.fileName.toLowerCase().endsWith(extension)) {
      ready = undefined;
      return;
    }
    if (
      ready?.version === offer.version &&
      ready.artifact.sha256 === artifact.sha256 &&
      ready.artifact.fileName === artifact.fileName
    ) {
      ready.expires = expires;
      return;
    }
    ready = undefined;

    // Check packaged metadata before calling the provider. In particular,
    // electron-updater skips Authenticode if publisherName is absent.
    const packaging = await autoUpdater.configOnDisk?.value;
    if (
      closed ||
      packaging?.provider !== 'github' ||
      packaging.owner?.toLowerCase() !== 'sapkan' ||
      packaging.repo?.toLowerCase() !== 'slothtama' ||
      packaging.private === true
    ) {
      throw new Error('Packaged GitHub update metadata is missing.');
    }
    const publishers = [packaging.publisherName].flat();
    if (
      platform === 'win32' &&
      (publishers.some(name => typeof name !== 'string' || !name.trim()) ||
        !publishers.length ||
        typeof autoUpdater.verifyUpdateCodeSignature !== 'function')
    ) {
      throw new Error('The Windows signing publisher is missing.');
    }
    const result = await autoUpdater.checkForUpdates();
    if (closed || !result?.isUpdateAvailable) return;
    const info = result.updateInfo;
    const files = info?.files?.filter(file => nameFromMetadata(file.url).toLowerCase().endsWith(extension));
    if (
      info?.version !== offer.version ||
      files?.length !== 1 ||
      nameFromMetadata(files[0].url) !== artifact.fileName ||
      !Number.isSafeInteger(files[0].size) ||
      files[0].size <= 0 ||
      files[0].size > INSTALLER_LIMIT
    ) {
      throw new Error('GitHub’s installer metadata differs from the signed offer.');
    }

    let downloadedEvent;
    const onDownloaded = event => {
      if (event.version === offer.version) downloadedEvent = event.downloadedFile;
    };
    const onProgress = progress => {
      if (progress.transferred > INSTALLER_LIMIT) shellToken?.cancel();
    };
    shellToken = result.cancellationToken;
    autoUpdater.on('update-downloaded', onDownloaded);
    autoUpdater.on('download-progress', onProgress);
    try {
      const filesOnDisk = await autoUpdater.downloadUpdate(shellToken);
      if (closed) return;
      const file =
        downloadedEvent || filesOnDisk?.find(candidate => path.basename(candidate) === artifact.fileName);
      await verifyInstaller(file, artifact);
      if (platform === 'win32' && (await autoUpdater.verifyUpdateCodeSignature(publishers, file)) !== null) {
        throw new Error('The Windows installer publisher could not be verified.');
      }
      if (!closed && expires > now()) ready = { version: offer.version, file, artifact, expires };
    } finally {
      shellToken = undefined;
      autoUpdater.removeListener('update-downloaded', onDownloaded);
      autoUpdater.removeListener('download-progress', onProgress);
    }
  }

  async function runCheck() {
    if (closed || restarting) return;
    if (!canCheck) return status('Updates are disabled for this build.');
    try {
      const envelope = await fetchJson(fetchImpl, feedUrl, POLICY_LIMIT, controller.signal, 15000);
      const policy = verifyPolicy(envelope, publicKey, now(), channel);
      if (closed) return;
      const { payload } = policy;
      const admitted = rememberPolicy(policyFile, channel, policy);
      minimum =
        !payload.disabled && newer(payload.minimumShellVersion, appVersion)
          ? { version: payload.minimumShellVersion, reason: payload.minimumReason }
          : undefined;
      minimumExpiry = minimum && policy.expires;
      if (ready && (ready.expires <= now() || ready.version !== payload.shell?.version)) ready = undefined;
      if (payload.disabled || !admitted) {
        const invalidateContent = !!stagedVersion;
        stagedVersion = undefined;
        stagedExpiry = undefined;
        ready = undefined;
        return status(
          payload.disabled ? 'The release owner paused updates.' : 'This release is rolling out in stages.',
          {
            invalidateContent,
          }
        );
      }

      const offer = payload.content;
      const contentAllowed =
        offer &&
        payload.flags?.content !== false &&
        !minimum &&
        content &&
        (channel === 'beta' || !parseVersion(offer.version).prerelease.length);
      if (stagedVersion && (!contentAllowed || stagedVersion !== offer.version)) {
        stagedVersion = undefined;
        stagedExpiry = undefined;
        status('The previously offered content update is paused.', { invalidateContent: true });
      }
      let contentError;
      let contentOffered = false;
      if (contentAllowed) {
        try {
          const selection = content.select();
          const newerContent = newer(offer.version, selection.version);
          if (stagedVersion !== offer.version && newerContent) {
            const url = secureUrl(offer.url, feedUrl);
            const bundle = await fetchJson(fetchImpl, url, CONTENT_ENVELOPE_BYTES, controller.signal, 90000);
            if (closed || policy.expires <= now()) return;
            if (bundle?.manifest?.contentVersion !== offer.version) {
              throw new Error('The downloaded content version differs from the signed offer.');
            }
            stagedVersion = content.stage(bundle);
          }
          if (newerContent && stagedVersion && stagedExpiry !== policy.expires) {
            stagedExpiry = policy.expires;
            onContentReady(stagedVersion, { expiresAt: stagedExpiry });
            contentOffered = true;
          }
        } catch (error) {
          contentError = error;
        }
      }

      const shell = payload.shell;
      if (
        shellConfigured &&
        shell &&
        payload.flags?.shell !== false &&
        newer(shell.version, appVersion) &&
        (channel === 'beta' || !parseVersion(shell.version).prerelease.length)
      ) {
        await shellOffer(shell, policy.expires);
      } else ready = undefined;
      if (contentError) return status('The content update could not be prepared.');
      return status(
        ready
          ? 'A verified installer is ready. Choose Restart to update.'
          : contentOffered
            ? 'New content is ready.'
            : 'Update check finished.',
        {
          contentVersion: contentOffered ? stagedVersion : undefined,
        }
      );
    } catch {
      if (ready && ready.expires <= now()) ready = undefined;
      if (minimumExpiry && minimumExpiry <= now()) minimum = undefined;
      // Errors can contain user paths or release service details. Expose a
      // fixed message to the renderer and any optional diagnostics.
      return status('Updates are unavailable. Try again later.');
    }
  }

  function check() {
    checking ??= runCheck().finally(() => {
      checking = undefined;
    });
    return checking;
  }

  async function restart() {
    const candidate = ready;
    if (closed || restarting || checking || !candidate || candidate.expires <= now()) return false;
    restarting = true;
    try {
      await verifyInstaller(candidate.file, candidate.artifact);
      if (closed || checking || ready !== candidate || candidate.expires <= now()) {
        restarting = false;
        return false;
      }
      autoUpdater.quitAndInstall(false, true);
      return true;
    } catch {
      restarting = false;
      ready = undefined;
      status('The installer could not be verified again. Check for an update to retry.');
      return false;
    }
  }

  function close() {
    if (closed) return;
    closed = true;
    controller.abort();
    shellToken?.cancel();
    if (shellConfigured) {
      const removeListener = () => autoUpdater.removeListener('error', onUpdaterError);
      if (checking) void checking.then(removeListener, removeListener);
      else removeListener();
    }
  }

  return { check, restart, close };
}

module.exports = { createUpdates, policyBytes, validatePolicy };
