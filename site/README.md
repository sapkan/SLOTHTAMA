# Slothy! website

Build a static landing page and browser demo with Node.js 24.

```sh
npm run build:site
python3 -m http.server 3000 --bind 127.0.0.1 --directory dist/site
```

The default manifest lists the current private GitHub beta installers. GitHub requires sign-in and repository access to download them. With `--latest`, the build first looks for a stable release. Before the first stable release it can use a published prerelease with a versioned title such as `Slothy! v1.0.0-beta.1 (unsigned beta)` with the corresponding tag version. Drafts and files without a GitHub SHA-256 digest are omitted. The resulting HTML has ordinary links and works with JavaScript disabled.

```sh
node tools/site-downloads.cjs --latest
SLOTHY_SITE_URL=https://example.com/ node tools/build-site.cjs build/site --latest
```

Set `SLOTHY_SITE_URL` to the approved HTTPS destination with its trailing slash. It supplies canonical, sitemap and social URLs. The optional last build argument can also be a manifest path. For each enabled platform, provide the GitHub asset `url`, exact `name`, `bytes`, `sha256` and release `date`. Use a Slothy x64 Windows installer, a universal macOS DMG, or an x64 Linux AppImage. Missing or incompatible assets stay disabled. A pending build omits links to inaccessible releases and offers local help. GitHub API errors show a message and the Releases link.

## Style and media

The landing page uses canopy ink (`#143f34`), leaf green (`#397653`), sunlight (`#ffd66b`), sky (`#ddf2f7`), oat paper (`#fffbee`) and bark (`#73472f`). A darker canopy follows the system theme. Georgia headings and system UI text use installed fonts. The foliage and care illustrations are inline SVG. The footage shows the running preview rig, includes no audio track, and pauses for reduced motion. The poster and social still come from the same capture.

The second video and gallery show Electron overlay captures using a temporary Linux X11 profile. The test harness positioned the sloth via its regular patrol checkpoints, then opened the dock and activated the care and inventory controls. The desktop and window ledge are neutral test backdrops. The video combines cropped screen recordings, with the controls sampled at a lower frame rate. No private desktop content is shown. The 114 px header image comes from the app's portrait renderer.

## Private desktop website

When the repository is private, the website workflow uploads the static files as `slothy-private-site` under the Actions run. Only repository readers can download this artifact. The workflow skips Pages configuration and deployment. No GitHub credential is embedded in the website. The release links require a browser signed in to GitHub with repository access.

To test a private build using a local manifest, run `SLOTHY_PRIVATE_SITE=true node tools/build-site.cjs build/site path/to/manifest.json`. Serve it only on a protected origin. The indexing directives alone do not provide authentication.

## GitHub Pages for a public repository

The workflow is [Pages workflow](../.github/workflows/pages.yml). It publishes the Slothy! site and browser demo from this repository. Installers stay on GitHub Releases.

1. A repository owner opens **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**. [Repository Pages settings](https://github.com/sapkan/SLOTHTAMA/settings/pages)
2. Confirm that the first public deployment is approved. From **Actions → Publish Slothy! website**, choose **Run workflow**, select **main**, and choose **Run workflow** again. [Deploy workflow](https://github.com/sapkan/SLOTHTAMA/actions/workflows/pages.yml)
3. Open the deployment job's HTTPS link. Verify the landing page, `demo/`, and a missing URL. The configured URL for this repository is `https://sapkan.github.io/SLOTHTAMA/`.
4. Changes to the site and preview inputs on `main` trigger a rebuild. After publishing a release, use **Actions → Publish Slothy! website → Run workflow** on `main` to refresh the downloads.

The build uses the URL supplied by GitHub Pages for canonical links and the project subpath. Pages serves the 404 page and static assets. The rendered site uses no tracking scripts, cookies, payment links or third-party fonts. The demo remembers the mute setting and first visit in local storage. Privacy and terms are drafts for legal review. The Help link opens the on-page FAQ.

## GitHub Pages limits and terms

GitHub Free supports Pages for public repositories. Published sites have a 1 GB maximum, deployments have a 10-minute timeout, and Pages has a soft monthly bandwidth cap of 100 GB. GitHub recommends keeping the source repository under 1 GB. The soft limit of 10 builds per hour does not apply to a custom GitHub Actions deployment. [About GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages) · [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

GitHub prohibits using Pages as free hosting for an online business, e-commerce, or a site primarily intended to facilitate commercial transactions or commercial SaaS. Pages also should not handle sensitive transactions. Keep Slothy! on Pages as a free project and download page. If you start charging, move paid offers, storefront, checkout, billing, and payment handling to a commerce-capable host. Move this landing page too if it becomes primarily a sales page. [GitHub Pages limits and prohibited uses](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [GitHub Terms of Service](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)
