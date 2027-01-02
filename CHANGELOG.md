# Slothy! changelog

## 1.0.0-beta.10

- Optional Friends and Playdates. The install credential is stored with the operating system key store (macOS Keychain, Windows DPAPI, or a Linux secret service).
- On Linux, Friends requires gnome-keyring, kwallet, or another libsecret backend. On a system without one, Friends is unavailable.

## 1.0.0-beta.8

- Separate the name field from Rename and Cancel, and keep the editor reachable on short displays.
- Hide the smaller portrait alongside Slothy and restore both from the tray.
- Add more lifelike breathing, sleeping motion, fur shading and a saved size control.
- Add mix-and-match clothes, fur colors, preview backgrounds and named outfits.

## 1.0.0-beta.7

- The dock’s X closes it even when pinned or set to stay visible. Click the portrait to open it again.

## 1.0.0-beta.6

- Exercise the desktop dock with a pointer click in the packaged smoke test. Includes the beta 3 desktop changes.

## 1.0.0-beta.5

- The packaged Windows smoke test waits for Chromium to release its debugging port file. Includes the beta 3 desktop changes.

## 1.0.0-beta.4

- Build and verify installers on the current Windows, macOS, and Linux GitHub-hosted runners. Includes all beta 3 desktop changes.

## 1.0.0-beta.3

- Drag the portrait to a new spot or reset its position in Settings. The dock follows it and stays on screen.
- Hide Slothy and its portrait from the dock. Bring both back from the system tray.
- Redeem the Boutique test code for 3,000 coins. The coins are saved immediately.
- Includes the click-only dock and the personality variations from the beta 2 candidate.

## 1.0.0-beta.2

- Click or tap the portrait to open controls. Hovering leaves the dock closed, including while moving across other applications' tabs.
- Added 48 slow pose variations selected from the pet's DNA traits. Recent-action memory, family spacing and individual cooldowns prevent repetitive sequences.
- Spontaneous dances are spaced at least three minutes apart. Grooming pauses last at least three minutes, with longer gaps before asking for attention.

## Unreleased

- Light follows each limb, with soft shadows at planted claws, finer facial detail and a lighter coat on lower-powered devices.
- Taps, double taps and reaching paws get different slow reactions. Sound starts muted. A hidden preview pauses its animation.
- The desktop tour has a new illustrated layout. The browser preview has clearer touch controls and a fallback still if drawing stops.
- The desktop smoke test waits for painted frames before measuring timing.

## 1.0.0-beta.1

An unsigned desktop test build. Stable promotion, code signing, notarization and legal approval remain separate owner decisions.

### Your sloth

- A save that fails just after the journal rename gets another disk check. If the new state cannot be verified, the app pauses writes to protect your progress.
- Corrupt profiles enter recovery instead of being replaced by stale migration files. Import validates stored personalities and archived sloths.
- Claws stay planted during window turns. After a monitor shrinks, the sloth returns to the visible work area on the first frame.
- The tray, installer and website icons now use the upper-left portrait. The habitat has a new original SVG landscape.

### Updates and delivery

- A withdrawn content update rolls back during its trial. All current displays must be ready before the app accepts the new version.
- The website includes an Electron tour, a screenshot gallery, a fallback still for the limited demo and an explicit unsigned beta label.
- The native packaging workflow checks the overlay, the dock and an existing profile. The Pages workflow checks the published landing page and demo after deployment.
- The desktop profile folder, application ID, Recovery Code and backup format remain compatible with the earlier app.
