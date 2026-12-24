# Deploy the Slothy! website

Use Node.js 24. Run `npm ci` to install the locked dependencies. Install Chromium
with `npx playwright install chromium` for site verification.
`dist/site/` contains the homepage, legal pages, images, media and the limited
browser demo. It excludes Electron services and installers.

For a local deployment, supply `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` through the environment and verify the account with
`npx wrangler whoami`.

1. Run `git pull` to get the current changes.
2. If anything in `site/` changed, run `npm run verify:site`.
3. Run `npm run deploy` to build `dist/site` and upload it to the `slothy` Worker.

## GitHub deployment

Push site changes or updated `site/downloads.json` to `main`. The
`deploy-site.yml` workflow installs Node 24, locked dependencies and Chromium,
builds, verifies, and deploys using the Wrangler version pinned in the npm lockfile.
Deployments use a concurrency group so they run one at a time.
The workflow checks for the **repository Actions secret** before installing
dependencies. Only a repository admin can add them under **Settings → Secrets
and variables → Actions → Repository secrets**.

- `CLOUDFLARE_API_TOKEN`: a Cloudflare token scoped to the Slothy account with
  Account / Workers Scripts / Edit. Verify it can upload Worker static assets.
  The existing workers.dev address needs no zone routes permission.
The workflow defaults to Slothy’s Cloudflare account ID. A repository Actions secret
named `CLOUDFLARE_ACCOUNT_ID` can explicitly supply the same account ID.

If Cloudflare Workers Builds is still connected to this repository, disable its
automatic deployment trigger when adopting this workflow. That trigger has its
own queue and can race GitHub Actions. Choose one production deployment owner.
This change does not configure dashboard triggers or account access policies.
The current repository's Pages workflow skips public Pages for private repos.

## Limits and rollback

Keep `wrangler.jsonc` pointed at `./dist/site` and Worker name `slothy`.
The build fails above 25 MiB per file or 20,000 files. `dist/` is ignored.
Release metadata is maintained from GitHub Releases. For customer downloads,
mirror the approved installer files to a public HTTPS directory on a download
host such as Cloudflare R2. Keep each file name and checksum in
`site/downloads.json` unchanged, and verify the hosted copies from a signed-out
browser. Set `SLOTHY_DOWNLOAD_BASE_URL` to that directory (including the trailing
slash) in the local environment and as a **repository Actions variable** for CI.
The generated page shows downloads as unavailable when no directory is configured.
Installers stay outside the Worker static asset directory.

To mirror the files from the current release manifest, run **Deploy Slothy
website** manually with **publish_installers** enabled. The workflow uses the
dedicated `slothy-public-installers` R2 bucket and checks the public files
against the manifest before deploying the site. This step needs **Workers R2
Storage: Edit** on the Slothy account. Set the repository secret
`CLOUDFLARE_R2_TOKEN` if the deployment token only has permission to edit Workers.
The managed `r2.dev` address is rate limited. Use a custom download domain for
sustained public traffic and set `SLOTHY_DOWNLOAD_BASE_URL` for future deploys.

Set `SLOTHY_PRIVATE_SITE=true` to discourage indexing. Use Cloudflare Access to
restrict who can visit.

For a bad website deploy, open Cloudflare Workers & Pages, select `slothy`,
open Deployments, select a known good version, and choose Rollback. Revert the
bad source commit before the next automated deployment. Bindings and stored
resource data require separate review during rollback.
