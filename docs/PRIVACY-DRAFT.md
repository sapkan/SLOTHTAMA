# Slothy! privacy notice

**Draft for legal review.** The operator name, contact address, effective date, jurisdictions, and production hosting and service providers need owner confirmation before publication. The reporting descriptions below apply only to builds connected to the reporting service.

## Your sloth and the browser demo

The desktop app stores your sloth's identity, settings, inventory, notes, care history and recovery files in the app's data folder on your computer. It uses local files for saves and backups. It offers no account, cloud sync or payments. Virtual coins have no cash value. The browser demo uses local browser storage to remember your bond, outfit, sound preference and greeting. The Reset button clears the preview bond and outfit.

The desktop app can read display dimensions and, on supported desktop sessions, window bounds used for sloth movement. That observation happens locally. Optional diagnostics include display setup and a coarse save integrity result. They exclude the list of open windows and the contents of your save.

You can export a full sloth backup to a file you choose. A full backup may contain notes and other details you entered. Keep it private. A Recovery Code restores your sloth's base identity. Share either file or code only with someone you trust.

## Updates

A configured build may connect to the update host to retrieve release information and compatible signed updates. An update request includes ordinary connection information such as its source IP address in network transit. The updater uses the app version, content version and release channel to decide whether an update applies. The service does not receive your sloth backup through the updater.

## Problem reports

When you choose to send a problem report, the reporting service receives the description and app and content versions. The following additions are optional and have separate controls:

- A screenshot of the active Slothy! overlay window. You review it before attaching it. Check the image for notes, names and anything you want to keep private.
- Diagnostics such as OS and app versions, display configuration, recent redacted errors, and whether the app could verify its save.
- A sloth backup file you explicitly select to attach. This file can contain your sloth's full data, including notes and identity. A backup is optional.

The app attempts to remove common file paths and account names from diagnostic logs. Review your own description and any attachments for personal information. These files are for troubleshooting and support.

Opt-in automatic error reporting is off by default. If you enable it, the app can send redacted errors and diagnostic information for crashes and save or runtime failures. This includes app and content versions, the OS, display setup, and save integrity status. Screenshots and backups require separate attachment consent in the manual report form. Raw native crash dumps stay on your computer. The app may write native crash dumps locally when automatic reporting is enabled. A change to native dump collection takes effect on restart. You can turn off automatic reporting in Settings. Turning it off removes queued automatic reports on the device. A report already received by the service follows the retention described below.

When the network is unavailable, a queued report and its chosen attachments can remain on your device until the service accepts the report or the app discards a damaged or permanently rejected entry. The app retries delivery when possible.

## How submitted reports are handled

The service uses incoming connection information to limit abuse and estimate separate reporting sources. Different users may share a source, so that estimate is approximate. The service groups similar failures and uses the reports to investigate defects or respond to an issue.

The planned deployment retains reported details and the included attachments in private storage for up to 30 days. Confirm production retention, deletion schedules for service backups and host logs, support access, and rights-request processes before publication. Aggregate notices and public issue summaries may include severity, approximate count, app and content versions and a reference. Descriptions, diagnostics, screenshots and backup files remain in private report review.

## Children and contact

The operator must review eligibility, consent requirements and retention before making reporting available to children. Automatic reporting starts off for everyone. Any consent process required by applicable law must be confirmed before launch.

Privacy requests and questions go to **[operator contact to be confirmed before publication]**. The operator needs to confirm which laws apply and how users can exercise their rights.

## Optional Friends and Playdates

Friends starts off. When enabled, the separate Cloudflare Friends service receives your sloth’s name, worn items, fur and dye, a private device credential over HTTPS, and the actions needed to manage friendships and visits. It keeps a verifier for the credential, friend code, last contact time, friendship and block records, visit status and times, and shared bond progress in D1. Short-lived request counters use a daily digest of your network address to limit guessing. Cloudflare processes network requests. The service never needs your private notes or full save.

People you invite see your sloth’s name and appearance. Friends can see recent activity. Online means Slothy checked in recently. The app checks at launch, when you open Friends, during actions and about every five minutes. Turning Friends off stops checks and leaves friendships on file. Removing someone ends visits. Blocking prevents new requests from that code. Never share your backup or profile folder. An encrypted Friends credential in a backup needs access to the same operating system key store. Where secure storage is unavailable, Slothy uses a private local file and omits its key from exported backups.
