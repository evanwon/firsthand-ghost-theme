// Ordinary pages, topics, authors, addresses that don't exist, and what the homepage adds to its list of posts.
import {readFile} from 'node:fs/promises';
import {expect, test} from '@playwright/test';
import {ends, owner, preview, tapEarly} from './helpers.mjs';
import {lexical, p, paywall} from './site/lexical.mjs';

const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};
const SIZES = [[PHONE, 20], [DESKTOP, 432]];
const WORDS = 'I live by the sea with too many notebooks.';
const LONG = 'Notes, letters and other things that were never meant to be read by anybody else, in no particular order';

const main = page => page.getByRole('main');
const headline = page => page.getByRole('heading', {level: 1});
const lines = async locator => (await locator.innerText()).split('\n').map(line => line.trim()).filter(Boolean);
const box = locator => locator.evaluate(element => {
  const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
  return {left, right, top, bottom, width, height};
});
const noSidewaysScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);

/** Makes a page for one test, and gives `run` its path. */
async function withPage(data, run) {
  const admin = await owner();
  const {id, slug} = await admin.page({title: 'A page', status: 'published', lexical: lexical([p(WORDS)]), ...data});
  try {
    await run(`/${slug}/`);
  } finally {
    await admin.request('DELETE', `pages/${id}/`);
  }
}
const picture = async () => (await (await owner()).request('GET', 'pages/?filter=slug:intro')).pages[0].feature_image;

/**
 * A topic or an author has a page only when there is a post, so this adds the one a test makes to the oldest post of the
 * site, after those it has. No list that another test looks at shows them. `field` is "tags" or "authors".
 */
async function withPost(field, id, run) {
  const admin = await owner();
  const read = async () => (await admin.request('GET', 'posts/slug/desk-by-the-window/?include=tags,authors')).posts[0];
  const save = async items => {
    const post = await read();
    await admin.request('PUT', `posts/${post.id}/`, {posts: [{[field]: items, updated_at: post.updated_at}]});
  };
  const before = (await read())[field].map(item => ({id: item.id}));
  try {
    await save([...before, {id}]);
    await run();
  } finally {
    await save(before);
  }
}

async function withTopic(data, run) {
  const admin = await owner();
  const {id, slug} = await admin.tag(data);
  try {
    await withPost('tags', id, () => run(`/tag/${slug}/`));
  } finally {
    await admin.request('DELETE', `tags/${id}/`);
  }
}

async function withAuthor(data, run) {
  const admin = await owner();
  const {id} = await admin.author(data);
  try {
    await withPost('authors', id, () => run(`/author/${data.slug}/`));
  } finally {
    await admin.request('DELETE', `users/${id}/`);
  }
}

test.describe('a page', () => {
  test('has its title, summary, image and text, and nothing of an article', async ({page}) => withPage({
    title: 'Now', custom_excerpt: 'What I am doing this season.', feature_image: await picture(), tags: [{name: 'Life'}]
  }, async path => {
    for (const [size, line] of SIZES) {
      await page.setViewportSize(size);
      await page.goto(path);
      expect(await lines(main(page))).toEqual(['Now', 'What I am doing this season.', WORDS]);
      await expect(page.locator('.feature img')).toBeVisible();
      for (const part of ['h1', '.summary', '.gh-content p']) expect(Math.round((await box(page.locator(part).first())).left), part).toBe(line);
      for (const part of ['time', '.writer', '.share', '.tags', '.author', '.comments', '.nearby']) await expect(page.locator(part), part).toHaveCount(0);
    }
  }));

  test('without its title and image starts with its text, and keeps its name for screen readers', async ({page}) => withPage({
    title: 'Now', custom_excerpt: 'A summary.', feature_image: await picture(), show_title_and_feature_image: false
  }, async path => {
    for (const [size] of SIZES) {
      await page.setViewportSize(size);
      await page.goto('/about/');
      const title = await box(headline(page));
      await page.goto(path);
      await expect(headline(page)).toHaveText('Now');
      expect((await box(headline(page))).width).toBeLessThanOrEqual(1);
      await expect(main(page).locator('img, .summary')).toHaveCount(0);
      // The first line has room above its letters that the title, trimmed to its capitals, doesn't.
      expect(Math.abs((await box(page.locator('.gh-content p'))).top - title.top), `${size.width}px`).toBeLessThanOrEqual(1);
    }
  }));

  test('without its title, a page only for members starts with the message where its text would', async ({page}) => withPage({
    title: 'For members', visibility: 'members', show_title_and_feature_image: false, lexical: lexical([paywall(), p('The rest.')])
  }, async path => {
    const top = async where => {
      await page.goto(where);
      return (await box(page.locator('main > article').locator('.gate, .gh-content > p').first())).top;
    };
    for (const [size] of SIZES) {
      await page.setViewportSize(size);
      await withPage({show_title_and_feature_image: false}, async plain => expect(await top(path), `${size.width}px`).toBe(await top(plain)));
    }
  }));

  test('for members shows the free part and the message', async ({page}) => withPage({
    title: 'For members', visibility: 'members', lexical: lexical([p(WORDS), paywall(), p('The rest.')])
  }, async path => {
    await page.goto(path);
    await expect(main(page).getByText(WORDS)).toBeVisible();
    await expect(page.getByText('The rest.')).toHaveCount(0);
    await expect(page.locator('.gate').getByRole('heading')).toHaveText('This page is for subscribers only');
    await expect(page.locator('.gate').getByRole('link')).toHaveText(['Subscribe now', 'Sign in']);
  }));
});

test.describe('a topic', () => {
  test('has its name, description and image, then its posts without its own name on each', async ({page}) => {
    for (const [size, line] of SIZES) {
      await page.setViewportSize(size);
      await page.goto('/tag/reading/');
      await expect(headline(page)).toHaveText('Reading');
      await expect(page.locator('.opening .summary')).toHaveText('Books, good and bad, and where to read them.');
      const [title, photo, row] = [await box(headline(page)), await box(main(page).locator('img')), await box(page.locator('.row h2').first())];
      expect([title.left, row.left].map(Math.round)).toEqual([line, line]);
      expect([photo.left, photo.right].map(Math.round)).toEqual([size === PHONE ? 0 : line, size.width]);
      expect(title.bottom < photo.top && photo.bottom < row.top).toBe(true);
      await expect(page.locator('.row')).toHaveCount(2);
      expect(await lines(page.locator('.row .meta').first())).toEqual(['29 Sep 2026']);
    }
    await page.goto('/tag/writing/');
    await expect(main(page).locator('img')).toHaveCount(0);
    expect(await lines(page.locator('.row .meta').last())).toEqual(['15 Sep 2026', 'Members only']);
  });

  test('without a description or an image is its name and its posts, with no gap', async ({page}) => {
    for (const [size] of SIZES) {
      await page.setViewportSize(size);
      await page.goto('/tag/cooking/');
      expect(await lines(main(page))).toEqual(['Cooking', '21 Nov 2026', 'Soup', 'Four ingredients, one pot, and no recipe worth the name.']);
      await expect(main(page).locator('img, .opening .summary')).toHaveCount(0);
      const [title, list] = [await box(headline(page)), await box(page.locator('.posts'))];
      expect(list.top - title.bottom).toBeLessThan(2);
    }
  });

  test('holds up with a long name and description, in either direction', async ({page}) => {
    await withTopic({name: LONG, description: `${WORDS} `.repeat(10).trim(), slug: 'long-topic'}, async path => {
      for (const width of [320, 390, 800, 1440]) {
        await page.setViewportSize({width, height: 900});
        await page.goto(path);
        await expect(headline(page)).toHaveText(LONG);
        await noSidewaysScroll(page);
        const [title, summary] = [await box(headline(page)), await box(page.locator('.opening .summary'))];
        expect(summary.top).toBeGreaterThan(title.bottom);
      }
    });
    await withTopic({name: 'الصبر.', description: 'عن الخبز والعمل.', slug: 'arabic-topic'}, async path => {
      for (const [size, line] of SIZES) {
        await page.setViewportSize(size);
        await page.goto(path);
        for (const part of [headline(page), page.locator('.opening .summary')]) expect(await ends(part)).toEqual({period: 'left', at: line});
      }
    });
    await withTopic({name: 'A'.repeat(90), description: '<b>&amp;', slug: 'unbroken-topic'}, async path => {
      await page.setViewportSize({width: 320, height: 640});
      await page.goto(path);
      await noSidewaysScroll(page);
      await expect(page.locator('.opening .summary')).toHaveText('<b>&amp;');
    });
  });
});

test.describe('an author', () => {
  test('has a photo, name, bio, location, website and accounts, then the posts', async ({page}) => {
    for (const [size, line] of SIZES) {
      await page.setViewportSize(size);
      await page.goto('/author/marit/');
      const intro = page.locator('.intro');
      expect(await lines(intro)).toEqual(['Marit Osei', 'Marit writes essays about work, home, and paying closer attention to both.', 'Bergen, Norway', 'Website', 'Bluesky', 'Mastodon']);
      const links = intro.getByRole('link');
      expect(await links.evaluateAll(all => all.map(link => link.href))).toEqual([
        'https://maritosei.example/', 'https://bsky.app/profile/maritosei.example.com', 'https://example.social/@marit'
      ]);
      for (const link of await links.all()) expect((await box(link)).height).toBeGreaterThanOrEqual(44);
      const [photo, name] = [await box(intro.locator('img')), await box(headline(page))];
      await expect(intro.locator('img')).toHaveAttribute('alt', 'Marit Osei');
      expect(Math.round(name.left)).toBe(line);
      if (size === PHONE) expect([photo.left, photo.right, photo.bottom < name.top]).toEqual([0, 390, true]);
      else {
        // In the margin, level with the name.
        expect([photo.left, photo.width, photo.height].map(Math.round)).toEqual([46, 192, 240]);
        expect(Math.abs(photo.top - name.top)).toBeLessThan(2);
      }
      await expect(page.locator('.row')).toHaveCount(10);
    }
  });

  test('can have every account Ghost offers, and right-to-left words', async ({page}) => withAuthor({
    name: 'ماريت.', slug: 'every-account', bio: 'تكتب عن البيت.', location: 'L'.repeat(80), website: 'https://example.com/a?b=1&c=2',
    twitter: '@every', facebook: 'every', linkedin: 'every', bluesky: 'every.example.com', threads: '@every',
    mastodon: 'example.social/@every', tiktok: '@every', youtube: '@every', instagram: 'every'
  }, async path => {
    for (const [size, line] of [[{width: 320, height: 640}, 20], ...SIZES]) {
      await page.setViewportSize(size);
      await page.goto(path);
      await expect(page.locator('.intro').getByRole('link')).toHaveText(['Website', 'X', 'Facebook', 'LinkedIn', 'Bluesky', 'Threads', 'Mastodon', 'TikTok', 'YouTube', 'Instagram']);
      await noSidewaysScroll(page);
      for (const part of [headline(page), page.locator('.intro-content p')]) expect(await ends(part)).toEqual({period: 'left', at: line});
    }
  }));

  test('without a photo, bio or links is a name and posts, with no gap', async ({page}) => withAuthor({name: 'Plain Author', slug: 'plain-author'}, async path => {
    for (const [size] of SIZES) {
      await page.setViewportSize(size);
      await page.goto(path);
      const intro = page.locator('.intro');
      expect(await lines(intro)).toEqual(['Plain Author']);
      await expect(intro.locator('img')).toHaveCount(0);
      expect((await box(page.locator('.posts'))).top - (await box(headline(page))).bottom).toBeLessThan(size === PHONE ? 2 : 20);
    }
  }));

  test('has older posts on a second page, without the introduction', async ({page}) => {
    await page.goto('/author/marit/');
    await page.getByRole('link', {name: 'Older posts'}).click();
    await expect(page).toHaveURL(/\/author\/marit\/page\/2\/$/);
    expect((await lines(main(page))).slice(0, 2)).toEqual(['Marit Osei', 'Older posts']);
    await expect(headline(page)).toHaveText('Marit Osei');
    await expect(main(page).locator('img, .facts, .intro')).toHaveCount(0);
    await expect(page.locator('.row')).toHaveCount(1);
    await page.getByRole('link', {name: 'Newer posts'}).click();
    await expect(page).toHaveURL(/\/author\/marit\/$/);
  });
});

test('an address that doesn’t exist says so, with a search button and the five newest posts', async ({page}) => {
  for (const [size, line] of SIZES) {
    await page.setViewportSize(size);
    expect((await page.goto('/no/such/page/')).status()).toBe(404);
    await expect(headline(page)).toHaveText('This page doesn’t exist');
    await expect(page).toHaveTitle('This page doesn’t exist - Marit Osei');
    await expect(page.getByRole('heading', {name: 'Recent posts'})).toBeVisible();
    await expect(main(page).locator('.row h3')).toHaveText([/^Keep a notebook/, /^What the ferry/, 'Soup', /^Notes on moving/, 'How I plan a week']);
    await expect(page.locator('.row .meta').first()).toContainText('Writing');
    for (const part of [headline(page), main(page).getByRole('button'), page.locator('.row h3').first()]) expect(Math.round((await box(part)).left)).toBe(line);
  }
  await page.waitForLoadState('networkidle');
  await main(page).getByRole('button', {name: 'Search this site'}).click();
  await expect(page.frameLocator('iframe[title^="Search"]').getByRole('combobox')).toBeVisible();
});

test('the server error page needs nothing from Ghost but its own words', async ({page}) => {
  const source = await readFile('theme/error.hbs', 'utf8');
  expect(source).not.toMatch(/\{\{\s*(asset|#get|@|>|!<)|<link|<script|src=/);
  const words = JSON.parse(await readFile('theme/locales/en.json', 'utf8'));
  // Ghost can't be made to fail here, so this puts the words in as Ghost's `t` does.
  const html = source.replace(/\{\{!--[^]*?--\}\}/g, '').replace(/\{\{t "([^"]+)"\}\}/g, (all, key) => words[key]);
  expect(html).not.toContain('{{');
  for (const [size, line] of SIZES) {
    await page.setViewportSize(size);
    await page.setContent(html);
    expect(await lines(page.locator('body'))).toEqual(['This site can’t be reached right now.', 'Try again in a few minutes.']);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(Math.round((await box(headline(page))).left)).toBe(line);
  }
});

test.describe('featured posts', () => {
  const featured = page => page.locator('.picks');

  test('are listed by title above the others when the setting is on, and stay in the list', async ({page}) => {
    await page.goto('/');
    await expect(page.getByRole('heading', {name: 'Featured'})).toHaveCount(0);
    await preview(page, {custom: {intro_page: 'intro', show_featured_posts: true}});
    for (const [size, line] of SIZES) {
      await page.setViewportSize(size);
      await page.goto('/');
      expect(await lines(featured(page))).toEqual(['Featured', 'What the ferry timetable taught me about deadlines', 'The case for finishing bad books']);
      for (const link of await featured(page).getByRole('link').all()) {
        const {left, height} = await box(link);
        expect(Math.round(left)).toBe(line);
        expect(height).toBeGreaterThanOrEqual(44);
      }
      const [form, heading, row] = [await box(page.locator('.intro form')), await box(featured(page).getByRole('heading')), await box(page.locator('.row').first())];
      expect(form.bottom < heading.top && heading.bottom < row.top).toBe(true);
      await expect(page.locator('.row').getByRole('link', {name: 'What the ferry timetable'})).toBeVisible();
    }
    await featured(page).getByRole('link', {name: 'The case for finishing bad books'}).click();
    await expect(page).toHaveURL(/\/finishing-bad-books\/$/);
  });

  test('are not on the second page', async ({page}) => {
    await preview(page, {custom: {show_featured_posts: true}});
    await page.goto('/page/2/');
    await expect(featured(page)).toHaveCount(0);
  });
});

test.describe('recommendations', () => {
  const recs = page => page.locator('.recs');

  test('show the five newest after the posts, and Ghost’s window has them all', async ({page}) => {
    for (const [size, line] of SIZES) {
      await page.setViewportSize(size);
      await page.goto('/');
      await expect(recs(page).getByRole('heading', {level: 2})).toHaveText('Recommendations');
      const links = recs(page).locator('li a');
      await expect(links).toHaveCount(5);
      await expect(links.locator('h5')).toHaveText(['The Slow Mail', 'Harbor Notes', 'One Pot', 'Allotment 12', 'Long Division']);
      expect(await lines(links.first())).toEqual(['The Slow Mail', 'slowmail.example', 'A letter about letters, sent on the first of the month.']);
      await expect(links.first()).toHaveAttribute('href', /^https:\/\/slowmail\.example\//);
      await expect(recs(page).locator('img').filter({visible: true})).toHaveCount(0);
      const [older, heading, first, all] = [await box(page.getByRole('link', {name: 'Older posts'})), await box(recs(page).locator('h2')), await box(links.first()), await box(recs(page).getByRole('link', {name: 'See all'}))];
      expect(heading.top).toBeGreaterThan(older.bottom);
      expect([first.left, all.left].map(Math.round)).toEqual([line, line]);
      expect(all.height).toBeGreaterThanOrEqual(44);
    }
    // Ghost's window shuffles them, and shows the rest after "Show all".
    await tapEarly(page, recs(page).getByRole('link', {name: 'See all'}), 'Here are a few other sites you may enjoy.');
  });

  test('are the same however many people open the page at once', async ({request}) => {
    // A theme partial called "recommendations" would sometimes lose to Ghost's own, so the theme has none and styles Ghost's.
    const pages = await Promise.all(Array.from({length: 40}, async () => (await request.get('/')).text()));
    const list = html => html.match(/<section class="recs">[^]*?<\/section>/)?.[0];
    expect(list(pages[0]).match(/<li class="recommendation">/g)).toHaveLength(5);
    expect(new Set(pages.map(list)).size).toBe(1);
  });

  test('without scripts keep their links and lose the one to Ghost’s window', async ({browser}) => {
    const page = await (await browser.newContext({javaScriptEnabled: false})).newPage();
    await page.goto('/');
    await expect(recs(page).locator('li a').first()).toBeVisible();
    await expect(recs(page).getByRole('link', {name: 'See all'})).toBeHidden();
  });
});
