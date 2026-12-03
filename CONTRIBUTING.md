# Contributing

The project uses native JavaScript modules, a single esbuild-generated browser bundle and an isolated Home Assistant simulator. There are no external runtime dependencies.

## Local development

Use Node.js 24 and the committed npm lockfile.

```sh
npm ci
npx playwright install chromium
npm run check
npm run test:e2e
npm run test:visual
```

`npm run check` runs unit tests, generates the production bundle and offline HTML, and verifies the build and HACS packaging. On Linux, Chromium may require system libraries; use `npx playwright install --with-deps chromium` when needed. Visual comparisons should be run on Ubuntu 24.04 with the locked Playwright version to match CI.

| Command | Purpose |
| --- | --- |
| `npm run preview` | Build and launch the local simulated dashboard. |
| `npm run build:preview` | Generate the JavaScript and offline HTML assets. |
| `npm test` | Run unit tests. |
| `npm run test:build` | Check the existing built assets, module routes and HACS manifest. |
| `npm run test:e2e` | Build and run functional, responsive and offline browser tests. |
| `npm run test:visual` | Compare approved screenshots without updating them. |
| `npm run test:visual:candidates` | Generate candidate screenshots for intentional changes. |

The browser preview uses the same production bundle as Home Assistant. Read [preview/README.md](preview/README.md) for simulator controls, offline preview details and visual baseline management.

## Changes

- Target `develop` with focused changes and regression tests.
- Keep generated distribution files, dependency directories and test diagnostics out of Git.
- Do not update approved visual baselines merely to make a failing test pass. Review intentional screenshot changes first.
- Keep new dependencies to a minimum and maintain the lockfile.
- Verify automated checks before merging. CI produces the single-file JavaScript and standalone HTML artifacts.

## Reporting problems

Include the card release or commit, Home Assistant version, browser, feeder integration, entity capabilities, reproduction steps and relevant errors. Redact credentials and personal information. For feeding issues, use a dummy entity where possible; simulator tests do not establish physical hardware safety.

See [architecture](docs/architecture.md) and [release process](docs/releasing.md).
