# SLOTHTAMA private reporting inbox

The desktop app keeps manual reports in its local queue until the configured HTTPS endpoint acknowledges storage. A manual report supplies the description and app/content versions. The owner can enable optional history and platform diagnostics, a reviewed screenshot, or a specifically selected `.sloth` backup. Automatic reporting starts off. Opting out clears pending automatic entries and attempts to cancel any automatic send in progress. Accepted reports are subject to server retention. The shell can continue with reporting disabled by leaving its public report endpoint blank.

The standalone inbox accepts reports on `POST /v1/reports`. It returns HTTP 202 after SQLite commits the report, even if notification delivery is temporarily down. It uses the Node.js 24 SQLite module and a private persistent directory. It bounds request size, concurrent uploads, inbox capacity and request rate. A repeated report ID keeps the original record. Similar symptoms in the same build are grouped with an anonymized reference. The affected user count is an estimate from distinct network sources observed in memory. Shared networks and restarts can undercount. The request source is processed transiently for rate limiting and estimating counts. No client ID or network address is written to SQLite or sent to a provider.

Discord and GitHub receive aggregate severity, report count, the affected-user estimate, app/content versions and a reference. The private inbox stores the redacted description and any explicitly chosen attachments for up to 30 days. The operator views attachments from the private host only. The app and server redact recognizable paths, account labels, email addresses, links and credential patterns from text. Free-form text and pixels can still reveal personal data, so review the form and screenshot before sending. For public hosting, set up a private disk and retention for backups of the inbox too. Review proxy logging so request bodies and source IPs stay out of persistent access logs.

## Configure and start

1. On a machine with Node.js 24, create a private data directory. Set `SLOTH_REPORT_DIRECTORY` to its absolute path and `SLOTH_REPORT_PORT` if the default port 8787 is in use. Run the process as an unprivileged service user. Use a periodic process supervisor so the inbox and worker stay active. The database is local to one inbox instance.
2. Terminate TLS on the owner’s reverse proxy and forward only `/v1/reports` and optionally `/health` to the loopback listener. Set a 14 MiB request size limit. For per-network rate and counts behind a proxy, set `SLOTH_REPORT_TRUSTED_PROXY` to the exact peer address the listener sees (typically `127.0.0.1`). Configure that proxy to overwrite `X-Real-IP` with the original peer address. Use neither client-controlled forwarding headers nor a globally reachable plain HTTP port.
3. To receive Discord summaries and the weekly digest, create an incoming webhook on a private owner channel and inject its URL into the server-only `SLOTH_DISCORD_WEBHOOK` environment variable. For GitHub Issues, select a repository and create a narrowly scoped GitHub credential with **Issues: write** on that repository. Inject its name as `SLOTH_ISSUE_REPO` and the credential as `SLOTH_ISSUE_TOKEN`. Keep both credentials in the deployment secret store. The app needs only the public reporting endpoint. [Discord webhooks](https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks) · [GitHub token permissions](https://docs.github.com/en/rest/issues/issues#create-an-issue)
4. Configure the HTTPS report endpoint in the shell’s public release settings and enable reporting only for the intended channel. When running a beta, submit a dummy report with no confidential text or attachments. Check the private receipt, grouped issue and notification independently. Delivery retries every minute. The weekly digest summarizes the previous UTC week on the first maintenance pass of a new week. A provider failure can delay delivery, and a process exit after provider acceptance may duplicate a notification.

```sh
node reporting/server.js
curl --fail http://127.0.0.1:8787/health
```

### Owner-only review

Run these commands on the reporting host with `SLOTH_REPORT_DIRECTORY` set. Use the reference from a notification, then the full report ID returned by the list. Owner review of a backup can expose all data it contains. Extract only to a private destination.

```sh
node reporting/review.cjs list
node reporting/review.cjs list REFERENCE
node reporting/review.cjs show REPORT_ID
node reporting/review.cjs screenshot REPORT_ID reviewed.png
node reporting/review.cjs backup REPORT_ID reviewed.sloth
```

The SQLite-backed inbox caps retained storage at 500 reports and approximately 128 MiB of report payloads. Move toward hosted storage and a separate worker if the beta exceeds those limits. Normal maintenance removes entries after 30 days. The client limits pending reports to 20 entries and 32 MiB. It retries network and transient server failures with backoff. An irrecoverably damaged or rejected report is removed and reflected in reporting status.

## Choosing between this inbox and a managed service

Use this inbox for the beta. It keeps attachments private, needs only a small Linux host and lets the owner review data before forwarding anything. The owner will operate TLS, retention and abuse controls. There is no subscription for the included server code. Actual hosting costs depend on the host, storage and traffic. Live hosting and notification delivery have not been verified here.

A managed Electron SDK such as Sentry can provide symbolicated native crashes, issue grouping and operational dashboards with less server maintenance. It introduces an external processor, usage-based limits, and extra work to align screenshot and backup flows with app consent. Evaluate a separate Electron project and disable its default capture or PII collection until the user opts in. Confirm current pricing and regional terms with the provider. [Sentry Electron SDK](https://docs.sentry.io/platforms/javascript/guides/electron/) · [Sentry plans](https://sentry.io/pricing/)

Keep automatic reporting off by default and have a human review age-related consent, retention and provider terms before a public release.

## Local verification

```sh
node --test problem-reports.test.js reporting/server.test.js
```

The tests use private temporary directories, a loopback HTTP receiver and stubbed provider responses. They exercise consent defaults, offline recovery, redaction, retry, idempotent submission, rate limits, weekly grouping and private attachment expiry.
