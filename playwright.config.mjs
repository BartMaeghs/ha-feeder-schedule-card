import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',
  fullyParallel:!!process.env.CI,
  workers:process.env.CI?2:undefined,
  use:{baseURL:'http://127.0.0.1:4173',browserName:'chromium'},
  webServer:{command:'node scripts/preview-server.mjs',url:'http://127.0.0.1:4173/',reuseExistingServer:!process.env.CI},
  reporter:'list'
});
