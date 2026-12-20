# Pages incident
The public HTML matched the Electron root index byte for byte. Chromium showed a blank page, reported `petHost is not defined`, and logged one resource 404. The Electron renderer expects the desktop preload bridge. The static and Jekyll template workflows deployed the source tree from its root. The working deployment uploads only `build/site`, with the limited browser preview under `demo/`.

- [Before](before.png)
- [After the first corrected deployment](after-1280.png)
- [Corrected deployment run](https://github.com/sapkan/SLOTHTAMA/actions/runs/50597342880)

Linux Electron smoke testing passed care, try-on, backup restoration and hide-to-tray. The beta review added Electron captures of the desktop, floor, wall, ceiling, a simulated window ledge and the main dock panels. See the [follow-up incident and public checks](../PAGES-QA.md).
