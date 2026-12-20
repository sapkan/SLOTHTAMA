# Slothy! rename report

| Area | Before | After |
| --- | --- | --- |
| Product copy | Slothtama or Sloth Desktop Pet | Slothy! in the desktop UI, notifications, issue template, docs and website |
| Technical name | `slothtama` | The private package uses `slothy`. The GitHub repository still uses `sapkan/SLOTHTAMA` pending owner action |
| Installers | Mixed previous prefixes | `Slothy-<version>-win-x64.exe`, `Slothy-<version>-mac-universal.dmg`, and `Slothy-<version>-linux-x64.AppImage` |
| Profile and backups | `Sloth Desktop Pet` directory, version 1 backup envelope and Recovery Codes | The app opens the exact same directory. Version 1 backup and report-attachment identifiers remain compatible |
| Login, update and reporting | Existing application identifier, signed update feed and opt-in reports | Original application and login identifier `com.slothdesktop.pet`, live GitHub endpoint retained, and renamed report display copy. Signed content and existing report formats remain compatible |
| Web demo | Temporary pet and `silent` setting | Temporary pet and `slothy-demo-muted`, with same-origin migration from the old setting. The demo has no IndexedDB save to migrate |
| Website | Distribution draft | Static landing page with real demo footage, on-demand interactive demo, release-aware downloads, legal drafts, and SEO and host metadata |

## Save proof

The app opens the old profile in place, so the entire save and Chromium storage stay together. This approach needs no file copy or migration marker. An isolated Linux test wrote a profile with the previous version and opened it with the renamed AppImage. The test compared the full identity and inspected the equipped outfit, inventory, bond, and save location. It also imported a backup from the previous version and restored the same identity from its Recovery Code. The checked-in `rename.test.js` independently exercises the pre-rename backup and Recovery Code with synthetic fixtures.

Use the `Slothy` filename on all installers. The local Linux build also launched from a shell-quoted path containing an exclamation mark. Native macOS bundle names and Windows paths containing an exclamation mark still need target-platform testing, so current build names omit it. A preference saved under one website origin cannot be read by another website origin.

## Name availability

| Check | Result |
| --- | --- |
| npm | The public `slothy@1.2.0` belongs to an unrelated image lazy-loading package. This app's package is private |
| GitHub | The current `sapkan/SLOTHTAMA` resolves. `sapkan/slothy` returned HTTP 404 before the rename. Availability is confirmed only when the owner completes the rename |
| Domain RDAP | `slothy.app` and `slothy.com` have registration records. The `slothy.pet` request returned HTTP 403, so its status is unknown |
| US App Store | The search returned *Slothy: Procrastination To Do* and *Slothy: 5 Senses Meditation*. The brief also flagged Apple’s SlothCreator sample |

Use **Slothy! desktop sloth pet** in search-facing copy, alongside phrases such as **desktop virtual pet** and **sloth desktop companion**. Have a human trademark attorney assess clearance before a public launch.

- [Slothy on npm](https://www.npmjs.com/package/slothy)
- [Slothy: Procrastination To Do](https://apps.apple.com/us/app/slothy-procrastination-to-do/id6760565326)
- [Slothy: 5 Senses Meditation](https://apps.apple.com/us/app/slothy-5-senses-meditation/id6450825947)

## Owner checklist

1. Confirm the repository rename and any account actions. On GitHub, open `sapkan/SLOTHTAMA`, go to **Settings → General → Repository name**, enter `slothy`, then choose **Rename**.
2. Run the commands below. GitHub documents redirects for repository and Git URLs after a rename. Verify both URLs after the change and keep the old name unused so its redirects continue to work. Check any external workflow references separately. [GitHub repository rename guidance](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)
3. Point the hosting project, package links, issue and release links, and release tools to the renamed repository. Update the GitHub provider setting and repository validation in `electron-builder.yml`, `release-updates.js`, and `tools/site-downloads.cjs`. Regenerate update metadata and test signed policies against the actual release before enabling updates.
4. Choose whether to retain `com.slothdesktop.pet`. If you want a new app ID, provide the organization or domain you control and approve the compatibility plan before changing it.
5. Follow the Cloudflare Pages steps in `site/README.md` to publish from `build/site`. Use the assigned HTTPS address or attach an owned domain. Review the draft legal pages, verify native Windows and macOS installers, and approve publishing a release. Then rebuild the site with `--latest` and run the live download checks.

```sh
git remote set-url origin https://github.com/sapkan/slothy.git
git ls-remote https://github.com/sapkan/slothy.git
git ls-remote https://github.com/sapkan/SLOTHTAMA.git
```
