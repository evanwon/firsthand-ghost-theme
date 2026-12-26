import {expect} from '@playwright/test';
import {ends, owner, preview, signIn, test} from './helpers.mjs';
import {aside, card, image, lexical, link, p, paywall, quote} from './site/lexical.mjs';

const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};
const DESCRIPTION = 'Essays about work, home, and paying closer attention to both.';
const FEW_WORDS = 'I live by the sea with too many notebooks. Start with the one about ruining them.';

const headline = page => page.getByRole('heading', {level: 1});
const photo = page => page.locator('.intro-photo');
const box = locator => locator.evaluate(element => {
  const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
  return {left: Math.round(left), right: Math.round(right), top, bottom, width, height};
});

/** Makes a page for one test. Nothing links to it, so other tests don't notice. */
async function withPage(data, run) {
  const admin = await owner();
  const {id, slug} = await admin.page({status: 'published', ...data});
  try {
    await run(slug);
  } finally {
    await admin.request('DELETE', `pages/${id}/`);
  }
}

const picture = async () => {
  const {pages: [{feature_image: address}]} = await (await owner()).request('GET', 'pages/?filter=slug:intro');
  return address;
};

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

  test('with a sentence as the headline and a few words under it', async ({page}) => withPage({
    title: 'I’m Marit Osei. I write essays about work, home, and paying closer attention to both.',
    feature_image: await picture(),
    lexical: lexical([p(FEW_WORDS)])
  }, async slug => {
    await preview(page, {custom: {intro_page: slug}});
    await page.setViewportSize(PHONE);
    await page.goto('/');
    for (const part of [photo(page), headline(page), page.getByText(FEW_WORDS), page.locator('.intro form')]) await expect(part).toBeInViewport({ratio: 1});
  }));
});

test('on a desktop the photo fills the margin and what is read starts at the line', async ({page}) => {
  for (const [width, height, line] of [[800, 1000, 260], [1024, 768, 307.2], [1440, 900, 432], [2200, 1200, 540]]) {
    await page.setViewportSize({width, height});
    await page.goto('/');
    const at = `${width}px`;
    const portrait = await box(photo(page));
    expect(portrait.left, at).toBe(0);
    expect(portrait.right, at).toBeCloseTo(line - 40, 0);
    expect(portrait.width / portrait.height, at).toBeCloseTo(4 / 5, 2);
    const row = page.locator('main article').first();
    for (const part of [headline(page), page.locator('.intro input'), row.locator('h2'), row.locator('p').last(), page.getByRole('link', {name: 'Older posts'})]) {
      expect((await box(part)).left, at).toBeCloseTo(line, 0);
    }
    const name = await box(page.getByRole('banner').getByRole('link', {name: 'Marit Osei'}));
    expect((await box(row.locator('time'))).left, at).toBeCloseTo(name.left, 0);
    expect((await box(row.locator('p').last())).right, at).toBeLessThanOrEqual(line + 640 + 1);
  }
});

test('the photo comes first, in the size the screen needs', async ({page}) => {
  await page.goto('/');
  await expect(photo(page)).toHaveAttribute('fetchpriority', 'high');
  await expect(photo(page)).toHaveAttribute('alt', 'Marit Osei');
  // 392px wide on a 1440px desktop.
  await page.setViewportSize(DESKTOP);
  await page.reload();
  expect(await photo(page).evaluate(image => image.decode().then(() => image.currentSrc))).toContain('/size/w640/');
});

test('on a sharp desktop screen the photo is large enough for a landscape picture', async ({browser}) => {
  // The column is 392px wide, so 784 on this screen, but a 3:2 picture is enlarged to 1470 to fill its height.
  const page = await (await browser.newContext({viewport: DESKTOP, deviceScaleFactor: 2})).newPage();
  await page.goto('/');
  expect(await photo(page).evaluate(image => image.decode().then(() => image.currentSrc))).toContain('/size/w1280/');
});

test('without a page to show, the site’s title, description and cover introduce it', async ({page}) => {
  const draft = await (await owner()).page({title: 'Not ready', status: 'draft'});
  try {
    for (const introPage of ['', '/intro/', 'no such page', 'it’s', "it's", '{{oops', draft.slug]) {
      await preview(page, {custom: {intro_page: introPage}});
      expect((await page.goto('/')).status(), introPage).toBe(200);
      for (const size of [PHONE, DESKTOP]) {
        await page.setViewportSize(size);
        const where = `“${introPage}” at ${size.width}px`;
        await expect(headline(page), where).toHaveText('Marit Osei');
        await expect(page.locator('.intro-content'), where).toHaveText(DESCRIPTION);
        // The description is a sentence, so it has the size of text.
        expect(await page.locator('.intro-content p').evaluate(text => parseFloat(getComputedStyle(text).fontSize)), where).toBeLessThan(24);
        await expect(photo(page), where).toHaveAttribute('src', /cover/);
        const {left, right, width, height} = await box(photo(page));
        expect([left, right], where).toEqual([size === PHONE ? 0 : 432, size.width]);
        expect(width / height, where).toBeGreaterThan(1.3);
        await expect(page.locator('.intro form'), where).toBeVisible();
      }
      await page.unrouteAll();
    }
  } finally {
    await (await owner()).request('DELETE', `pages/${draft.id}/`);
  }
});

test('without a description or a cover, the site’s title introduces it', async ({page}) => {
  await preview(page, {d: '', cover: '', custom: {intro_page: ''}});
  expect((await page.goto('/')).status()).toBe(200);
  await expect(headline(page)).toHaveText('Marit Osei');
  await expect(page.locator('.intro-content')).toHaveCount(0);
  await expect(photo(page)).toHaveCount(0);
});

test('a page without a photo shows none, not the cover', async ({page}) => withPage({title: 'Hello', lexical: lexical([p('Words only.')])}, async slug => {
  await preview(page, {custom: {intro_page: slug, intro_image: 'Portrait'}});
  await page.goto('/');
  await expect(headline(page)).toHaveText('Hello');
  await expect(page.locator('.intro').getByText('Words only.')).toBeVisible();
  await expect(photo(page)).toHaveCount(0);
}));

test('Intro image: Wide runs from the line off the right edge, and None shows no image', async ({page}) => {
  await preview(page, {custom: {intro_page: 'intro', intro_image: 'Wide'}});
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  const wide = await box(photo(page));
  expect([wide.left, wide.right]).toEqual([432, 1440]);
  expect(wide.top).toBeGreaterThan((await box(page.locator('.intro form'))).bottom);
  await page.setViewportSize(PHONE);
  const phone = await box(photo(page));
  expect([phone.left, phone.right]).toEqual([0, 390]);
  expect(phone.bottom).toBeLessThan((await box(headline(page))).top);
  expect(phone.width / phone.height).toBeCloseTo(1.4, 1);
  await page.unrouteAll();

  for (const introPage of ['intro', '']) {
    await preview(page, {custom: {intro_page: introPage, intro_image: 'None'}});
    await page.goto('/');
    await expect(headline(page)).toBeVisible();
    await expect(page.locator('.intro img')).toHaveCount(0);
    await page.unrouteAll();
  }
});

test('a members-only page shows its title and photo to everyone, and its words to members', async ({page}) => withPage({
  title: 'A quieter introduction',
  feature_image: await picture(),
  visibility: 'members',
  lexical: lexical([p('A free first line.'), paywall(), p('Words for members.')])
}, async slug => {
  const intro = page.locator('.intro');
  await preview(page, {custom: {intro_page: slug}});
  expect((await page.goto('/')).status()).toBe(200);
  await expect(headline(page)).toHaveText('A quieter introduction');
  await expect(photo(page)).toBeVisible();
  await expect(intro.getByText('Words for members.')).toHaveCount(0);
  // Only the headline and the form are left: no message from Ghost about subscribing to read this.
  expect((await intro.innerText()).split('\n').filter(line => line.trim())).toEqual(['A quieter introduction', 'Email address', 'Subscribe']);

  await page.unrouteAll();
  await signIn(page, 'free@example.com');
  await preview(page, {custom: {intro_page: slug}});
  await page.goto('/');
  await expect(intro.getByText('Words for members.')).toBeVisible();
  await expect(intro.locator('form')).toHaveCount(0);
}));

test('links and cards in the introduction work and stay in the text column', async ({page}) => {
  const src = await picture();
  await withPage({
    title: 'Hello',
    lexical: lexical([
      p('Start with ', link('the notebook', '/keep-a-notebook/'), ', then write to me.'),
      card('button', {buttonText: 'Write to me', alignment: 'left', buttonUrl: '/contact/'}),
      ...['regular', 'wide', 'full'].map(cardWidth => image({src, width: 1600, height: 2000, cardWidth, alt: cardWidth}))
    ])
  }, async slug => {
    await preview(page, {custom: {intro_page: slug}});
    for (const [size, left, width] of [[PHONE, 20, 350], [DESKTOP, 432, 640]]) {
      await page.setViewportSize(size);
      await page.goto('/');
      const intro = page.locator('.intro');
      const parts = [intro.getByRole('link', {name: 'the notebook'}), intro.getByRole('link', {name: 'Write to me'}), ...await intro.locator('img').all()];
      expect(parts).toHaveLength(5);
      for (const part of parts) {
        const edges = await box(part);
        expect(edges.left).toBeGreaterThanOrEqual(left);
        expect(edges.right).toBeLessThanOrEqual(left + width);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);
    }
    await page.locator('.intro').getByRole('link', {name: 'the notebook'}).click();
    await expect(page).toHaveURL(/\/keep-a-notebook\/$/);
    await page.goBack();
    await page.locator('.intro').getByRole('link', {name: 'Write to me'}).click();
    await expect(page).toHaveURL(/\/contact\/$/);
  });
});

test('a wide table or a long line of code scrolls by itself, and the page doesn’t', async ({page}) => withPage({
  title: 'Hello',
  lexical: lexical([
    card('html', {html: `<table><tr>${'<td>Departures</td>'.repeat(12)}</tr></table>`}),
    card('codeblock', {code: 'departure '.repeat(40), language: 'js'})
  ])
}, async slug => {
  await preview(page, {custom: {intro_page: slug}});
  await page.setViewportSize({width: 320, height: 640});
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  for (const name of ['table', 'pre']) {
    const wide = page.locator(`.intro ${name}`);
    expect(await wide.evaluate(element => (element.scrollLeft = 50, element.scrollLeft)), name).toBe(50);
  }
}));

test('a quote doesn’t look like the writer’s own words, in the introduction or in an article', async ({page}) => {
  const words = 'You have used the word “quiet” eleven times.';
  const body = lexical([p('A friend read my first draft and wrote back:'), quote(words), aside(words)]);
  await withPage({title: 'Hello', lexical: body}, async slug => {
    await preview(page, {custom: {intro_page: slug}});
    for (const path of ['/', `/${slug}/`]) {
      for (const size of [PHONE, DESKTOP]) {
        await page.setViewportSize(size);
        await page.goto(path);
        const text = page.locator('.intro-content, .gh-content');
        const look = locator => locator.evaluate(element => {
          const {fontStyle, fontSize, textAlign, paddingInlineStart} = getComputedStyle(element);
          return {fontStyle, fontSize: parseFloat(fontSize), textAlign, paddingInlineStart, left: Math.round(element.getBoundingClientRect().left)};
        });
        const own = await look(text.locator('p'));
        const quoted = await look(text.locator('blockquote').first());
        const large = await look(text.locator('blockquote.kg-blockquote-alt'));
        const where = `${path} at ${size.width}px`;
        expect(own.fontStyle, where).toBe('normal');
        for (const {fontStyle, textAlign, paddingInlineStart, left} of [quoted, large]) {
          expect({fontStyle, textAlign, paddingInlineStart, left}, where).toEqual({fontStyle: 'italic', textAlign: own.textAlign, paddingInlineStart: '0px', left: own.left});
        }
        expect(quoted.fontSize / own.fontSize, where).toBeCloseTo(1.28, 1);
        expect(large.fontSize, where).toBeGreaterThan(quoted.fontSize * 1.1);
      }
    }
  });
});

test('words that read from right to left end on the left, and still start at the line', async ({page}) => withPage({
  title: 'مرحبا، أنا ماريت.',
  lexical: lexical([p('أكتب عن العمل والبيت.')])
}, async slug => {
  await preview(page, {custom: {intro_page: slug}});
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/');
    for (const part of [headline(page), page.locator('.intro-content p')]) expect(await ends(part)).toEqual({period: 'left', at: size === PHONE ? 20 : 432});
  }
}));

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
  for (const path of ['/', '/page/2/', '/tag/writing/', '/author/marit/', '/keep-a-notebook/', '/about/']) {
    await page.goto(path);
    await expect(headline(page), path).toHaveCount(1);
  }
});

test('nothing moves while a slow photo loads', async ({page}) => {
  for (const custom of [{intro_page: 'intro'}, {intro_page: 'intro', intro_image: 'Wide'}, {intro_page: ''}]) {
    await preview(page, {custom});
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
      expect(shift, `${JSON.stringify(custom)} at ${size.width}px`).toBeLessThan(.02);
    }
    await page.unrouteAll();
  }
});
