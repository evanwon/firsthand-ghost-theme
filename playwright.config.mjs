import {defineConfig, devices} from '@playwright/test';
import {sites} from './tests/helpers.mjs';

// Tests of what differs most between browsers' engines. The rest run in Chromium only.
const everyBrowser = /(smoke|shell|article|sections|images)\.spec\.mjs$/;

const others = {baseURL: (sites.browsers ?? sites.writer)?.url};

export default defineConfig({
  testDir: 'tests',
  testIgnore: 'site/**',
  outputDir: 'test-results',
  forbidOnly: !!process.env.CI,
  // Most of a test is waiting, so there can be nearly as many as this computer has processors.
  workers: '80%',
  // Some tests load a page at many sizes, which takes a slow computer long. Only a page that hangs needs all of it.
  timeout: 120_000,
  // Ghost makes the sizes of an image when they are first asked for, which many tests do at once.
  expect: {timeout: 20_000},
  reporter: 'list',
  snapshotPathTemplate: '{testDir}/pictures/{arg}{ext}',
  // Nobody answers at this proxy, so only sites on this computer can be reached.
  use: {...devices['Desktop Chrome'], baseURL: sites.writer?.url, proxy: {server: 'http://localhost:9', bypass: 'localhost,127.0.0.1'}},
  projects: [
    {name: 'chromium', testIgnore: ['site/**', 'settings.spec.mjs']},
    {name: 'firefox', testMatch: everyBrowser, grepInvert: /@chromium/, use: {...devices['Desktop Firefox'], ...others}},
    {name: 'webkit', testMatch: everyBrowser, grepInvert: /@chromium/, use: {...devices['Desktop Safari'], ...others}},
    {name: 'settings', testMatch: 'settings.spec.mjs', dependencies: ['chromium', 'firefox', 'webkit'], workers: 1}
  ]
});
