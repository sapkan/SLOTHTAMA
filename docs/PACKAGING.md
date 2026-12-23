# Packaging Slothy!

Electron-builder produces NSIS installers, universal macOS disk images and Linux AppImages in this repository. It also writes the installer metadata used by electron-updater. The app ID is `com.slothdesktop.pet`. The packaged filename is Slothy. Electron explicitly uses the original `Sloth Desktop Pet` profile directory. The Windows uninstaller preserves that directory.

## Build locally

Use Node.js 24 on the OS you are building for. Start with the committed lockfile.

```sh
npm ci --ignore-scripts
node packaging/native.cjs
npm test
npm run pack
```

On Windows the native helper checks the pinned SHA-256 of the upstream x64 N-API archive before extracting and loading the binding. Build on the host that matches the target.

| Host | Command | Expected artifacts in `dist/` |
| --- | --- | --- |
| Windows x64 | `npm run dist:win` | NSIS EXE, block map, updater metadata |
| macOS | `npm run dist:mac` | Universal DMG and ZIP, block map, updater metadata |
| Linux x64 | `npm run dist:linux` | AppImage and updater metadata |

On Windows, the upstream installer prepares a version 9 Node-API x64 binding. That binding uses the stable Node-API interface across Node and Electron. On macOS, the optional package includes a universal executable. The app archive unpacks both binaries so Electron can execute them. CI checks the Windows binding and uses `lipo` to verify that both the Mac app and its window helper contain x64 and arm64 code. Linux X11 window detection uses `xprop` and `xwininfo`, usually provided by `x11-utils`.

The build hook checks that UI, updater, tray and habitat assets are present in the application archive. CI launches the Linux AppImage under Xvfb with an isolated user-data directory. Test the installer and overlay on real Windows and Mac machines before promotion. The [Electron-builder docs](https://www.electron.build/) describe supported host and toolchain combinations.

## Signing and publication

On the unsigned beta path, macOS uses a local ad hoc signature for Apple silicon. It provides no publisher assurance or notarization. Windows installers are unsigned. The workflow exercises the Linux AppImage, the app inside the mounted DMG and the installed Windows app against a pre-rename profile.

A manual run of **Distribution candidates** builds unsigned artifacts. By default it stops after testing. With explicit owner approval, select **main**, **beta** and **Publish this unsigned beta**. The publication job requires a beta version, a new tag, the current main commit and all three passing package jobs. It checks the size and SHA-256 of all three installers and the checksum file on a draft before publishing the prerelease to repository members. It never marks a beta as latest. After publication, generate and commit the download manifest as described in [DEPLOY.md](DEPLOY.md), then verify the live downloads.

A version tag of the form `v1.2.3-beta.1` or `v1.2.3` must match the version in `package.json`. After all three package jobs pass, tagged builds create a draft, verify uploaded sizes and SHA-256 digests, and publish it. Beta tags publish a prerelease, never the latest stable release. Create a tag only when publication is authorized. Published release assets cannot be replaced by this workflow.

Before a signed tag build, create GitHub environments named `distribution-signing` (tags) and `distribution-check` (manual builds). Limit them to approved release references and add required reviewers where available. Put signing credentials in the signing environment secrets. Set its variable `SLOTH_SIGN_TAGS` to `true` when all signing credentials are ready. A tagged signing run requires both sets of credentials. Temporary Apple key material lives in the runner's private temporary directory and is removed at the end of the step. [GitHub environment access controls](https://docs.github.com/actions/deployment/targeting-different-environments/managing-environments-for-deployment)

### Windows with Azure Artifact Signing

1. Confirm Public Trust eligibility and pricing for your Azure subscription and region, then create an Artifact Signing account and complete identity validation. Create a Public Trust certificate profile and copy the region endpoint for your account. Individual eligibility differs from organization eligibility. [Artifact Signing setup and region table](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart)
2. Create a Microsoft Entra application and assign its service principal the **Artifact Signing Certificate Profile Signer** role, scoped to the certificate profile. Create an expiring client secret and schedule rotation. [Microsoft signing integrations and role requirements](https://learn.microsoft.com/en-us/azure/artifact-signing/how-to-signing-integrations)
3. In the GitHub signing environment, configure these secrets.

   - `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, and `AZURE_CLIENT_SECRET`
   - `SLOTH_AZURE_SIGN_ENDPOINT`, `SLOTH_AZURE_SIGN_ACCOUNT`, and `SLOTH_AZURE_SIGN_PROFILE`

4. Add the environment variable `SLOTH_WIN_PUBLISHER` with the certificate publisher name as issued. CI signs the installer and application, then checks that Windows recognizes both Authenticode signatures as valid. Confirm the installer publisher and test a signed update on Windows.

Microsoft lists Basic and Premium plans with monthly quotas of 5,000 and 100,000 signatures respectively. The public pricing page returned no numeric base prices in this environment. Use the quote shown for your subscription before ordering. [Microsoft pricing](https://azure.microsoft.com/en-us/pricing/details/artifact-signing/)

### macOS Developer ID and notarization

1. Enroll in the Apple Developer Program. Apple lists **US\$99 per membership year** with regional pricing. Use your enrolled team for Developer ID and notarization. [Apple enrollment and fee](https://developer.apple.com/programs/enroll/)
2. As the Account Holder, create a **Developer ID Application** certificate for the team from a certificate signing request. Install it in your login Keychain and export that identity and its private key as a password-protected `.p12`. Put the Base64 P12 and its password into signing environment secrets `MAC_DEVELOPER_ID_P12` and `MAC_DEVELOPER_ID_PASSWORD`. [Apple Developer ID certificate instructions](https://developer.apple.com/help/account/create-certificates/create-developer-id-certificates/)
3. In App Store Connect, request API access if needed and create a team API key with a role authorized for notarization. Save the downloaded `.p8` as signing environment secret `APPLE_API_KEY_P8` and its ID and issuer as `APPLE_API_KEY_ID` and `APPLE_API_ISSUER`. Apple documents API key credentials for `notarytool`. Check the team's role and submission access before relying on CI. [Apple's notarization workflow](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow)
4. Verify the stapled, signed app with the workflow and then mount the signed DMG on both Mac architectures. Check Gatekeeper from a fresh download. The universal ZIP supports background shell updates after promotion.

Both signing paths need accounts and credentials provided by the release owner. This checkout contains only configuration and the unsigned workflow. Local packaging without signing credentials works by default.

### Public configuration

Use environment-specific GitHub configuration variables for `SLOTH_UPDATE_PUBLIC_KEY` (only the Ed25519 public PEM), `SLOTH_UPDATE_FEED_URL` and `SLOTH_REPORT_URL`. The two URLs are public service endpoints. Keep tokens, private keys and any forwarding webhook credentials out of them. Leave unconfigured features blank. The workflow enables shell updates only for a signing run with a configured public trust root and feed. Linux updates depend on the AppImage digest in signed update policy. Test a candidate from the matching beta channel before publishing the stable draft.

## Packaged smoke checklist

- Launch the fresh candidate. Verify that the tray icon appears, the hint explains the click-to-open dock, and a click through a clear desktop area reaches the app underneath.
- Move the pet via the tray to another monitor, including asymmetric positions and different scaling. Disconnect that monitor and verify it returns to the primary work area.
- Toggle **Launch at login**, sign out and back in, then toggle it off and repeat. Verify that closing the overlay hides it and that the tray can bring it back.
- Quit the previous version and start the candidate. Verify that the companion's ID, coat, outfits, bond and placements match the original save. Check that installer removal keeps the profile.
- On Wayland, verify the first-run limitation notice. Test ordinary perimeter patrol under Xwayland and window-aware patrol under X11.
- Confirm release signatures, macOS notarization and both architectures. Test a staged update and rollback with an isolated test pet before promotion.
