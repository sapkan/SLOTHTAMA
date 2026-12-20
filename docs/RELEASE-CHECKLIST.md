# SlothTama release checklist

## Owner decisions and services

| Need | Owner action | Cost evidence |
| --- | --- | --- |
| GitHub repository and beta publication | Confirm repository access, Actions permissions and the owner-controlled publishing environment. Review beta artifacts and checks before approving any release or promotion. | Standard hosted runners for public repositories are free under the current GitHub Actions rules. Private usage and larger runners have separate billing. [GitHub billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |
| Windows signing | Enroll for an eligible Azure Artifact Signing profile or purchase an accepted signing certificate. Confirm identity validation and publisher name before configuring GitHub Secrets. | Azure lists a Basic plan at US$9.99 per month in displayed US regions. Confirm region, billing currency and allowances in the portal. Certificate pricing and requirements depend on issuer. [Azure pricing](https://azure.microsoft.com/en-us/pricing/details/artifact-signing/) |
| macOS signing and notarization | Enroll in Apple Developer Program, obtain a Developer ID Application certificate, and provision notarization credentials. Confirm membership, Team ID and signing authority. | Apple lists US$99 per membership year or local equivalent where available. [Apple Developer Program](https://developer.apple.com/programs/whats-included/) |
| Update trust and hosting | Hold and back up the private signing key offline, put the production signing credential in protected CI and build the public key into the shell. Assign a public HTTPS host for signed release policy and content. Confirm the stable and beta publishing gates. | Hosting, storage and bandwidth costs depend on provider and traffic. |
| Reporting service | Choose the reporting host, private review access, issue repository and notification destination. Confirm retention, rate limits, server credentials and child privacy review. | Confirm provider pricing when choosing a host. The default build includes no service access. |
| Asset and legal review | Confirm the rights and license of the project's code, icon and art. Approve any additional package, font, texture, asset or sound. Obtain legal review for the privacy and terms drafts, especially reporting for children and the associated hosting and retention. | Third-party rights, professional review and operational costs vary. |

Use [THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md) for unresolved grants. Resolve the tray icon and its derivatives before the first public artifact.

## Verify staged installers on real systems

- [ ] Install the exact downloaded Windows artifact as a standard user. Inspect the publisher and signature, then launch from Start. Test transparent overlays, inactive click-through, tray open and quit, single instance, and launch at login after signing out and back in. Repeat with scaled monitors at 100% and 150% and test switching the sloth before disconnecting a secondary display. Confirm window-aware behavior and safe desktop fallback with the optional native module unavailable.
- [ ] On Apple silicon **and** Intel Macs, install the same universal DMG from a downloaded copy and move it to Applications. Verify both architectures, Developer ID signatures, Gatekeeper, and the notarization staple. Test menu-bar item, launch at login, Spaces and Retina/non-Retina display switching. Test when OS window visibility permissions are denied.
- [ ] On an X11 Linux desktop, run the actual AppImage and verify tray integration, click-through, launch at login, high DPI and display resize. On a Wayland desktop, confirm the limitation notice and the behavior with XWayland available. Test recovery guidance with XWayland unavailable and the fallback when the window enumeration helpers are absent.
- [ ] On every platform check first-run tray and hover instructions, interactions and sound, wardrobe assets and optional clips, offline behavior, and close-to-tray. Use an isolated profile for destructive tests. Export and import a full backup and verify a source-build profile still uses the same application data after installing the signed app.

## Verify updates and reporting

- [ ] Offer a signed beta N+1 content bundle to beta N and check range compatibility, rollout, the disabled setting, the critical update explanation, and successful reload during safe idle. Confirm placement and behavior restore without changing the saved identity. Exercise explicit update and requests during a drag, editing, modal dialog and pinned dock.
- [ ] Interrupt a download and test altered hashes, wrong signatures, invalid paths, low disk space, missing network and a crash loop. Check old content remains usable and the store falls back after an unhealthy activation. Compare supported legacy save fixtures.
- [ ] Exercise signed shell N-to-N+1 from the real installer on each supported target. Check install on quit or explicit restart, wrong publisher rejection and intact local profile. A macOS distribution also needs the update ZIP required by the updater.
- [ ] In a private report environment, confirm automatic capture defaults off and responds to consent changes. Test redaction, manual diagnostics opt-in, screenshot review and explicit backup selection. Check offline retry, rate limits, dedupe, reporting counts, private access and deletion, and the weekly summary. Review what GitHub issues and notifications expose.
- [ ] Confirm the landing page and browser demo load in current desktop browsers. Enter approved versioned download URLs in the landing-page manifest and compare all three linked artifacts with the verified build output.

## Approval and launch

1. Confirm all artifact checks, notices, draft updates and accepted gaps with the repository owner.
2. Open an approved beta PR or use the owner-approved beta release workflow. Keep private signing material in the owner's controlled systems and GitHub Secrets.
3. Verify the exact uploaded beta artifacts and update policy with test machines. The owner approves any promotion to stable and the public download links.
4. Document the rollback and last known good version. Monitor aggregate bug reports and keep private report details restricted.

The current release still needs real Windows and macOS installation checks, credentialed signing and notarization, production update and report endpoints, and rights confirmation for the tray artwork. Wayland and missing tray integrations vary by compositor. Headless browser tests and virtual X11 checks cannot establish native OS behavior.
