import {expect} from '@playwright/test';
import {signIn, test} from './helpers.mjs';

const frame = page => page.frameLocator('.comments-area iframe').first();
const content = page => frame(page).getByTestId('content-box');

/** Ghost loads the comments when they come into view. */
async function open(page, path = '/keep-a-notebook/') {
  await page.goto(path);
  await page.locator('.comments').scrollIntoViewIfNeeded();
  await expect(content(page)).toHaveAttribute('data-loaded', 'true');
  // The frame then takes the height of what is in it, and what follows it moves.
  await expect.poll(async () => {
    const [inside, frame] = [await content(page).boundingBox(), await page.locator('.comments-area iframe').first().boundingBox()];
    return Math.abs(inside.height - frame.height);
  }).toBeLessThan(2);
}

test('comments follow the choice without a reload', async ({page}) => {
  await open(page);
  const box = content(page);
  await expect(box).not.toHaveClass(/dark/);
  await page.locator('.foot').getByRole('radio', {name: 'Dark'}).check({force: true});
  await expect(box).toHaveClass(/dark/);
  // Without the fade, which takes no clicks for its fifth of a second.
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.waitForTimeout(300);
  await page.locator('.foot').getByRole('radio', {name: 'Light'}).check({force: true});
  await expect(box).not.toHaveClass(/dark/);
});

test('comments follow the device, until the reader chooses', async ({page}) => {
  await page.emulateMedia({colorScheme: 'dark'});
  await open(page);
  await expect(content(page)).toHaveClass(/dark/);
  await page.emulateMedia({colorScheme: 'light'});
  await expect(content(page)).not.toHaveClass(/dark/);
  await page.locator('.foot').getByRole('radio', {name: 'Light'}).check({force: true});
  await page.emulateMedia({colorScheme: 'dark'});
  await page.waitForTimeout(300);
  await expect(content(page)).not.toHaveClass(/dark/);
});

test('dark comments have the page’s own background', async ({page}) => {
  await page.emulateMedia({colorScheme: 'dark'});
  await open(page);
  // A browser puts white behind a frame whose color scheme isn't the page's.
  const picture = await page.locator('.comments-area').screenshot();
  const darkest = await page.evaluate(async data => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(1, 1).getContext('2d');
    context.drawImage(bitmap, bitmap.width - 2, bitmap.height - 2, 1, 1, 0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, picture.toString('base64'));
  expect(darkest).toEqual([22, 22, 22]);
});

test('one heading with the number of comments, and the three comments', async ({page}) => {
  await open(page);
  await expect(page.locator('.comments h2')).toHaveText('Comments 3');
  await expect(frame(page).getByTestId('title')).toHaveCount(0);
  await expect(frame(page).getByTestId('count')).toHaveCount(0);
  for (const words of ['The better thought is never coming', 'I have the same shelf', 'a drawing of my own thumb']) {
    await expect(frame(page).getByText(words)).toBeVisible();
  }
});

test('a post without comments has a heading and no number', async ({page}) => {
  await open(page, '/soup/');
  await expect(page.locator('.comments h2')).toHaveText(/^Comments\s*$/);
  await expect(frame(page).getByText('Start the conversation').first()).toBeVisible();
});

test('a member can write', async ({page}) => {
  await signIn(page, 'free@example.com');
  await open(page, '/soup/');
  await expect(frame(page).getByTestId('form-editor').first()).toBeVisible();
});

for (const member of [null, 'free@example.com']) {
  for (const size of [{width: 390, height: 844}, {width: 1440, height: 900}]) {
    test(`nothing jumps when the comments are slow, and an empty box leaves no gap, at ${size.width}px, ${member ?? 'signed out'}`, async ({page}) => {
      if (member) await signIn(page, member);
      await page.setViewportSize(size);
      await page.route('**/members/api/comments/post/**', async route => {
        await new Promise(done => setTimeout(done, 1500));
        await route.continue();
      });
      for (const path of ['/keep-a-notebook/', '/soup/']) {
        await page.goto(path);
        // Ghost has put the number of comments in the heading, or nothing, long before a reader gets there.
        await expect(page.locator('.comments h2 script')).toHaveCount(0);
        await page.evaluate(async () => {
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
          window.shift = 0;
          new PerformanceObserver(list => list.getEntries().forEach(({value}) => window.shift += value)).observe({type: 'layout-shift'});
          document.querySelector('.comments').scrollIntoView();
        });
        // Ghost's comments can take a while on a busy computer. How long isn't what this is about.
        await expect(content(page), path).toHaveAttribute('data-loaded', 'true', {timeout: 20_000});
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => window.shift), path).toBeLessThan(.1);
        const [area, inside] = [await page.locator('.comments-area').boundingBox(), await content(page).boundingBox()];
        expect(Math.abs(area.height - inside.height), path).toBeLessThan(2);
      }
    });
  }
}

test('little moves for a reader who comes straight to the comments, and what follows them shows without their number too', async ({page}) => {
  await page.addInitScript(() => {
    window.shift = 0;
    new PerformanceObserver(list => list.getEntries().forEach(({value}) => window.shift += value)).observe({type: 'layout-shift', buffered: true});
  });
  const slow = async route => {
    await new Promise(done => setTimeout(done, 1500));
    await route.continue();
  };
  await page.route('**/members/api/comments/**', slow);
  for (const size of [{width: 390, height: 844}, {width: 1440, height: 900}]) {
    await page.setViewportSize(size);
    // Three comments, and none. Ghost's emails link to this address.
    for (const path of ['/keep-a-notebook/', '/soup/']) {
      await page.goto('about:blank');
      await page.goto(`${path}#ghost-comments-root`);
      await expect(page.locator('.comments-area')).toHaveClass(/there/, {timeout: 20_000});
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => window.shift), `${path} at ${size.width}px`).toBeLessThan(.1);
      await expect(page.locator('.foot')).toBeVisible();
    }
  }
  await page.unroute('**/members/api/comments/**', slow);
  await page.route('**/members/api/comments/**', route => route.abort());
  await page.goto('/keep-a-notebook/');
  await expect(page.locator('.foot')).toBeVisible();
  await expect(page.locator('.nearby')).toBeVisible();
});
