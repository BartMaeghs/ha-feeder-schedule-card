# Local preview

Run `npm ci` and `npm run preview`, then open http://127.0.0.1:4173/.

The preview loads the actual bundled card from dist/, alongside an in-memory Home Assistant API simulator. It listens only on loopback, uses no credentials, and cannot contact a real Home Assistant installation. Changes reset on page reload. Use the toolbar to switch themes, simulate regular users, start unprovisioned, or open a second card sharing the same schedule.

For browser tests: `npx playwright install chromium`, then `npm run test:preview`.

The simulator supports helper state, provisioning REST/WebSocket calls, permission checks, service calls, shared state subscriptions, latency, and one-shot failures. It records simulated manual feeds instead of dispensing food. It does not execute Home Assistant's Jinja templates, time triggers, or real authorization policies; those require live integration testing.

The original v7 prototype remains in prototype/ for reference only.

## Standalone HTML

Each successful CI run uploads `feeder-schedule-card.js` and `feeder-schedule-card-preview.html` as separate, unarchived files. Download `feeder-schedule-card-preview.html` from the Artifacts section and open it directly in your browser. The HTML embeds the exact production card bundle, shared preview application, simulator and CSS. No server, npm installation or network connection is required to use it.

To generate locally: `npm ci` then `npm run build:preview`. The output is in `dist-preview/`. The production distribution in `dist/` remains a single JavaScript file. The file-based browser smoke test blocks HTTP(S) requests and exercises the preview directly through a file URL.

`npm run test:preview` builds both versions and runs both browser smoke tests (install Chromium first).
