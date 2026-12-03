# Architecture and limitations

## Runtime design

The custom dashboard card is a standalone browser module. An administrator provisions two native Home Assistant entities for each feeder: an `input_text` helper and a time-pattern automation. The browser does not need to remain open for scheduled execution.

```mermaid
flowchart TD
    Card[Dashboard card] -->|Save schedule| Helper[Native input_text helper]
    Timer[Native time-pattern automation] -->|Read and validate each minute| Helper
    Timer -->|Matching enabled time| Feeder[Feeder number entity]
    Card -->|Confirmed manual command| Feeder
```

The helper stores compact JSON such as `[["07:00",2,1],["18:00",2,0]]`. Each row contains a local HH:MM time, an integer portion count and an enabled flag (1 or 0). The 255-character helper supports up to 18 entries. Active duplicate times are rejected.

The automation reads the helper once per invocation and validates the whole schedule, the available number entity, and its current capabilities before issuing a single `number.set_value` command for a matching enabled time. It is designed to ignore direct manual automation runs, skip invalid data and exclude the second occurrence of a repeated daylight-saving hour. Nonexistent spring times and times missed while Home Assistant is stopped are not caught up. Native execution has not yet been integration-tested.

## Source layout

| Module | Responsibility |
| --- | --- |
| `src/card.mjs` | Card state, lifecycle, save orchestration and user actions |
| `src/card-view.mjs`, `src/card-style.mjs`, `src/dialogs.mjs` | Rendering, styles and modal controls |
| `src/editor.mjs` | Visual dashboard configuration editor |
| `src/schedule.mjs`, `src/constants.mjs` | Schedule encoding, validation and shared limits |
| `src/automation.mjs` | Native automation generation |
| `src/provisioning.mjs`, `src/identity.mjs` | Managed entity identity, setup and integrity checks |
| `src/storage.mjs`, `src/operation-lock.mjs` | Verified writes and local concurrency control |
| `src/icons.mjs`, `src/utils.mjs` | Shared rendering and utility functions |
| `preview/` | Offline simulation and preview application |
| `tests/` | Unit, build, browser and visual regression suites |

## Persistence and concurrency

Writes are serialized in one page and across same-origin tabs when Web Locks are available. The card reads the stored value before writing, rejects conflicting values, and verifies the result. Independent devices do not have atomic compare-and-swap; simultaneous edits can still overwrite one another. Use one editor at a time.

The helper uses Home Assistant state restoration, not a separate durable database. Sudden outages may lose recent state. Check schedules after restart or backup restore. A successful browser save is not proof of durable disk persistence.

A failed save is displayed in the card. Capability loss during the debounce period preserves the unsaved edits; retry becomes available when the capabilities recover. Dashboard removal attempts a pending save and reports failure with a Home Assistant notification. Browser shutdown and abrupt power or network loss cannot guarantee delivery.

## Managed entities and permissions

Setup derives a stable identity from the feeder entity ID, checks for existing managed entities, creates missing components only when safe, and does not overwrite a modified automation or reactivate a non-empty orphaned schedule. The card discovers its helper by friendly name and its automation by ID. Administrators verify the stored automation definition when loading the schedule.

Do not rename managed helpers, change feeder entity IDs, delete managed entities, or edit the generated automation by hand. Removing a card or switching it to another feeder leaves the original managed automation active. Disable the old schedule deliberately if it is no longer wanted.

Administrator access is required for provisioning and reading automation configuration. Routine editing and manual feeding are intended to work with normal entity-control permissions. Actual Home Assistant authorization still needs verification.

## Manual commands and safety

Manual feeding sends a single service request after confirmation. The card does not automatically retry uncertain requests; an error can occur after the feeder has received the command. Verify physical dispensing before retrying. Do not rely on a successful service response as proof of dispensing.

The simulator cannot execute native Home Assistant Jinja templates, time triggers, real authorization policies or device commands. Live dummy-entity integration, restart and hardware testing remain necessary.
