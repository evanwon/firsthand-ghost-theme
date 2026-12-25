// Tests that save site settings, which every other test would notice: they run last, one at a time.
import {expect} from '@playwright/test';
import {ends, owner, preview, signIn, sites, tapEarly, test, withClipboard} from './helpers.mjs';
import {h2, lexical, p, paywall} from './site/lexical.mjs';
import {crowded, cutOff} from './site/look.mjs';

/** Saves settings for one test, and puts back what was there however the test ends. */
async function withSettings(values, run, site = 'writer') {
  const admin = await owner(site);
  const {settings} = await admin.request('GET', 'settings/');
  const before = Object.fromEntries(settings.filter(({key}) => key in values).map(({key, value}) => [key, value]));
  try {
    await admin.settings(values);
    await run();
  } finally {
    await admin.settings(before);
  }
}

test.describe('subscribe forms follow the access setting', () => {
  const cases = {
    all: {forms: 1, buttons: 0, signIn: 1},
    paid: {forms: 0, buttons: 1, signIn: 1},
    invite: {forms: 0, buttons: 0, signIn: 1},
    none: {forms: 0, buttons: 0, signIn: 0}
  };
  for (const [access, {forms, buttons, signIn}] of Object.entries(cases)) {
    test(access, ({browser, page}) => withSettings({members_signup_access: access}, async () => {
      await page.goto('/');
      await expect(page.locator('.foot form[data-members-form]')).toHaveCount(forms);
      await expect(page.locator('.foot a[href="#/portal/signup"]')).toHaveCount(buttons);
      await expect(page.locator('.intro form[data-members-form]')).toHaveCount(forms);
      await expect(page.locator('.intro a[href="#/portal/signup"]')).toHaveCount(buttons);
      await expect(page.getByRole('heading', {name: 'New posts by email'})).toHaveCount(forms + buttons);
      await expect(page.getByRole('banner').getByRole('link', {name: 'Sign in'})).toHaveCount(signIn);
      await expect(page.locator('.foot').getByRole('link', {name: 'Ghost'})).toBeVisible();

      const without = await (await browser.newContext({javaScriptEnabled: false})).newPage();
      await without.goto('/');
      await expect(without.getByRole('heading', {name: 'New posts by email'}), 'without scripts').toBeHidden();
      for (const name of ['Subscribe', 'Sign in']) await expect(without.getByRole('link', {name}).filter({visible: true}), 'without scripts').toHaveCount(0);
      if (buttons) {
        // This site has no plans to sell, so Ghost's window offers only to sign in.
        await page.goto('/');
        await tapEarly(page, page.locator('.foot').getByRole('link', {name: 'Subscribe'}), 'Sign in');
      }
    }));
  }
});

test('a long name and ten links wrap instead of overlapping or hiding', ({page}) => withSettings({
  title: 'The Collected Letters and Occasional Weather Reports of Marit Osei',
  navigation: Array.from({length: 10}, (_, index) => ({label: `Section number ${index + 1}`, url: `/section-${index + 1}/`}))
}, async () => {
  for (const width of [320, 390, 800, 1024, 1440]) {
    await page.setViewportSize({width, height: 800});
    await page.goto('/');
    const parts = page.getByRole('banner').locator('a, button').filter({visible: true});
    const boxes = await parts.evaluateAll(elements => elements.map(element => {
      const {left, right, top, bottom} = element.getBoundingClientRect();
      return {name: element.textContent.trim() || element.getAttribute('aria-label'), left, right, top, bottom};
    }));
    expect(boxes.length).toBe(width < 800 ? 3 : 13);
    for (const [index, a] of boxes.entries()) {
      expect(a.left, `${a.name} at ${width}px`).toBeGreaterThanOrEqual(0);
      expect(a.right, `${a.name} at ${width}px`).toBeLessThanOrEqual(width);
      for (const b of boxes.slice(index + 1)) {
        const overlap = a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        expect(overlap, `${a.name} over ${b.name} at ${width}px`).toBe(false);
      }
    }
  }
}));

test('what the owner injects in the footer shows below it', ({page}) => withSettings({
  codeinjection_foot: '<p id="injected">Hosted on a small computer. <a href="/a/">One</a> <a href="/b/">Two</a></p>'
}, async () => {
  for (const [width, height] of [[390, 844], [1440, 900], [390, 1400], [1440, 1400]]) {
    await page.setViewportSize({width, height});
    for (const path of ['/', '/about/']) {
      const where = `${path} at ${width}x${height}`;
      await page.goto(path);
      const injected = page.locator('#injected');
      await injected.scrollIntoViewIfNeeded();
      const [foot, box] = [await page.locator('.foot').boundingBox(), await injected.boundingBox()];
      expect(box.y, where).toBeGreaterThanOrEqual(foot.y + foot.height);
      expect(await injected.evaluate(element => {
        const {left, top, height: size} = element.getBoundingClientRect();
        return document.elementFromPoint(left + 5, top + size / 2)?.closest('#injected') === element;
      }), where).toBe(true);
    }
    // On the short page both fit in a tall window, down to its bottom.
    if (height === 1400) expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
  }
}));

test('the summary in a list is the writer’s own, or the first two lines of a post without one', async ({page}) => {
  const admin = await owner();
  const words = 'The second repair took ten minutes, because by then I had looked at the bicycle before touching it. '.repeat(5);
  const made = [];
  const post = async data => made.push(await admin.post({status: 'published', lexical: lexical([p(words)]), ...data}));
  try {
    // Ghost empties a post's text, but not the writer's summary, for readers without access.
    await post({title: 'Letter for members', visibility: 'members', custom_excerpt: 'My own summary.'});
    await post({title: 'Letter without a summary', visibility: 'members'});
    await post({title: 'Post without a summary'});
    await page.goto('/');
    const row = title => page.locator('main article').filter({has: page.getByRole('link', {name: title})});
    await expect(row('Letter for members').getByText('My own summary.')).toBeVisible();
    await expect(row('Letter without a summary').locator('p')).toHaveCount(1);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({width, height: 900});
      const {lines, more} = await row('Post without a summary').locator('.summary').evaluate(summary => ({
        lines: summary.clientHeight / parseFloat(getComputedStyle(summary).lineHeight),
        more: summary.scrollHeight > summary.clientHeight
      }));
      // Cut where the browser adds “…”, not where Ghost stops after 50 words.
      expect({lines: Math.round(lines), more}, `${width}px`).toEqual({lines: 2, more: true});
    }
  } finally {
    for (const {id} of made) await admin.request('DELETE', `posts/${id}/`);
  }
});

test('a row shows the first topic that readers may see, and reads from right to left where its words do', async ({page}) => {
  const admin = await owner();
  const made = [];
  const post = async (title, tags, data) => made.push(await admin.post({title, status: 'published', tags: tags.map(name => ({name})), lexical: lexical([p('Words.')]), ...data}));
  try {
    await post('Internal first', ['#import', 'Reading', 'Life']);
    await post('Only internal', ['#import']);
    await post('الصبر والخبز.', [], {custom_excerpt: 'عن الخبز والعمل والبيت.'});
    const row = title => page.locator('main article').filter({has: page.getByRole('link', {name: title})});
    for (const [width, line] of [[390, 20], [1440, 432]]) {
      await page.setViewportSize({width, height: 900});
      await page.goto('/');
      await expect(row('Internal first').locator('.meta span')).toHaveText(['Reading']);
      await expect(row('Only internal').locator('.meta span')).toHaveCount(0);
      const arabic = row('الصبر والخبز.');
      for (const part of [arabic.locator('h2'), arabic.locator('.summary')]) expect(await ends(part)).toEqual({period: 'left', at: line});
      // The tap area is as wide as in other rows, on the same sides.
      const area = link => link.evaluate(element => getComputedStyle(element, '::after').left);
      expect(await area(arabic.getByRole('link'))).toBe(await area(row('Internal first').getByRole('link')));
    }
  } finally {
    for (const {id} of made) await admin.request('DELETE', `posts/${id}/`);
  }
});

test('a site without posts says so', async ({page}) => {
  const admin = await owner();
  const {posts} = await admin.request('GET', 'posts/?limit=all&filter=status:published');
  const save = async (post, status) => {
    const {posts: [{updated_at}]} = await admin.request('GET', `posts/${post.id}/`);
    await admin.request('PUT', `posts/${post.id}/`, {posts: [{status, updated_at}]});
  };
  try {
    for (const post of posts) await save(post, 'draft');
    await page.goto('/');
    await expect(page.getByRole('main').getByText('No posts yet.')).toBeVisible();
    await expect(page.getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(page.getByRole('link', {name: 'Older posts'})).toHaveCount(0);
  } finally {
    for (const post of posts) await save(post, 'published');
  }
});

// An owner can upload a routes.yaml that moves the posts to another address, and gives some a list of their own.
test('posts that aren’t at the site’s root are listed where they are, and the homepage isn’t', async ({page}) => {
  const admin = await owner();
  const upload = async yaml => {
    const form = new FormData();
    form.set('routes', new Blob([yaml], {type: 'application/yaml'}), 'routes.yaml');
    await admin.request('POST', 'settings/routes/yaml/', form);
  };
  const before = await admin.request('GET', 'settings/routes/yaml/');
  const heading = page.getByRole('heading', {level: 1});
  const rows = page.getByRole('main').locator('.row');
  try {
    await upload(`
routes:
  /: home
  /essays/:
    controller: channel
    filter: tag:writing
collections:
  /blog/:
    permalink: /{slug}/
    template: index
taxonomies:
  tag: /tag/{slug}/
  author: /author/{slug}/
`);
    for (const path of ['/blog/', '/essays/']) {
      await page.goto(path);
      await expect(heading, path).toHaveText('Latest');
      await expect(rows.first(), path).toBeVisible();
    }
    await page.goto('/blog/page/2/');
    await expect(heading).toHaveText('Older posts');
    await expect(rows.first()).toBeVisible();

    for (const [intro_page, words] of [['intro', /^I’m Marit Osei/], ['', /^Essays about work/]]) {
      await preview(page, {custom: {intro_page}});
      await page.goto('/');
      await expect(heading).toHaveText(words);
      await expect(page.locator('.posts')).toHaveCount(0);
      await expect(page.getByText('No posts yet.')).toHaveCount(0);
    }
  } finally {
    await upload(before);
  }
  await page.goto('/');
  await expect(rows.first()).toBeVisible();
});

// Only what a new Ghost has, and less: no menu, description or cover, and no posts, whoever may sign up.
test('a site with nothing on it is whole', {tag: '@new'}, async ({page}) => {
  test.slow();
  const admin = await owner('new');
  const {posts: [post]} = await admin.request('GET', 'posts/');
  const save = async status => {
    const {posts: [{updated_at}]} = await admin.request('GET', `posts/${post.id}/`);
    await admin.request('PUT', `posts/${post.id}/`, {posts: [{status, updated_at}]});
  };
  const pages = {'/': 'No posts yet.', '/about/': 'About', '/no-such-page/': 'This page doesn’t exist'};
  await save('draft');
  try {
    for (const members_signup_access of ['all', 'invite', 'paid', 'none']) {
      await withSettings({members_signup_access, navigation: [], secondary_navigation: [], description: '', cover_image: null}, async () => {
        for (const [path, words] of Object.entries(pages)) {
          await page.goto(sites.new.url + path);
          await expect(page.locator('main')).toContainText(words);
          await expect(page.getByRole('heading', {level: 1})).toHaveCount(1);
          for (const width of [390, 1440]) {
            await page.setViewportSize({width, height: 844});
            const where = `${path} at ${width}px, sign-up: ${members_signup_access}`;
            expect([...await page.evaluate(cutOff), ...await page.evaluate(crowded)], where).toEqual([]);
            // Boxes with nothing in them, which would leave a gap.
            expect(await page.locator('main, main *, footer *, header *').evaluateAll(all => all
              .filter(element => element.checkVisibility() && !element.textContent.trim() && !element.closest('svg, .vh') && !element.matches('img, input, button, hr, br, [aria-label]') && !element.querySelector('img, input, svg') && element.offsetHeight)
              .map(element => `${element.localName}.${element.className}`)), where).toEqual([]);
          }
        }
      }, 'new');
    }
  } finally {
    await save('published');
  }
});

test('only a site in a language read from right to left is mirrored', {tag: '@new'}, async ({request}) => {
  const direction = async locale => {
    let found;
    await withSettings({locale}, async () => {
      found = (await (await request.get(`${sites.new.url}/`)).text()).match(/<html[^>]*>/)[0].match(/ dir="(.*?)"/)?.[1];
    }, 'new');
    return found;
  };
  for (const locale of ['ar', 'ar-EG', 'fa', 'fa-AF', 'he', 'he-IL', 'ur', 'ur-PK']) expect(await direction(locale), locale).toBe('rtl');
  for (const locale of ['en', 'en-GB', 'de', 'zh', 'arn', 'fr', 'hu']) expect(await direction(locale), locale).toBeUndefined();
});

// German has the longest words, and Ukrainian letters that the theme's fonts don't have.
for (const [locale, found] of Object.entries({
  de: {subscribe: 'Abonnieren', signIn: 'Anmelden', members: 'Nur für Mitglieder', older: 'Ältere Beiträge', gate: 'Dieser Beitrag ist nur für Abonnenten'},
  uk: {subscribe: 'Підписатися', signIn: 'Увійти', members: 'Тільки для підписників', older: 'Старіші дописи', gate: 'Цей допис доступний лише для підписників'}
})) {
  test(`a site in ${locale} has Ghost’s words for it, English for the rest, and room for both`, ({page}) => withSettings({locale}, async () => {
    for (const [width, height] of [[320, 700], [390, 844], [800, 900], [1440, 900]]) {
      await page.setViewportSize({width, height});
      for (const path of ['/', '/page/2/', '/keep-a-notebook/', '/letters-i-didnt-send/', '/bicycle-repaired-twice/']) {
        await page.goto(path);
        const where = `${path} at ${width}px`;
        expect(await page.evaluate(cutOff), where).toEqual([]);
        expect(await page.evaluate(crowded), where).toEqual([]);
        if (width >= 800) {
          await expect(page.getByRole('banner').getByRole('link', {name: found.signIn, exact: true}), where).toBeVisible();
          continue;
        }
        await page.locator('.menu-button').click();
        await expect(page.locator('#site_menu').getByRole('link', {name: found.signIn, exact: true}), where).toBeVisible();
        expect(await page.evaluate(cutOff), `the menu, ${where}`).toEqual([]);
        await page.keyboard.press('Escape');
      }
    }
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('.foot').getByRole('button', {name: found.subscribe, exact: true})).toBeVisible();
    await expect(page.getByRole('heading', {name: 'New posts by email'})).toBeVisible();
    await expect(page.getByRole('link', {name: found.older})).toBeVisible();
    await expect(page.locator('.row').getByText(found.members, {exact: true}).first()).toBeVisible();
    await page.goto('/letters-i-didnt-send/');
    await expect(page.locator('.gate h2')).toHaveText(found.gate);
  }));
}

test('the page that asks for a private site’s access code has the theme’s translations', ({request}) => withSettings({locale: 'it', is_private: true, password: 'sesame-seeds'}, async () => {
  expect(await (await request.get('/')).text()).toContain('Inserisci codice di accesso');
}));

test('comments follow who may write them', ({page}) => withSettings({comments_enabled: 'paid'}, async () => {
  const comments = page.frameLocator('.comments-area iframe').first();
  await page.goto('/keep-a-notebook/');
  await page.locator('.comments').scrollIntoViewIfNeeded();
  await expect(comments.getByText(/become a paid member/i)).toBeVisible();
  await expect(comments.getByText('I have the same shelf')).toBeVisible();
}));

test('without comments there is no heading for them', ({page}) => withSettings({comments_enabled: 'off'}, async () => {
  await page.goto('/keep-a-notebook/');
  await expect(page.locator('.nearby')).toBeVisible();
  await expect(page.getByText('Comments')).toHaveCount(0);
}));

test('Share works when Ghost has no window for it', ({page, context}) => withSettings({members_signup_access: 'none', donations_enabled: false, recommendations_enabled: false}, async () => {
  await withClipboard(context);
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', {value: undefined}));
  await page.goto('/keep-a-notebook/');
  await expect(page.locator('script[data-ghost]')).toHaveCount(0);
  await page.locator('.share').click();
  await expect(page.locator('.share')).toHaveText('Link copied');
}));

test('the members-only message offers only what the site allows', ({page}) => withSettings({members_signup_access: 'invite'}, async () => {
  await page.goto('/letters-i-didnt-send/');
  await expect(page.locator('.gate').getByRole('link')).toHaveText(['Sign in']);
}));

test('the contents list leaves out the sections and the message that readers without access see instead', async ({page}) => {
  const admin = await owner();
  const parts = (...names) => names.flatMap(name => [h2(name), p('Words.')]);
  // Ghost shows all of a draft.
  const {id, slug} = await admin.post({
    title: 'For members', status: 'published', visibility: 'members', published_at: '2020-01-01T12:00:00.000Z',
    lexical: lexical([...parts('One', 'Two', 'Three'), paywall(), ...parts('Four', 'Five')])
  });
  try {
    await page.goto(`/${slug}/`);
    await expect(page.locator('.gate h2')).toBeVisible();
    await expect(page.locator('.contents').getByRole('link')).toHaveText(['One', 'Two', 'Three']);
    await expect(page.locator('.section-link')).toHaveCount(3);
    await signIn(page, 'free@example.com');
    await page.goto(`/${slug}/`);
    await expect(page.locator('.contents').getByRole('link')).toHaveText(['One', 'Two', 'Three', 'Four', 'Five']);
  } finally {
    await admin.request('DELETE', `posts/${id}/`);
  }
});

test('Featured lists no more than four posts', async ({page}) => {
  const admin = await owner();
  const made = [];
  try {
    for (let i = 0; i < 3; i++) made.push(await admin.post({title: `Featured ${i}`, status: 'published', published_at: '2020-01-01T12:00:00.000Z', featured: true}));
    await preview(page, {custom: {show_featured_posts: true}});
    await page.goto('/');
    await expect(page.locator('.picks a')).toHaveCount(4);
  } finally {
    for (const {id} of made) await admin.request('DELETE', `posts/${id}/`);
  }
});

test('without recommendations there is no heading for them', ({page}) => withSettings({recommendations_enabled: false}, async () => {
  await page.goto('/');
  await expect(page.locator('.row').first()).toBeVisible();
  await expect(page.getByText('Recommendations')).toHaveCount(0);
  await expect(page.getByRole('link', {name: 'See all'})).toHaveCount(0);
}));

test('a topic’s second page has its name and the older posts, without its introduction', async ({page}) => {
  const admin = await owner();
  const made = [];
  try {
    for (let i = 0; i < 9; i++) made.push(await admin.post({title: `More reading ${i}`, status: 'published', published_at: '2020-01-01T12:00:00.000Z', tags: [{name: 'Reading'}]}));
    await page.goto('/tag/reading/');
    await page.getByRole('link', {name: 'Older posts'}).click();
    await expect(page).toHaveURL(/\/tag\/reading\/page\/2\/$/);
    await expect(page.locator('.opening')).toHaveText(/^\s*Reading\s+Older posts\s*$/);
    await expect(page.getByRole('main').locator('img')).toHaveCount(0);
    await expect(page.locator('.row')).toHaveCount(1);
    await expect(page.getByRole('link', {name: 'Newer posts'})).toBeVisible();
  } finally {
    for (const {id} of made) await admin.request('DELETE', `posts/${id}/`);
  }
});
