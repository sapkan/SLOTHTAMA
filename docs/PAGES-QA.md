# GitHub Pages checks

The public repository is [sapkan/SLOTHTAMA](https://github.com/sapkan/SLOTHTAMA). The expected project URL is [the Slothy! landing page](https://sapkan.github.io/SLOTHTAMA/). The site and limited demo are built separately from the desktop installer.

## Two separate incidents

The [earlier blank page](front-door/README.md) was the Electron root index deployed by overlapping template workflows. The website now builds a separate static artifact.

At the start of the beta review, the Actions run [50597488152](https://github.com/sapkan/SLOTHTAMA/actions/runs/50597488152) reported success. Public repository metadata reported Pages enabled. Chromium and curl received GitHub's [own HTTP 404](front-door/beta-before.png) at the project root and `demo/`. That response contained no Slothy! scripts or asset paths. The [fresh deployment](https://github.com/sapkan/SLOTHTAMA/actions/runs/50663262629) restored HTTP 200 at both paths. The cause inside GitHub's serving infrastructure could not be determined from the response.

After publishing a public beta, run **Publish Slothy! website** and then **Verify live Slothy! downloads** on main. The [manual browser workflow](../.github/workflows/verify-pages.yml) reads the configured Pages URL. It requires three available installers, checks every downloaded hash and captures four Chromium screenshots.

## Reproduce

Use Node.js 24 and the locked dependencies. Set the deployment URL including its trailing slash. Run in a clean checkout.

```sh
npm ci
npx playwright install chromium firefox webkit
export SLOTHY_SITE_URL=https://sapkan.github.io/SLOTHTAMA/
node tools/build-site.cjs build/site --latest
node tools/site-downloads.cjs --latest
for engine in chromium firefox webkit
do
  PREVIEW_ENGINE="$engine" SLOTH_AXE=node_modules/axe-core/axe.min.js node tools/qa/site.cjs
  PREVIEW_ENGINE="$engine" node tools/qa/site-live.cjs "$SLOTHY_SITE_URL"
done
```

The local checks use clearly synthetic files and redirects, all three desktop OS user agents, mobile, JS disabled, a broken preview catalog, API failure and a missing release. On the live site, require a visible landing page at 360, 768, 1280 and 1920 CSS pixels, a painted canvas, working relative links, metadata and custom 404, then verify the real installer size and SHA-256 and both download controls per platform. A result of zero downloads means no eligible assets were available. Keep installer bytes on GitHub Releases.

The current Actions releases for Pages use Node 24. See [configure-pages](https://github.com/actions/configure-pages/releases), [upload-pages-artifact](https://github.com/actions/upload-pages-artifact/releases), [deploy-pages](https://github.com/actions/deploy-pages/releases) and [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
