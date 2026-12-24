import {expect, test} from '@playwright/test';
import {owner, preview, siteUrl} from './helpers.mjs';

const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};

test('the header has the site name, navigation, search and Sign in', async ({page}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('/keep-a-notebook/');
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', {name: 'Marit Osei'})).toHaveAttribute('href', siteUrl);
  await expect(header.getByRole('link', {name: 'Essays'})).toBeVisible();
  await expect(header.getByRole('button', {name: 'Search this site'})).toBeVisible();
  await expect(header.getByRole('link', {name: 'Sign in'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Menu'})).toBeHidden();

  await page.setViewportSize(PHONE);
  await expect(header.getByRole('link', {name: 'Marit Osei'})).toBeVisible();
  await expect(header.getByRole('button', {name: 'Search this site'})).toBeVisible();
  await expect(header.getByRole('button', {name: 'Menu'})).toBeVisible();
  await expect(header.getByRole('link', {name: 'Essays'})).toBeHidden();
  await expect(header.getByRole('link', {name: 'Sign in'})).toBeHidden();
});

test('the menu closes with Close, Escape and a tap outside, and focus returns to Menu', async ({page}) => {
  await page.setViewportSize(PHONE);
  await page.goto('/');
  const button = page.getByRole('button', {name: 'Menu'});
  const menu = page.locator('#menu');
  const ways = {
    Close: () => page.getByRole('button', {name: 'Close'}).click(),
    Escape: () => page.keyboard.press('Escape'),
    // Straight above the sheet, where the page underneath has a link.
    outside: async () => {
      const box = await page.locator('main a').first().boundingBox();
      await page.mouse.click(box.x + 20, box.y + 10);
    }
  };
  for (const [way, close] of Object.entries(ways)) {
    await button.click();
    await expect(menu, way).toBeVisible();
    // As a reader with a keyboard would: into the menu first.
    await page.keyboard.press('Tab');
    await expect(menu.getByRole('link').first(), way).toBeFocused();
    await close();
    await expect(menu, way).toBeHidden();
    await expect(button, way).toBeFocused();
    expect(new URL(page.url()).pathname, way).toBe('/');
  }
});

test('Sign in closes the menu and opens Ghost’s own window', async ({page}) => {
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', {name: 'Menu'}).click();
  await page.locator('#menu').getByRole('link', {name: 'Sign in'}).click();
  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.frameLocator('iframe[title="portal-popup"]').getByRole('heading', {name: 'Sign in'})).toBeVisible();
});

test('Search opens Ghost’s own window', async ({page}) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', {name: 'Search this site'}).click();
  await expect(page.frameLocator('iframe[title^="Search"]').getByRole('combobox')).toBeVisible();
});

test('the subscribe form says what happened', async ({page}) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const form = page.locator('.foot form');
  const send = async () => {
    await form.getByLabel('Email address').fill('reader@example.com');
    await form.getByRole('button', {name: 'Subscribe'}).click();
  };
  await page.route('**/members/api/send-magic-link/', route => route.fulfill({status: 500, json: {}}));
  await send();
  await expect(form.getByRole('status')).toHaveText('Failed to send magic link email', {useInnerText: true});
  await page.unroute('**/members/api/send-magic-link/');
  // The demo site hands its email to nobody, but otherwise does all of it.
  await send();
  await expect(form.getByRole('status')).toHaveText('Email sent. Open the link in it to finish subscribing.', {useInnerText: true});
});

test('a signed-in member sees Account and no form', async ({page}) => {
  const admin = await owner();
  const {members: [member]} = await admin.request('GET', `members/?filter=${encodeURIComponent("email:'free@example.com'")}`);
  await page.goto(await admin.signInUrl(member.id));
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  await expect(page.getByRole('banner').getByRole('link', {name: 'Account'})).toBeVisible();
  await expect(page.getByRole('link', {name: 'Sign in'})).toHaveCount(0);
  await expect(page.locator('form')).toHaveCount(0);
  await expect(page.getByText('New posts by email')).toHaveCount(0);
});

test('without scripts there is nothing that needs them', async ({browser}) => {
  const page = await (await browser.newContext({javaScriptEnabled: false, viewport: PHONE})).newPage();
  await page.goto('/');
  await expect(page.getByRole('button', {name: 'Search this site'})).toBeHidden();
  await expect(page.locator('form')).toBeHidden();
  await page.getByRole('button', {name: 'Menu'}).click();
  await expect(page.locator('#menu').getByRole('link', {name: 'Essays'})).toBeVisible();
  await expect(page.locator('#menu').getByRole('link', {name: 'Sign in'})).toBeHidden();
});

test('headings take the same room before and after their font arrives', async ({browser}) => {
  // This runs where Arial's stand-in is installed and Georgia isn't, so it can only measure the headings.
  const sizes = [];
  for (const blocked of [false, true]) {
    const page = await (await browser.newContext({viewport: DESKTOP})).newPage();
    if (blocked) await page.route('**/*.woff2*', route => route.abort());
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => [...document.fonts].some(font => font.family.includes('Schibsted') && font.status === 'loaded'))).toBe(!blocked);
    sizes.push(await page.locator('main h2 a').evaluateAll(links => links.map(link => link.getBoundingClientRect()).map(({width, height}) => ({width, height}))));
  }
  for (const [index, {width, height}] of sizes[0].entries()) {
    expect(sizes[1][index].height).toBe(height);
    expect(Math.abs(sizes[1][index].width / width - 1)).toBeLessThan(0.05);
  }
});

test('on a short page the footer still ends at the bottom of the window', async ({page}) => {
  for (const size of [{width: 390, height: 1400}, {width: 1440, height: 1400}]) {
    await page.setViewportSize(size);
    await page.goto('/about/');
    const {y, height} = await page.locator('.foot').boundingBox();
    expect(y + height, `${size.width}px`).toBeCloseTo(size.height, 0);
  }
});

test('button text is readable on any accent color', async ({page}) => {
  // Green looks the brightest for its lightness, so it is the hardest one on a white page.
  for (const accent of ['#00ff00', '#ffe600', '#0a0a0a', '#808080', '#f5f5f5']) {
    await preview(page, {c: accent});
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({colorScheme});
      await page.goto('/');
      const contrast = await page.locator('.foot .button').evaluate(button => {
        const canvas = document.createElement('canvas').getContext('2d');
        const luminance = color => {
          canvas.fillStyle = color;
          canvas.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map(value => (value /= 255) <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
          return .2126 * r + .7152 * g + .0722 * b;
        };
        const {color, backgroundColor} = getComputedStyle(button);
        const [low, high] = [luminance(color), luminance(backgroundColor)].sort((a, b) => a - b);
        return (high + .05) / (low + .05);
      });
      expect(contrast, `${accent}, ${colorScheme}`).toBeGreaterThanOrEqual(4.5);
    }
    await page.unrouteAll();
  }
});
