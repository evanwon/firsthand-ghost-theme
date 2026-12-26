// What a page downloads, and how far it moves while it does.
import {expect} from '@playwright/test';
import {sites, test} from './helpers.mjs';
import {PAGES} from './pages.mjs';

test.use({standIns: true});
// One after another, these would take longer than all the other tests.
test.describe.configure({mode: 'parallel'});

const KB = 1024;

test('an English article with italics is within the limits', async ({page}) => {
  const sizes = {css: 0, js: 0, woff2: 0};
  const loads = [];
  page.on('requestfinished', request => {
    const {pathname} = new URL(request.url());
    const kind = pathname.split('.').pop();
    if (!pathname.startsWith('/assets/') || !(kind in sizes)) return;
    loads.push(request.sizes().then(({responseBodySize}) => sizes[kind] += responseBodySize));
  });
  await page.goto('/keep-a-notebook/', {waitUntil: 'networkidle'});
  await expect(page.locator('.gh-content em').first()).toBeVisible();
  await Promise.all(loads);
  console.log(Object.entries(sizes).map(([kind, size]) => `${kind}: ${(size / KB).toFixed(1)} KB`).join(', '));
  for (const kind in sizes) expect(sizes[kind], kind).toBeGreaterThan(0);
  expect(sizes.css, 'CSS').toBeLessThanOrEqual(20 * KB);
  expect(sizes.js, 'JavaScript').toBeLessThanOrEqual(10 * KB);
  expect(sizes.woff2, 'fonts').toBeLessThanOrEqual(230 * KB);
});

// The fonts of other devices aren't here, so Liberation stands in for them, stretched to their widths. A width is that of an
// average letter in English, as a part of the font's size, from scripts/fonts.py --fallback. Fonts a device lacks are gone.
const LIBERATION = {'Liberation Serif': .3992, 'Liberation Sans': .4426, 'Liberation Sans Bold': .4764};
const DEVICES = {
  'Linux': null,
  'Windows, macOS and iOS': {'Georgia': ['Liberation Serif', .4388], 'Arial': ['Liberation Sans', .4426], 'Arial Bold': ['Liberation Sans Bold', .4764]},
  'Android': {'Noto Serif': ['Liberation Serif', .4748], 'Roboto': ['Liberation Sans', .4412]}
};

/** The theme's CSS with `local()` fonts as this device would find them. */
const onDevice = (css, fonts) => css.replace(/@font-face \{[^}]*local\([^}]*\}/g, rule => {
  const name = [...rule.matchAll(/local\("([^"]+)"\)/g)].map(([, name]) => name).find(name => fonts[name]);
  if (!name) return '';
  const [standIn, width] = fonts[name];
  const stretch = width / LIBERATION[standIn];
  return rule
    .replace(/src: [^;]+;/, `src: local("${standIn}");`)
    .replace(/size-adjust: ([\d.]+)%/, (_, size) => `size-adjust: ${size * stretch}%`)
    .replace(/(ascent|descent)-override: ([\d.]+)%/g, (_, which, size) => `${which}-override: ${size / stretch}%`);
});

const late = async route => {
  await new Promise(done => setTimeout(done, 300));
  await route.fallback();
};

/** Goes through the page as a reader does, for what loads only near the window, and then until a second has passed without anything moving. */
const toTheEnd = page => page.evaluate(async () => {
  const wait = time => new Promise(done => setTimeout(done, time));
  while (scrollY + innerHeight < document.documentElement.scrollHeight - 1) {
    scrollBy({top: innerHeight * .8, behavior: 'instant'});
    await wait(50);
  }
  const end = performance.now();
  while (performance.now() - Math.max(window.last, end) < 1000) await wait(100);
});

for (const {name, site, path} of PAGES) {
  test(`little moves when fonts and images are late on ${name}`, {tag: `@${site}`}, async ({page}) => {
    // Two visits for each device, to the end of the page.
    test.slow();
    await page.route(/\.woff2|\/content\/images\//, late);
    // Ghost's bar pushes the page down, and the theme can't know that it is coming.
    await page.route('**/announcementBar.js', route => route.fulfill({contentType: 'text/javascript', body: ''}));
    // Nor how many comments there will be. comments.spec.mjs is about their room.
    await page.route('**/apps/comments.js*', route => route.fulfill({contentType: 'text/javascript', body: ''}));
    let fonts;
    await page.route('**/base.css*', async route => {
      if (!fonts) return route.fallback();
      const response = await route.fetch();
      const css = await response.text();
      await route.fulfill({response, body: onDevice(css, fonts)});
    });
    await page.addInitScript(() => {
      window.shift = 0;
      window.last = 0;
      new PerformanceObserver(list => list.getEntries().forEach(({value}) => {
        window.shift += value;
        window.last = performance.now();
      })).observe({type: 'layout-shift', buffered: true});
    });
    // The design's limit is .1. Long titles and a word of sixty letters can need another line in another font.
    const most = site === 'difficult' ? .1 : .05;
    // Other than on the writer's site, the difference isn't the fonts.
    for (const device of site === 'writer' ? Object.keys(DEVICES) : ['Linux']) {
      fonts = DEVICES[device];
      for (const width of [390, 1440]) {
        await page.setViewportSize({width, height: 900});
        await page.goto(sites[site].url + path, {waitUntil: 'load'});
        await page.evaluate(() => document.fonts.ready);
        // Until the page is drawn in them. If it scrolls before that, a line more or less above the window counts as if all of it moved.
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        await toTheEnd(page);
        expect.soft(await page.evaluate(() => window.shift), `${device}, ${width}px`).toBeLessThan(most);
      }
    }
  });
}
