import {expect} from '@playwright/test';
import {sites, test, withArticle} from './helpers.mjs';
import {card, lexical, ol, p, ul} from './site/lexical.mjs';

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
    expect(await page.locator('pre, table').evaluateAll(all => all.filter(element => element.scrollWidth > element.clientWidth + 1 || element.getBoundingClientRect().right > innerWidth + 1).length), path).toBe(0);
  }
  expect(HIDDEN.filter(selector => !seen.has(selector)), 'on none of these pages').toEqual([]);
});

test('every picture fits on a page', async ({page}) => {
  await page.emulateMedia({media: 'print'});
  await page.goto('/images/');
  // 13cm at 96 pixels an inch.
  for (const picture of await page.locator('.gh-content > .kg-image-card img').all()) expect((await picture.boundingBox()).height).toBeLessThanOrEqual(492);
});

// What Chromium leaves of a sheet inside its own margins.
const SHEETS = {A4: 718, Letter: 740};
const DAYS = ['Route', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Holidays', 'Notes'];
const table = rows => card('html', {html: `<table>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</table>`});

test('a wide table prints all its columns, with its words whole where they fit', async ({page}) => withArticle({lexical: lexical([
  table([DAYS, ['Harbor', '07:40', '07:40', '07:40', '07:40', '07:40', '09:10', '09:10', 'None', 'The seven-forty waits for nobody, except on the last Friday of the month, when it waits for the post.']]),
  table([DAYS.map(() => 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunte')]),
  table([['Loaf', 'Minutes'], ['First', '40']])
])}, async path => {
  await page.emulateMedia({media: 'print'});
  for (const [sheet, width] of Object.entries(SHEETS)) {
    await page.setViewportSize({width, height: 1000});
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const tables = await page.locator('.gh-content table').evaluateAll(all => all.map(table => {
      const range = document.createRange();
      const broken = [];
      for (const cell of table.querySelectorAll('td')) {
        const text = cell.firstChild;
        for (const {index, 0: word} of text.data.matchAll(/[^\s-]+/g)) {
          range.setStart(text, index);
          range.setEnd(text, index + word.length);
          if (range.getClientRects().length > 1) broken.push(word);
        }
      }
      // A box that scrolls would hide what is past its edge.
      const {left, right} = table.getBoundingClientRect();
      const edges = [...table.querySelectorAll('td')].map(cell => cell.getBoundingClientRect());
      return {broken, inside: edges.every(cell => cell.left >= left - 1 && cell.right <= right + 1) && right <= innerWidth + 1, width: right - left};
    }));
    expect(tables.map(({inside}) => inside), sheet).toEqual([true, true, true]);
    expect(tables[0].broken, sheet).toEqual([]);
    expect(tables[2].width, 'a small table stays small').toBeLessThan(width / 2);
  }
}));

test('the marks of a list are on the paper', async ({page}) => withArticle({lexical: lexical([ul('Tea'), ol(...Array(12).fill('Tea'))])}, async path => {
  await page.emulateMedia({media: 'print'});
  await page.goto(path);
  // How far the longest mark, "12.", reaches back from the words.
  const room = await page.locator('.gh-content > :is(ul, ol)').evaluateAll(all => all.map(list => {
    const mark = document.createElement('span');
    mark.textContent = list.localName === 'ul' ? '•' : '12.';
    mark.style.cssText = 'position: absolute; white-space: pre';
    list.lastElementChild.append(mark);
    return parseFloat(getComputedStyle(list).paddingInlineStart) - mark.getBoundingClientRect().width - parseFloat(getComputedStyle(list).fontSize) * .3;
  }));
  for (const left of room) expect(left).toBeGreaterThanOrEqual(0);
}));

test('the message for members has room around its words, and toggles can go on on the next page', async ({page}) => {
  await page.emulateMedia({media: 'print'});
  await page.setViewportSize({width: SHEETS.A4, height: 1000});
  await page.goto('/letters-i-didnt-send/');
  const [message, words] = [await page.locator('.gate').boundingBox(), await page.locator('.gate h2').boundingBox()];
  expect(words.x - message.x).toBeGreaterThanOrEqual(16);
  expect(words.y - message.y).toBeGreaterThanOrEqual(16);
  await page.goto('/cards/');
  expect(await page.locator('.kg-toggle-card').first().evaluate(element => getComputedStyle(element).breakInside)).toBe('auto');
});

test('the pictures of an introduction are small on paper', {tag: '@new'}, async ({page}) => {
  await page.emulateMedia({media: 'print'});
  await page.setViewportSize({width: SHEETS.A4, height: 1000});
  for (const [site, path] of [['writer', '/'], ['writer', '/author/marit/'], ['writer', '/tag/reading/'], ['new', '/']]) {
    await page.goto(sites[site].url + path);
    // 6cm at 96 pixels an inch, and in the shape it has on the screen.
    const {width, height} = await page.locator('.intro-photo').boundingBox();
    expect(height, `${site} ${path}`).toBeLessThanOrEqual(227);
    expect(width, `${site} ${path}`).toBeLessThanOrEqual(SHEETS.A4);
    expect(height, `${site} ${path}`).toBeGreaterThan(100);
  }
});
