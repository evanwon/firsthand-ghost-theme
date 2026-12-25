import {expect, test} from '@playwright/test';
import {signIn, tapEarly} from './helpers.mjs';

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

for (const [name, words] of [['Subscribe now', 'Sign up'], ['Sign in', 'Continue']]) {
  test(`${name} opens Ghost’s window for it`, async ({page}) => {
    await page.goto(MEMBERS.path);
    await tapEarly(page, gate(page).getByRole('link', {name}), words);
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

test('the members-only message is the only invitation to subscribe on its page', async ({page}) => {
  const heading = page.getByRole('heading', {name: 'New posts by email'});
  for (const [path, forms] of [[MEMBERS.path, 0], [PAID.path, 0], ['/keep-a-notebook/', 1], ['/about/', 1], ['/', 1], ['/page/2/', 1], ['/tag/writing/', 1]]) {
    await page.goto(path);
    await expect(page.locator('.foot form'), path).toHaveCount(forms);
    await expect(heading, path).toHaveCount(forms);
    await expect(page.locator('.foot').getByRole('link', {name: 'Colophon'}), path).toBeVisible();
  }
  // Without it, the footer starts as it does for a member, who never sees the form.
  const start = () => page.locator('.foot').evaluate(foot => foot.querySelector('nav a').getBoundingClientRect().top - foot.getBoundingClientRect().top);
  await page.goto(MEMBERS.path);
  const visitor = await start();
  await signIn(page, 'free@example.com');
  await page.goto(MEMBERS.path);
  expect(await start()).toBe(visitor);
});
