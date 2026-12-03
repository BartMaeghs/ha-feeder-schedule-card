# Feeder Schedule Card

[![CI](https://github.com/BartMaeghs/ha-feeder-schedule-card/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/BartMaeghs/ha-feeder-schedule-card/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/BartMaeghs/ha-feeder-schedule-card?include_prereleases)](https://github.com/BartMaeghs/ha-feeder-schedule-card/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![HACS: Custom repository](https://img.shields.io/badge/HACS-custom%20repository-blue)](#installation)

A standalone Home Assistant dashboard card for scheduling automatic pet feedings and dispensing portions manually. Edit meals directly from your dashboard without having to edit automations or manage individual time helpers.

<p align="center">
  <img src="tests/visual/baselines/default-390-light.png" width="320" alt="Feeder Schedule Card in light mode">
  <img src="tests/visual/baselines/default-390-dark.png" width="320" alt="Feeder Schedule Card in dark mode">
</p>

**[Try the interactive offline preview](https://github.com/BartMaeghs/ha-feeder-schedule-card/releases)** · [Installation](#installation) · [Configuration](#configuration) · [Troubleshooting](#troubleshooting)

> [!WARNING]
> **Alpha software.** The interface has been tested with a simulator, but live Home Assistant scheduling, permissions, restart recovery and physical feeder behaviour have not yet been verified. Start with a dummy number entity. Do not rely on this card for unattended feeding until you have tested your installation.

## Features

- Up to 18 daily feeding times with individual portion counts and on/off switches.
- Scrollable 24-hour time picker and chronological sorting.
- Automatic saving, with error recovery and conflict detection.
- Manual feeding with a confirmation dialog.
- One-time administrator setup that creates the required native helper and automation.
- Schedule editing and manual feeding by non-admin users with appropriate entity permissions.
- Responsive layout, touch controls and light/dark theme support.
- Scheduling runs in Home Assistant, not in an open browser tab. No additional runtime integration or cloud service is required by the card.

<p align="center">
  <img src="tests/visual/baselines/time-picker-320-light.png" width="260" alt="Time selection dialog with hour and minute wheels">
  <img src="tests/visual/baselines/manual-dialog-320-dark.png" width="260" alt="Manual feeding confirmation dialog">
</p>

## Try it without installing

Download **`feeder-schedule-card-preview.html`** from the [releases page](https://github.com/BartMaeghs/ha-feeder-schedule-card/releases) and open it directly in a browser. The preview includes the actual production card and an isolated, simulated Home Assistant environment. It requires no network connection, login or installation and cannot dispense actual food. Changes reset on reload.

Before the first published release, both the preview and the JavaScript bundle are available from successful [CI runs](https://github.com/BartMaeghs/ha-feeder-schedule-card/actions/workflows/ci.yml).

## Requirements

- Home Assistant with a dashboard and an administrator account for initial setup.
- A feeder already exposed as a writable `number.*` entity where setting the value dispenses the specified number of portions. Merely changing a configuration number is not sufficient.
- An integer minimum and a step of 1, with a supported portion range intersecting 1–5. The card respects the entity's minimum and maximum within those limits.

The card does not pair feeders or replace their existing device integration. Compatibility is determined by the entity's behaviour rather than the brand. No minimum Home Assistant version or verified hardware compatibility list has been established yet.

## Installation

### HACS

Once a public release is available:

1. Open HACS and select **Custom repositories** from the menu.
2. Add `https://github.com/BartMaeghs/ha-feeder-schedule-card` as a **Dashboard** repository.
3. Find Feeder Schedule Card and download a published version. Enable pre-releases if necessary to select an alpha version.
4. Refresh the browser, then add the card to your dashboard.

This is a custom HACS repository, not a listing in the default HACS catalogue. HACS installs the compiled JavaScript asset; the HTML preview is optional.

### Manual installation

1. Download `feeder-schedule-card.js` from a [release](https://github.com/BartMaeghs/ha-feeder-schedule-card/releases) or successful CI run.
2. Place it in the `www/` folder next to Home Assistant's `configuration.yaml`. Restart Home Assistant if you have just created that folder.
3. Go to **Settings → Dashboards → Resources** (in the menu) and add `/local/feeder-schedule-card.js` as a **JavaScript module**.
4. Refresh your browser.

For YAML-managed resources, follow the [Home Assistant resource registration documentation](https://contributors.home-assistant.io/frontend/custom-ui/resources/). Do not register both a manually installed and a HACS-installed copy.

## Configuration

### Add the card

Edit your dashboard, select **Add card**, search for **Feeder Schedule Card**, and choose a title and your dummy feeder entity in the visual editor. Alternatively, add a manual card:

```yaml
type: custom:feeder-schedule-card
title: Cat feeder
feeder: number.test_feeder
```

| Option | Required | Description |
| --- | --- | --- |
| `type` | Yes | `custom:feeder-schedule-card` |
| `title` | No | Card heading; defaults to Cat feeder. |
| `feeder` | Yes | Entity ID of the number entity that dispenses portions. |

### First-time setup

1. Save the dashboard configuration and open it as an administrator.
2. Make sure no other feeding schedule targets the selected entity. **Disable any previous feeding automation for that entity before setup.** When using a separate dummy entity, leave the real feeder's existing automation alone.
3. Select **Set up** and confirm the warning. The card creates one native text helper and one scheduling automation.
4. Add a feeding time, select the desired time and portions, and verify the schedule is saved.

Setup starts with an empty schedule; previous feeding automations are not imported. Other users with the necessary entity permissions can then use the card without editing the dashboard or automation configuration.

## Using the card

Select a time to open the hour and minute wheels. Use the minus and plus buttons to change portions, the switch to enable or disable a meal, and the trash icon to remove it. Changes are saved automatically. New entries start at 00:00 with the minimum supported portion count and are enabled by default; change or disable an active midnight entry before adding another.

To dispense food manually, select the portion count, choose **Feed now**, and confirm. A sent command does not prove that the feeder physically dispensed food.

## Important information

- Keep Home Assistant running for scheduled meals. Missed times are not caught up; daylight-saving times that occur twice are intended to run only on the first occurrence.
- Check any save error, disabled automation warning or portion-range warning before relying on the schedule. If a feeding command's outcome is unknown, check the physical feeder before retrying.
- Edit the schedule from one device at a time. Conflict checks cannot make writes from independent devices atomic.
- Verify stored schedules after a restart, sudden power loss or backup restore. Recent changes may not survive an abrupt outage.
- Do not rename or manually edit the managed helper or automation. Removing the card, uninstalling its resource or selecting another feeder does **not** disable existing feeding schedules.

See [architecture and limitations](docs/architecture.md) for implementation details.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Card not found | Verify the dashboard JavaScript resource is loaded, then refresh the browser. For manual updates, a version query parameter can bypass a cached copy. |
| Setup is unavailable | Use an administrator account and select a compatible number entity. |
| Setup reports missing or conflicting managed entities | Check the existing helper and automation in Home Assistant. Do not recreate or overwrite them without reviewing the stored schedule. |
| Schedule was not saved | Keep the card open, correct the displayed problem, and retry. If the schedule changed elsewhere, reload and review it before editing again. |
| Scheduled meals do not run | Check that the managed automation is enabled, Home Assistant is running, the scheduled time is active, and the feeder entity is available with valid portion limits. Review the automation traces. |
| Manual feeding reports an unknown outcome | Inspect the feeder before retrying; the original request might have succeeded. |

For a reproducible issue, use [GitHub Issues](https://github.com/BartMaeghs/ha-feeder-schedule-card/issues). Include the card version, Home Assistant version, browser, feeder integration and relevant error messages. Remove credentials and other sensitive data.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and tests, [architecture](docs/architecture.md) for the design and [releasing](docs/releasing.md) for distribution.

## License

[MIT](LICENSE)
