import {expect} from '@playwright/test';
import {connect} from './site/ghost.mjs';

export const siteUrl = process.env.SITE_URL || 'http://localhost:2368';

let signedIn;
/** The Admin API, signed in as the site's owner, once for all tests that run in this process. */
export const owner = () => signedIn ??= connect(siteUrl, {email: process.env.SITE_EMAIL, password: process.env.SITE_PASSWORD});

/**
 * Shows this page the site as if these settings were saved, the way Ghost Admin previews a change. Nothing
 * is saved, so tests that run at the same time don't notice. Ghost allows the theme's own settings
 * (`custom`) and `logo`, `icon`, `cover`, `c` (accent color), `d` (description), `hf` and `bf` (fonts).
 * With `custom`, the theme settings it leaves out are empty, not what the site has.
 */
export async function preview(page, {custom, ...settings}) {
  const header = new URLSearchParams({...settings, ...(custom && {custom: JSON.stringify(custom)})}).toString();
  await page.route(`${siteUrl}/**`, (route, request) => (
    request.isNavigationRequest() ? route.continue({headers: {...request.headers(), 'x-ghost-preview': header}}) : route.fallback()
  ));
}

/**
 * Makes an article for one test, and gives `run` its address. It is a draft, which readers see only at that address,
 * so lists and "previous post" links that other tests look at don't change.
 */
export async function withArticle(data, run) {
  const admin = await owner();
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
