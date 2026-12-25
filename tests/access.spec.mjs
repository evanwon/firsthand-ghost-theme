import {expect, test} from '@playwright/test';
import {signIn} from './helpers.mjs';

const MEMBERS = {path: '/letters-i-didnt-send/', free: 'nineteen letters', rest: 'This part is for members.', heading: 'This post is for subscribers only'};
const PAID = {path: '/bicycle-repaired-twice/', free: 'on the hill by the church', rest: 'This part is for paying members.', heading: 'This post is for paying subscribers only'};
const VISITOR = ['Subscribe now', 'Sign in'];

const gate = page => page.locator('.gate');

for (const [who, email, article, links] of [
  ['a visitor', null, MEMBERS, VISITOR],
  ['a visitor', null, PAID, VISITOR],
  ['a free member', 'free@example.com', MEMBERS, null],
  ['a free member', 'free@example.com', PAID, ['Upgrade your account']],
  ['a paid member', 'paid@example.com', MEMBERS, null],
  ['a paid member', 'paid@example.com', PAID, null]
]) {
  test(`${article.path} for ${who}`, async ({page}) => {
    if (email) await signIn(page, email);
    await page.goto(article.path);
    await expect(page.locator('.gh-content')).toContainText(article.free);
    await expect(page.locator('.gh-content')).toContainText(links ? article.free : article.rest);
    await expect(page.getByText(article.rest)).toHaveCount(links ? 0 : 1);
    await expect(gate(page)).toHaveCount(links ? 1 : 0);
    // Ghost's own message, which the theme's replaces.
    await expect(page.locator('.gh-post-upgrade-cta')).toHaveCount(0);
    if (!links) return;
    await expect(gate(page).getByRole('heading')).toHaveText(article.heading);
    await expect(gate(page).getByRole('link')).toHaveText(links);
    // Comments belong to those who can read the post.
    await expect(page.getByRole('heading', {name: 'Comments'})).toHaveCount(0);
  });
}

for (const [name, button] of [['Subscribe now', 'Sign up'], ['Sign in', 'Continue']]) {
  test(`${name} opens Ghost’s window for it`, async ({page}) => {
    // Slowly, because Ghost's own `data-portal` loses a tap that comes before its window is ready.
    await page.route('**/members/api/member/', async route => {
      await new Promise(done => setTimeout(done, 1000));
      await route.continue();
    });
    await page.goto(MEMBERS.path);
    await expect(page.locator('#ghost-portal-root')).toBeAttached();
    await gate(page).getByRole('link', {name}).click();
    await expect(page.frameLocator('#ghost-portal-root iframe').getByRole('button', {name: button, exact: true})).toBeVisible();
  });
}

test('the message is the theme’s however many people open the page at once', async ({request}) => {
  // Ghost has a partial of its own for this message, and shows it at times instead of a theme's with the same name.
  const pages = (await Promise.all(Array.from({length: 40}, async () => (await request.get(MEMBERS.path)).text())));
  expect(pages.filter(html => html.includes('<aside class="gate">') && !html.includes('class="gh-post-upgrade-cta"')).length).toBe(40);
});

test('the message starts at the line and runs to the edge', async ({page}) => {
  for (const [width, left] of [[390, 0], [1440, 432]]) {
    await page.setViewportSize({width, height: 900});
    await page.goto(MEMBERS.path);
    const {x, width: across} = await gate(page).boundingBox();
    expect([Math.round(x), Math.round(x + across)]).toEqual([left, width]);
  }
});
