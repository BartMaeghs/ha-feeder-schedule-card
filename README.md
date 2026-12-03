# Feeder Schedule Card

Development preview of a standalone Home Assistant dashboard card. No cloud service or additional runtime integration is required.

## Before testing on Home Assistant

This is an alpha build, not a released or hardware-validated integration. Download the JavaScript artifact from a successful Actions run, serve it as a dashboard module resource, and add a custom card with type `custom:feeder-schedule-card`. Select a **dummy number entity first** using the card editor. Do not select a live feeder until native scheduling, permissions, restart recovery and hardware behaviour have been verified.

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
