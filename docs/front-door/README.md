# Pages incident
The public HTML matched the Electron root index byte for byte. Chromium showed a blank page, reported `petHost is not defined`, and logged one resource 404. The Electron renderer expects the desktop preload bridge. The static and Jekyll template workflows deployed the source tree from its root. The working deployment uploads only `build/site`, with the limited browser preview under `demo/`.

- [Before](before.png)
- [After the first corrected deployment](after-1280.png)
- [Corrected deployment run](https://github.com/sapkan/SLOTHTAMA/actions/runs/50597342880)

Linux Electron smoke testing passed care, try-on, backup restoration and hide-to-tray. The beta review added Electron captures of the desktop, floor, wall, ceiling, a simulated window ledge and the main dock panels. See the [follow-up incident and public checks](../PAGES-QA.md).

## Beta deployment

[Before the beta review](beta-before.png) the project root and the demo both served the same GitHub 404 page. Their captures had identical hashes. A fresh Actions deployment restored service. See [the incident notes](../PAGES-QA.md).

These captures show the public site serving the unsigned beta. The 360 px check used an iPhone user agent and a touch viewport. The 768 px check used dark mode. Larger views use Linux desktop Chromium. All four used reduced motion.

| Width | What to look for |
| --- | --- |
| [360 px](home-360.jpg) | Mobile desktop-app notice, copy link and stacked installer cards |
| [768 px](home-768.jpg) | Dark theme, media controls and SHA-256 text wrapping |
| [1280 px](home-1280.jpg) | Desktop layout, unsigned label and OS-specific action |
| [1920 px](home-1920.jpg) | Wide desktop tour, feature panels and FAQ |

The [limited browser demo](browser-demo.png) was captured separately at 1280 px. See [the verification report](../BETA-VERIFICATION.md) for the native desktop installers and browser results.
