# Ship a desktop release

1. Pull `main`. Export a desktop backup before testing native installers.
2. Bump `package.json` and the lockfile with `npm version VERSION --no-git-tag-version`.
   Add the changes to `CHANGELOG.md`. Keep unpublished releases off the download page
   until CI publishes their assets. The metadata command rejects a mismatched release.
3. Run `npm test`, `npm run lint`, `npm run test:site`, `npm run verify:site` and
   `npm run test:desktop` in a graphical session. Commit the version and changelog.
4. Create `vVERSION` on that commit and push the tag. The existing release with
   that tag can receive a missing platform, but published installer files cannot
   be replaced. To run the current workflow on a tag that already exists, run
   **Distribution candidates** from `main` with `release_tag` set to `vVERSION`.
   This builds the tagged source without moving the tag. If a completed push run
   for that same tag has already passed the native launch checks, its numeric
   run ID can be supplied as `verified_run` to reuse those artifacts.
5. [Distribution candidates](../.github/workflows/release.yml) validates the
   version and runs the tests and lint before building Windows NSIS on
   `windows-latest`, universal macOS DMG and ZIP on `macos-latest`, and Linux
   AppImage on `ubuntu-latest`. Each platform launches its packaged app, then
   attaches its own installer, update files and checksums to the same release.
   It publishes after comparing the uploaded sizes and SHA-256 digests. A
   waiting or failing macOS job does not hold up the Windows or Linux uploads.
   **macOS installers cannot be built on Windows.** Use the macOS runner or a Mac.
6. Inspect the Release assets and each platform's `release-assets-*.json` and
   `SHA256SUMS-*.txt`.
   Beta versions use `beta*.yml`; stable versions use `latest*.yml`.
   Verify installation and launch on actual supported desktops.
7. With `GITHUB_TOKEN` set to a repository-read credential for a private repo,
   run `npm run release:metadata -- --tag vVERSION`. This reads the published
   Release, requires Windows and Linux installers and the digest of every listed
   installer, and atomically updates `site/downloads.json`. If the Mac installer
   is missing, its manifest entry is `null` and the site shows it as unavailable.
   Run the command twice to confirm identical bytes.
   `npm run release:metadata -- --dry-run` validates the existing manifest offline.
8. Keep the current production links in place until the new files are mirrored.
   Run the gates again, then commit `site/downloads.json` to `main` with
   `[skip ci]` in the commit message so an ordinary push cannot deploy the new
   links ahead of the files. Run **Deploy Slothy website** on `main` with
   **publish_installers** enabled. It publishes and verifies the R2 copies before
   deploying the site.
9. Open the live download page without signing in. Download each installer and
   compare the size and SHA-256 against the release manifest.

`npm run release` is the direct deployment command once the verified,
versioned files are already on the public download host. Set `GITHUB_TOKEN`,
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and
`SLOTHY_DOWNLOAD_BASE_URL` in the environment. This command regenerates the
manifest, builds the site, and deploys it. Use the workflow in step 8 to mirror
installers as part of the deploy.

## Signing and updates

The desktop distribution config sets GitHub Releases as the electron-updater
publish provider. The packagers generate the update metadata and the release job
uploads the files. The macOS ZIP is included for the updater.
The distribution workflow preserves the existing signing and native launch checks.
Unsigned betas use an ad hoc Mac signature and can trigger OS security blocks.
The workflows do not make unsigned builds trusted by Windows or Gatekeeper.

For signed tags, set repository variable `SLOTH_SIGN_TAGS=true`. Configure the
existing Windows Artifact Signing secrets `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`,
`AZURE_CLIENT_SECRET`, `SLOTH_AZURE_SIGN_ENDPOINT`, `SLOTH_AZURE_SIGN_ACCOUNT`,
`SLOTH_AZURE_SIGN_PROFILE` and variable `SLOTH_WIN_PUBLISHER`.
The Azure identity needs the signing permission for the selected certificate profile.
For Mac set `MAC_DEVELOPER_ID_P12`, `MAC_DEVELOPER_ID_PASSWORD`,
`APPLE_API_KEY_P8`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`. Obtain the Developer ID
certificate and Apple notarization credentials through your developer account.
Authorize protected distribution environments if required by repository settings.

The release job uses GitHub's automatic `GITHUB_TOKEN` with contents write access.
Metadata generation needs contents read access. No personal token is required in CI.
The app's signed update feed and publisher validation still apply. Publishing
builder metadata alone does not enable trusted automatic updates in an existing
unsigned build. Private release feeds also need an authenticated distribution design.

## Roll back a bad release

Stop promoting a faulty release and mark its release notes clearly. Restore the
last good `site/downloads.json` in a new commit, using a reviewed rollback rather
than regenerating metadata against the new package version. Deploy the restored
website or use Cloudflare's Deployments rollback. Keep published artifacts intact.
For installed apps, publish a corrected higher version with valid signing and feed
metadata. Existing local saves must remain compatible. Never move an existing tag
or replace published installer bytes.
