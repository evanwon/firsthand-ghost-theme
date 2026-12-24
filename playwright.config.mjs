import {defineConfig, devices} from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testIgnore: 'site/**',
  outputDir: 'test-results',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  // tests/site/start.mjs sets SITE_URL when the writer site is not on its usual port.
  use: {...devices['Desktop Chrome'], baseURL: process.env.SITE_URL || 'http://localhost:2368'},
  projects: [
    {name: 'writer', testIgnore: ['site/**', 'settings.spec.mjs']},
    {name: 'settings', testMatch: 'settings.spec.mjs', dependencies: ['writer'], workers: 1}
  ]
});
