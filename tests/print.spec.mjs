import {expect} from '@playwright/test';
import {test} from './helpers.mjs';

// A sheet of A4 without its margins, as wide as Chromium lays it out.
test.use({viewport: {width: 794, height: 1123}});

test.use({standIns: true});
const HIDDEN = [
  'body > header', 'body > footer', '#site_menu', '.share', '.contents', '.comments', '.nearby', '.author', '.zoom', '.code button',
  '.footnote-backref', 'button', 'form', '.kg-signup-card', '.kg-button-card', '.kg-video-overlay', '.kg-audio-player', '.gh-content iframe'
];

test('an article prints as its text, images, captions and footnotes, dark on white', async ({page}) => {
  await page.emulateMedia({media: 'print', colorScheme: 'dark'});
  const seen = new Set();
  for (const path of ['/keep-a-notebook/', '/images/', '/footnotes/', '/code/', '/cards/', '/letters-i-didnt-send/']) {
    await page.goto(path);
    for (const selector of HIDDEN) {
      const all = page.locator(selector);
      if (await all.count()) seen.add(selector);
      await expect(all.filter({visible: true}), `${selector} on ${path}`).toHaveCount(0);
    }
    for (const selector of ['h1', '.writer', '.gh-content > p', '.gh-content > :is(h2, h3)', '.gh-content .kg-image-card img', '.gh-content figcaption', '.footnote-item', '.gh-content pre']) {
      const all = page.locator(selector);
      await expect(all.filter({visible: true}), `${selector} on ${path}`).toHaveCount(await all.count());
    }
    // The icon after a heading, and the words "Copy link".
    expect(await page.locator('.section-link').evaluateAll(all => all.flatMap(link => ['::before', '::after'].map(part => getComputedStyle(link, part).content)).filter(content => content !== 'none')), path).toEqual([]);
    const colors = await page.evaluate(() => [document.body, ...document.querySelectorAll('h1, .gh-content > p, .gh-content > h2, pre code')].map(element => getComputedStyle(element)).map(({color, backgroundColor}) => [color, backgroundColor]));
    const light = color => Math.min(...color.match(/[\d.]+/g).slice(0, 3)) / (color.startsWith('rgb') ? 255 : 1);
    expect(light(colors[0][1]), 'paper').toBe(1);
    for (const [color] of colors) expect(light(color), 'words').toBeLessThan(.4);
    // Nothing is scrolled out of reach on paper.
    expect(await page.locator('pre').evaluateAll(all => all.filter(({scrollWidth, clientWidth}) => scrollWidth > clientWidth + 1).length)).toBe(0);
  }
  expect(HIDDEN.filter(selector => !seen.has(selector)), 'on none of these pages').toEqual([]);
});

test('every picture fits on a page', async ({page}) => {
  await page.emulateMedia({media: 'print'});
  await page.goto('/images/');
  // 13cm at 96 pixels an inch.
  for (const picture of await page.locator('.gh-content > .kg-image-card img').all()) expect((await picture.boundingBox()).height).toBeLessThanOrEqual(492);
});
