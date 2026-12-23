# Ship a desktop release

1. Pull `main`. Export a desktop backup before testing native installers.
2. Bump `package.json` and the lockfile with `npm version VERSION --no-git-tag-version`.
   Add the changes to `CHANGELOG.md`. Keep unpublished releases off the download page
   until CI publishes their assets. The metadata command rejects a mismatched release.
3. Run `npm test`, `npm run lint`, `npm run test:site`, `npm run verify:site` and
   `npm run test:desktop` in a graphical session. Commit the version and changelog.
4. Create `vVERSION` on that commit and push the tag. The existing release with
   that tag is immutable. Use a new version instead of replacing published files.
5. The release workflow validates the version, tests and builds Windows NSIS,
   universal macOS DMG and ZIP, and Linux AppImage. It launches each packaged app,
   collects channel update YAML and blockmaps, calculates SHA-256 and sizes,
   and publishes a GitHub Release after comparing uploaded GitHub digests.
6. Inspect the Release assets, `release-assets.json` and `SHA256SUMS.txt`.
   Beta versions use `beta*.yml`; stable versions use `latest*.yml`.
   Verify installation and launch on actual supported desktops.
7. With `GITHUB_TOKEN` set to a repository-read credential for a private repo,
   run `npm run release:metadata -- --tag vVERSION`. This reads the published
   Release, requires every platform and digest, and atomically updates
   `site/downloads.json`. Run it twice to confirm identical bytes.
   `npm run release:metadata -- --dry-run` validates the existing manifest offline.
8. Run the gates again and commit `site/downloads.json` to `main`. Its push
   triggers the Cloudflare website workflow. Verify all download buttons and
   compare the downloaded files against their published hashes.

## Signing and updates

The GitHub publish provider is already configured in `electron-builder.yml`.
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
