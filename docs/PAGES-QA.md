# GitHub Pages test report

The public repository is `sapkan/SLOTHTAMA`, with `main` as its default branch. The planned URL is `https://sapkan.github.io/SLOTHTAMA/`. The `sapkan/slothy` repository lookup returned HTTP 404. The Pages check reports `has_pages: false`; first deployment is pending. The preparation commit uses GitHub’s skip marker so its push cannot trigger the first deployment before explicit approval. No changes were made to repository visibility or the Electron and release workflows.

## Commands and results

| Check | Result |
| --- | --- |
| `gh api repos/sapkan/SLOTHTAMA --jq '{full_name,visibility,has_pages,default_branch}'` | Public, `main`, Pages disabled |
| `gh release list --repo sapkan/SLOTHTAMA --limit 10 --json name,isDraft,isPrerelease` and `node tools/site-downloads.cjs --latest` | No releases and zero public installers available for byte or checksum verification |
| `SLOTHY_SITE_URL=https://sapkan.github.io/SLOTHTAMA/ node tools/build-site.cjs <directory>/SLOTHTAMA --latest` and `node tools/build-preview.js <directory>/preview` | Built the static site and standalone demo. The site artifact contains no installers |
| `html-validate '<directory>/SLOTHTAMA/*.html' '<directory>/SLOTHTAMA/demo/index.html'` and `cspell --config site/cspell.json site/index.html site/README.md` | Zero HTML validation errors and zero spelling issues in the two site source files |
| `PREVIEW_ENGINE=<engine> node tools/qa/site.cjs` | Chromium, Firefox and WebKit passed. Each downloaded three redirect fixtures under Windows, macOS and Linux user agents and checked filenames and SHA-256. Also checked mobile copy-link UI and result, unavailable-release fallback, and JavaScript-disabled links |
| `SLOTH_SITE_CANONICAL=https://sapkan.github.io/SLOTHTAMA/ PREVIEW_ENGINE=<engine> node tools/qa/site-live.cjs http://127.0.0.1:34283/SLOTHTAMA/` | Chromium, Firefox and WebKit passed the local project-path rehearsal. Checked four widths, keyboard activation of the demo, a nested 404, metadata, zero console errors and broken local assets, and JavaScript-disabled mode. No real installer file was available |
| `SLOTH_AXE=<path-to-axe.min.js> PREVIEW_ENGINE=chromium node tools/qa/site.cjs` | Zero axe violations in both light and dark mode on the landing page |
| `lighthouse http://127.0.0.1:34282/SLOTHTAMA/ --only-categories=performance,accessibility,best-practices,seo` | Mobile simulation scored 71 performance, 100 accessibility, 100 best practices and 100 SEO. Largest Contentful Paint was 1.8 s and Total Blocking Time was 1.7 s on the shared host |
| Chromium CDP slow network, 360 px width | At 180 ms simulated latency and 148,000 B/s downstream, the page and poster loaded in 2.30 s. Six requests stayed inside the project path, no cookies were set, and the interactive demo loaded after activation |
| `node --test rename.test.js` | 1 passed. Verified backup and Recovery Code compatibility. Confirmed the desktop store opens a file in the local Electron profile |
| Chromium hero video smoke | The recorded clip played silently in normal motion mode and paused when reduced motion was selected |
| Pages workflow parsed with `js-yaml` | Confirmed the push and manual triggers, 18 preview script inputs, build and deployment permissions, environment, and current official action majors |
| `curl -fLsS` against GitHub Issues and Releases | Both links resolved to HTTP 200 |
| `curl -LsS -o /dev/null -w '%{http_code}\n' https://sapkan.github.io/SLOTHTAMA/` | HTTP 404 while Pages is disabled |

Chromium captured complete page screenshots at 360, 768, 1280 and 1920 px using `SLOTH_SITE_SHOTS`. The browser fixture checks filename and SHA-256 for Windows, macOS and Linux using redirects over local HTTP. The live checker verifies public file bytes over HTTPS, including size, name and SHA-256, then verifies all available download controls through browser download events. With no release, it asserts the Coming soon state and records zero downloads. The Playwright browser engine and executable can be selected through `PREVIEW_ENGINE` and `PREVIEW_BROWSER`.

## Release and public verification

After the owner selects **GitHub Actions** as the Pages source and approves deployment, run **Publish Slothy! website** on `main`. Verify the deployed URL using the commands below. The checks cover responsive layout, local links and assets, custom 404, canonical metadata, sitemap, keyboard navigation, JavaScript-disabled mode, and download events for available installers.

```sh
node tools/site-downloads.cjs --latest
for engine in chromium firefox webkit; do
  PREVIEW_ENGINE="$engine" node tools/qa/site-live.cjs https://sapkan.github.io/SLOTHTAMA/
done
```

The first Pages deployment, public browser runs, real installer links, Windows and macOS Electron verification, and legal review remain pending. The full limits, prohibited uses and owner settings steps are in [the site README](../site/README.md).
