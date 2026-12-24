// Tests that save site settings, which every other test would notice: they run last, one at a time.
import {expect, test} from '@playwright/test';
import {owner} from './helpers.mjs';

/** Saves settings for one test, and puts back what was there however the test ends. */
async function withSettings(values, run) {
  const admin = await owner();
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
      await expect(page.locator('.foot a[data-portal="signup"]')).toHaveCount(buttons);
      await expect(page.getByRole('heading', {name: 'New posts by email'})).toHaveCount(forms + buttons);
      await expect(page.getByRole('banner').getByRole('link', {name: 'Sign in'})).toHaveCount(signIn);
      await expect(page.locator('.foot').getByRole('link', {name: 'Ghost'})).toBeVisible();

      const without = await (await browser.newContext({javaScriptEnabled: false})).newPage();
      await without.goto('/');
      await expect(without.getByRole('heading', {name: 'New posts by email'}), 'without scripts').toBeHidden();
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
