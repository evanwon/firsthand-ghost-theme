// axe, with its rules for WCAG 2.2 AA, on every page in light and dark, and on what opens over a page.
import {devices, expect} from '@playwright/test';
import {AXE, sites, test} from './helpers.mjs';
import {PAGES} from './pages.mjs';

test.use({standIns: true});

const SCAN = {
  runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
  // Ghost's own windows, its comments, and its bar for announcements.
  exclude: ['#ghost-portal-root', '#sodo-search-root', '#ghost-comments-root', '#announcement-bar-root']
};

/** What axe finds, as "rule: element". */
async function scan(page) {
  await page.evaluate(AXE);
  return page.evaluate(async ({runOnly, exclude}) => {
    const {violations} = await window.axe.run({exclude: exclude.filter(selector => document.querySelector(selector))}, {runOnly, resultTypes: ['violations']});
    // Ghost writes its list of recommendations with h5 headings, and here they come under an h2. In the text, the order of
    // headings is the writer's, and Ghost's cards always have an h4.
    const ghosts = (id, target) => id === 'heading-order' && document.querySelector(target).closest('.recommendations, .gh-content')
      // Ghost's player calls the button that shows "1×" by what it does.
      || id === 'label-content-name-mismatch' && document.querySelector(target).matches('[class$=-playback-rate]');
    return violations.flatMap(({id, nodes}) => nodes.filter(({target}) => !ghosts(id, target[0])).map(({target, failureSummary}) => `${id}: ${target.join(' ')} ${failureSummary.replace(/\s+/g, ' ')}`));
  }, SCAN);
}

for (const {name, site, path} of PAGES) {
  test(name, {tag: `@${site}`}, async ({page}) => {
    for (const [colorScheme, width] of [['light', 1440], ['dark', 390]]) {
      await page.setViewportSize({width, height: 900});
      await page.emulateMedia({colorScheme, reducedMotion: 'reduce'});
      await page.goto(sites[site].url + path);
      expect.soft(await scan(page), `${colorScheme}, ${width}px`).toEqual([]);
    }
  });
}

// A high contrast mode takes the backgrounds away. axe doesn't notice.
test('in high contrast, fields and buttons have edges, and what is drawn with a background shows', async ({page}) => {
  await page.emulateMedia({forcedColors: 'active', colorScheme: 'dark'});
  const styles = (selector, property, part) => page.locator(selector).filter({visible: true}).evaluateAll((all, [property, part]) => (
    [...new Set(all.map(element => getComputedStyle(element, part)[property]))]
  ), [property, part]);

  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/');
  expect(await styles('.button, .signup input', 'borderTopWidth')).toEqual(['1px']);
  await page.goto('/cards/');
  await expect(page.locator('.kg-signup-card-fields').first()).toBeVisible();
  expect(await styles('.kg-btn, .kg-cta-button, .kg-product-card-button, .kg-header-card-button, .kg-signup-card-button, .kg-signup-card-fields, hr', 'borderTopWidth')).toEqual(['1px']);
  expect(await styles('.kg-audio-seek-slider, .kg-video-seek-slider', 'forcedColorAdjust')).toEqual(['none']);

  await page.goto('/sections/');
  const [background] = await styles('body', 'backgroundColor');
  await page.locator('.section-link').first().hover();
  // A clear border joins "Copy link" to its heading.
  expect(await styles('.section-link:not(:empty)', 'borderRightColor', '::before')).toEqual([background]);
  await page.setViewportSize({width: 390, height: 844});
  const icons = await styles('.section-link:not(:empty)', 'backgroundColor', '::after');
  expect(icons).toHaveLength(1);
  expect(icons).not.toContain(background);
});

test.describe('open over the page', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, userAgent: devices['Pixel 7'].userAgent});
  const OPEN = [
    ['menu', '/', page => page.locator('.menu-button').click(), '#site_menu .sheet'],
    ['contents', '/sections/', page => page.locator('.contents summary').first().click(), '.contents[open]'],
    ['image', '/images/', page => page.locator('.kg-image-card img').nth(2).click(), '.viewer[open]']
  ];
  for (const [what, path, open, opened] of OPEN) {
    test(what, async ({page}) => {
      await page.emulateMedia({reducedMotion: 'reduce'});
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme});
        await page.goto(path);
        await open(page);
        await expect(page.locator(opened)).toBeVisible();
        expect.soft(await scan(page), colorScheme).toEqual([]);
      }
    });
  }
});
