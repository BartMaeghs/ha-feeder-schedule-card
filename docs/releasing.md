# Releasing

The root `hacs.json` declares the exact JavaScript release filename. Normal CI validates the manifest, package/lockfile versions, compiled bundle and preview before browser tests. Both standalone distributions embed the complete MIT license from the root LICENSE file; a build test verifies the notice in each asset.

Before the first release, merge the approved changes to main, make the repository public and add relevant GitHub topics (for example `home-assistant`, `hacs` and `lovelace`). The repository must have a description, README and enabled issues. No release is created merely by pushing to develop or main.

To publish from the GitHub website, open **Actions → Release → Run workflow**, select `main`, and confirm. The workflow derives the version tag from `package.json`, checks `package-lock.json`, runs all tests, and creates the tag at the exact tested commit if it does not yet exist. Alternatively, push a matching version tag on a commit contained in `main`, e.g. `v0.1.0-alpha.1`. Both routes then publish `dist/feeder-schedule-card.js` and `dist-preview/feeder-schedule-card-preview.html` as separate GitHub release assets. HACS selects only the JavaScript file named in `hacs.json`; the HTML is an optional offline demonstration. Tags with a pre-release suffix are published as pre-releases. The workflow never overwrites existing releases.

The official HACS validator runs after publication because it needs a public repository and a downloadable release asset. If validation fails, investigate before recommending installation; the release already exists. Re-run the failed validation job separately rather than recreating the release. A successful validator is not a substitute for live Home Assistant integration testing.

## Release checklist

- Verify all CI checks on the intended main commit.
- Confirm both package version declarations match the intended tag.
- Review the public repository metadata and documentation.
- Run the Release workflow on `main` or push the version tag only when publication is intended.
- Verify both downloadable assets and the official HACS validation job.
- Install the alpha as a custom HACS dashboard repository and test with a dummy number entity before using a live feeder.
