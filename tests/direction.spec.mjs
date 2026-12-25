// A site in Arabic, mirrored, with words and a whole article in English on it. How single Arabic words and articles look on
// a site in English is with the pages they are on; the settings tests have which languages are mirrored.
import {expect} from '@playwright/test';
import {ends, fingers, sites, test, withArticle} from './helpers.mjs';
import {h2, lexical, link, p, ul} from './site/lexical.mjs';

const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};
/** Where the text starts, from the right, as LINE is from the left on other sites. */
const LINE = {390: 370, 1440: 1440 - 432};

test.use({baseURL: sites.difficult?.url});
test.use({standIns: true});
test.describe.configure({mode: 'parallel'});

const edges = locator => locator.evaluate(element => {
  const range = document.createRange();
  range.selectNodeContents(element);
  const {left, right, top} = range.getBoundingClientRect();
  return {left: Math.round(left), right: Math.round(right), top: Math.round(top)};
});

test('the text starts at the line on the right, and the margin is to the right of it', {tag: '@difficult'}, async ({page}) => {
  for (const size of [PHONE, DESKTOP]) {
    const line = LINE[size.width];
    await page.setViewportSize(size);
    await page.goto('/patience/');
    for (const part of ['h1', '.opening .summary', '.gh-content > p', '.gh-content > h2']) {
      expect((await edges(page.locator(part).first())).right, part).toBeGreaterThanOrEqual(line - 2);
      expect((await edges(page.locator(part).first())).right, part).toBeLessThanOrEqual(line + 1);
    }
    // A sentence in Arabic that starts with a Latin word still reads from the right.
    const latin = page.locator('.gh-content > p').filter({hasText: 'Sourdough كلمة'});
    expect(await latin.evaluate(element => getComputedStyle(element).direction)).toBe('rtl');
    expect((await edges(latin)).right).toBeGreaterThanOrEqual(line - 2);
  }
  expect((await edges(page.locator('.writer'))).left, 'the writer is in the margin').toBeGreaterThan(LINE[1440]);
  await page.goto('/pictures/');
  const [caption, image] = [page.locator('.gh-content > .kg-image-card figcaption').nth(1), page.locator('.gh-content > .kg-image-card img').nth(1)];
  expect((await edges(caption)).left, 'so is a caption').toBeGreaterThan((await image.boundingBox()).x + (await image.boundingBox()).width);
});

test('code reads from the left, and an article in English does too but keeps to the line', {tag: '@difficult'}, async ({page}) => {
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/patience/');
    const [block, code] = [page.locator('.gh-content pre'), page.locator('.gh-content pre code')];
    expect(await code.evaluate(element => getComputedStyle(element).direction)).toBe('ltr');
    expect((await edges(code)).left - (await block.boundingBox()).x).toBeLessThan(30);
    await page.goto('/cards/');
    const first = page.locator('.gh-content > p').first();
    expect(LINE[size.width] - (await edges(first)).right).toBeLessThan(3);
    expect((await ends(page.locator('.gh-content > p').filter({hasText: 'Plain words'}))).period).toBe('right');
  }
});

// The title decides for the text under it.
const MIXED = [
  ['An article in English with a word in Arabic', 'What we call bread', 'right', [
    p('I bake on Fridays.'), p('The Arabic word سلام means peace.'), h2('What خبز is.'), ul('First item.', 'The word خبز again.'), p('It ends with ', link('a link', 'https://example.com'), ' and a period.')
  ]],
  ...[['', 'الخبز في بيتنا'], [', and its title', 'Sourdough، أو الخبز في بيتنا'], [', and none of the commonest letters in its title', 'خبز']].map(([more, title]) => [
    `An article in Arabic with paragraphs that start with a Latin name${more}`, title, 'left', [
      p('أخبز يوم الجمعة.'), p('Sourdough كلمة تعلمتها متأخرة.'), h2('Walking إلى الفرن.'), ul('الأول.', 'Tartine كتاب عن الخبز.')
    ]
  ])
];
for (const [name, title, side, content] of MIXED) {
  test(name, {tag: '@difficult'}, async ({page}) => withArticle({title, lexical: lexical(content)}, async path => {
    for (const size of [PHONE, DESKTOP]) {
      await page.setViewportSize(size);
      await page.goto(path);
      for (const block of await page.locator('.gh-content > :is(p, h2), .gh-content li').all()) {
        // The final period can be in a later part of the paragraph than its first letter.
        const {words, period, right} = await block.evaluate(element => {
          const all = [];
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) for (let at = 0; at < walker.currentNode.length; at++) all.push([walker.currentNode, at]);
          const place = ([text, at]) => {
            const range = document.createRange();
            range.setStart(text, at);
            range.setEnd(text, at + 1);
            return range.getBoundingClientRect();
          };
          return {words: element.textContent, period: place(all.at(-1)).left < place(all[0]).left ? 'left' : 'right', right: Math.max(...all.map(letter => place(letter).right))};
        });
        expect(period, words).toBe(side);
        // Still at the line, or as far from it as a list's marks and the icon after a heading take.
        expect(LINE[size.width] - right, words).toBeLessThan(40);
      }
    }
  }, 'difficult'));
}

test('the header is mirrored, and the menu opens with its rows on the right', {tag: '@difficult'}, async ({page}) => {
  await page.setViewportSize(PHONE);
  await page.goto('/patience/');
  const [name, button] = [await page.locator('.brand').boundingBox(), await page.locator('.menu-button').boundingBox()];
  expect(name.x).toBeGreaterThan(button.x);
  await page.locator('.menu-button').click();
  expect((await edges(page.locator('#site_menu nav a').first())).right).toBeGreaterThan(350);
});

test.describe('the full-screen gallery', () => {
  test.use({viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2});

  test('goes from right to left with keys, buttons and swipes', {tag: '@difficult'}, async ({page}) => {
    await page.goto('/pictures/');
    const viewer = page.locator('.viewer');
    const gallery = page.locator('.kg-gallery-card img');
    // The first is on the right.
    expect((await gallery.nth(0).boundingBox()).x).toBeGreaterThan((await gallery.nth(1).boundingBox()).x);
    await gallery.first().tap();
    await expect(viewer).toBeVisible();
    const {swipe} = await fingers(page);
    const [previous, next] = [viewer.getByRole('button').nth(0), viewer.getByRole('button').nth(1)];
    expect((await previous.boundingBox()).x).toBeGreaterThan((await next.boundingBox()).x);
    for (const [move, index] of [
      [() => swipe(240), 2], [() => swipe(-240), 1], [() => swipe(-240), 1],
      [() => page.keyboard.press('ArrowLeft'), 2], [() => page.keyboard.press('ArrowRight'), 1],
      [() => next.tap(), 2], [() => next.tap(), 3], [() => previous.tap(), 2]
    ]) {
      await move();
      await expect(viewer.getByRole('status')).toContainText(['الأول', 'الثاني', 'الثالث'][index - 1]);
    }
  });
});
