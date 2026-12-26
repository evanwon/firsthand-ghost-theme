import {expect} from '@playwright/test';
import {preview, signIn, tapEarly, test} from './helpers.mjs';

const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};

test('the header has the site name, navigation, search and Sign in', async ({page, baseURL}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('/keep-a-notebook/');
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', {name: 'Evan Firsthand'})).toHaveAttribute('href', baseURL);
  await expect(header.getByRole('link', {name: 'Essays'})).toBeVisible();
  await expect(header.getByRole('button', {name: 'Search this site'})).toBeVisible();
  await expect(header.getByRole('link', {name: 'Sign in'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Menu'})).toBeHidden();

  await page.setViewportSize(PHONE);
  await expect(header.getByRole('link', {name: 'Evan Firsthand'})).toBeVisible();
  await expect(header.getByRole('button', {name: 'Search this site'})).toBeVisible();
  await expect(header.getByRole('button', {name: 'Menu'})).toBeVisible();
  await expect(header.getByRole('link', {name: 'Essays'})).toBeHidden();
  await expect(header.getByRole('link', {name: 'Sign in'})).toBeHidden();
});

test('the footer has the owner’s social accounts as icons, in a row below the navigation', async ({page}) => {
  for (const [size, line] of [[PHONE, 20], [DESKTOP, 432]]) {
    await page.setViewportSize(size);
    await page.goto('/about/');
    const footer = page.getByRole('contentinfo');
    const {y, height} = await footer.getByRole('link', {name: 'Colophon'}).boundingBox();
    const accounts = footer.locator('a[rel~="me"]');
    expect(await accounts.evaluateAll(links => links.map(link => link.href))).toEqual(['https://bsky.app/profile/evanfirsthand.example.com', 'https://example.social/@evan']);
    for (const [index, name] of ['Bluesky', 'Mastodon'].entries()) {
      // The icon has no words, so the link has the name for a screen reader.
      const link = footer.getByRole('link', {name, exact: true});
      await expect(link).toHaveText('');
      const [area, icon] = [await link.boundingBox(), await link.locator('svg').boundingBox()];
      expect(area.y, name).toBeGreaterThanOrEqual(y + height);
      expect(Math.min(area.width, area.height), name).toBeGreaterThanOrEqual(44);
      if (index === 0) expect(Math.round(icon.x), 'the first icon is on the line').toBe(line);
    }
  }
});

test('Search opens Ghost’s own window', async ({page}) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', {name: 'Search this site'}).click();
  await expect(page.frameLocator('iframe[title^="Search"]').getByRole('combobox')).toBeVisible();
});

test.describe('the subscribe form', () => {
  const answer = (page, status, message) => page.route('**/members/api/send-magic-link/', route => (
    status ? route.fulfill({status, json: {errors: [{message}]}}) : route.abort()
  ));
  const open = async page => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const form = page.locator('.foot form');
    const send = async () => {
      await form.getByLabel('Email address').fill('reader@example.com');
      await form.getByRole('button').click();
    };
    return {form, send, status: form.getByRole('status')};
  };

  test('says that the email was sent', async ({page}) => {
    const {send, status} = await open(page);
    // The demo site hands its email to nobody, but otherwise does all of it.
    await send();
    await expect(status).toHaveText('Email sent. Open the link in it to finish subscribing.', {useInnerText: true});
    await expect(status.locator('svg').filter({visible: true})).toHaveCount(1);
  });

  test('shows Ghost’s message when it fails, and can then succeed', async ({page}) => {
    const {send, status} = await open(page);
    const icon = () => status.locator('svg').filter({visible: true}).innerHTML();
    await answer(page, 400, 'Email is not valid');
    await send();
    await expect(status).toHaveText('Failed to send magic link email', {useInnerText: true});
    const failure = await icon();
    await page.unrouteAll();
    await send();
    await expect(status).toHaveText('Email sent. Open the link in it to finish subscribing.', {useInnerText: true});
    expect(await icon()).not.toBe(failure);
  });

  test('shows that it is sending, in a button of the same size, and sends once', async ({page}) => {
    const {form, send} = await open(page);
    let answered;
    let requests = 0;
    await page.route('**/members/api/send-magic-link/', async route => {
      requests++;
      await new Promise(resolve => answered = resolve);
      await route.fulfill({status: 201, json: {}});
    });
    const button = form.getByRole('button');
    await expect(button).toHaveAccessibleName('Subscribe');
    const size = () => button.evaluate(({offsetWidth, offsetHeight}) => [offsetWidth, offsetHeight]);
    const before = await size();
    await send();
    await expect(button).toHaveAccessibleName('Sending');
    expect(await size()).toEqual(before);
    await button.click();
    await expect.poll(() => requests).toBe(1);
    answered();
    await expect(button).toHaveAccessibleName('Subscribe');
    expect(requests).toBe(1);
    expect(new URL(page.url()).search).toBe('');
  });
});

test('a signed-in member sees Account and no form', async ({page}) => {
  await signIn(page, 'free@example.com');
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
  await expect(page.locator('form').filter({visible: true})).toHaveCount(0);
  await page.getByRole('button', {name: 'Menu'}).click();
  await expect(page.locator('#site_menu').getByRole('link', {name: 'Essays'})).toBeVisible();
  await expect(page.locator('#site_menu').getByRole('link', {name: 'Sign in'})).toBeHidden();
});

// Unlike Safari, WebKit on Linux doesn't find a bold font by its name.
test('headings take the same room before and after their font arrives', {tag: '@chromium'}, async ({browser}) => {
  // This runs where Arial's stand-in is installed and Georgia isn't, so it can only measure the headings.
  const sizes = [];
  for (const blocked of [false, true]) {
    const page = await (await browser.newContext({viewport: DESKTOP})).newPage();
    if (blocked) await page.route('**/*.woff2*', route => route.abort());
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => [...document.fonts].some(font => font.family.includes('Schibsted') && font.status === 'loaded'))).toBe(!blocked);
    sizes.push(await page.locator('main h2 a').evaluateAll(links => links.map(link => ({width: link.getBoundingClientRect().width, height: link.parentElement.getBoundingClientRect().height}))));
  }
  for (const [index, {width, height}] of sizes[0].entries()) {
    expect(sizes[1][index].height).toBeCloseTo(height, 0);
    expect(Math.abs(sizes[1][index].width / width - 1)).toBeLessThan(0.05);
  }
});

test.describe('fonts chosen in Ghost', () => {
  test.use({standIns: true, viewport: DESKTOP});
  const TITLES = '.brand, h1, h2, h3:not([class*=subhead]), h4, .kg-bookmark-title, .kg-header-card h2, .kg-signup-card h2';
  const INTERFACE = '.top nav a, .meta, .writer time, .contents a, figcaption, :is(.foot, .author) :is(input, .button), .legal, .kg-btn, .kg-bookmark-description, .kg-header-card p';
  const TEXT = '.summary, .intro-content p, .gh-content > p, .author > p';
  /** The first font of everything that a selector finds. */
  const fonts = (page, selector, part) => page.locator(selector).evaluateAll((all, part) => (
    [...new Set(all.map(element => getComputedStyle(element, part).fontFamily.split(',')[0].replaceAll('"', '')))]
  ), part);
  // The words beside a heading are drawn in front of its link.
  const HINT = ['.section-link', '::before'];
  const cases = {
    'none': [{}, {titles: 'Schibsted Grotesk', interface: 'Schibsted Grotesk', text: 'Literata'}, ['literata', 'schibsted-grotesk']],
    'headings': [{hf: 'Lora'}, {titles: 'Lora', interface: 'Schibsted Grotesk', text: 'Literata'}, ['literata', 'schibsted-grotesk']],
    'body': [{bf: 'Inter'}, {titles: 'Schibsted Grotesk', interface: 'Inter', text: 'Inter'}, ['schibsted-grotesk']],
    'both': [{hf: 'Lora', bf: 'Inter'}, {titles: 'Lora', interface: 'Inter', text: 'Inter'}, []]
  };
  for (const [name, [chosen, found, downloads]] of Object.entries(cases)) {
    test(`${name}: the heading font is for titles, the body font for the rest, and the theme’s load only where they are used`, async ({page}) => {
      const asked = new Set();
      page.on('request', request => {
        const font = request.url().match(/\/fonts\/([a-z-]+?)(-italic)?-latin(-ext)?\.woff2/);
        if (font) asked.add(font[1]);
      });
      await preview(page, {...chosen, custom: {show_contents: true}});
      for (const path of ['/', '/keep-a-notebook/', '/cards/']) {
        await page.goto(path, {waitUntil: 'networkidle'});
        expect(await fonts(page, TITLES), `titles on ${path}`).toEqual([found.titles]);
        expect(await fonts(page, INTERFACE), `interface on ${path}`).toEqual([found.interface]);
        expect(await fonts(page, TEXT), `text on ${path}`).toEqual([found.text]);
      }
      expect(await fonts(page, ...HINT)).toEqual([found.interface]);
      expect([...asked].sort()).toEqual(downloads);
    });
  }

  test('the longest letters of a heading font don’t touch the next line', async ({page}) => {
    const lineHeight = async path => {
      await page.goto(path);
      return page.locator('h1').evaluate(title => parseFloat(getComputedStyle(title).lineHeight) / parseFloat(getComputedStyle(title).fontSize));
    };
    for (const path of ['/', '/keep-a-notebook/']) expect(await lineHeight(path), path).toBeLessThan(1.1);
    await preview(page, {hf: 'Libre Baskerville'});
    for (const path of ['/', '/keep-a-notebook/']) expect(await lineHeight(path), path).toBeCloseTo(1.15);
  });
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
    await page.goto('/');
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({colorScheme});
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

test('the search icon grows with the reader’s text size', async ({page}) => {
  await page.goto('/');
  const icon = page.locator('.search svg');
  await expect(icon).toHaveCSS('width', '20px');
  await page.addStyleTag({content: 'html { font-size: 200%; }'});
  await expect(icon).toHaveCSS('width', '40px');
});

test('Sign in and Account open Ghost’s window, however early the tap', async ({page}) => {
  for (const [email, name, words] of [[null, 'Sign in', 'Continue'], ['free@example.com', 'Account', 'Sign out']]) {
    if (email) await signIn(page, email);
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/');
    await tapEarly(page, page.getByRole('banner').getByRole('link', {name}), words);
    await page.setViewportSize({width: 390, height: 844});
    await tapEarly(page, page.locator('#site_menu').getByRole('link', {name}), words, () => page.getByRole('button', {name: 'Menu'}).click());
  }
});
