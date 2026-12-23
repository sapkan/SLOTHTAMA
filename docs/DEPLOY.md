# Deploy Slothy! to Cloudflare Workers

Run `npm ci`, then `npm run build:site`. The result is `dist/site/`, with
the landing page at its root and the browser preview at `demo/`.

Run `npx playwright install chromium` once, then `npm run verify:site` to
check the generated site. Set `PREVIEW_BROWSER` to use an installed Chromium.
Run `npx wrangler deploy --dry-run` to check the upload configuration.
`npx wrangler deploy` runs the build automatically and deploys the `slothy`
Worker from `wrangler.jsonc`. Use a Workers deployment token scoped to the
target account and store it as the `CLOUDFLARE_API_TOKEN` environment secret.
For a GitHub-connected build, use the repository root and the same deploy
command. Configure access in Cloudflare for any site intended to remain private.

The browser preview shares the desktop rig, care behavior, and wardrobe
art. It stores bond and outfit choices in local storage with its own Reset control. It does not mount
the Electron renderer or load desktop save files.

## Update installer links

Keep installers on GitHub Releases. Edit `site/downloads.json` with the
release version, platform URLs, filenames, byte counts, publication date,
and SHA-256 values published by GitHub. Rebuild and verify the site.
Set `access` to `github` when downloads require a signed-in GitHub account
with repository access. Use `status: "unsigned-beta"` for an unsigned beta.
The Worker assets contain the site and demo only.
