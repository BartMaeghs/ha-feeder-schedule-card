import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/visual',
  outputDir:'test-results/visual',
  snapshotPathTemplate:'{testDir}/baselines/{arg}{ext}',
  use:{
    baseURL:'http://127.0.0.1:4173',browserName:'chromium',
    deviceScaleFactor:1,locale:'en-GB',timezoneId:'Europe/Amsterdam',
    reducedMotion:'reduce',colorScheme:'light'
  },
  webServer:{command:'node scripts/preview-server.mjs',url:'http://127.0.0.1:4173/',reuseExistingServer:!process.env.CI},
  expect:{toHaveScreenshot:{animations:'disabled',caret:'hide',scale:'css',maxDiffPixels:0}},
  reporter:'list'
});
