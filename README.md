# Feeder Schedule Card

Development preview of a standalone Home Assistant dashboard card. No cloud service or additional runtime integration is required.

## Try the offline preview

Download `feeder-schedule-card-preview.html` from a published [release](https://github.com/BartMaeghs/ha-feeder-schedule-card/releases) and open it directly in a browser. It contains the same compiled card and a simulated Home Assistant environment. It requires no installation or network connection and cannot dispense actual food. Before the first release, the preview is available from successful CI runs.

## Before testing on Home Assistant

This is alpha software, not yet hardware-validated. Select a **dummy number entity first** using the card editor. Do not select a live feeder until native scheduling, permissions, restart recovery and hardware behaviour have been verified.

### Installation via HACS (once a public release exists)

1. Open HACS, choose **Custom repositories**, and add `https://github.com/BartMaeghs/ha-feeder-schedule-card` with category **Dashboard**.
2. Download a published version of Feeder Schedule Card. Enable pre-release versions if installing an alpha.
3. Refresh the dashboard and add Feeder Schedule Card in the card editor (or use `type: custom:feeder-schedule-card` in a manual card).
4. Select the dummy feeder and follow the setup instructions below.

HACS installs the compiled JavaScript from the release; no separate integration, npm installation or source files are required. The default branch is not offered as an installable version.

### Manual development installation

Before the repository has a public release, download `feeder-schedule-card.js` from a successful Actions run and register it as a JavaScript module dashboard resource. Add `type: custom:feeder-schedule-card` and select the dummy feeder.

An administrator selects Set up and confirms the warning. **Disable any previous feeding automation for the selected feeder first.** Setup creates one native input_text helper (255 characters) and one native time-pattern automation. It starts with an empty schedule; it never imports an old automation or silently reactivates a non-empty orphaned schedule. A normal user with entity control permissions can edit the helper and issue manual commands. Admin access is required to inspect automation configuration.

## Behaviour and limitations

- 18 rows, 1–5 portions within the number entity's range, 24-hour local time. No duplicate active times.
- The automation validates the entire schedule, skips invalid/unavailable data, and ignores manual automation execution. A repeated DST hour uses the first occurrence; nonexistent times in spring and times missed while Home Assistant is stopped are skipped, not caught up. Native execution still needs integration testing.
- Schedule writes are serialized within one page and across same-origin tabs when Web Locks are supported. Conflicts are checked before and after the write. Independent devices do not have atomic compare-and-swap; simultaneous edits may still overwrite each other. Use one editor at a time.
- The text helper uses Home Assistant state restoration. A sudden outage can lose recent state. Verify the schedule after restarting or restoring a backup. A browser save is not proof of durable disk persistence.
- Avoid renaming or deleting managed entities, changing their configuration, or changing the feeder's entity ID. The card identifies managed entities using a stable feeder-derived ID and helper name; the administrator checks the automation definition on load. Do not automatically overwrite a modified automation. The original managed automation stays in HA if a card is removed or switched to another feeder.
- Manual feed sends a single service request. A connection error can mean its outcome is unknown. Check the physical feeder before retrying. Service acceptance is not proof of food dispensing.
- A failed schedule save is shown in the card. On dashboard removal a pending save is attempted and a failure raises a HA notification; closing a tab or abrupt power/network loss cannot guarantee delivery. Check the stored schedule.
- Never expose the preview to a real feeder; the simulator cannot execute Home Assistant's actual Jinja or verify authorization.

## Development

See [preview/README.md](preview/README.md). Run `npm ci`, `npx playwright install chromium`, `npm test`, `npm run test:e2e`, and `npm run test:visual` (Ubuntu 24.04 for matching visual baselines). CI uploads the standalone JavaScript and offline HTML after checks pass.

Source modules separate schedule encoding, automation generation, provisioning, storage, rendering, dialogs and the configuration editor. The original prototype is retained in Git history, not in the active source tree.

## Releasing

The root `hacs.json` declares the exact JavaScript release filename. Normal CI validates the manifest, package/lockfile versions, compiled bundle and preview before browser tests.

Before the first release, merge the approved changes to main, make the repository public and add relevant GitHub topics (for example `home-assistant`, `hacs` and `lovelace`). The repository must have a description, README and enabled issues. No release is created merely by pushing to develop or main.

To publish, create and push a version tag matching `package.json` and `package-lock.json` on a commit contained in main, e.g. `v0.1.0-alpha.1`. The Release workflow checks those prerequisites, runs all tests against the tag, then publishes `dist/feeder-schedule-card.js` and `dist-preview/feeder-schedule-card-preview.html` as separate GitHub release assets. HACS selects only the JavaScript file named in `hacs.json`; the HTML is an optional offline demonstration. Tags with a pre-release suffix are published as pre-releases. The workflow never overwrites existing releases.

The official HACS validator runs after publication because it needs a public repository and a downloadable release asset. If validation fails, investigate before recommending installation; the release already exists. Re-run the failed validation job separately rather than recreating the release. A successful validator is not a substitute for live Home Assistant integration testing.
