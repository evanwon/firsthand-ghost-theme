// Every page at every width, in light and dark, and with text at twice its size.
import {devices, expect} from '@playwright/test';
import {sites, test} from './helpers.mjs';
import {PAGES} from './pages.mjs';
import {crowded, cutOff, small} from './site/look.mjs';

test.use({standIns: true});

// A phone keeps its page while the width changes, as when it is turned, and so does a desktop.
const SCREENS = {
  phone: {widths: [320, 360, 390, 430, 768], height: 844, use: {isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: devices['Pixel 7'].userAgent}},
  desktop: {widths: [800, 900, 1024, 1440, 2200], height: 900, use: {}}
};

/** What goes wrong on the page from now on: errors in scripts, and requests that fail. */
function troubles(page) {
  const found = [];
  page.on('pageerror', error => found.push(error.message));
  page.on('console', message => message.type() === 'error' && !message.text().startsWith('Failed to load resource') && found.push(message.text()));
  // Aborted: the browser no longer wants it.
  page.on('requestfailed', request => request.failure().errorText !== 'net::ERR_ABORTED' && found.push(`failed: ${request.url()}`));
  page.on('response', response => response.status() >= 400 && !response.request().isNavigationRequest() && found.push(`${response.status()}: ${response.url()}`));
  return found;
}

for (const [screen, {widths, height, use}] of Object.entries(SCREENS)) {
  test.describe(screen, () => {
    test.use({viewport: {width: widths[0], height}, ...use});

    for (const {name, site, path} of PAGES) {
      test(name, {tag: `@${site}`}, async ({page}) => {
        const found = troubles(page);
        await page.goto(sites[site].url + path, {waitUntil: 'load'});
        await page.evaluate(() => document.fonts.ready);
        for (const colorScheme of ['light', 'dark']) {
          await page.emulateMedia({colorScheme});
          for (const width of widths) {
            await page.setViewportSize({width, height});
            const where = `${width}px, ${colorScheme}`;
            expect.soft(await page.evaluate(cutOff), `out of the window or cut off at ${where}`).toEqual([]);
            expect.soft(await page.evaluate(crowded), `on top of each other at ${where}`).toEqual([]);
            if (screen === 'phone') expect.soft(await page.evaluate(small), `too small for a finger at ${where}`).toEqual([]);
          }
        }
        if (screen === 'phone') {
          await page.setViewportSize({width: 390, height});
          await page.addStyleTag({content: ':root { font-size: 200%; }'});
          expect.soft(await page.evaluate(cutOff), 'out of the window or cut off with text at 200%').toEqual([]);
          expect.soft(await page.evaluate(crowded), 'on top of each other with text at 200%').toEqual([]);
        }
        expect(found).toEqual([]);
      });
    }
  });
}
