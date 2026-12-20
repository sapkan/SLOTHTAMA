# Slothy! website

Build a static landing page and browser demo with Node.js 24.

```sh
node tools/build-site.cjs
python3 -m http.server 3000 --directory build/site
```

The default manifest leaves desktop downloads in the **Coming soon** state. A release build can read the latest published GitHub Release once at build time. The resulting HTML has ordinary links and works with JavaScript disabled.

```sh
node tools/site-downloads.cjs --latest
SLOTHY_SITE_URL=https://example.com/ node tools/build-site.cjs build/site --latest
```

Set `SLOTHY_SITE_URL` to the approved HTTPS destination with its trailing slash. It supplies canonical, sitemap and social URLs. The optional last build argument can also be a manifest path. For each enabled platform, provide the GitHub asset `url`, exact `name`, `bytes`, `sha256` and release `date`. Use a Slothy x64 Windows installer, a universal macOS DMG, or an x64 Linux AppImage. Missing or incompatible assets stay disabled. GitHub API errors show a message and the Releases link.

## Style and media

The landing page uses the dock's `#203f36` ink, `#21654f` green, `#dce9e2` borders, 16 px panel radius, 12 px control radius and translucent panel shadow. Stats' pale mint is the supporting surface. Dark mode adapts those colors to a dark green backdrop. System UI and Georgia use installed fonts. The footage shows the running preview rig, includes no audio track, and pauses for reduced motion. The poster and social still come from the same capture.

## GitHub Pages

Open the repository’s **Settings → Pages** and select **GitHub Actions** under **Build and deployment → Source**. Under **Actions**, run **Publish Slothy! website** on `main` for the first deployment. Later pushes to `main` and published stable releases rebuild the site. The deployment job links to the public HTTPS site.

The workflow builds the site using the Pages URL for canonical links and reads the latest public release for installer links. GitHub Pages serves the landing page, demo and 404 page. It does not read the `_headers` file used by Cloudflare Pages.

## Alternate deployment on Cloudflare Pages

1. On Cloudflare Pages, open **Workers & Pages → Create → Pages → Upload assets**. Enter the project name and make the first upload. Copy the assigned HTTPS URL.
2. Rebuild with the assigned URL in `SLOTHY_SITE_URL`. In the Pages project, open **Deployments → Create deployment** and upload the contents of `build/site`. Use the production slot after reviewing the preview. Pages reads `_headers` and `404.html` from this folder.
3. Check the public home page, `demo/`, `robots.txt` and `sitemap.xml`. Open an unsupported route to check the 404 page. Run `node tools/site-downloads.cjs --latest` and test the published downloads after publishing a release.
4. Optionally open **Custom domains → Set up a custom domain** and enter a domain you control. Follow the DNS instructions, wait for HTTPS, and rebuild with that canonical URL. An account-assigned HTTPS subdomain works without buying a domain.

The website includes no trackers, cookies, email collection, or external font requests. The demo keeps its mute setting in local storage. The site points to GitHub for public support. Privacy and terms remain drafts for legal review.
