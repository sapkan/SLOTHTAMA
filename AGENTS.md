# Slothy! project instructions

## Deploy

- Deploy: `npm run deploy` (builds `dist/site`, then uploads).
- After any change to `site/`, run `npm run verify:site` before deploying.
- Never deploy `site/` directly.
- The Worker name is `slothy`. Never change it.
- Keep `assets.directory` set to `./dist/site`. Never set it to `"."`.

## Never

Keep `main.js`, `preload.js`,
`save.js`, `identity.js`, `economy.js` and `stats.js` out of deployed assets.
Never commit tokens or `.env` files or put installers in Worker assets.

## Gates

Before committing, run `npm test`, `npm run lint`, `npm run test:site`, and
`npm run verify:site`. Install Chromium for browser gates. Before release also
run `npm run test:desktop` in an isolated desktop or X11 test session.

## Always

Run `git pull --rebase origin main` before editing. Preserve existing local work.

## Release

The version lives in `package.json` and its lockfile. `site/downloads.json` must
match the version. Publish installers to GitHub Releases. Generate the download
manifest with `npm run release:metadata -- --tag vVERSION`, then commit it to
trigger the website deployment. Keep credentials in environment or CI secrets.

## Slothy 3D

Cuteness takes priority over anatomical realism. Get the owner's approval of any new look before building anything on it.

Before any sloth, clothing or animation work, read docs/SLOTH_SPEC.md and docs/PROGRESS.md. Sub-agents too. Nothing visual is done until you've looked at screenshots of it.
