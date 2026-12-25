import {expect} from '@playwright/test';
import {fingers, test} from './helpers.mjs';

const PHONE = {width: 390, height: 844};

test.use({viewport: PHONE});

test('the menu closes with Close, Escape and a tap outside, and focus returns to Menu', async ({page}) => {
  await page.setViewportSize(PHONE);
  // On this page, unlike the homepage, a link is high enough to be above the open menu.
  await page.goto('/page/2/');
  const button = page.getByRole('button', {name: 'Menu'});
  const menu = page.locator('#site_menu');
  const ways = {
    Close: () => page.getByRole('button', {name: 'Close'}).click(),
    Escape: () => page.keyboard.press('Escape'),
    // Straight above the sheet, where the page underneath has a link.
    outside: async () => {
      const box = await page.locator('main a').first().boundingBox();
      expect(box.y + 10).toBeLessThan((await menu.locator('.sheet').boundingBox()).y);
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
    expect(new URL(page.url()).pathname, way).toBe('/page/2/');
  }
});

test('Sign in closes the menu and opens Ghost’s own window', async ({page}) => {
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', {name: 'Menu'}).click();
  await page.locator('#site_menu').getByRole('link', {name: 'Sign in'}).click();
  await expect(page.locator('#site_menu')).toBeHidden();
  await expect(page.frameLocator('iframe[title="portal-popup"]').getByRole('heading', {name: 'Sign in'})).toBeVisible();
});

const menuButton = page => page.getByRole('button', {name: 'Menu'});
const inert = page => page.evaluate(() => [...document.body.children].filter(element => element.inert).map(element => element.localName));

/** Where Tab goes next, `count` times. Empty when it leaves the page for the browser's own buttons. */
async function tabbed(page, count) {
  const visited = [];
  for (let i = 0; i < count; i++) {
    await page.keyboard.press('Tab');
    visited.push(await page.evaluate(() => {
      const {activeElement: element} = document;
      return element === document.body ? '' : `${element.closest('#site_menu') ? 'menu' : 'page'}: ${element.value || element.textContent.trim()}`;
    }));
  }
  return visited;
}

test('Tab stays in the open menu', async ({page}) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await menuButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#site_menu')).toBeVisible();
  const visited = await tabbed(page, 20);
  expect(visited.slice(0, 7)).toEqual(['menu: About', 'menu: Essays', 'menu: Reading', 'menu: Contact', 'menu: device', 'menu: Sign in', 'menu: Close']);
  expect(visited.filter(name => name.startsWith('page'))).toEqual([]);
});

test('the page behind the menu can’t be reached from the moment it opens', async ({page}) => {
  await page.goto('/');
  // Without waiting: a quick reader presses Tab before the browser has said that the menu is open.
  expect(await page.evaluate(() => {
    document.getElementById('site_menu').showPopover();
    return document.querySelector('header').inert;
  })).toBe(true);
});

test('the page works again however the menu closes', async ({page}) => {
  const ways = {
    Close: () => page.getByRole('button', {name: 'Close'}).click(),
    Escape: () => page.keyboard.press('Escape'),
    outside: () => page.mouse.click(200, 200),
    'a wider window': () => page.setViewportSize({width: 900, height: 844}),
    'a link to a place on this page': async () => {
      await page.locator('#site_menu a').first().evaluate(link => link.setAttribute('href', '#somewhere'));
      await page.locator('#site_menu a').first().click();
    },
    'leaving the page': () => page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true}))),
    'Ghost’s shortcut for search': async () => {
      await page.keyboard.press('Control+k');
      await expect(page.frameLocator('iframe[title^="Search"]').getByRole('combobox')).toBeVisible();
    }
  };
  for (const [way, close] of Object.entries(ways)) {
    await page.setViewportSize(PHONE);
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await menuButton(page).click();
    await expect.poll(() => inert(page), way).toEqual(expect.arrayContaining(['header', 'main', 'footer']));
    await close();
    await expect.poll(() => page.locator('#site_menu').evaluate(menu => menu.matches(':popover-open')), way).toBe(false);
    expect(await inert(page), way).toEqual([]);
  }
});

test('a page brought back by Back works, and has the choice made since', async ({baseURL, browserName, playwright}) => {
  test.skip(browserName !== 'chromium', 'Playwright can only turn this on in Chromium');
  // The small Chromium that tests otherwise use never keeps pages.
  const browser = await playwright.chromium.launch({channel: 'chromium', ignoreDefaultArgs: ['--disable-back-forward-cache']});
  try {
    const page = await (await browser.newContext({baseURL, viewport: PHONE, reducedMotion: 'reduce'})).newPage();
    await page.goto('/');
    await page.evaluate(() => addEventListener('pageshow', ({persisted}) => window.broughtBack = persisted));
    await menuButton(page).click();
    await page.locator('#site_menu').getByRole('link', {name: 'About'}).click();
    await page.waitForURL('**/about/');
    await menuButton(page).click();
    await page.getByRole('radio', {name: 'Dark'}).check({force: true});
    // Such a page doesn't load again, so there is no load to wait for.
    await page.goBack({waitUntil: 'commit'});
    await expect.poll(() => page.evaluate(() => window.broughtBack)).toBe(true);
    await expect(page.locator('#site_menu')).toBeHidden();
    expect(await inert(page)).toEqual([]);
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
  } finally {
    await browser.close();
  }
});

/** The menu with this many links, made on the page because Ghost can't preview a navigation. */
async function openWith(page, links, {text = '100%'} = {}) {
  await page.goto('/');
  await page.addStyleTag({content: `html { font-size: ${text}; }`});
  await page.locator('#site_menu nav ul').evaluate((list, count) => {
    const items = [...list.children];
    for (let i = items.length; i < count; i++) {
      const item = items[i % items.length].cloneNode(true);
      item.firstElementChild.textContent = i % 3 ? `Section ${i + 1}` : 'Recipes from the small kitchen';
      list.append(item);
    }
  }, links);
  await menuButton(page).click();
  await expect(page.locator('#site_menu')).toBeVisible();
}

const SHORT = [{width: 667, height: 375}, {width: 568, height: 320}];

test('an ordinary menu fits in a short window', async ({page}) => {
  for (const size of SHORT) {
    await page.setViewportSize(size);
    await openWith(page, 4);
    const {hidden, targets} = await page.locator('.sheet').evaluate(sheet => ({
      hidden: sheet.scrollHeight - sheet.clientHeight,
      targets: [...sheet.querySelectorAll('a, label, button')].map(element => element.getBoundingClientRect().height)
    }));
    expect(hidden, `${size.height}px`).toBeLessThanOrEqual(0);
    expect(Math.min(...targets), `${size.height}px`).toBeGreaterThanOrEqual(44);
  }
});

test('a menu too long for the screen scrolls to its last link, and Close stays in view', async ({page}) => {
  for (const size of [...SHORT, {width: 320, height: 640}]) {
    await page.setViewportSize(size);
    await openWith(page, 14);
    const where = `${size.width}x${size.height}`;
    const close = page.getByRole('button', {name: 'Close'});
    const last = page.locator('#site_menu nav a').last();
    await expect(close, where).toBeInViewport({ratio: 1});
    await page.mouse.move(size.width / 2, size.height * .7);
    await page.mouse.wheel(0, 2000);
    await expect(last, where).toBeInViewport({ratio: 1});
    expect((await last.boundingBox()).y + (await last.boundingBox()).height, where).toBeLessThanOrEqual((await close.boundingBox()).y);
    await expect(close, where).toBeInViewport({ratio: 1});
  }
});

test('a menu too long for the screen opens at its first link, also after it was scrolled', async ({page}) => {
  await page.setViewportSize(SHORT[0]);
  await openWith(page, 24);
  const first = page.locator('#site_menu nav a').first();
  await expect(first).toBeInViewport({ratio: 1});
  await page.locator('#site_menu nav a').last().scrollIntoViewIfNeeded();
  await expect(first).not.toBeInViewport();
  await page.getByRole('button', {name: 'Close'}).click();
  await menuButton(page).click();
  await expect(first).toBeInViewport({ratio: 1});
});

test('keys scroll the links of a long menu, not the menu, from the moment it opens', async ({page}) => {
  for (const size of [...SHORT, PHONE]) {
    await page.setViewportSize(size);
    await openWith(page, 24);
    const where = `${size.width}x${size.height}`;
    const sheet = page.locator('.sheet');
    const before = await sheet.boundingBox();
    for (const key of ['ArrowDown', 'PageDown', 'End']) {
      const from = await sheet.evaluate(element => element.scrollTop);
      await page.keyboard.press(key);
      await expect.poll(() => sheet.evaluate(element => element.scrollTop), `${key}, ${where}`).toBeGreaterThan(from);
    }
    await expect(page.locator('#site_menu nav a').last(), where).toBeInViewport({ratio: 1});
    expect(await page.locator('#site_menu').evaluate(menu => menu.scrollTop), where).toBe(0);
    expect(await sheet.boundingBox(), where).toEqual(before);
  }
});

test('a finger scrolls the links of a long menu, not the menu', {tag: '@chromium'}, async ({browser, baseURL}) => {
  const page = await (await browser.newContext({baseURL, viewport: PHONE, hasTouch: true, isMobile: true})).newPage();
  await openWith(page, 24);
  const {swipe} = await fingers(page);
  const before = await page.locator('.sheet').boundingBox();
  await swipe(0, -300);
  expect(await page.locator('.sheet').evaluate(element => element.scrollTop)).toBeGreaterThan(200);
  // Past the end, where what is around it would scroll next.
  for (let i = 0; i < 3; i++) await swipe(0, -300);
  expect(await page.locator('#site_menu').evaluate(menu => menu.scrollTop)).toBe(0);
  expect(await page.locator('.sheet').boundingBox()).toEqual(before);
  await page.context().close();
});

test('nothing focused in the menu is hidden behind its bottom bar', async ({page}) => {
  for (const [links, width, height, text] of [[14, 390, 844, '100%'], [10, 568, 320, '100%'], [4, 390, 844, '200%'], [14, 320, 640, '200%']]) {
    await page.setViewportSize({width, height});
    await openWith(page, links, {text});
    for (const key of ['Tab', 'Shift+Tab']) {
      // To the end of the menu, and back from there.
      for (let i = 0; i <= links; i++) {
        await page.keyboard.press(key);
        const seen = await page.evaluate(() => {
          const {activeElement: focused} = document;
          const {top, bottom} = (focused.closest('label') ?? focused).getBoundingClientRect();
          const sheet = document.querySelector('.sheet');
          const end = sheet.querySelector('.sheet-end');
          return {
            name: focused.value || focused.textContent.trim(),
            above: sheet.getBoundingClientRect().top - top,
            below: end.contains(focused) ? 0 : bottom - end.getBoundingClientRect().top
          };
        });
        // Browsers round where they scroll to.
        expect(Math.max(seen.above, seen.below), `${key} ${i + 1}, “${seen.name}”, ${links} links, ${width}x${height}, ${text}`).toBeLessThan(1);
      }
      if (key === 'Tab') for (let i = 0; i < 2; i++) await page.keyboard.press('Tab');
    }
  }
});

test('opening the menu does not move the page where the scrollbar takes up room', async ({baseURL, browserName, playwright}) => {
  test.skip(browserName !== 'chromium', 'Playwright can only show scrollbars in Chromium');
  const browser = await playwright.chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars']});
  try {
    const page = await (await browser.newContext({baseURL, viewport: PHONE})).newPage();
    for (const path of ['/', '/about/']) {
      await page.goto(path);
      const before = await menuButton(page).boundingBox();
      await menuButton(page).click();
      await expect(page.locator('#site_menu')).toBeVisible();
      expect(await page.locator('.menu-button').boundingBox(), path).toEqual(before);
    }
  } finally {
    await browser.close();
  }
});
