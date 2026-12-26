import {expect} from '@playwright/test';
import {copied, owner, preview, signIn, test, withArticle, withClipboard} from './helpers.mjs';
import {aside, card, code, h, h2, image, italic, lexical, link, p, quote} from './site/lexical.mjs';

const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};
// Where the margin starts and the text's line is on that desktop.
const EDGE = 46;
const LINE = 432;
const WORDS = 'You stand on the slip with your bag and watch the boat get smaller, and then you go home and make the coffee you skipped.';

const box = locator => locator.evaluate(element => {
  const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
  // Firefox has it from a grid of its own.
  return Object.fromEntries(Object.entries({left, right, top, bottom, width, height}).map(([name, value]) => [name, Math.round(value * 100) / 100]));
});
const round = values => values.map(Math.round);
const picture = async slug => {
  const {posts: [{feature_image: address}]} = await (await owner()).request('GET', `posts/?filter=slug:${slug}`);
  return address;
};
const landscape = () => picture('ferry-timetable'); // 2400x1350
const portrait = () => picture('things-my-grandmother-labeled'); // 1200x1800
const authors = async (...slugs) => {
  const {users} = await (await owner()).request('GET', 'users/?limit=all');
  return slugs.map(slug => ({id: users.find(user => user.slug === slug).id}));
};
const noSidewaysScroll = async (page, width) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

test('the opening is in order and lined up on a phone', async ({page}) => {
  await page.setViewportSize(PHONE);
  await page.goto('/keep-a-notebook/');
  const at = s => page.locator(s).first().boundingBox();
  const [title, summary, photo, text] = await Promise.all(['h1', '.opening .summary', '.writer img', '.gh-content > p'].map(at));
  expect([title.x, summary.x, photo.x, text.x]).toEqual([20, 20, 20, 20]);
  expect(title.y < summary.y && summary.y < photo.y && photo.y < text.y).toBe(true);
  expect([photo.width, photo.height]).toEqual([80, 80]);
  const [name, date, share] = await Promise.all([page.locator('.writer a span'), page.locator('.writer time'), page.locator('.share')].map(box));
  expect(name.left).toBe(116);
  expect(date.left).toBe(116);
  expect(date.top).toBeGreaterThanOrEqual(name.bottom - 1);
  expect(date.bottom).toBeLessThan(photo.y + photo.height + 1);
  expect(share.right).toBe(370);
  expect(share.height).toBeGreaterThanOrEqual(44);
});

test('on a desktop the author is in the margin, beside the title', async ({page}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('/keep-a-notebook/');
  const parts = ['.writer img', '.writer a span', '.writer time', '.share'].map(s => box(page.locator(s).first()));
  const [photo, name, date, share] = await Promise.all(parts);
  expect(round([photo.left, name.left, date.left, share.left])).toEqual([EDGE, EDGE, EDGE, EDGE]);
  expect(round([photo.width, photo.height])).toEqual([120, 120]);
  expect(photo.bottom < name.top && name.bottom <= date.top + 1 && date.bottom <= share.top + 1).toBe(true);
  for (const part of ['h1', '.opening .summary', '.gh-content > p', '.signed img', '.nearby > h2', '.nearby h3 a', '.comments h2']) {
    expect(Math.round((await box(page.locator(part).first())).left), part).toBe(LINE);
  }
  const title = await box(page.locator('h1'));
  expect(Math.abs(title.top - photo.top)).toBeLessThan(2);
});

test('on the narrowest phones the photo is smaller', async ({page}) => {
  await page.setViewportSize({width: 320, height: 640});
  await page.goto('/keep-a-notebook/');
  expect(await page.locator('.writer img').boundingBox()).toMatchObject({x: 20, width: 64, height: 64});
});

test('without a photo, the name lines up with the text', async ({page}) => {
  for (const [size, left] of [[PHONE, 20], [DESKTOP, EDGE]]) {
    await page.setViewportSize(size);
    await page.goto('/same-path/');
    await expect(page.locator('.writer img')).toHaveCount(0);
    for (const part of ['.writer a span', '.writer time']) expect(Math.round((await box(page.locator(part))).left)).toBe(left);
  }
  await page.getByRole('link', {name: 'Jonas Field'}).first().click();
  await expect(page).toHaveURL(/\/author\/jonas\/$/);
});

test('two authors show two photos and names, and both bios', async ({page}) => {
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/finishing-bad-books/');
    await expect(page.locator('.writer a.by')).toHaveText(['Evan Firsthand', 'Ines Halloran']);
    await expect(page.locator('.writer img')).toHaveCount(2);
    await expect(page.locator('.writer time')).toHaveCount(1);
    expect(Math.abs((await box(page.locator('.tags'))).top - (await box(page.locator('.writer time'))).bottom)).toBeLessThan(3);
    await expect(page.locator('.author h2')).toHaveText(['Evan Firsthand', 'Ines Halloran']);
    await expect(page.locator('.author p')).toHaveCount(2);
    // The form belongs to neither of them, so it has its heading.
    await expect(page.locator('main > article > h2')).toHaveText('New posts by email');
    await expect(page.locator('main > article > form')).toBeVisible();
    for (const row of await page.locator('.writer .by').all()) {
      const [photo, name] = [await box(row.locator('img')), await box(row.locator('span'))];
      expect(name.left).toBeGreaterThan(photo.right);
      expect(name.top + name.height / 2).toBeCloseTo(photo.top + photo.height / 2, 0);
    }
  }
});

test('no reading time, and the public topics once, under the date', async ({page}) => {
  await page.goto('/keep-a-notebook/');
  await expect(page.locator('body')).not.toContainText(/\bmin(ute)?s? read/i);
  await expect(page.locator('.writer time')).toHaveAttribute('datetime', '2026-12-14');
  await expect(page.getByRole('main').locator('a[href*="/tag/"]')).toHaveText(['Writing', 'Habits', 'Paper']);
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    const [photo, name, date, topics, share] = await Promise.all(['img', 'a span', 'time', '.tags', '.share'].map(part => box(page.locator(`.writer ${part}`).first())));
    expect([date.left, topics.left]).toEqual([name.left, name.left]);
    expect(topics.top).toBeCloseTo(date.bottom, 0);
    // On a phone they are beside the photo, so the opening is as tall as without them.
    if (size === PHONE) expect(topics.bottom).toBeLessThanOrEqual(photo.bottom);
    else expect(share.top).toBeGreaterThanOrEqual(topics.bottom);
  }
  await withArticle({tags: ['#import', 'Life'].map(name => ({name})), lexical: lexical([p(WORDS)])}, async path => {
    await page.goto(path);
    await expect(page.locator('.tags a')).toHaveText(['Life']);
  });
});

test('an article without extras leaves nothing behind', async ({page}) => withArticle({
  title: 'Soup.', authors: await authors('jonas'), tags: [{name: '#import'}], lexical: lexical([p(WORDS)])
}, async path => {
  await page.goto(path);
  // The title, the author's name, the date, Share, the text, the author's bio and the form.
  expect((await page.locator('main > article').innerText()).split('\n').filter(line => line.trim())).toEqual([
    'Soup.', 'Jonas Field', '1 Jan 2020', 'Share', WORDS, 'Jonas Field', 'Jonas keeps the horse on Evan’s path.', 'Email address', 'Subscribe'
  ]);
  for (const part of ['.opening .summary', '.feature', '.tags', '.writer img', '.author img']) await expect(page.locator(part), part).toHaveCount(0);
  // Without a topic, the newest posts.
  await expect(page.locator('.nearby h3')).toHaveText([/^Keep a notebook/, /^What the ferry/]);
}));

test('the feature image comes after the author and keeps its shape', async ({page}) => {
  const cases = [['wide', await landscape(), 2400 / 1350], ['tall', await portrait(), 1200 / 1800]];
  for (const [name, feature_image, shape] of cases) {
    await withArticle({feature_image, custom_excerpt: 'A summary.', lexical: lexical([p(WORDS)])}, async path => {
      for (const size of [PHONE, {width: 390, height: 500}, {width: 740, height: 360}, DESKTOP]) {
        const phone = size !== DESKTOP;
        await page.setViewportSize(size);
        await page.goto(path);
        const where = `${name} at ${size.width}x${size.height}`;
        const photo = page.locator('.feature img');
        await photo.evaluate(element => element.decode());
        const edges = await box(photo);
        if (!phone) expect(edges.height, where).toBeLessThanOrEqual(size.height);
        expect(edges.top, where).toBeGreaterThan((await box(page.locator('.opening .summary'))).bottom);
        expect(Math.round(edges.left), where).toBe(phone ? 0 : LINE);
        if (phone) expect(edges.top, where).toBeGreaterThan((await box(page.locator('.writer'))).bottom);
        // Whole, whatever box it is in: either the box has its shape, or the picture fits inside it.
        const fits = await photo.evaluate(element => getComputedStyle(element).objectFit === 'contain');
        if (!fits) expect(edges.width / edges.height, where).toBeCloseTo(shape, 1);
        // Without a gap beside it on a phone, however tall it is.
        if (name === 'wide' || phone) {
          expect(edges.right, where).toBe(size.width);
          expect(edges.width / edges.height, where).toBeCloseTo(shape, 2);
        }
      }
    });
  }
});

test('the feature image has its size before it arrives, and only when Ghost gives this image’s size', async ({page}) => {
  const [feature_image, og_image] = [await landscape(), await portrait()];
  await page.route('**/content/images/**', route => route.abort());
  for (const [data, size] of [[{}, ['1200', '675']], [{og_image}, [null, null]]]) {
    await withArticle({feature_image, ...data, lexical: lexical([p(WORDS)])}, async path => {
      await page.goto(path);
      const photo = page.locator('.feature img');
      expect([await photo.getAttribute('width'), await photo.getAttribute('height')]).toEqual(size);
    });
  }
});

test('captions are beside images on a desktop and under them on a phone', async ({page}) => {
  await page.goto('/keep-a-notebook/');
  for (const [size, beside] of [[DESKTOP, true], [{width: 800, height: 900}, true], [PHONE, false]]) {
    await page.setViewportSize(size);
    for (const [index, right] of [[0, size.width], [1, Math.min(size.width - (beside ? 28 : 0), beside && size === DESKTOP ? LINE + 640 : Infinity)]]) {
      const figure = page.locator('.gh-content > .kg-image-card').nth(index);
      await figure.scrollIntoViewIfNeeded();
      const [photo, caption] = [await box(figure.locator('img')), await box(figure.locator('figcaption'))];
      const where = `image ${index + 1} at ${size.width}px`;
      // Here it depends on the browser whether there is room beside the author.
      if (size.width === 800 && !index) continue;
      expect(Math.round(photo.right), where).toBe(right);
      if (beside) {
        expect(caption.right, where).toBeLessThanOrEqual(photo.left);
        expect(Math.abs(caption.bottom - photo.bottom), where).toBeLessThan(2);
      } else {
        expect(photo.left, where).toBe(0);
        expect(caption.top, where).toBeGreaterThanOrEqual(photo.bottom);
      }
    }
  }
});

/** Pairs of things in the desktop margin, or full-width images, that lie over each other. */
const overlaps = page => page.evaluate(() => {
  const inner = element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect();
  };
  const things = [
    ...[...document.querySelectorAll('.writer')].map(element => ['writer', element.getBoundingClientRect()]),
    ...[...document.querySelectorAll('figcaption')].map(element => ['caption', inner(element)]),
    ...[...document.querySelectorAll('.kg-width-full img')].map(element => ['full', element.getBoundingClientRect()]),
    ...[...document.querySelectorAll('figure:not(.kg-width-full) img, .gh-content > p')].map(element => ['text', element.getBoundingClientRect()])
  ];
  return things.flatMap(([a, x], index) => things.slice(index + 1)
    .filter(([, y]) => x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1)
    .map(([b]) => `${a} over ${b}`));
});

test('nothing in the margin overlaps, however short the opening is', async ({page}) => {
  const src = await landscape();
  const caption = 'The 7:40, which waits for nobody, seen from the slip on a morning when I was, for once, already standing on it.';
  // A very low picture, so that its caption would be level with the author.
  const low = cardWidth => image({src, width: 2400, height: 200, cardWidth, caption, alt: ''});
  for (const cardWidth of ['regular', 'wide', 'full']) {
    await withArticle({title: 'Soup', authors: await authors('evan', 'ines', 'jonas'), lexical: lexical([low(cardWidth), p(WORDS), low(cardWidth), p(WORDS)])}, async path => {
      await page.goto(path);
      for (const size of [PHONE, {width: 800, height: 900}, DESKTOP, {width: 2200, height: 1200}]) {
        await page.setViewportSize(size);
        const where = `${cardWidth} at ${size.width}px`;
        expect(await overlaps(page), where).toEqual([]);
        const last = page.locator('.kg-image-card').nth(1);
        const [photo, words] = [await box(last.locator('img')), await box(last.locator('figcaption'))];
        // Further down there is room again.
        if (size.width >= 800 && cardWidth !== 'full') expect(words.right, where).toBeLessThanOrEqual(photo.left);
        else expect(words.top, where).toBeGreaterThanOrEqual(photo.bottom);
        if (cardWidth === 'full') expect([photo.left, photo.right], where).toEqual([0, size.width]);
        await noSidewaysScroll(page, size.width);
      }
    });
  }
});

test('long lines of code, wide tables and long words don’t make the page scroll sideways', async ({page}) => withArticle({
  title: 'Rindfleischetikettierungsüberwachungsaufgaben',
  custom_excerpt: 'https://example.com/a-very-long-address-that-somebody-pasted-into-a-summary-without-thinking-about-it',
  lexical: lexical([
    p('See ', link(`https://example.com/${'address'.repeat(20)}`, 'https://example.com/'), ' and ', code('npm run something-with-a-very-long-name -- --and-an-option-that-goes-on')),
    card('codeblock', {code: `const boats = [${'"the 7:40", '.repeat(30)}];`, language: 'js'}),
    card('html', {html: `<table><tr>${'<td>Departures</td>'.repeat(20)}</tr></table>`})
  ])
}, async path => {
  for (const width of [320, 390, 800, 1440]) {
    await page.setViewportSize({width, height: 900});
    await page.goto(path);
    await noSidewaysScroll(page, width);
    for (const name of ['table', 'pre']) {
      expect(await page.locator(`.gh-content ${name}`).evaluate(element => (element.scrollLeft = 50, element.scrollLeft)), name).toBe(50);
    }
  }
}));

test('a long topic breaks instead of widening the page, with text at twice its size', async ({page}) => withArticle({
  tags: [{name: 'Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz'}], lexical: lexical([p(WORDS)])
}, async path => {
  for (const width of [320, 390]) {
    await page.setViewportSize({width, height: 844});
    await page.goto(path);
    await page.addStyleTag({content: ':root { font-size: 200%; }'});
    await noSidewaysScroll(page, width);
    expect((await box(page.locator('.tags a'))).right).toBeLessThanOrEqual(width - 20);
  }
}));

test('a topic of two lines keeps a finger’s distance from the next', async ({page}) => withArticle({
  tags: [{name: 'Things my grandmother said about the weather, boats and bread'}, {name: 'Life'}], lexical: lexical([p(WORDS)])
}, async path => {
  await page.setViewportSize(PHONE);
  await page.goto(path);
  // The middle of each line of text.
  const lines = await page.locator('.tags a').evaluateAll(links => links.flatMap(link => {
    const range = document.createRange();
    range.selectNodeContents(link);
    return [...range.getClientRects()].map(({top, height}) => top + height / 2);
  }));
  expect(lines).toHaveLength(3);
  expect(lines[2] - lines[1]).toBeGreaterThanOrEqual(43.5);
  // And the name is still at the top.
  expect((await box(page.locator('.writer a span'))).top).toBeCloseTo((await box(page.locator('.writer'))).top, 0);
}));

test('the author’s name after the article is easy to tap', async ({page}) => {
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/finishing-bad-books/');
    const [name, bio, next] = await Promise.all(['.author h2', '.author p', '.author + .author h2'].map(part => box(page.locator(part).first())));
    for (const link of await page.locator('.author a').all()) expect((await box(link)).height).toBeGreaterThanOrEqual(44);
    // The room for a finger is not seen: the words are as far apart as their margins say.
    expect(name.height).toBeCloseTo(26, 0);
    expect(bio.top - name.bottom).toBeCloseTo(4, 0);
    expect(next.top - bio.bottom).toBeCloseTo(20, 0);
  }
});

test('headings step down in size, and sit nearer to what follows than to what comes before', async ({page}) => withArticle({
  lexical: lexical([1, 2, 3, 4, 5, 6].flatMap(level => [p(WORDS), h(level, `Level ${level}`)]).concat(p(WORDS)))
}, async path => {
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto(path);
    const sizes = [];
    for (const level of [1, 2, 3, 4, 5, 6]) {
      const heading = page.getByRole('heading', {name: `Level ${level}`, exact: true});
      const {fontSize, above, below} = await heading.evaluate(element => ({
        fontSize: parseFloat(getComputedStyle(element).fontSize),
        above: element.getBoundingClientRect().top - element.previousElementSibling.getBoundingClientRect().bottom,
        below: element.nextElementSibling.getBoundingClientRect().top - element.getBoundingClientRect().bottom
      }));
      sizes.push(fontSize);
      expect(above, `level ${level}`).toBeGreaterThan(below * 2);
    }
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(sizes[0]).toBeLessThan(await page.getByRole('heading', {level: 1}).first().evaluate(element => parseFloat(getComputedStyle(element).fontSize)));
  }
}));

test('italics stand out in a quote, and an embed’s own text is left alone', async ({page}) => withArticle({
  lexical: lexical([
    quote('The good notebook is the one with ', italic('the coffee'), ' on it.'),
    aside('A large one with ', italic('the tea'), '.'),
    card('html', {html: '<blockquote class="twitter-tweet"><p id="fallback">A tweet</p></blockquote>'}),
    card('embed', {embedType: 'twitter', html: '<blockquote><p id="embedded">A tweet</p></blockquote>', metadata: {}})
  ])
}, async path => {
  await page.goto(path);
  const look = locator => locator.evaluate(element => getComputedStyle(element).fontStyle);
  expect(await look(page.locator('blockquote').first())).toBe('italic');
  for (const words of ['the coffee', 'the tea']) expect(await look(page.getByText(words, {exact: true})), words).toBe('normal');
  for (const id of ['fallback', 'embedded']) {
    expect(await page.locator(`#${id}`).evaluate(element => {
      const {fontStyle, fontSize} = getComputedStyle(element);
      return [fontStyle, fontSize === getComputedStyle(element.closest('.gh-content')).fontSize];
    }), id).toEqual(['normal', true]);
  }
}));

test('two more posts follow, from the same topic first and then the newest', async ({page}) => {
  for (const [path, titles] of [
    ['/keep-a-notebook/', ['Letters I didn’t send', 'On being asked what a piece is about']],
    // One other post about reading, and none about cooking.
    ['/finishing-bad-books/', ['Reading in the bath', 'Keep a notebook you’re allowed to ruin']],
    ['/soup/', ['Keep a notebook you’re allowed to ruin', 'What the ferry timetable taught me about deadlines']]
  ]) {
    await page.goto(path);
    await expect(page.locator('.nearby h3'), path).toHaveText(titles);
  }
  await page.locator('.nearby a').first().click();
  await expect(page).toHaveURL(/\/keep-a-notebook\/$/);
});

test('after the text: the writer with the form, then more posts, then the comments', async ({page}) => {
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/keep-a-notebook/');
    const [photo, name, bio, form, more, comments] = await Promise.all(
      ['.signed img', '.signed h2', '.signed > p', '.signed form', '.nearby', '.comments'].map(part => box(page.locator(part)))
    );
    for (const words of [name, bio]) expect(words.left).toBeGreaterThan(photo.right);
    expect(name.bottom <= bio.top && bio.bottom < form.top && form.bottom <= more.top && more.bottom <= comments.top).toBe(true);
    // On a desktop the form ends level with the photo, and on a phone it is as wide as the text.
    if (size === DESKTOP) expect(Math.abs(form.bottom - photo.bottom)).toBeLessThan(3);
    else expect([form.left, form.right].map(Math.round)).toEqual([20, 370]);
    await expect(page.locator('.author').getByRole('heading')).toHaveText(['Evan Firsthand']);
  }
});

test('the owner’s heading for the form is above it, after the bio too', async ({page}) => {
  await preview(page, {custom: {subscribe_heading: 'Letters from Evan'}});
  await page.goto('/keep-a-notebook/');
  await expect(page.locator('.author').getByRole('heading')).toHaveText(['Evan Firsthand', 'Letters from Evan']);
});

test('without a bio, the form’s heading is beside the photo in its place', async ({page}) => {
  const admin = await owner();
  const {users: [{profile_image}]} = await admin.request('GET', 'users/me/');
  const {id} = await admin.author({name: 'No Bio', slug: 'no-bio', profile_image});
  try {
    await withArticle({authors: [{id}], lexical: lexical([p(WORDS)])}, async path => {
      for (const size of [PHONE, DESKTOP]) {
        await page.setViewportSize(size);
        await page.goto(path);
        await expect(page.locator('.author').getByRole('heading')).toHaveText(['No Bio', 'New posts by email']);
        const [photo, name, heading, form] = await Promise.all(['img', 'h2', 'h2 + h2', 'form'].map(part => box(page.locator(`.author ${part}`).first())));
        for (const words of [name, heading]) expect(words.left).toBeGreaterThan(photo.right);
        expect(name.bottom <= heading.top && heading.bottom < form.top).toBe(true);
        if (size === DESKTOP) expect(Math.abs(form.bottom - photo.bottom)).toBeLessThan(3);
      }
      // A member has no form to see, and the name is already at the top.
      await signIn(page, 'free@example.com');
      await page.goto(path);
      await expect(page.locator('.author')).toBeHidden();
    });
  } finally {
    await admin.request('DELETE', `users/${id}/`);
  }
});

test.describe('Share', () => {
  const share = page => page.locator('.share');

  test('opens Ghost’s share window', async ({page}) => {
    await page.goto('/keep-a-notebook/');
    await expect(page.locator('#ghost-portal-root')).toBeAttached();
    await share(page).click();
    const copy = page.frameLocator('#ghost-portal-root iframe').getByRole('button', {name: /copy/i});
    await expect(copy).toBeVisible();
  });

  test('without Ghost’s window, copies the link and says so', async ({page, context}) => {
    await withClipboard(context);
    await page.route('**/portal.js', route => route.abort());
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', {value: undefined}));
    await page.goto('/keep-a-notebook/?ref=newsletter');
    await share(page).click();
    await expect(share(page)).toHaveText('Link copied');
    await expect(page.locator('main > article > [role=status]')).toHaveText('Link copied');
    // The post's own address, without what brought this reader here.
    expect(await copied(page)).toMatch(/\/keep-a-notebook\/$/);
    expect(page.url()).toMatch(/ref=newsletter$/);
    await expect(share(page)).toHaveText('Share', {timeout: 4000});
  });

  test('without Ghost’s window, opens the device’s share sheet where there is one', async ({page}) => {
    await page.route('**/portal.js', route => route.abort());
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', {value: async data => {
      window.shared = data;
      // What a browser does when the reader closes the sheet.
      throw new DOMException('Share canceled', 'AbortError');
    }}));
    await page.goto('/keep-a-notebook/');
    await share(page).click();
    await expect.poll(() => page.evaluate(() => window.shared)).toEqual({title: 'Keep a notebook you’re allowed to ruin', url: expect.stringMatching(/\/keep-a-notebook\/$/)});
    await expect(share(page)).toHaveText('Share');
  });

  test('says where the link is when it can’t be copied', async ({page}) => {
    await page.route('**/portal.js', route => route.abort());
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', {value: undefined});
      Object.defineProperty(navigator, 'clipboard', {value: undefined});
    });
    await page.setViewportSize({width: 320, height: 640});
    await page.goto('/keep-a-notebook/');
    await share(page).click();
    await expect(share(page)).toHaveText('Copy the link from the address bar');
    await noSidewaysScroll(page, 320);
  });
});

test('without scripts there is nothing that does nothing', async ({browser}) => {
  const page = await (await browser.newContext({javaScriptEnabled: false})).newPage();
  await page.goto('/keep-a-notebook/');
  await expect(page.getByRole('heading', {name: 'When it’s full'})).toBeVisible();
  await expect(page.locator('.share')).toBeHidden();
  await expect(page.getByRole('heading', {name: 'Comments'})).toBeHidden();
  await page.goto('/letters-i-didnt-send/');
  await expect(page.getByRole('heading', {name: 'This post is for subscribers only'})).toBeVisible();
});

// Only Chromium measures it.
test('nothing moves while slow images load', {tag: '@chromium'}, async ({page}) => {
  await page.route('**/content/images/**', async route => {
    await new Promise(done => setTimeout(done, 1200));
    await route.continue();
  });
  for (const path of ['/keep-a-notebook/', '/ferry-timetable/', '/things-my-grandmother-labeled/', '/images/']) {
    for (const size of [PHONE, DESKTOP]) {
      await page.setViewportSize(size);
      await page.goto(path);
      const shift = await page.evaluate(() => new Promise(done => {
        new PerformanceObserver(list => done(list.getEntries().reduce((sum, {value}) => sum + value, 0))).observe({type: 'layout-shift', buffered: true});
        setTimeout(done, 300, 0);
      }));
      expect(shift, `${path} at ${size.width}px`).toBeLessThan(.02);
    }
  }
});
