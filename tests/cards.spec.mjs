// The editor's cards. `/cards/` has one of each, and above each its name (see fixtures/cards.mjs).
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {expect, test as base} from '@playwright/test';
import {owner, preview, withArticle} from './helpers.mjs';
import {CARDS} from './site/fixtures/cards.mjs';
import {card, h2, lexical, p} from './site/lexical.mjs';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};

/** A page on which Transistor answers from here. */
const test = base.extend({
  page: async ({page}, use) => {
    await page.route('https://partner.transistor.fm/**', route => route.fulfill({contentType: 'text/html', body: 'Podcasts'}));
    await use(page);
  }
});

/** The card with this name. */
const named = (page, name) => page.locator('.gh-content > p').getByText(name, {exact: true}).locator('xpath=following-sibling::*[1]');
const box = async locator => {
  const {x, y, width, height} = await locator.boundingBox();
  return {left: Math.round(x), right: Math.round(x + width), top: Math.round(y), bottom: Math.round(y + height), width: Math.round(width), height: Math.round(height)};
};
const open = async (page, path = '/cards/') => {
  await page.goto(path);
  // Ghost's script shows the signup cards.
  await expect(page.locator('.kg-signup-card').first()).toBeVisible();
};
const style = (locator, ...names) => locator.evaluate((element, names) => {
  const computed = getComputedStyle(element);
  return Object.fromEntries(names.map(name => [name, computed[name]]));
}, names);
/** A color from base.css, as computed in this page. */
const color = (page, name) => page.evaluate(name => {
  const probe = document.body.appendChild(document.createElement('i'));
  probe.style.color = `var(${name})`;
  const {color} = getComputedStyle(probe);
  probe.remove();
  return color;
}, name);

/** How far apart in lightness two colors are, by WCAG's measure, whatever way they are written. */
const contrast = (page, one, other) => page.evaluate(colors => {
  const canvas = Object.assign(document.createElement('canvas'), {width: 1, height: 1}).getContext('2d', {willReadFrequently: true});
  const [dark, light] = colors.map(color => {
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [red, green, blue] = [...canvas.getImageData(0, 0, 1, 1).data].map(value => (value / 255 <= .04045 ? value / 255 / 12.92 : ((value / 255 + .055) / 1.055) ** 2.4));
    return .2126 * red + .7152 * green + .0722 * blue;
  }).sort((a, b) => a - b);
  return (light + .05) / (dark + .05);
}, [one, other]);

const largeText = page => page.addStyleTag({content: ':root { font-size: 200% !important }'});

/** What reaches past the window or its card, or past the box it is cut off by. Ghost cuts a bookmark's publisher off with "…". */
const outside = page => page.evaluate(() => {
  const found = [];
  const within = document.querySelector('.gh-content, .intro-content');
  for (const element of within.querySelectorAll('*')) {
    if (element.closest('table, pre, svg, .kg-bookmark-metadata, .vh') || !element.checkVisibility()) continue;
    const {left, right, width} = element.getBoundingClientRect();
    const card = (element.closest('.kg-card') ?? document.documentElement).getBoundingClientRect();
    if (width && (left < Math.max(0, card.left) - 1 || right > Math.min(innerWidth, card.right) + 1)) found.push(`${element.localName}.${element.className} ends at ${Math.round(right)}`);
    if (element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).overflowX !== 'visible') found.push(`${element.localName}.${element.className} cuts off ${element.scrollWidth - element.clientWidth}px`);
  }
  // A player's controls, each by its words where it has some.
  for (const player of within.querySelectorAll('.kg-audio-player, .kg-video-player')) {
    const controls = [...player.children].filter(element => element.checkVisibility()).map(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return [element.className, (element.localName === 'input' ? element : range).getBoundingClientRect()];
    });
    for (const [index, [name, {left, top}]] of controls.entries()) {
      const [before, {right, bottom}] = controls[index - 1] ?? ['', {}];
      if (left < right - 1 && top < bottom - 1) found.push(`${name} is over ${before}`);
    }
  }
  if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
  return found;
});

test('every card is there, and nothing in it is cut off or leaves the window', async ({page}) => {
  for (const width of [320, 390, 800, 1440]) {
    await page.setViewportSize({width, height: 900});
    await open(page);
    for (const name of CARDS) {
      const {width: wide, height} = await box(named(page, name));
      expect(wide * height, `${name} at ${width}px`).toBeGreaterThan(0);
    }
    expect(await outside(page), `${width}px`).toEqual([]);
  }
});

test('long words and addresses stay in their card, with large text too', async ({page}) => {
  test.slow();
  const word = 'Selbstständigkeitserklärung';
  const address = 'https://example.com/things-my-grandmother-labeled/a_file_name_with_no_spaces_in_it';
  const {posts: [{lexical: made}]} = await (await owner()).request('GET', 'posts/slug/cards/?formats=lexical');
  const blocks = JSON.parse(made).root.children;
  const having = (name, fields) => ({...blocks[blocks.findIndex(({children}) => children?.[0]?.text === name) + 1], ...fields});
  const both = {header: word, subheader: address, buttonText: `${word} ${address}`};
  const cards = [
    ...['Header', 'Header, wide', 'Header, full width', 'Header, split', 'Header, split, picture second', 'Header without a color', 'Header from an old post, dark'].map(name => having(name, both)),
    ...['Signup', 'Signup, wide', 'Signup, full width', 'Signup, split', 'Signup without a color'].map(name => having(name, {...both, disclaimer: address})),
    having('File', {fileTitle: address, fileCaption: address}),
    having('Button', {buttonText: address}),
    having('Call to action', {buttonText: address, textValue: `<p>${address}</p>`, sponsorLabel: `<p>${address}</p>`}),
    having('Product', {productTitle: address, productDescription: `<p>${address}</p>`, productButton: address}),
    having('Toggle', {heading: address, content: `<p>${address}</p><ul><li>${address}</li></ul>`}),
    having('Callout, grey', {calloutText: address}),
    having('Audio', {title: address})
  ];
  await withArticle({lexical: lexical(cards)}, async path => {
    for (const width of [320, 390, 900]) {
      await page.setViewportSize({width, height: 900});
      await open(page, path);
      expect(await outside(page), `${width}px`).toEqual([]);
      await largeText(page);
      expect(await outside(page), `${width}px, with large text`).toEqual([]);
    }
  });
});

test('with large text every card stays in the window', async ({page}) => {
  for (const width of [320, 390, 900]) {
    await page.setViewportSize({width, height: 900});
    await open(page);
    await largeText(page);
    expect(await outside(page), `${width}px`).toEqual([]);
    for (const picture of await page.locator('.kg-layout-split picture').all()) expect((await box(picture)).width, `${width}px`).toBeGreaterThan(100);
  }
});

test('boxes are a plain fill with 4px corners', async ({page}) => {
  await open(page);
  const plain = {boxShadow: 'none', borderTopWidth: '0px', borderTopLeftRadius: '4px'};
  const fill = await color(page, '--fill');
  const boxes = {
    'Callout, grey': '', Toggle: '', Bookmark: '.kg-bookmark-container', File: '.kg-file-card-container', Audio: '', NFT: '.kg-nft-card-container', 'Call to action': '', Product: '.kg-product-card-container'
  };
  for (const [name, inside] of Object.entries(boxes)) {
    const found = inside ? named(page, name).locator(inside) : named(page, name);
    // Ghost gives some of them a line when the mouse is over them.
    if (name !== 'Audio') await found.hover();
    expect(await style(found, 'backgroundColor', ...Object.keys(plain)), name).toEqual({backgroundColor: fill, ...plain});
  }
  for (const name of ['Callout, blue', 'Call to action, green', 'Signup', 'Header']) {
    expect(await style(named(page, name), ...Object.keys(plain)), name).toEqual(plain);
  }
});

test('titles, details and buttons look the same in every card', async ({page}) => {
  await open(page);
  const all = async (names, ...properties) => {
    const looks = await page.locator('.gh-content').locator(names.join()).evaluateAll((elements, properties) => elements.map(element => (
      properties.map(property => getComputedStyle(element)[property]).join(' ')
    )), properties);
    expect(looks.length).toBeGreaterThanOrEqual(names.length);
    return [...new Set(looks)];
  };
  expect(await all(['.kg-bookmark-title', '.kg-file-card-title', '.kg-audio-title', '.kg-toggle-heading-text', '.kg-nft-title', '.kg-product-card-title'], 'fontSize', 'fontWeight', 'color')).toEqual([`17px 600 ${await color(page, '--ink')}`]);
  expect(await all(['.kg-bookmark-description', '.kg-bookmark-author', '.kg-file-card-caption', '.kg-file-card-filename', '.kg-audio-time', '.kg-nft-creator', '.kg-cta-sponsor-label span', '.kg-product-card-description p'], 'fontSize', 'fontWeight', 'opacity', 'color')).toEqual([`15px 400 1 ${await color(page, '--soft')}`]);
  const sans = await page.locator('.top').evaluate(element => getComputedStyle(element).fontFamily);
  expect(await all(['.kg-btn', '.kg-cta-button', '.kg-product-card-button', '.kg-signup-card-button', '.kg-header-card-button'], 'fontSize', 'fontWeight', 'borderTopLeftRadius', 'fontFamily')).toEqual([`16px 600 4px ${sans}`]);
});

test('colors the owner picked are the same in light and dark, and the rest is readable in both', async ({page}) => {
  test.slow();
  const picked = [];
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme});
    await open(page);
    picked.push(await page.evaluate(() => (
      [...document.querySelectorAll(':is(.kg-signup-card, .kg-header-card):not(.kg-style-accent), :is(.kg-signup-card, .kg-header-card):not(.kg-style-accent) :is(h2, h3, p, a, input, button), .kg-cta-button:not(.kg-style-accent)')]
        .filter(element => !element.closest('[style*="background-color: transparent"]'))
        .map(element => `${element.className} ${getComputedStyle(element).backgroundColor} ${getComputedStyle(element).color}`)
    )));
    await page.evaluate(AXE);
    await page.locator('.kg-toggle-heading').click();
    await expect(page.locator('.kg-toggle-content')).toHaveCSS('opacity', '1');
    const {violations} = await page.evaluate(() => window.axe.run('.gh-content', {runOnly: ['color-contrast']}));
    expect(violations.flatMap(({nodes}) => nodes.map(({target, any}) => `${target} ${any[0]?.message}`)), colorScheme).toEqual([]);
  }
  expect(picked[0].length).toBeGreaterThan(40);
  expect(picked[1]).toEqual(picked[0]);
});

test('a signup or header without a color of its own follows the page', async ({page}) => {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme});
    await open(page);
    const [ink, bg, fill] = await Promise.all(['--ink', '--bg', '--fill'].map(name => color(page, name)));
    for (const name of ['Signup without a color', 'Signup without a color, full width', 'Header without a color', 'Header without a color, full width', 'Header without a color, split']) {
      const found = named(page, name);
      expect(await style(found, 'backgroundColor'), name).toEqual({backgroundColor: 'rgba(0, 0, 0, 0)'});
      for (const words of await found.locator('h2, p').filter({visible: true}).all()) {
        expect(await style(words, 'color'), `${name} ${await words.innerText()}`).toEqual({color: ink});
      }
      if (!/^Signup/.test(name)) continue;
      expect(await style(found.locator('input[type=email]'), 'color', 'backgroundColor')).toEqual({color: ink, backgroundColor: fill});
      expect(await contrast(page, ink, bg)).toBeGreaterThan(7);
      await found.locator('input[type=email]').fill('reader@example.com');
      await expect(found.locator('input[type=email]')).toHaveValue('reader@example.com');
    }
  }
  for (const [size, line] of [[PHONE, 20], [DESKTOP, 432]]) {
    await page.setViewportSize(size);
    for (const name of ['Signup without a color', 'Header without a color', 'Header without a color, full width']) {
      expect((await box(named(page, name).locator('h2'))).left, name).toBe(line);
    }
  }
});

// axe says nothing about white words on white.
test('the words on what has the accent color can be read, whatever the accent is', async ({page}) => {
  test.slow();
  for (const accent of ['#ffffff', '#000000', '#fff7b0']) {
    await page.unrouteAll({behavior: 'wait'});
    await preview(page, {c: accent});
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({colorScheme});
      await page.goto('/cards/');
      await expect(page.locator('.kg-signup-card').first()).toBeVisible();
      const looks = await page.locator('.gh-content').locator('.kg-btn-accent, .kg-style-accent, .kg-product-card-btn-accent, .kg-callout-card-accent, .kg-style-light .kg-header-card-button').evaluateAll(elements => elements.flatMap(element => {
        const words = [element, ...element.querySelectorAll('h2, h3, p, .kg-callout-text')];
        return words.map(each => [`${element.className} > ${each.localName}`, getComputedStyle(element).backgroundColor, getComputedStyle(each).color]);
      }));
      expect(looks.length).toBeGreaterThan(20);
      for (const [name, back, front] of looks) expect(await contrast(page, back, front), `${name} with ${accent}, ${colorScheme}`).toBeGreaterThanOrEqual(4.5);
      await page.evaluate(AXE);
      const {violations} = await page.evaluate(() => window.axe.run('.gh-content', {runOnly: ['color-contrast']}));
      expect(violations.flatMap(({nodes}) => nodes.map(({target, any}) => `${target} ${any[0]?.message}`)), `${accent}, ${colorScheme}`).toEqual([]);
    }
  }
});

test('icons and player controls follow the scheme', async ({page}) => {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme});
    await open(page);
    const [ink, fill, accent, onAccent] = await Promise.all(['--ink', '--fill', '--accent', '--on-accent'].map(name => color(page, name)));
    expect(await style(page.locator('.kg-toggle-card svg'), 'color'), 'toggle').toEqual({color: ink});
    for (const kind of ['audio', 'video']) {
      expect(await style(page.locator(`.kg-${kind}-play-icon svg`).first(), 'fill'), kind).toEqual({fill: ink});
      expect(await style(page.locator(`.kg-${kind}-current-time`).first(), 'color'), kind).toEqual({color: await color(page, '--soft')});
    }
    expect(await style(page.locator('.kg-video-player').first(), 'backgroundColor')).toEqual({backgroundColor: fill});
    expect(await style(page.locator('.kg-video-large-play-icon').first(), 'backgroundColor')).toEqual({backgroundColor: accent});
    expect(await style(page.locator('.kg-video-large-play-icon svg').first(), 'fill')).toEqual({fill: onAccent});
    expect(await style(page.locator('.kg-audio-thumbnail.placeholder').first(), 'backgroundColor')).toEqual({backgroundColor: accent});
    expect(await style(page.locator('.kg-audio-thumbnail.placeholder svg').first(), 'fill')).toEqual({fill: onAccent});
  }
});

test('regular cards are as wide as the text, wide ones reach the edge, and full ones cross the window', async ({page}) => {
  for (const [size, line, end] of [[PHONE, 20, 370], [{width: 800, height: 900}, 260, 772], [DESKTOP, 432, 1072]]) {
    await page.setViewportSize(size);
    await open(page);
    for (const name of CARDS) {
      const found = named(page, name);
      const [part, className] = await found.evaluate(element => [element.querySelector('.kg-video-container, img.kg-image, .kg-gallery-container') ? 'media' : '', element.className]);
      const {left, right} = await box(part ? found.locator('.kg-video-container, img.kg-image, .kg-gallery-container').first() : found);
      const phone = size === PHONE;
      const edges = /kg-width-full/.test(className) ? [0, size.width]
        : /kg-width-wide|gallery/.test(className) ? [phone ? 0 : line, size.width]
          : part && phone ? [0, size.width] : [line, end];
      expect(Math.abs(left - edges[0]) + Math.abs(right - edges[1]), `${name} at ${size.width}px is from ${left} to ${right}, not ${edges}`).toBeLessThanOrEqual(2);
    }
  }
});

test('the caption of a video is where an image’s is', async ({page}) => {
  for (const width of [390, 800, 840, 900, 1440]) {
    await page.setViewportSize({width, height: 900});
    await open(page);
    // Beside the author and the contents an image's caption goes below, for want of room.
    await page.addStyleTag({content: '.gh-content { clear: both }'});
    for (const kind of ['', ', wide', ', full width']) {
      const [film, its] = [await box(named(page, `Video${kind}`).locator('.kg-video-container')), await box(named(page, `Video${kind}`).locator('figcaption'))];
      const [picture, likes] = [await box(named(page, `Image${kind}`).locator('img')), await box(named(page, `Image${kind}`).locator('figcaption'))];
      expect({left: its.left, below: its.top >= film.bottom}, `${kind} at ${width}px`).toEqual({left: likes.left, below: likes.top >= picture.bottom});
      if (width >= 800 && kind !== ', full width') expect(its.right, `${kind} at ${width}px`).toBeLessThanOrEqual(film.left);
    }
    const {width: wide, height} = await box(named(page, 'Video').locator('.kg-video-container'));
    expect(wide / height, `${width}px`).toBeCloseTo(16 / 9, 1);
  }
});

test('words in a card that crosses the window start at the line', async ({page}) => {
  for (const [size, line] of [[PHONE, 20], [{width: 800, height: 900}, 260], [DESKTOP, 432]]) {
    await page.setViewportSize(size);
    await open(page);
    for (const name of ['Signup, full width', 'Signup, full width, with a picture', 'Signup, split', 'Header, full width', 'Header, split', 'Header, split, picture second', 'Header, split, whole picture']) {
      expect((await box(named(page, name).locator('h2'))).left, `${name} at ${size.width}px`).toBe(line);
    }
  }
});

test('everything to tap is big enough for a finger', async ({browser}) => {
  const context = await browser.newContext({viewport: PHONE, hasTouch: true, isMobile: true, colorScheme: 'light'});
  const page = await context.newPage();
  await open(page);
  const small = await page.evaluate(() => (
    [...document.querySelectorAll('.gh-content .kg-card :is(a[class], button, input:not([type=hidden]))')]
      .filter(element => element.checkVisibility())
      .map(element => [element, element.getBoundingClientRect()])
      .filter(([, {width, height}]) => width < 44 || height < 44)
      .map(([{className}, {width, height}]) => `${className} ${Math.round(width)} x ${Math.round(height)}`)
  ));
  expect([...new Set(small)]).toEqual([]);
  await context.close();
});

test('the keyboard’s focus shows on every control in a card', async ({page}) => {
  await open(page);
  const controls = page.locator('.gh-content .kg-card :is(a[class], .kg-toggle-heading button, .kg-toggle-content a, .kg-header-card h3 a, input:not([type=hidden]), button)').filter({visible: true});
  const count = await controls.count();
  expect(count).toBeGreaterThan(50);
  await page.keyboard.press('Tab');
  const missing = await controls.evaluateAll(elements => elements.filter(element => {
    element.focus({focusVisible: true});
    const {outlineStyle, outlineWidth, outlineColor} = getComputedStyle(element);
    return document.activeElement !== element || outlineStyle !== 'solid' || parseFloat(outlineWidth) < 2 || /^rgba.*, 0\)$/.test(outlineColor);
  }).map(({className}) => className));
  expect(missing).toEqual([]);
});

test('a toggle opens by mouse and keyboard, and hides its links until then', async ({page}) => {
  await open(page);
  const toggle = page.locator('.kg-toggle-card');
  const link = toggle.getByRole('link', {name: 'get on with it'});
  await expect(link).toHaveCount(0);
  await toggle.getByRole('button').press('Enter');
  await expect(link).toBeVisible();
  await toggle.locator('h4').click();
  await expect(link).toHaveCount(0);
});

test('screen readers hear a toggle’s name and whether it is open', async ({page}) => {
  await open(page);
  const button = page.getByRole('button', {name: 'What if I spill something on it?', exact: true});
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.locator('.kg-toggle-card h4').click();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
});

test('the sliders of sound and film have names', async ({page}) => {
  await open(page);
  for (const [kind, name] of [['audio', 'Audio'], ['video', 'Video']]) {
    await expect(named(page, name).getByRole('slider', {name: 'Position', exact: true})).toHaveClass(`kg-${kind}-seek-slider`);
    await expect(named(page, name).getByRole('slider', {name: 'Volume', exact: true})).toHaveClass(`kg-${kind}-volume-slider`);
  }
});

test('the keyboard’s focus stays in the player when a button gives way to another', async ({page}) => {
  await open(page);
  for (const [kind, name] of [['audio', 'Audio'], ['video', 'Video']]) {
    const button = which => named(page, name).locator(`.kg-${kind}-${which}-icon`);
    for (const [from, to] of [['play', 'pause'], ['pause', 'play'], ['unmute', 'mute'], ['mute', 'unmute'], ...(kind === 'video' ? [['large-play', 'pause']] : [])]) {
      if (from === 'large-play') await page.reload();
      await button(from).focus();
      await page.keyboard.press('Enter');
      await expect(button(to), `${kind}, ${from}`).toBeFocused();
    }
  }
  // The mouse isn't over the film, and Ghost hides its controls then.
  const controls = named(page, 'Video').locator('.kg-video-player-container');
  await named(page, 'Video').hover();
  await page.mouse.move(0, 0);
  await expect(controls).toHaveCSS('opacity', '1');
  // At the end of the sound.
  const sound = named(page, 'Audio');
  await sound.locator('.kg-audio-play-icon').press('Enter');
  await sound.locator('audio').evaluate(audio => { audio.currentTime = audio.duration - .2; });
  await expect(sound.locator('.kg-audio-play-icon')).toBeFocused();
});

test('a narrow window has buttons for the volume, and a phone doesn’t need them', async ({page, browser}) => {
  const controls = ['.kg-audio-unmute-icon', '.kg-audio-volume-slider', '.kg-video-volume-slider'];
  for (const width of [420, 560, 645, 760]) {
    await page.setViewportSize({width, height: 900});
    await open(page);
    for (const control of controls) await expect(page.locator(control).first(), `${control} at ${width}px`).toBeVisible();
    expect(await outside(page), `${width}px`).toEqual([]);
  }
  const context = await browser.newContext({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true});
  const phone = await context.newPage();
  await open(phone);
  for (const control of controls) await expect(phone.locator(control).first(), control).toBeHidden();
  await context.close();
});

test('a toggle is open without scripts', async ({browser}) => {
  const context = await browser.newContext({javaScriptEnabled: false});
  const page = await context.newPage();
  await page.goto('/cards/');
  await expect(page.getByRole('link', {name: 'get on with it'})).toBeVisible();
  await expect(page.locator('.kg-toggle-card button')).toBeHidden();
  await expect.poll(async () => (await box(named(page, 'Video').locator('.kg-video-container'))).height).toBe(360);
  await context.close();
});

test('sound and video play, and the slider moves them', async ({page}) => {
  await open(page);
  for (const [kind, name] of [['audio', 'Audio'], ['video', 'Video']]) {
    const player = named(page, name);
    await player.hover();
    await player.locator(`.kg-${kind}-play-icon`).click();
    await expect(player.locator(`.kg-${kind}-pause-icon`)).toBeVisible();
    await player.locator(`.kg-${kind}-pause-icon`).click();
    const slider = player.locator(`.kg-${kind}-seek-slider`);
    await slider.focus();
    await page.keyboard.press('End');
    await expect.poll(() => player.locator(kind).evaluate(({currentTime}) => currentTime)).toBeGreaterThan(1);
  }
});

test('an embedded video keeps its shape, and an embed with a height of its own keeps that', async ({page}) => {
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await open(page);
    const film = await box(named(page, 'Embedded video').locator('iframe'));
    expect(film.width).toBe(size === PHONE ? 350 : 640);
    expect(film.width / film.height).toBeCloseTo(200 / 113, 1);
    expect((await box(named(page, 'Embed with a height of its own').locator('iframe'))).height).toBe(152);
    expect(await box(named(page, 'Transistor'))).toMatchObject({width: size === PHONE ? 350 : 640, height: 370});
  }
});

test('what an owner pastes in an HTML card stays in the text column', async ({page}) => withArticle({lexical: lexical([
  p('Before.'),
  card('html', {html: '<div style="width: 100%">Mine</div>'}),
  card('html', {html: '<iframe src="about:blank" width="560" height="315" title="film"></iframe>'}),
  card('html', {html: `<img src="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="400"/>')}" alt="wide">`})
])}, async path => {
  for (const [size, left, right] of [[PHONE, 20, 370], [DESKTOP, 432, 1072]]) {
    await page.setViewportSize(size);
    await page.goto(path);
    for (const inside of ['div', 'iframe', 'img']) expect(await box(page.locator(`.gh-content > ${inside}`).last()), inside).toMatchObject({left, right});
  }
}));

test('a wide or full card of a kind the theme doesn’t know keeps to the text column', async ({page}) => withArticle({lexical: lexical([
  p('Before.'),
  ...['wide', 'full'].map(width => card('html', {html: `<div class="kg-card kg-later-card kg-width-${width}">A kind of card that Ghost adds next year.</div>`}))
])}, async path => {
  for (const [size, left, right] of [[PHONE, 20, 370], [DESKTOP, 432, 1072]]) {
    await page.setViewportSize(size);
    await page.goto(path);
    for (const width of ['wide', 'full']) expect(await box(page.locator(`.kg-later-card.kg-width-${width}`)), width).toMatchObject({left, right});
  }
}));

test('a file with only a name has no empty line, and its size starts where the name does', async ({page}) => {
  await page.setViewportSize(PHONE);
  await open(page);
  const file = named(page, 'File with only a long name');
  const [all, details] = [await box(file.locator('.kg-file-card-contents')), await box(file.locator('.kg-file-card-metadata'))];
  expect(all.height).toBe(details.height);
  const start = await file.locator('.kg-file-card-filesize').evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return Math.round(range.getBoundingClientRect().left);
  });
  expect(start).toBe(details.left);
});

test('cards sit well first, last, beside the contents and next to each other', async ({page}) => {
  const {posts: [{lexical: made}]} = await (await owner()).request('GET', 'posts/slug/cards/?formats=lexical');
  const blocks = JSON.parse(made).root.children;
  const after = name => blocks[blocks.findIndex(({children}) => children?.[0]?.text === name) + 1];
  const names = ['Header, full width', 'Signup, wide', 'Video', 'Video, wide', 'Callout, grey', 'Bookmark', 'File', 'Audio', 'Button', 'Call to action', 'Product', 'Toggle', 'Embedded video', 'Signup'];
  const title = 'Three sections';
  await withArticle({title, lexical: lexical([
    ...names.map(after), h2('One'), p('Words.'), h2('Two'), p('Words.'), h2('Three'), ...names.map(after).reverse()
  ])}, async path => {
    for (const width of [390, 800, 1023, 1440]) {
      await page.setViewportSize({width, height: 900});
      await open(page, path);
      const all = await page.locator('.gh-content > *').evaluateAll(elements => elements.map(element => {
        const {top, bottom} = element.getBoundingClientRect();
        return {top: top + scrollY, bottom: bottom + scrollY, className: element.className};
      }));
      for (const [index, {top, className}] of all.entries()) {
        if (index && /kg-card/.test(className + all[index - 1].className)) expect(Math.round(top - all[index - 1].bottom), `above ${className}, number ${index}, at ${width}px`).toBeGreaterThanOrEqual(10);
      }
      expect(await outside(page), `${width}px`).toEqual([]);
      if (width < 800) continue;
      const contents = await box(page.locator('.contents'));
      for (const found of await page.locator('.gh-content > .kg-width-full').all()) {
        const {top} = await box(found);
        expect(top, `below the contents at ${width}px`).toBeGreaterThanOrEqual(contents.bottom);
      }
    }
  });
});

test('cards, footnotes and code in the introduction stay in its column and look like an article’s', async ({page}) => {
  const admin = await owner();
  const {posts: [{lexical: made}]} = await admin.request('GET', 'posts/slug/cards/?formats=lexical');
  const {id, slug} = await admin.page({title: 'Hello', slug: 'cards-intro', status: 'published', lexical: JSON.stringify({root: {...JSON.parse(made).root, children: [
    ...JSON.parse(made).root.children,
    card('markdown', {markdown: 'Tea[^1], and more tea.\n\n[^1]: Warm the pot.'})
  ]}})});
  try {
    await preview(page, {custom: {intro_page: slug}});
    for (const [size, line, end] of [[{width: 320, height: 640}, 20, 300], [PHONE, 20, 370], [DESKTOP, 432, 1072]]) {
      await page.setViewportSize(size);
      await open(page, '/');
      expect(await outside(page), `${size.width}px`).toEqual([]);
      const beyond = await page.locator('.intro-content > *').evaluateAll((elements, [line, end]) => elements
        .filter(element => element.checkVisibility() && (element.getBoundingClientRect().left < line - 1 || element.getBoundingClientRect().right > end + 1))
        .map(({localName, className}) => `${localName}.${className}`), [line, end]);
      expect(beyond, `${size.width}px`).toEqual([]);
      // Words keep clear of the edge of their box.
      for (const kind of ['header', 'signup']) {
        const inside = await page.locator(`.kg-${kind}-card.kg-v2, .kg-signup-card`).evaluateAll(cards => cards.filter(card => card.querySelector('h2') && !card.matches('[style*="background-color: transparent"]')).map(card => card.querySelector('h2').getBoundingClientRect().left - card.getBoundingClientRect().left));
        expect(Math.min(...inside), `${kind} at ${size.width}px`).toBeGreaterThanOrEqual(20);
      }
      await expect(page.locator('.kg-audio-seek-slider').first()).toHaveAttribute('aria-label', 'Position');
      await expect(page.locator('.kg-toggle-card button')).toHaveAttribute('aria-expanded', 'false');
      const accent = await color(page, '--accent');
      expect(await style(page.locator('.intro-content .footnote-ref a'), 'color', 'textDecorationLine')).toEqual({color: accent, textDecorationLine: 'none'});
      expect(await style(page.locator('.intro-content .footnote-backref'), 'color', 'textDecorationLine')).toEqual({color: accent, textDecorationLine: 'none'});
    }
  } finally {
    await admin.request('DELETE', `pages/${id}/`);
  }
});
