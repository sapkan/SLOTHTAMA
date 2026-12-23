# Slothy! project instructions

## Deploy

Run `npm run build:site` to generate `dist/site`, then `npx wrangler deploy`.
Wrangler's build hook runs `npm run predeploy`, which rebuilds the site.

## Never

Never set `assets.directory` to `.` or deploy `site/` directly. Keep Worker name
`slothy` and assets directory `./dist/site`. Keep `main.js`, `preload.js`,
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
