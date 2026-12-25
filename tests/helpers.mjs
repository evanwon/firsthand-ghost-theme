import {expect, test as base} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {connect} from './site/ghost.mjs';

export const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/** {url, email, password} of each site that tests/site/start.mjs has started. None while it only asks which tests there are. */
export const sites = JSON.parse(process.env.SITES ?? '{}');

/** Stand-ins for what Ghost itself has pages load from elsewhere: a Transistor card, fonts the owner chose, and a new site's cover. */
const ELSEWHERE = {
  'partner.transistor.fm': {contentType: 'text/html', body: 'Podcasts'},
  'fonts.bunny.net': {contentType: 'text/css', body: ''},
  'static.ghost.org': {path: 'tests/site/fixtures/images/cover.jpg'}
};

/**
 * Every test uses this one. The browsers can't reach the internet (playwright.config.mjs), and a test fails if a page tries.
 * Tests of pages that have something of ELSEWHERE set `standIns`. The others don't, because it turns off the browser's cache.
 * The highlight of the place a link leads to stays, unless a test sets `highlightEnds`: it lasts two seconds, and a busy
 * computer can take longer to load the page.
 */
export const test = base.extend({
  standIns: [false, {option: true}],
  highlightEnds: [false, {option: true}],
  context: async ({context, standIns, highlightEnds}, use) => {
    const asked = [];
    context.on('requestfailed', request => new URL(request.url()).hostname !== 'localhost' && asked.push(request.url()));
    if (standIns) await context.route(({hostname}) => hostname in ELSEWHERE, route => route.fulfill(ELSEWHERE[new URL(route.request().url()).hostname]));
    if (!highlightEnds) await context.addInitScript(() => addEventListener('animationend', event => event.animationName === 'arrived' && event.stopImmediatePropagation(), true));
    await use(context);
    expect(asked, 'requests to the internet').toEqual([]);
  }
});

/** The writer's site that this test runs on. Firefox and WebKit have their own when every test runs. */
const writers = () => sites.browsers?.url === base.info().project.use.baseURL ? 'browsers' : 'writer';

const signedIn = {};
/** The Admin API, signed in as the site's owner, once for all tests that run in this process. */
export const owner = (site = writers()) => signedIn[site] ??= connect(sites[site].url, sites[site]);

/**
 * Shows this page the site as if these settings were saved, the way Ghost Admin previews a change. Nothing
 * is saved, so tests that run at the same time don't notice. Ghost allows the theme's own settings
 * (`custom`) and `logo`, `icon`, `cover`, `c` (accent color), `d` (description), `hf` and `bf` (fonts).
 * With `custom`, the theme settings it leaves out are empty, not what the site has.
 */
export async function preview(page, {custom, ...settings}, site = writers()) {
  const header = new URLSearchParams({...settings, ...(custom && {custom: JSON.stringify(custom)})}).toString();
  await page.route(`${sites[site].url}/**`, (route, request) => (
    request.isNavigationRequest() ? route.continue({headers: {...request.headers(), 'x-ghost-preview': header}}) : route.fallback()
  ));
}

/**
 * Makes an article for one test, and gives `run` its address. It is a draft, which readers see only at that address,
 * so lists and "previous post" links that other tests look at don't change.
 */
export async function withArticle(data, run, site) {
  const admin = await owner(site);
  const {id, url} = await admin.post({title: 'An article', published_at: '2020-01-01T12:00:00.000Z', ...data, status: 'draft'});
  try {
    await run(new URL(url).pathname);
  } finally {
    await admin.request('DELETE', `posts/${id}/`);
  }
}

/** Signs this page's browser in as one of the demo writer's members. */
export async function signIn(page, email) {
  const admin = await owner();
  const {members: [member]} = await admin.request('GET', `members/?filter=${encodeURIComponent(`email:'${email}'`)}`);
  await page.goto(await admin.signInUrl(member.id));
}

/** Lets this browser's pages copy, and remembers what they copied. Only Chromium has to be asked, and only there could a test read it back. */
export async function withClipboard(context) {
  if (context.browser().browserType().name() === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await context.addInitScript(() => {
    const write = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = async text => {
      await write(text);
      window.copied = text;
    };
  });
}
export const copied = page => page.evaluate(() => window.copied);

/** Fingers on the screen of this page. Only Chromium can be sent touches one by one, so tests with them have @chromium. */
export async function fingers(page) {
  const browser = await page.context().newCDPSession(page);
  /** Moves fingers in so many milliseconds. `at(1)` is where they end. */
  const move = async (at, time = 100) => {
    // Only the last answer is waited for: waiting for each would slow the finger down.
    const touch = (type, touchPoints) => browser.send('Input.dispatchTouchEvent', {type, touchPoints});
    touch('touchStart', at(0));
    const start = Date.now();
    for (let part = 0; part < 1;) {
      await new Promise(done => setTimeout(done, 12));
      part = Math.min(1, (Date.now() - start) / time);
      touch('touchMove', at(part));
    }
    await touch('touchEnd', []);
    // Until it has come to rest, and not on an image it only passes.
    await page.waitForTimeout(900);
  };
  const swipe = (x, y = 0, time) => move(part => [{x: 195 - x / 2 + x * part, y: 380 + y * part}], time);
  const pinch = (from, to) => move(part => [-1, 1].map((side, id) => ({id, x: 195 + side * (from + (to - from) * part), y: 380})), 300);
  const scale = () => page.evaluate(() => visualViewport.scale);
  return {swipe, pinch, scale};
}

/**
 * Taps a link to one of Ghost's own windows while Ghost is still getting ready to open it, as on a slow connection.
 * Then closes the window and taps again. `words` are in the window.
 */
export async function tapEarly(page, link, words, before = () => {}) {
  await page.route('**/members/api/member/', async route => {
    await new Promise(done => setTimeout(done, 1000));
    await route.continue();
  });
  await page.reload();
  await expect(page.locator('#ghost-portal-root')).toBeAttached();
  const inside = page.frameLocator('#ghost-portal-root iframe').getByText(words, {exact: true}).first();
  for (const time of ['early', 'again']) {
    await before();
    await link.click();
    await expect(inside, time).toBeVisible();
    await page.frameLocator('#ghost-portal-root iframe').locator('.gh-portal-closeicon').first().click();
    await expect(inside, time).toBeHidden();
  }
}

/** On which side of its first letter the final period of a right-to-left text is, and where the text starts. */
export const ends = locator => locator.evaluate(element => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const text = walker.nextNode();
  const place = at => {
    const range = document.createRange();
    range.setStart(text, at);
    range.setEnd(text, at + 1);
    return range.getBoundingClientRect();
  };
  const all = document.createRange();
  all.selectNodeContents(element);
  const first = text.data.search(/\S/);
  return {period: place(text.data.trimEnd().length - 1).left < place(first).left ? 'left' : 'right', at: Math.round(all.getBoundingClientRect().left)};
});
