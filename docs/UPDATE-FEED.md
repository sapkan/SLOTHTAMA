# Update feed and shell installer handoff

Deliver the feed and its content bundles as JSON on one direct HTTPS origin. Populate the public build configuration with the feed URL, the Ed25519 public key and either `stable` or `beta`. Give each channel its own feed URL and build configuration. The default public configuration disables requests. Release promotion and the private key belong to the owner.

The outer feed is `{ "payload": { ... }, "signature": "..." }`. Keys of every payload object are sorted and encoded as UTF-8 JSON before Ed25519 signing. See [CONTENT.md](CONTENT.md) for signing-key custody, rotation and content bundle creation.

## Example policy

Set the dates for the actual release. An expired signature, unsigned file, or mismatched channel will be rejected. Each new policy in a channel needs a later `issuedAt`.

```json
{
  "channel": "beta",
  "issuedAt": "2026-12-19T00:00:00.000Z",
  "expiresAt": "2026-12-26T00:00:00.000Z",
  "rollout": 10,
  "disabled": false,
  "flags": { "content": true, "shell": false },
  "content": { "version": "1.1.0-beta.1", "url": "./content-1.1.0-beta.1.json" }
}
```

- `rollout` is an integer percentage from 0 through 100. The same installation stays in its cohort on each check. Its cohort seed stays on the device.
- `disabled: true` suspends new installs as soon as the app verifies the policy. Feature flags can independently pause content or shell offers. A policy may expire up to 30 days after issuance.
- Set `minimumShellVersion`, `minimumSeverity: "critical"`, and `minimumReason` only for a critical security fix. The app displays the reason and suspends new content offers for the older shell. Existing local profiles and the shipped renderer remain accessible.
- The same-origin content URL may be relative to the policy URL. Serve direct JSON responses. Feed redirects and content redirects are refused. A bundle must have the offered version, satisfy shell compatibility, and pass manifest and per-file verification.
- The app remembers each channel's newest signed policy locally. To pause or resume a release, issue a fresh, signed policy with a later timestamp. Republishing an older policy will be refused.

Compute artifact digests after signing and notarization. Among the GitHub Release assets, use the exact NSIS installer, universal ZIP or AppImage named in the updater YAML for that platform. The macOS DMG is for first installation. Keep its companion universal ZIP in the release for updates. The optional `shell` field supports a common feed through its `artifacts` map.

```json
{
  "version": "1.1.0-beta.1",
  "artifacts": {
    "win32-x64": { "fileName": "EXACT_ASSET_NAME.exe", "sha256": "REPLACE_WITH_LOWERCASE_SHA256" },
    "darwin-universal": { "fileName": "EXACT_ASSET_NAME.zip", "sha256": "REPLACE_WITH_LOWERCASE_SHA256" },
    "linux-x64": { "fileName": "EXACT_ASSET_NAME.AppImage", "sha256": "REPLACE_WITH_LOWERCASE_SHA256" }
  }
}
```

From a restricted signing job or a workstation the owner controls, inject `SLOTH_CONTENT_SIGNING_KEY` through the environment and run the command below. Keep the unsigned source policy and signed output out of the app archive. Host the signed output at the configured channel URL after the matching artifacts and content are available to testers.

```sh
node tools/sign-release-feed.cjs policy.json > signed-feed.json
```

## Installer requirements

- Build with `shellUpdates: true` only for releases prepared for updates. Source runs and unsigned development packages use the bundled renderer and skip the installer updater.
- Keep the packaged `app-update.yml` configured for the public `sapkan/SLOTHTAMA` GitHub releases. Windows also requires the enrolled publisher name in that metadata. Windows checks the publisher after downloading, including cached installers. On macOS the native updater checks the installed app's signing requirement when it prepares the replacement ZIP. Linux requires a packaged AppImage and authenticates the installer bytes through the digest in the signed feed.
- Match the signed offer to the release metadata and the downloaded file. Installation starts through **Restart to update** after rechecking the local file. The shell flushes saves first. The installer operates on the app installation. User data stays in Electron's profile directory.
- The update tests use temporary signing keys, mock fetch, and fixture installers. Verify an end-to-end signed install on each target OS before a public release. Both initial enrollment and publishing a signed feed require owner-supplied credentials and a configured public origin.
