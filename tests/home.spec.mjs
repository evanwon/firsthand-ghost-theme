import {expect} from '@playwright/test';
import {preview, test} from './helpers.mjs';

const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};
const DESCRIPTION = 'Books, everyday things, and paying closer attention to both.';
const FEW_WORDS = 'I live by the sea with too many notebooks. Start with the one about ruining them.';

const headline = page => page.getByRole('heading', {level: 1});
const photo = page => page.locator('.intro-photo');
const box = locator => locator.evaluate(element => {
  const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
  return {left: Math.round(left), right: Math.round(right), top, bottom, width, height};
});

test.describe('a phone shows the writer, the intro and the form without scrolling', () => {
  // 844px is the whole screen of a common phone. Its browser's own bars leave about 664px.
  for (const [width, height] of [[390, 844], [390, 664], [360, 740], [430, 932], [375, 667], [320, 640]]) {
    test(`${width}x${height}`, async ({page}) => {
      await page.setViewportSize({width, height});
      await page.goto('/');
      for (const part of [photo(page), headline(page), page.locator('.intro form')]) await expect(part).toBeInViewport({ratio: 1});
      const {left, right, width: across, height: down} = await box(photo(page));
      expect([left, right]).toEqual([0, width]);
      // A square, never above 52% of the screen, and never flatter than 3:2 where there is little room.
      expect(down).toBeLessThanOrEqual(Math.min(across, height * .52) + 1);
      expect(across / down).toBeLessThanOrEqual(1.51);
      if (height >= 740) expect(down).toBeCloseTo(across, 0);
    });
  }

  test('with a sentence as the headline and a few words under it', async ({page}) => {
    await preview(page, {custom: {intro_headline: 'I’m Evan Firsthand. I write about books, everyday things, and paying closer attention to both.', intro_text: FEW_WORDS}});
    await page.setViewportSize(PHONE);
    await page.goto('/');
    for (const part of [photo(page), headline(page), page.getByText(FEW_WORDS), page.locator('.intro form')]) await expect(part).toBeInViewport({ratio: 1});
  });
});

test('on a phone on its side the photo is a square lined up with the text', async ({page}) => {
  await page.setViewportSize({width: 740, height: 360});
  for (const path of ['/', '/author/evan/']) {
    await page.goto(path);
    const {left, width, height} = await box(photo(page));
    expect(left, path).toBe((await box(headline(page))).left);
    expect(width, path).toBeCloseTo(height, 0);
  }
});

test('on a desktop the photo fills the margin and what is read starts at the line', async ({page}) => {
  for (const [width, height, line] of [[800, 1000, 260], [1024, 768, 307.2], [1440, 900, 432], [2200, 1200, 540]]) {
    await page.setViewportSize({width, height});
    await page.goto('/');
    const at = `${width}px`;
    const portrait = await box(photo(page));
    expect(portrait.right, at).toBeCloseTo(line - 40, 0);
    expect(portrait.width / portrait.height, at).toBeCloseTo(4 / 5, 2);
    const row = page.locator('main article').first();
    for (const part of [headline(page), page.locator('.intro input'), row.locator('h2'), row.locator('p').last(), page.getByRole('link', {name: 'Older posts'})]) {
      expect((await box(part)).left, at).toBeCloseTo(line, 0);
    }
    const name = await box(page.getByRole('banner').getByRole('link', {name: 'Evan Firsthand'}));
    for (const {left} of [portrait, await box(row.locator('time'))]) expect(left, at).toBeCloseTo(name.left, 0);
    expect((await box(row.locator('p').last())).right, at).toBeLessThanOrEqual(line + 640 + 1);
  }
});

test('on a desktop the intro ends level with the photo, also when the form answers', async ({page}) => {
  for (const width of [800, 1440, 2200]) {
    await page.setViewportSize({width, height: 900});
    await page.goto('/');
    const [portrait, form, title] = await Promise.all([photo(page), page.locator('.intro form'), headline(page)].map(box));
    expect(form.bottom, `${width}px`).toBeCloseTo(portrait.bottom, 0);
    expect(title.top, `${width}px`).toBeGreaterThan(portrait.top);
    // Ghost adds this class when the email is on its way.
    await page.locator('.intro form').evaluate(element => element.classList.add('success'));
    expect((await box(headline(page))).top, `${width}px`).toBe(title.top);
    const sent = await box(page.locator('.intro .sent'));
    expect(sent.height).toBeGreaterThan(0);
    expect(sent.bottom, `${width}px`).toBeLessThan((await box(page.locator('.row').first())).top);
  }
});

test('on a desktop an intro longer than the photo starts level with it', async ({page}) => {
  await preview(page, {custom: {intro_text: 'I write about books and everyday things. '.repeat(20)}});
  await page.setViewportSize({width: 800, height: 900});
  await page.goto('/');
  const [portrait, title, form, row] = await Promise.all([photo(page), headline(page), page.locator('.intro form'), page.locator('.row').first()].map(box));
  expect(Math.abs(title.top - portrait.top)).toBeLessThan(2);
  expect(form.bottom).toBeLessThan(row.top);
});

test('the photo comes first, in the size the screen needs', async ({page}) => {
  await page.goto('/');
  await expect(photo(page)).toHaveAttribute('fetchpriority', 'high');
  await expect(photo(page)).toHaveAttribute('alt', 'Evan Firsthand');
  // 346px wide on a 1440px desktop.
  await page.setViewportSize(DESKTOP);
  await page.reload();
  expect(await photo(page).evaluate(image => image.decode().then(() => image.currentSrc))).toContain('/size/w640/');
});

test('on a sharp desktop screen the photo is large enough for a landscape picture', async ({browser}) => {
  // The column is 346px wide, so 692 on this screen, but a 3:2 picture is enlarged to 1297 to fill its height.
  const page = await (await browser.newContext({viewport: DESKTOP, deviceScaleFactor: 2})).newPage();
  await page.goto('/');
  expect(await photo(page).evaluate(image => image.decode().then(() => image.currentSrc))).toContain('/size/w1280/');
});

test('until the owner writes an introduction, the site’s title and description are there', async ({page}) => {
  await preview(page, {custom: {intro_headline: '', intro_text: ''}});
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(headline(page)).toHaveText('Evan Firsthand');
    await expect(page.locator('.intro-content')).toHaveText(DESCRIPTION);
    // The description is a sentence, so it has the size of text.
    expect(await page.locator('.intro-content').evaluate(text => parseFloat(getComputedStyle(text).fontSize))).toBeLessThan(24);
    await expect(photo(page)).toHaveAttribute('src', /portrait/);
  }
});

test('without a description or a cover, the site’s title introduces it', async ({page}) => {
  await preview(page, {d: '', cover: '', custom: {intro_headline: '', intro_text: ''}});
  expect((await page.goto('/')).status()).toBe(200);
  await expect(headline(page)).toHaveText('Evan Firsthand');
  await expect(page.locator('.intro-content')).toHaveCount(0);
  await expect(photo(page)).toHaveCount(0);
});

test('a link in the introduction works, and a headline is only words', async ({page}) => {
  await preview(page, {custom: {intro_headline: 'Hi! I’m <b>Evan</b> & “friends” 👋', intro_text: 'I write <a href="/tag/writing/">essays</a>.'}});
  await page.goto('/');
  await expect(headline(page)).toHaveText('Hi! I’m <b>Evan</b> & “friends” 👋');
  await expect(page.locator('.intro-content')).toHaveText('I write essays.');
  await page.locator('.intro').getByRole('link', {name: 'essays'}).click();
  await expect(page).toHaveURL(/\/tag\/writing\/$/);
});

test('a long word in the introduction breaks instead of widening the page', async ({page}) => {
  const word = 'Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz';
  await preview(page, {custom: {intro_headline: word, intro_text: word}});
  await page.setViewportSize({width: 320, height: 640});
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('the whole row opens the post', async ({page}) => {
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    for (const words of ['Four ingredients, one pot', '21 Nov 2026', 'Cooking']) {
      await page.goto('/');
      // The title's link lies over these words, so Playwright's own click would wait for it to go away.
      await page.locator('.row').getByText(words).click({force: true});
      await expect(page, `${words} at ${size.width}px`).toHaveURL(/\/soup\/$/);
    }
  }
});

test('the ring around a focused row surrounds all of it', async ({page}) => {
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/');
    await page.getByRole('link', {name: 'Soup', exact: true}).focus();
    const {ring, words} = await page.locator('main article').nth(2).evaluate(row => {
      const link = getComputedStyle(row.querySelector('a'), '::after');
      const {left, top} = row.getBoundingClientRect();
      const start = {left: left + parseFloat(link.left), top: top + parseFloat(link.top)};
      return {
        ring: {...start, right: start.left + parseFloat(link.width), bottom: start.top + parseFloat(link.height), style: link.outlineStyle},
        words: [...row.querySelectorAll('time, span, a, .summary')].map(element => element.getBoundingClientRect().toJSON())
      };
    });
    expect(ring.style).toBe('solid');
    // With room for the ring itself between it and the window's edge.
    expect(ring.left).toBeGreaterThanOrEqual(4);
    expect(ring.right).toBeLessThanOrEqual(size.width - 4);
    for (const {left, right, top, bottom} of words) {
      expect(left - ring.left).toBeGreaterThanOrEqual(8);
      expect(ring.right - right).toBeGreaterThanOrEqual(8);
      expect(top - ring.top).toBeGreaterThanOrEqual(8);
      expect(ring.bottom - bottom).toBeGreaterThanOrEqual(8);
    }
  }
});

test('the keyboard brings all of a row, or of the link after the rows, into view with its ring', async ({page}) => {
  for (const [width, height] of [[320, 640], [390, 664], [1440, 900]]) {
    await page.setViewportSize({width, height});
    await page.goto('/');
    const links = page.locator('main article a, main nav a');
    await expect(links).toHaveCount(11);
    const check = async () => {
      const {name, top, bottom} = await page.evaluate(() => {
        const link = document.activeElement;
        const {top, bottom} = (link.closest('article') ?? link).getBoundingClientRect();
        return {name: link.textContent, top, bottom};
      });
      // The ring is 12px outside a row and 5px outside a link.
      const around = await page.evaluate(() => document.activeElement.closest('article') ? 14 : 5);
      expect(top - around, `${name} at ${width}px`).toBeGreaterThanOrEqual(0);
      expect(bottom + around, `${name} at ${width}px`).toBeLessThanOrEqual(height);
    };
    await links.first().focus();
    for (let i = 1; i < 11; i++) {
      await page.keyboard.press('Tab');
      await check();
    }
    await expect(page.getByRole('link', {name: 'Older posts'})).toBeFocused();
    for (let i = 1; i < 11; i++) {
      await page.keyboard.press('Shift+Tab');
      await check();
    }
  }
});

test('a row is one link, named by its title, and reads in order', async ({page}) => {
  await page.goto('/');
  const rows = page.locator('main article');
  await expect(rows).toHaveCount(10);
  for (const row of await rows.all()) await expect(row.getByRole('link')).toHaveCount(1);
  const soup = rows.nth(2);
  await expect(soup.getByRole('heading', {level: 2}).getByRole('link', {name: 'Soup', exact: true})).toHaveCount(1);
  await expect(soup.locator('time')).toHaveAttribute('datetime', '2026-11-21');
  expect((await soup.innerText()).split('\n').filter(line => line.trim())).toEqual(['21 Nov 2026', 'Cooking', 'Soup', 'Four ingredients, one pot, and no recipe worth the name.']);
});

test('members-only and paid posts say so beside the date, and no post shows an image', async ({page}) => {
  await page.goto('/');
  const row = title => page.locator('main article').filter({has: page.getByRole('link', {name: title})});
  await expect(row('Letters I didn’t send').locator('p').first()).toHaveText(/15 Sep 2026\s+Writing\s+Members only/);
  await expect(row('A bicycle, repaired twice').locator('p').first()).toHaveText(/3 Sep 2026\s+Making\s+Paid members only/);
  await expect(page.getByText('embers only')).toHaveCount(2);
  await expect(page.locator('main article img')).toHaveCount(0);
});

test('a long topic in a row breaks instead of widening the page, with text at twice its size', async ({page}) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({width, height: 844});
    await page.goto('/');
    await page.addStyleTag({content: ':root { font-size: 200%; }'});
    await page.locator('.row .meta span').first().evaluate(topic => topic.textContent = 'Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('the second page has the older posts and no introduction', async ({page}) => {
  await page.goto('/');
  await page.getByRole('link', {name: 'Older posts'}).click();
  await expect(page).toHaveURL(/\/page\/2\/$/);
  await expect(headline(page)).toHaveText('Older posts');
  await expect(page.locator('main article')).toHaveCount(7);
  await expect(page.locator('.intro')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('link', {name: 'Older posts'})).toHaveCount(0);
  await page.getByRole('link', {name: 'Newer posts'}).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole('link', {name: 'Newer posts'})).toHaveCount(0);
});

test('the link to older posts is there however many people open the page at once', async ({request}) => {
  // Ghost loads its own partials before the theme's, so one with the same name as Ghost's can be swapped for it.
  const pages = await Promise.all(Array.from({length: 40}, async () => (await request.get('/')).text()));
  expect(pages.filter(html => html.includes('rel="next">Older posts<')).length).toBe(40);
});

test('every page has one main heading', async ({page}) => {
  for (const path of ['/', '/page/2/', '/tag/writing/', '/author/evan/', '/keep-a-notebook/', '/about/']) {
    await page.goto(path);
    await expect(headline(page), path).toHaveCount(1);
  }
});

test('nothing moves while a slow photo loads', async ({page}) => {
  await page.route('**/content/images/**', async route => {
    await new Promise(done => setTimeout(done, 1500));
    await route.continue();
  });
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/');
    await photo(page).evaluate(image => image.decode());
    const shift = await page.evaluate(() => new Promise(done => {
      new PerformanceObserver(list => done(list.getEntries().reduce((sum, {value}) => sum + value, 0))).observe({type: 'layout-shift', buffered: true});
      setTimeout(done, 300, 0);
    }));
    expect(shift, `${size.width}px`).toBeLessThan(.02);
  }
});
