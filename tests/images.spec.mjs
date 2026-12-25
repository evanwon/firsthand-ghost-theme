// Galleries, and images opened full screen. `/images/` has pictures of every shape: a wide one, a tall one with a link in
// its caption, a small one, a gallery of five, and one that is a link.
import {expect, test} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {owner, withArticle} from './helpers.mjs';
import {card, image, lexical, p} from './site/lexical.mjs';

test.describe.configure({mode: 'parallel'});

const PHONE = {width: 390, height: 844};
const SIDEWAYS = {width: 844, height: 390};
const DESKTOP = {width: 1440, height: 900};
const SIZES = [{width: 320, height: 640}, PHONE, SIDEWAYS, {width: 800, height: 900}, DESKTOP];
const LONG = Array(12).fill(p('You stand on the slip with your bag and watch the boat get smaller, and then you go home and make the coffee you skipped.'));

const pictures = page => page.locator('.gh-content > :is(.kg-image-card, .kg-gallery-card) img');
const [WIDE, TALL, SMALL, GALLERY, LINKED] = [0, 1, 2, 3, 8];
const viewer = page => page.getByRole('dialog', {name: 'Image', exact: true});
const button = (scope, name) => scope.getByRole('button', {name, exact: true});
const box = locator => locator.evaluate(element => {
  const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
  return {left, right, top, bottom, width, height};
});
const scrolled = page => page.evaluate(() => scrollY);
/** The picture in the middle of the full-screen view. */
const shown = page => viewer(page).locator('img').evaluateAll(all => all.find(image => {
  const {left, right} = image.getBoundingClientRect();
  return Math.abs((left + right) / 2 - document.documentElement.clientWidth / 2) < 2;
})?.alt.split(/[ ,]/).slice(0, 2).join(' '));
const MORNINGS = ['An open', 'The pantry', 'A gray', 'A small', 'Four notebooks'];

async function open(page, index, path = '/images/') {
  if (path) await page.goto(path);
  const picture = pictures(page).nth(index);
  await picture.scrollIntoViewIfNeeded();
  await expect(picture).toHaveJSProperty('complete', true);
  await picture.click();
  await expect(viewer(page)).toBeVisible();
}

test('opens with its caption, whose links work', async ({page}) => {
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await open(page, WIDE);
    await expect(viewer(page).getByRole('img', {name: 'A row of painted houses'})).toBeInViewport({ratio: 1});
    await expect(viewer(page)).toContainText('The harbor on Tuesday.');
    expect(await box(viewer(page))).toMatchObject({left: 0, top: 0, ...size});
    // For screen readers, which otherwise hear only "Image". One picture needs no steps.
    await expect(viewer(page).getByRole('status')).toHaveText('A row of painted houses along a harbor, and one fishing boat');
    await expect(viewer(page).getByRole('button')).toHaveText(['Close']);
    await button(viewer(page), 'Close').click();

    await open(page, SMALL, null);
    await expect(viewer(page)).toContainText('Actual size');
    await expect(viewer(page)).not.toContainText('Tuesday');
    await expect(viewer(page).locator('img')).toHaveCount(1);
    await button(viewer(page), 'Close').click();

    await open(page, TALL, null);
    await viewer(page).getByRole('link', {name: 'the labels'}).click();
    await expect(page).toHaveURL(/\/things-my-grandmother-labeled\/$/);
    await page.goBack();
    await expect(viewer(page)).toBeHidden();
  }
});

test('Escape, a tap outside and Close return to the same place', async ({page}) => {
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/images/');
    for (const leave of [
      () => page.keyboard.press('Escape'),
      () => page.mouse.click(size.width / 2, 4),
      () => button(viewer(page), 'Close').click()
    ]) {
      // The wide picture leaves room above it.
      for (const index of [WIDE, TALL]) {
        if (index === TALL && leave.toString().includes('mouse')) continue;
        await open(page, index, null);
        const before = await scrolled(page);
        await page.mouse.wheel(0, 500);
        await page.waitForTimeout(100);
        expect(await scrolled(page)).toBe(before);
        // Tapping the picture itself does nothing.
        await viewer(page).locator('img').click();
        await expect(viewer(page)).toBeVisible();
        await leave();
        await expect(viewer(page)).toBeHidden();
        await expect(button(page.locator('.gh-content'), 'Open image full screen').nth(index)).toBeFocused();
        expect(await scrolled(page)).toBe(before);
        await page.mouse.wheel(0, 50);
        await expect.poll(() => scrolled(page)).not.toBe(before);
      }
    }
  }
});

test('works by keyboard, and each button says which image it opens', async ({page}) => {
  await page.goto('/images/');
  const openers = button(page.locator('.gh-content'), 'Open image full screen');
  await expect(openers).toHaveCount(8);
  await expect(openers.nth(SMALL)).toHaveAccessibleDescription('A postage stamp with a sailing boat on it');
  for (const key of ['Enter', 'Space']) {
    await openers.nth(TALL).focus();
    await page.keyboard.press(key);
    await expect(viewer(page).getByRole('img', {name: 'Three wooden shelves'})).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(viewer(page).getByRole('link', {name: 'the labels'})).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(viewer(page), 'Close')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(viewer(page)).toBeHidden();
    await expect(openers.nth(TALL)).toBeFocused();
  }
  // Ghost's shortcut for search closes it, or the search window would be underneath.
  await page.keyboard.press('Enter');
  await expect(viewer(page)).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(viewer(page)).toBeHidden();
  await expect(page.locator('#sodo-search-root iframe')).toBeVisible();
  await page.goto('/images/');
  await openers.nth(TALL).focus();
  // The outline is inside the picture, where the edge of a phone's screen can't cut it off, and in two colors.
  await page.setViewportSize(PHONE);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const ring = await openers.nth(TALL).evaluate(element => {
    const {outlineWidth, outlineOffset, borderTopWidth, outlineColor, borderTopColor} = getComputedStyle(element);
    return {size: parseFloat(outlineWidth), inside: parseFloat(outlineOffset) <= -parseFloat(outlineWidth), border: parseFloat(borderTopWidth), same: outlineColor === borderTopColor};
  });
  expect(ring).toMatchObject({inside: true, same: false});
  expect(ring.border).toBeGreaterThan(ring.size);
});

test('arrow keys and buttons move through a gallery and stop at its ends', async ({page}) => {
  await page.setViewportSize(DESKTOP);
  await open(page, GALLERY + 1);
  const [previous, next, status] = [button(viewer(page), 'Previous'), button(viewer(page), 'Next'), viewer(page).getByRole('status')];
  await expect(viewer(page)).toContainText('Monday to Friday.');
  await expect.poll(() => shown(page)).toBe(MORNINGS[1]);
  await expect(status).toHaveText(/^2 of 5/);
  const go = async (move, index) => {
    await move();
    await expect.poll(() => shown(page)).toBe(MORNINGS[index]);
    await expect(status).toHaveText(new RegExp(`^${index + 1} of 5.*${MORNINGS[index]}`));
    await expect(previous).toHaveAttribute('aria-disabled', String(index === 0));
    await expect(next).toHaveAttribute('aria-disabled', String(index === 4));
  };
  const press = key => () => page.keyboard.press(key);
  await go(press('ArrowLeft'), 0);
  await go(press('ArrowLeft'), 0);
  for (const index of [1, 2, 3, 4, 4]) await go(press('ArrowRight'), index);
  for (const index of [3, 2, 1, 0]) await go(() => previous.click(), index);
  await previous.click({force: true});
  await go(async () => {}, 0);
  for (const index of [1, 2, 3, 4]) await go(() => next.click(), index);
  // The keys still work where a button has just stopped.
  await go(press('ArrowLeft'), 3);
  // Back and forward in the browser are its own.
  await page.keyboard.press('Alt+ArrowLeft');
  await go(async () => {}, 3);
  await page.keyboard.press('Escape');
  await expect(button(page.locator('.gh-content'), 'Open image full screen').nth(GALLERY + 1)).toBeFocused();
  // The same picture stays in view when the window changes.
  await open(page, GALLERY + 3, null);
  await page.setViewportSize(PHONE);
  await expect.poll(() => shown(page)).toBe(MORNINGS[3]);
});

test('arrow keys follow the direction a page is read in', async ({page}) => {
  await page.goto('/images/');
  await page.evaluate(() => document.documentElement.dir = 'rtl');
  await open(page, GALLERY, null);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => shown(page)).toBe(MORNINGS[1]);
  await button(viewer(page), 'Next').click();
  await expect(viewer(page).getByRole('status')).toHaveText(/^3 of 5/);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => shown(page)).toBe(MORNINGS[1]);
});

test.describe('on a touch screen', () => {
  test.use({viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2});

  async function fingers(page) {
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

  test('a swipe moves through a gallery, and a pinch looks closer', async ({page}) => {
    await page.goto('/images/');
    const picture = pictures(page).nth(GALLERY);
    await picture.scrollIntoViewIfNeeded();
    await picture.tap();
    await expect(viewer(page)).toBeVisible();
    const before = await scrolled(page);
    const {swipe, pinch, scale} = await fingers(page);

    // Past the first one there is nothing.
    await swipe(240);
    await expect.poll(() => shown(page)).toBe(MORNINGS[0]);
    for (const index of [1, 2]) {
      await swipe(-240);
      await expect.poll(() => shown(page)).toBe(MORNINGS[index]);
    }
    await swipe(240);
    await expect.poll(() => shown(page)).toBe(MORNINGS[1]);
    await expect(viewer(page).getByRole('status')).toHaveText(/^2 of 5/);
    // Up and down is not a swipe between pictures, and doesn't scroll the page.
    await swipe(0, -300);
    await expect.poll(() => shown(page)).toBe(MORNINGS[1]);

    await pinch(40, 110);
    await expect.poll(scale).toBeGreaterThan(1.5);
    const left = await page.evaluate(() => visualViewport.offsetLeft);
    await swipe(-240);
    expect(await page.evaluate(() => visualViewport.offsetLeft)).toBeGreaterThan(left);
    // However far it goes.
    for (let times = 0; times < 4; times++) await swipe(-240);
    expect(await viewer(page).getByRole('status').textContent()).toMatch(/^2 of 5/);
    await pinch(150, 20);
    await expect.poll(scale).toBe(1);
    await swipe(-240);
    await expect.poll(() => shown(page)).toBe(MORNINGS[2]);

    // Leaving a picture leaves its size too.
    await pinch(40, 110);
    await expect.poll(scale).toBeGreaterThan(1.5);
    await page.keyboard.press('Escape');
    await expect(viewer(page)).toBeHidden();
    await expect.poll(scale).toBe(1);
    // A pinch near the bottom of the window can move the page a little.
    expect(Math.abs(await scrolled(page) - before)).toBeLessThan(20);
    await pinch(40, 110);
    await expect.poll(scale).toBeGreaterThan(1.5);
  });

  test('a swipe moves one image, however fast or slow the finger is', async ({page}) => {
    await open(page, GALLERY);
    const {swipe} = await fingers(page);
    for (const [x, time] of [[-339, 200], [-310, 150], [-250, 150], [-250, 350], [339, 200], [310, 150], [-240, 900]]) {
      const from = MORNINGS.indexOf(await shown(page));
      await swipe(x, 0, time);
      expect(await shown(page), `${x}px in ${time}ms`).toBe(MORNINGS[from - Math.sign(x)]);
    }
    // The buttons and keys still reach every image.
    for (const way of ['ArrowLeft', 'ArrowLeft', 'ArrowLeft']) await page.keyboard.press(way);
    await expect.poll(() => shown(page)).toBe(MORNINGS[0]);
    for (const index of [1, 2, 3, 4]) {
      await button(viewer(page), 'Next').tap();
      await expect.poll(() => shown(page)).toBe(MORNINGS[index]);
    }
  });
});

test('shows the largest version, after the one that is there already', async ({page}) => {
  await page.setViewportSize(PHONE);
  await page.goto('/images/');
  const image = pictures(page).nth(WIDE);
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate(({naturalWidth}) => naturalWidth)).toBeGreaterThan(0);
  // There is no blank moment. Holding a request back, as below, also turns off the cache, so this comes first.
  expect(await image.evaluate(async element => {
    element.click();
    await new Promise(done => setTimeout(done));
    const {complete, naturalWidth} = document.querySelector('.viewer img');
    return complete && naturalWidth;
  })).toBe(600);

  let release;
  const held = new Promise(done => release = done);
  await page.route('**/images/2*/**/harbor.jpg', async route => {
    await held;
    await route.continue();
  });
  await open(page, WIDE);
  const picture = viewer(page).locator('img');
  await expect(picture).toHaveAttribute('src', /size\/w600/);
  await expect(picture).toHaveJSProperty('naturalWidth', 600);
  const before = await box(picture);
  release();
  await expect(picture).toHaveAttribute('src', /images\/\d{4}\/\d\d\/harbor\.jpg$/);
  await expect(picture).toHaveJSProperty('naturalWidth', 1980);
  // As large as it was from the start.
  expect(await box(picture)).toEqual(before);
});

test('keeps the picture that is there when the largest version doesn’t arrive', async ({page}) => {
  await page.setViewportSize(PHONE);
  const failed = page.waitForEvent('requestfailed', request => /harbor/.test(request.url()));
  await page.route('**/images/2*/**/harbor.jpg', route => route.abort());
  await open(page, WIDE);
  await failed;
  await page.waitForTimeout(100);
  const picture = viewer(page).locator('img');
  await expect(picture).toHaveAttribute('src', /size\/w600/);
  await expect(picture).toHaveJSProperty('naturalWidth', 600);
});

test('a picture is whole, as large as fits, and never larger than it is', async ({page}) => {
  await page.goto('/images/');
  for (const size of SIZES) {
    await page.setViewportSize(size);
    for (const [index, width, height] of [[WIDE, 1980, 660], [TALL, 1200, 1800], [SMALL, 320, 400]]) {
      const where = `picture ${index} at ${size.width}px`;
      await open(page, index, null);
      const picture = await box(viewer(page).locator('img'));
      const [caption, close] = [await box(viewer(page).locator('figcaption')), await box(button(viewer(page), 'Close'))];
      const ends = Math.min(caption.top, close.top);
      expect(picture.width / picture.height, where).toBeCloseTo(width / height, 1);
      expect(picture.left >= 0 && picture.right <= size.width && picture.top >= 0 && picture.bottom <= ends, where).toBe(true);
      expect(Math.abs(picture.left - (size.width - picture.right)), where).toBeLessThan(2);
      const room = 48;
      expect(picture.width >= Math.min(width, size.width) - 1 || picture.height >= Math.min(height, ends - room), where).toBe(true);
      expect(picture.width, where).toBeLessThanOrEqual(width);
      expect(close.height, where).toBeGreaterThanOrEqual(44);
      await page.keyboard.press('Escape');
      await expect(viewer(page)).toBeHidden();
    }
  }
});

test('a drawing without a size of its own is as large as other images, and fills the screen when opened', async ({page}, info) => {
  const admin = await owner();
  const drawing = async (name, size) => {
    const file = info.outputPath(name);
    await writeFile(file, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000"${size}><path fill="#37594a" d="M0 0h1600v1000H0z"/></svg>`);
    return admin.image(file);
  };
  const [src, small] = [await drawing('plan.svg', ''), await drawing('icon.svg', ' width="200" height="125"')];
  // Ghost's editor writes down 240 by 150 for such a drawing in Chrome and Safari, and an import can leave the size out.
  const recorded = {width: 240, height: 150};
  await withArticle({lexical: lexical([
    image({src, alt: 'A'}), image({src, alt: 'B', ...recorded}), image({src, alt: 'C', href: '/about/'}), image({src, alt: 'D', href: '/about/', ...recorded}),
    image({src: small, alt: 'E', width: 200, height: 125}), image({src: small, alt: 'F'})
  ])}, async path => {
    for (const [size, width, line] of [[PHONE, 390, 20], [DESKTOP, 640, 432]]) {
      await page.setViewportSize(size);
      await page.goto(path);
      await expect(button(page.locator('.gh-content'), 'Open image full screen')).toHaveCount(4);
      for (const index of [0, 1, 2, 3]) {
        const picture = pictures(page).nth(index);
        await picture.scrollIntoViewIfNeeded();
        await expect.poll(async () => (await box(picture)).width, `drawing ${index + 1} at ${size.width}px`).toBe(width);
      }
      // One that has a size keeps it.
      for (const index of [4, 5]) {
        await pictures(page).nth(index).scrollIntoViewIfNeeded();
        await expect.poll(() => box(pictures(page).nth(index)), `drawing ${index + 1} at ${size.width}px`).toMatchObject({left: line, width: 200, height: 125});
      }
      for (const index of [0, 1]) {
        await open(page, index, null);
        const opened = await box(viewer(page).locator('img'));
        expect(opened.width === size.width || opened.height > 800, `drawing ${index + 1} at ${size.width}px`).toBe(true);
        expect(opened.width / opened.height).toBeCloseTo(1.6, 1);
        await page.keyboard.press('Escape');
        await expect(viewer(page)).toBeHidden();
      }
    }
  });
});

test('a very long caption leaves room for its picture', async ({page}) => {
  const {posts: [{html}]} = await (await owner()).request('GET', 'posts/slug/images/?formats=html');
  const src = html.match(/[^"]+\/harbor\.jpg/)[0];
  const caption = 'The harbor on Tuesday, when every window that was lit belonged to somebody I owe a letter. '.repeat(20) + '<a href="/about/">About</a>';
  await withArticle({lexical: lexical([image({src, width: 2400, height: 800, alt: '', caption}), ...LONG])}, async path => {
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await open(page, 0, path);
      const [picture, words, close] = [await box(viewer(page).locator('img')), await box(viewer(page).locator('figcaption')), await box(button(viewer(page), 'Close'))];
      const where = `${size.width}px`;
      expect(picture.bottom, where).toBeLessThanOrEqual(words.top);
      expect(words.bottom <= size.height && close.bottom <= size.height, where).toBe(true);
      expect(words.height, where).toBeLessThan(size.height / 2);
      expect(picture.height, where).toBeGreaterThan(90);
      // The rest of it can be read, by keyboard too.
      await page.keyboard.press('Tab');
      await page.keyboard.press('End');
      await expect(viewer(page).getByRole('link', {name: 'About'})).toBeInViewport();
    }
    // The same when only a window that got smaller makes it too long.
    await page.setViewportSize({width: 1440, height: 2400});
    await open(page, 0, path);
    await expect(viewer(page).locator('figcaption')).toHaveJSProperty('tabIndex', -1);
    await page.setViewportSize(PHONE);
    await expect(viewer(page).locator('figcaption')).toHaveJSProperty('tabIndex', 0);
  });
});

test('Close and the steps stay in the window when text is twice as large', async ({page}) => {
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await page.goto('/images/');
    await page.addStyleTag({content: 'html { font-size: 200% }'});
    await open(page, GALLERY, null);
    for (const name of ['Previous', 'Next', 'Close']) {
      const {left, right, top, bottom} = await box(button(viewer(page), name));
      expect(left >= 0 && right <= size.width && top >= 0 && bottom <= size.height, `${name} at ${size.width}px`).toBe(true);
    }
  }
});

test('leaves a click to an owner’s own lightbox', async ({page}) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.addEventListener('click', event => {
    if (event.target.closest('.kg-gallery-card')) event.preventDefault();
  })));
  await page.goto('/images/');
  await pictures(page).nth(GALLERY).click();
  await page.waitForTimeout(200);
  await expect(viewer(page)).toBeHidden();
  await open(page, SMALL, null);
});

test('a linked image follows its link, and other cards’ images do nothing', async ({page}) => {
  await page.goto('/images/');
  await expect(page.locator('.gh-content a:has(img)').getByRole('button')).toHaveCount(0);
  await pictures(page).nth(LINKED).click();
  await expect(page).toHaveURL(/\/keep-a-notebook\/$/);
  await expect(button(page.locator('.gh-content'), 'Open image full screen')).toHaveCount(2);
  await page.locator('.kg-product-card-image').click();
  await expect(viewer(page)).toBeHidden();
  await page.goto('/ferry-timetable/');
  await page.locator('.feature img').click();
  await expect(viewer(page)).toBeHidden();
});

test('the script leaves every image where it was', async ({page}) => {
  const without = await page.context().newPage();
  await without.route('**/js/images.js*', route => route.abort());
  const places = target => target.evaluate(async () => {
    await document.fonts.ready;
    const start = document.querySelector('.gh-content').getBoundingClientRect().top;
    return [...document.querySelectorAll('.gh-content > *, .gh-content :is(img, figcaption)')].flatMap(element => {
      const {left, top, width, height} = element.getBoundingClientRect();
      return [left, top - start, width, height];
    });
  });
  for (const size of [PHONE, {width: 800, height: 900}, DESKTOP]) {
    for (const path of ['/keep-a-notebook/', '/images/']) {
      for (const target of [page, without]) {
        await target.setViewportSize(size);
        await target.goto(path);
      }
      await expect(button(page.locator('.gh-content'), 'Open image full screen')).toHaveCount(path === '/images/' ? 8 : 2);
      // Each button is as large as its image.
      const off = await page.locator('.gh-content .zoom').evaluateAll(all => all.map(button => {
        const [ring, image] = [button, button.previousElementSibling].map(element => element.getBoundingClientRect());
        return Math.max(...['left', 'top', 'width', 'height'].map(side => Math.abs(ring[side] - image[side])));
      }));
      expect(Math.max(...off), `${path} at ${size.width}px`).toBeLessThan(1);
      const [after, before] = [await places(page), await places(without)];
      expect(after.length).toBe(before.length);
      expect(Math.max(...after.map((value, index) => Math.abs(value - before[index]))), `${path} at ${size.width}px`).toBeLessThan(.5);
    }
  }
});

test('the browser’s own menu, saving and dragging are about the image, and nothing suggests more without scripts', async ({page, browser}) => {
  await page.goto('/images/');
  await pictures(page).first().scrollIntoViewIfNeeded();
  expect(await pictures(page).first().evaluate(element => {
    const {left, top, width, height} = element.getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, top + height / 2) === element;
  })).toBe(true);
  await page.evaluate(() => addEventListener('dragstart', ({target}) => window.dragged = target.localName));
  await pictures(page).first().hover();
  await page.mouse.down();
  await page.mouse.move(900, 400, {steps: 5});
  await page.mouse.up();
  expect(await page.evaluate(() => window.dragged)).toBe('img');
  await expect(viewer(page)).toBeHidden();
  const plain = await (await browser.newContext({javaScriptEnabled: false})).newPage();
  await plain.goto('/images/');
  await expect(plain.locator('.gh-content button')).toHaveCount(0);
  await expect(pictures(plain).first()).toHaveCSS('cursor', 'auto');
  await expect(pictures(page).first()).toHaveCSS('cursor', 'zoom-in');
  await plain.context().close();
});

test('a small image has its room before it arrives', async ({page}) => {
  await page.route('**/stamp.jpg', route => route.abort());
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/images/');
    expect(await box(pictures(page).nth(SMALL))).toMatchObject({width: 320, height: 400});
  }
});

test('a gallery’s rows keep each image’s shape, from the line to the edge of the window', async ({page}) => {
  for (const [size, line] of [[{width: 320, height: 640}, 0], [PHONE, 0], [{width: 800, height: 900}, 260], [DESKTOP, 432]]) {
    await page.setViewportSize(size);
    await page.goto('/images/');
    const all = [];
    for (const index of [0, 1, 2, 3, 4]) all.push(await box(pictures(page).nth(GALLERY + index)));
    for (const [row, shapes] of [[all.slice(0, 3), [1.6, 2 / 3, 1]], [all.slice(3), [16 / 9, 1.5]]]) {
      expect(row[0].left, `${size.width}px`).toBeCloseTo(line, 0);
      expect(row.at(-1).right, `${size.width}px`).toBeCloseTo(size.width, 0);
      for (const [index, {width, height, bottom}] of row.entries()) {
        expect(width / height).toBeCloseTo(shapes[index], 1);
        expect(Math.abs(bottom - row[0].bottom)).toBeLessThan(1.5);
      }
    }
    const caption = await box(page.locator('.kg-gallery-card figcaption'));
    if (line) {
      expect(caption.right).toBeLessThanOrEqual(line);
      expect(Math.abs(caption.bottom - all[4].bottom)).toBeLessThan(2);
    } else {
      expect(caption.top).toBeGreaterThanOrEqual(all[4].bottom);
      expect(caption.left).toBe(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);
  }
});

test('works on an ordinary page, and other pages don’t load it', async ({page}) => {
  const admin = await owner();
  const {posts: [{html}]} = await admin.request('GET', 'posts/slug/images/?formats=html');
  const src = html.match(/[^"]+\/stamp\.jpg/)[0];
  const {id, slug} = await admin.page({title: 'A page', status: 'published', lexical: lexical([image({src, width: 320, height: 400, alt: 'A stamp'}), card('html', {html: `<p><img src="${src}" alt="Mine"></p>`})])});
  try {
    await open(page, 0, `/${slug}/`);
    await expect(viewer(page).locator('figcaption')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(button(page.locator('.gh-content'), 'Open image full screen')).toHaveCount(1);
  } finally {
    await admin.request('DELETE', `pages/${id}/`);
  }
  for (const path of ['/', '/tag/writing/', '/author/marit/']) {
    await page.goto(path);
    await expect(page.locator('script[src*="images.js"], .viewer')).toHaveCount(0);
  }
});

test('fades only for readers who don’t ask for less motion', async ({page}) => {
  await open(page, WIDE);
  await expect(viewer(page)).toHaveCSS('transition-duration', /^0\.\d+s/);
  await page.emulateMedia({reducedMotion: 'reduce'});
  await expect(viewer(page)).toHaveCSS('transition-duration', '0s');
});
