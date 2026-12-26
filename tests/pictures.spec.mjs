// A picture of every kind of page, kept in tests/pictures/, so that a pull request shows how a change looks, before and after.
// After a change that is meant to look different, `npm run pictures` takes them again.
import {expect} from '@playwright/test';
import {sites, test} from './helpers.mjs';

// A newer Ghost may draw its own cards and icons differently with nothing wrong. What it breaks, the other tests find.
test.skip(!!process.env.GHOST_IMAGE, 'The pictures are of the Ghost version that start.mjs names.');
test.use({standIns: true, reducedMotion: 'reduce'});
test.describe.configure({mode: 'parallel'});

const PAGES = {
  'home': ['writer', '/'],
  'older-posts': ['writer', '/page/2/'],
  'article': ['writer', '/keep-a-notebook/'],
  'article-for-members': ['writer', '/letters-i-didnt-send/'],
  'cards': ['writer', '/cards/'],
  'page': ['writer', '/about/'],
  'topic': ['writer', '/tag/reading/'],
  'author': ['writer', '/author/evan/'],
  'not-found': ['writer', '/no-such-page/'],
  'difficult-home': ['difficult', '/'],
  'difficult-article': ['difficult', '/patience/']
};

const PHONE = {viewport: {width: 390, height: 844}, hasTouch: true};
// Every page is whole on a phone in light. In the other looks only these are, and of the rest the first two screens.
const WHOLE = ['article', 'cards'];
const LOOKS = {
  '390-light': {all: true, use: {...PHONE, colorScheme: 'light'}},
  '390-dark': {use: {...PHONE, colorScheme: 'dark'}},
  '1440-light': {use: {viewport: {width: 1440, height: 900}, colorScheme: 'light'}}
};
// Chromium draws the rest of a longer picture (over 16384px) a little differently each time.
const LONGEST = 8000;

for (const [look, {all, use}] of Object.entries(LOOKS)) {
  test.describe(look, () => {
    test.use(use);
    for (const [name, [site, path]] of Object.entries(PAGES)) {
      test(name, {tag: `@${site}`}, async ({page}) => {
        const address = sites[site].url + path;
        // Which of an image's sizes the browser takes differs from one time to the next, and so by a hair does its height. The page
        // comes without them, because an image that has already shown one of them isn't always drawn the same after it changes.
        await page.route(address, async route => {
          const response = await route.fetch();
          await route.fulfill({response, body: (await response.text()).replace(/\ssrcset="[^"]*"/g, '')});
        });
        await page.goto(address);
        await expect(page.locator('[srcset]')).toHaveCount(0);
        await page.addStyleTag({content: `
          /* What Ghost draws, not the theme. */
          #ghost-portal-root, #sodo-search-root, #announcement-bar-root, .comments-area { display: none; }
          /* Photos would make this picture three times as large. */
          ${name === 'cards' ? '.gh-content :is(img, video) { filter: contrast(0); }' : ''}
        `});
        // Ghost shows its signup cards some time after the page has loaded.
        await page.waitForFunction(() => [...document.querySelectorAll('.kg-signup-card')].every(card => card.checkVisibility()));
        const height = await page.evaluate(async () => {
          // The footer has today's year.
          const legal = document.querySelector('.legal').firstChild;
          legal.data = legal.data.replace(/\d{4}/, '2026');
          const images = [...document.images].filter(image => image.getAttribute('src'));
          for (const image of images) image.loading = 'eager';
          await Promise.all([document.fonts.ready, ...images.map(image => image.decode())]);
          return Math.floor(document.documentElement.getBoundingClientRect().height);
        });
        const {width, height: screen} = use.viewport;
        const end = all || WHOLE.includes(name) ? height : Math.min(height, 2 * screen);
        for (let y = 0, part = 1; y < end; y += LONGEST, part++) {
          const file = `${name}-${look}${part > 1 ? `-${part}` : ''}.png`;
          await expect.soft(page, `The page no longer looks like tests/pictures/${file}. The pictures named below show the difference. If it is meant, run \`npm run pictures\` and commit what changed there.`)
            // Edges of images can come out a few shades lighter or darker from one time to the next. So a color that changes by
            // 5 shades of 255 or fewer isn't noticed, even across a whole page.
            .toHaveScreenshot(file, {fullPage: true, clip: {x: 0, y, width, height: Math.min(LONGEST, end - y)}, threshold: .02});
        }
      });
    }
  });
}
