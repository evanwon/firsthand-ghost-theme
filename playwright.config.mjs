import {defineConfig, devices} from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testIgnore: 'site/**',
  outputDir: 'test-results',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  projects: [
    // tests/site/start.mjs sets SITE_URL when the writer site is not on its usual port.
    {name: 'writer', use: {...devices['Desktop Chrome'], baseURL: process.env.SITE_URL || 'http://localhost:2368'}}
  ]
});
