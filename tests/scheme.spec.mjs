import {expect, test} from '@playwright/test';
import {preview} from './helpers.mjs';

const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};
const DARK = 'rgb(22, 22, 22)';
const LIGHT = 'rgb(255, 255, 255)';

const openMenu = page => page.getByRole('button', {name: 'Menu'}).click();
// The words are the control. The radio button behind them is there for keyboards and screen readers.
const choose = (page, name) => page.getByRole('radio', {name}).check({force: true});
const stored = page => page.evaluate(() => localStorage.getItem('firsthand-scheme'));

// No fade, so that a test can go on at once: a browser ignores clicks while the page fades.
test.use({contextOptions: {reducedMotion: 'reduce'}});

test('matches the device', async ({browser}) => {
  const page = await (await browser.newContext({colorScheme: 'dark'})).newPage();
  await page.goto('/');
  await expect(page.locator('body')).toHaveCSS('background-color', DARK);
  await page.emulateMedia({colorScheme: 'light'});
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT);
});

test('remembers Dark on the next page with no light flash', async ({page}) => {
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await openMenu(page);
  await choose(page, 'Dark');
  await expect(page.locator('body')).toHaveCSS('background-color', DARK);
  await page.addInitScript(() => requestAnimationFrame(() => { window.firstFrame = getComputedStyle(document.documentElement).colorScheme; }));
  await page.goto('/keep-a-notebook/');
  expect(await page.evaluate(() => window.firstFrame)).toBe('dark');
  await openMenu(page);
  await expect(page.getByRole('radio', {name: 'Dark'})).toBeChecked();
});

test('Match device forgets the choice', async ({page}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  await choose(page, 'Dark');
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
  expect(await stored(page)).toBe('dark');
  await choose(page, 'Match device');
  await expect(page.locator('html')).not.toHaveAttribute('data-scheme');
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT);
  expect(await stored(page)).toBeNull();
});

test('announces each change', async ({page}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  await page.evaluate(() => {
    window.heard = [];
    document.addEventListener('firsthand:scheme', () => window.heard.push(getComputedStyle(document.documentElement).colorScheme));
  });
  await choose(page, 'Dark');
  await expect.poll(() => page.evaluate(() => window.heard)).toEqual(['dark']);
  await choose(page, 'Match device');
  await expect.poll(() => page.evaluate(() => window.heard)).toEqual(['dark', 'light dark']);
});

test('fades, except for readers who ask for less motion', async ({page}) => {
  await page.addInitScript(() => {
    window.fades = 0;
    const start = Document.prototype.startViewTransition;
    Document.prototype.startViewTransition = function (change) { window.fades++; return start.call(this, change); };
  });
  await page.setViewportSize(DESKTOP);
  for (const [reducedMotion, fades] of [['reduce', 0], ['no-preference', 1]]) {
    await page.emulateMedia({reducedMotion});
    await page.goto('/');
    await choose(page, reducedMotion === 'reduce' ? 'Dark' : 'Light');
    await expect(page.locator('body')).toHaveCSS('background-color', reducedMotion === 'reduce' ? DARK : LIGHT);
    expect(await page.evaluate(() => window.fades)).toBe(fades);
  }
});

test('works for this page when the browser refuses to store anything', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    for (const name of ['getItem', 'setItem', 'removeItem']) Storage.prototype[name] = () => { throw new DOMException('Blocked', 'SecurityError'); };
  });
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  // Ghost's own scripts also use storage, and what they do without it isn't the theme's.
  errors.length = 0;
  await choose(page, 'Dark');
  await expect(page.locator('body')).toHaveCSS('background-color', DARK);
  await choose(page, 'Match device');
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT);
  expect(errors).toEqual([]);
});

test('keeps another open page and the other set of words in step', async ({context, page}) => {
  const other = await context.newPage();
  await other.setViewportSize(DESKTOP);
  await other.goto('/');
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await openMenu(page);
  await choose(page, 'Dark');
  await expect(other.locator('body')).toHaveCSS('background-color', DARK);
  await expect(other.getByRole('radio', {name: 'Dark'})).toBeChecked();
  await page.setViewportSize(DESKTOP);
  await expect(page.getByRole('radio', {name: 'Dark'})).toBeChecked();
});

test('the words appear once: in the open menu on a phone, in the footer on a desktop', async ({page}) => {
  const words = page.getByText('Match device').filter({visible: true});
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await expect(words).toHaveCount(0);
  await openMenu(page);
  await expect(words).toHaveCount(1);
  await expect(page.locator('#site_menu').getByText('Match device')).toBeVisible();
  await page.setViewportSize(DESKTOP);
  await expect(words).toHaveCount(1);
  await expect(page.locator('.foot').getByText('Match device')).toBeVisible();
});

test('the words are absent when the owner chose a scheme, and that scheme wins', async ({page}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  await choose(page, 'Dark');
  await expect.poll(() => stored(page)).toBe('dark');
  await preview(page, {custom: {color_scheme: 'Light'}});
  await page.goto('/');
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT);
  await expect(page.getByText('Match device')).toHaveCount(0);
});

test('the words are absent without scripts, and the page still matches the device', async ({browser}) => {
  const page = await (await browser.newContext({javaScriptEnabled: false, colorScheme: 'dark', viewport: DESKTOP})).newPage();
  await page.goto('/');
  await expect(page.locator('body')).toHaveCSS('background-color', DARK);
  await expect(page.getByText('Match device').filter({visible: true})).toHaveCount(0);
});

test('the dark logo shows whenever the page is dark', async ({page}) => {
  const box = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="30"/>';
  await page.route('**/logo-*.svg', route => route.fulfill({contentType: 'image/svg+xml', body: box}));
  await preview(page, {logo: 'https://logos.example/logo-light.svg', custom: {dark_logo: 'https://logos.example/logo-dark.svg'}});
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  const normal = page.locator('header img[src*="logo-light"]');
  const dark = page.locator('header img[src*="logo-dark"]');
  const shows = async (shown, hidden) => {
    await expect(shown).toBeVisible();
    await expect(hidden).toBeHidden();
    await expect(page.getByRole('banner').getByRole('link', {name: 'Marit Osei'})).toBeVisible();
  };
  await shows(normal, dark);
  await page.emulateMedia({colorScheme: 'dark'});
  await shows(dark, normal);
  await choose(page, 'Light');
  await shows(normal, dark);
  await page.emulateMedia({colorScheme: 'light'});
  await choose(page, 'Dark');
  await shows(dark, normal);
});

test('a browser too old for the dark colors keeps the normal logo', async ({page}) => {
  await page.route('**/logo-*.svg', route => route.fulfill({contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="30"/>'}));
  await page.route('**/css/base.css*', async route => {
    const response = await route.fetch();
    await route.fulfill({response, body: (await response.text()).replaceAll('light-dark(', 'not-supported(')});
  });
  await preview(page, {logo: 'https://logos.example/logo-light.svg', custom: {dark_logo: 'https://logos.example/logo-dark.svg'}});
  await page.emulateMedia({colorScheme: 'dark'});
  await page.goto('/');
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT);
  await expect(page.locator('header img[src*="logo-light"]')).toBeVisible();
  await expect(page.locator('header img[src*="logo-dark"]')).toBeHidden();
});
