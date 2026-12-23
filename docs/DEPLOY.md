# Deploy the Slothy! website

Use Node.js 24. Run `npm ci`, `npm run build:site`, then
`npx playwright install chromium` and `npm run verify:site`.
`dist/site/` contains the homepage, legal pages, images, media and the limited
browser demo. It excludes Electron services and installers.

For a local deployment, supply `CLOUDFLARE_API_TOKEN` through the environment,
confirm the account with `npx wrangler whoami`, then run `npx wrangler deploy`.
Wrangler runs `npm run predeploy`, which calls `npm run build:site`.
`verify:site` runs separately. A bare Wrangler deployment requires no browser.

## GitHub deployment

Push site changes or updated `site/downloads.json` to `main`. The
`deploy-site.yml` workflow installs Node 24, locked dependencies and Chromium,
builds, verifies, and deploys using the Wrangler version pinned in the npm lockfile.
Deployments use a concurrency group so they run one at a time.
The workflow checks for these repository Actions secrets before installing dependencies:

- `CLOUDFLARE_API_TOKEN`: a Cloudflare token scoped to the Slothy account with
  Account / Workers Scripts / Edit. Verify it can upload Worker static assets.
  The existing workers.dev address needs no zone routes permission.
- `CLOUDFLARE_ACCOUNT_ID`: the target account ID shown in Cloudflare's account overview.

If Cloudflare Workers Builds is still connected to this repository, disable its
automatic deployment trigger when adopting this workflow. That trigger has its
own queue and can race GitHub Actions. Choose one production deployment owner.
This change does not configure dashboard triggers or account access policies.
The current repository's Pages workflow skips public Pages for private repos.

## Limits and rollback

Keep `wrangler.jsonc` pointed at `./dist/site` and Worker name `slothy`.
The build fails above 25 MiB per file or 20,000 files. `dist/` is ignored.
Installers stay on GitHub Releases. Private release downloads require a browser
signed in to GitHub with repository access. The website's noindex directive
controls indexing only. Configure Cloudflare Access for a restricted website.

For a bad website deploy, open Cloudflare Workers & Pages, select `slothy`,
open Deployments, select a known good version, and choose Rollback. Revert the
bad source commit before the next automated deployment. Bindings and stored
resource data require separate review during rollback.
