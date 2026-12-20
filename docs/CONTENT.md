# Renderer content updates

The packaged shell trusts the public Ed25519 key in its release configuration. Use that key to verify signed manifests for artwork, renderer JavaScript and styles, UI, and the item catalogue. The bundle uses a fixed file list plus the asset patterns in `content-update.js`. Electron main and preload, the reporting window, persistence logic, native binaries, and the updater are delivered with a shell release.

## Key custody

Run the following on an offline computer you control. Keep the private key and its backup outside this workspace. Move only the public PEM to the shell build. Supply the production private key directly to the approved signing runner through your protected signing secret. Limit access to the signing job and keep CI logs free of secret values.

```sh
umask 077
openssl genpkey -algorithm ED25519 -out sloth-updates.private.pem
openssl pkey -in sloth-updates.private.pem -pubout -out sloth-updates.public.pem
```

Keep an encrypted offline backup of the private PEM. Test recovery on the offline computer before relying on the backup. Restrict access to the GitHub environment and require explicit owner approval for publishing.

For rotation, issue a signed shell release containing the replacement public key. Keep feeds for old and new client versions separately addressable during the transition. The old shell keeps using its old trust root until that shell is updated. Use the replacement key for content distributed to the new shell. If you suspect exposure, stop the old signing job and distribution, replace the trust root in a new signed shell, and distribute that shell through the normal publisher-verified installer path. A release signed only by the exposed content key cannot establish a new root.

## Prepare a bundle

Run this on the protected signing runner or your offline signing computer from a verified checkout. Set either `SLOTH_CONTENT_SIGNING_KEY` from the signing secret or `SLOTH_CONTENT_SIGNING_KEY_FILE` to the owner-controlled PEM. Use one variable.

```sh
node tools/bundle-content.cjs --version 1.0.1 --min-shell 1.0.0 --max-shell 1.0.0 --output build/content-1.0.1.json
```

Choose a fresh version and output name for each release. Versions follow numeric major, minor and patch with an optional prerelease. Build metadata is outside the protocol. Publish the envelope over HTTPS to the approved beta destination. Only after the asset is available, publish the signed beta feed referencing its version and URL. Validate the installed beta client before approval for promotion.

The envelope has a detached base64 signature, a manifest, and a base64 map of file bytes. The signed bytes are compact UTF-8 JSON ordered by the manifest fields `contentVersion`, `minShellVersion`, `maxShellVersion`, `buildDate`, and `files`. The nested `files` map is sorted lexically by ASCII path and contains SHA-256 hex hashes. `buildDate` is an ISO UTC timestamp with milliseconds. Keep the envelope below 64 MiB and individual files below 24 MiB. The unpacked total can be up to 46 MiB.

## Exercise recovery

Run `node --test content-update.test.js`. The tests use generated throwaway keys to sign versioned fixtures. They cover signature and hash failures, missing and extra files, compatibility, interrupted staging and activation, simulated full disk, corrupted installed assets, and save preservation. They do not use production signing credentials.

Before activation the loader validates the signature and every payload hash. It publishes a complete version directory before writing the activation pointer. It also verifies stored files with the shell's trust root before reuse. Startup rolls back an unfinished activation, and failed versions are held back until a newer version is available. The store retains the last accepted copy and its predecessor and falls back to bundled content when neither is usable.

Keep the save schema compatible with the running shell for a content-only update. Ship save migrations in a shell release with a validated backup and tested converters. Content files never perform a save migration.
