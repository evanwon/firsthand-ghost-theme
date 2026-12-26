import {expect} from '@playwright/test';
import {test} from './helpers.mjs';

// A sheet of A4 without its margins, as wide as Chromium lays it out.
test.use({viewport: {width: 794, height: 1123}, standIns: true});

const HIDDEN = ['body > header', 'body > footer', '#site_menu', '.share', '.contents', '.comments', '.nearby', '.author', '.code button', 'form.signup'];

test('an article prints as its text, images, captions and footnotes, dark on white', async ({page}) => {
  await page.emulateMedia({media: 'print', colorScheme: 'dark'});
  for (const path of ['/', '/keep-a-notebook/', '/images/', '/footnotes/', '/code/']) {
    await page.goto(path);
    for (const selector of HIDDEN) await expect(page.locator(selector).filter({visible: true}), `${selector} on ${path}`).toHaveCount(0);
    for (const selector of ['h1', '.writer', '.gh-content > p', '.gh-content > :is(h2, h3)', '.gh-content .kg-image-card img', '.gh-content figcaption', '.footnote-item', '.gh-content pre']) {
      const all = page.locator(selector);
      await expect(all.filter({visible: true}), `${selector} on ${path}`).toHaveCount(await all.count());
    }
    const [paper, ...words] = await page.evaluate(() => {
      const styles = [document.body, ...document.querySelectorAll('h1, .gh-content > p, .gh-content > h2, pre code')].map(element => getComputedStyle(element));
      return [styles[0].backgroundColor, ...styles.map(({color}) => color)];
    });
    expect(paper, path).toBe('rgb(255, 255, 255)');
    expect([...new Set(words)], path).toEqual(['rgb(0, 0, 0)']);
    // Nothing is scrolled out of reach on paper.
    expect(await page.locator('pre').evaluateAll(all => all.filter(element => element.scrollWidth > element.clientWidth + 1).length), path).toBe(0);
  }
});

test('every picture fits on a page', async ({page}) => {
  await page.emulateMedia({media: 'print'});
  await page.goto('/images/');
  // 13cm at 96 pixels an inch.
  for (const picture of await page.locator('.gh-content > .kg-image-card img').all()) expect((await picture.boundingBox()).height).toBeLessThanOrEqual(492);
});
