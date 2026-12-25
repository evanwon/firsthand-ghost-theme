// Headings that link to themselves, and the "In this article" list. `/sections/` has the headings that are hard to link to.
import {createServer} from 'node:http';
import {expect} from '@playwright/test';
import {copied, owner, preview, test, withArticle, withClipboard} from './helpers.mjs';
import {card, h, h2, image, lexical, p} from './site/lexical.mjs';

test.describe.configure({mode: 'parallel'});

const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};
const TOUCH = {viewport: PHONE, isMobile: true, hasTouch: true};
const WORDS = 'You stand on the slip with your bag and watch the boat get smaller, and then you go home and make the coffee you skipped.';
const LONG = 'What I wrote on the days when I was quite sure that nobody would ever open the thing again';
const MANY = Array.from({length: 14}, (_, index) => `Part ${index + 1}, in which the boat is late for the second time that week`);

const heading = (page, name) => page.locator('.gh-content').getByRole('heading', {name, exact: true});
const contents = page => page.locator('.opening .contents');
const status = page => page.getByRole('main').getByRole('status');
const top = locator => locator.evaluate(element => element.getBoundingClientRect().top);
const box = locator => locator.evaluate(element => {
  const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
  // Firefox has it from a grid of its own.
  return Object.fromEntries(Object.entries({left, right, top, bottom, width, height}).map(([name, value]) => [name, Math.round(value * 100) / 100]));
});
const sections = (...names) => names.flatMap(name => [h2(name), p(WORDS), p(WORDS), p(WORDS)]);
const picture = async () => (await (await owner()).request('GET', 'posts/?filter=slug:ferry-timetable')).posts[0].feature_image;
/** The words beside or above a heading, or null when they don't show. */
const hint = locator => locator.locator('.section-link').evaluate(link => (
  getComputedStyle(link, '::before').visibility === 'visible' && getComputedStyle(link, '::before').content !== 'none' ? link.dataset.hint : null
));
/** Where those words are, without the clear border between them and the heading. */
const hintBox = locator => locator.evaluate(element => {
  const style = getComputedStyle(element.querySelector('.section-link'), '::before');
  const px = name => parseFloat(style[name]);
  const {left, top} = element.getBoundingClientRect();
  const extra = style.boxSizing === 'border-box' ? 0 : px('paddingLeft') + px('paddingRight') + px('borderRightWidth');
  const start = left + px('left');
  return {left: start, right: start + px('width') + extra - px('borderRightWidth'), top: top + px('top'), bottom: top + px('top') + px('height') + (extra && px('paddingTop') + px('paddingBottom'))};
});
const apart = (one, other) => one.right <= other.left || other.right <= one.left || one.bottom <= other.top || other.bottom <= one.top;
const noClipboard = page => page.addInitScript(() => navigator.clipboard.writeText = async () => { throw new DOMException('No', 'NotAllowedError'); });

test.describe('a heading', () => {
  test.beforeEach(({context}) => withClipboard(context));

  test('copies its address when clicked', async ({page}) => {
    await page.goto('/sections/');
    const length = await page.evaluate(() => history.length);
    await heading(page, 'Привет, мир').click();
    await expect(status(page)).toHaveText('Link copied');
    const address = await copied(page);
    expect(decodeURIComponent(new URL(address).hash)).toBe('#' + await heading(page, 'Привет, мир').evaluate(element => decodeURIComponent(element.id)));
    expect(page.url()).toBe(address);
    expect(await page.evaluate(() => history.length)).toBe(length);
    expect(await hint(heading(page, 'Привет, мир'))).toBe('Link copied');
    await page.mouse.move(0, 0);
    await expect.poll(() => hint(heading(page, 'Привет, мир')), {timeout: 4000}).toBe(null);
    await expect(status(page)).toHaveText('');
  });

  test('copies its address without what brought this reader here', async ({page}) => {
    await page.goto('/sections/?ref=newsletter');
    await heading(page, 'What came out first').click();
    await expect(status(page)).toHaveText('Link copied');
    expect(await copied(page)).toMatch(/\/sections\/#what-came-out-first$/);
  });

  test('says "Copy link" in the margin for a mouse and for the keyboard, and not to screen readers', async ({page}) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/sections/');
    const first = heading(page, 'What came out first');
    expect(await hint(first)).toBe(null);
    await first.hover();
    expect(await hint(first)).toBe('Copy link');
    await page.mouse.move(0, 0);
    await expect.poll(() => hint(first)).toBe(null);
    await page.getByRole('main').locator('.contents a').last().focus();
    await page.keyboard.press('Tab');
    await expect(first.getByRole('link', {name: 'What came out first', exact: true})).toBeFocused();
    expect(await hint(first)).toBe('Copy link');
    await page.keyboard.press('Enter');
    await expect(status(page)).toHaveText('Link copied');
  });

  test('opens in a new tab with Ctrl', async ({page, context}) => {
    await page.goto('/sections/');
    const opened = context.waitForEvent('page');
    await heading(page, 'What came out first').click({modifiers: ['Control']});
    expect((await opened).url()).toMatch(/\/sections\/#what-came-out-first$/);
    expect(page.url()).toMatch(/\/sections\/$/);
    await expect(status(page)).toHaveText('');
  });

  test('copies nothing when the reader is selecting text', async ({page}) => {
    await page.goto('/sections/');
    await page.evaluate(() => navigator.clipboard.writeText('before'));
    // From the paragraph under the heading, up to the middle of its words.
    const first = heading(page, 'What came out first');
    const [from, to] = [await box(first.locator('+ p')), await box(first)];
    await page.mouse.move(from.left + 60, from.top + 10);
    await page.mouse.down();
    await page.mouse.move(to.left + 100, to.top + to.height / 2, {steps: 5});
    await page.mouse.up();
    expect(await page.evaluate(() => getSelection().toString())).toMatch(/first\s+String/);
    expect(await copied(page)).toBe('before');
    expect(page.url()).toMatch(/\/sections\/$/);
  });

  test('copies on a computer even where there is a share sheet', async ({page}) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', {value: async data => window.shared = data}));
    await page.goto('/sections/');
    await heading(page, 'What came out first').click();
    await expect(status(page)).toHaveText('Link copied');
    expect(await page.evaluate(() => window.shared)).toBe(undefined);
  });

  test('says where the link is when it can’t be copied', async ({page}) => {
    await noClipboard(page);
    for (const width of [320, 800, 1440]) {
      await page.setViewportSize({width, height: 900});
      await page.goto('/sections/');
      await heading(page, 'What came out first').click();
      await expect(status(page)).toHaveText('Copy the link from the address bar');
      expect(await hint(heading(page, 'What came out first'))).toBe('Copy the link from the address bar');
      expect(page.url()).toMatch(/#what-came-out-first$/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      // Above the heading, where it covers neither the contents list nor the text.
      const first = heading(page, 'What came out first');
      const [words, own, before, list] = [await hintBox(first), await box(first), await box(page.locator('.gh-content > p').first()), await box(contents(page))];
      expect([apart(words, own), apart(words, before), apart(words, list)], `${width}px`).toEqual([true, true, true]);
      expect(Math.round(words.left)).toBe(Math.round(own.left));
    }
  });

  test('right under another heading says so beside that one’s words', async ({page}) => withArticle({lexical: lexical([p(WORDS), h2('Two headings'), h(3, 'In a row'), p(WORDS)])}, async path => {
    await noClipboard(page);
    for (const width of [800, 1440]) {
      await page.setViewportSize({width, height: 900});
      await page.goto(path);
      const second = heading(page, 'In a row');
      await second.click();
      await expect(status(page)).toHaveText('Copy the link from the address bar');
      const above = await heading(page, 'Two headings').evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element.querySelector('.section-link').firstChild);
        const {left, right, top, bottom} = range.getBoundingClientRect();
        return {left, right, top, bottom};
      });
      expect(apart(await hintBox(second), above), `${width}px`).toBe(true);
    }
  }));

  test('keeps its height when its link can’t be copied', async ({page}) => {
    await noClipboard(page);
    for (const size of [PHONE, DESKTOP]) {
      await page.setViewportSize(size);
      await page.goto('/sections/');
      for (const link of (await page.locator('.gh-content > h2 > .section-link').all()).slice(0, 2)) {
        const title = link.locator('..');
        const {height} = await box(title);
        await link.focus();
        await page.keyboard.press('Enter');
        await expect(status(page)).toHaveText('Copy the link from the address bar');
        expect((await box(title)).height).toBe(height);
      }
    }
  });

  test('says "Copy link" beside the contents list, not on it', async ({page}) => {
    for (const [width, most] of [[800, 6], [900, 0], [1023, 0], [1024, 0], [1440, 0]]) {
      await page.setViewportSize({width, height: 900});
      await page.goto('/sections/');
      const first = heading(page, 'What came out first');
      await first.hover();
      expect(await hint(first)).toBe('Copy link');
      expect((await box(contents(page))).right - (await hintBox(first)).left, `${width}px`).toBeLessThanOrEqual(most);
    }
  });

  test('uses the theme’s own status line, not one in the owner’s HTML', async ({page}) => withArticle({
    lexical: lexical([card('html', {html: '<article><p role="status">Mine</p></article>'}), h2('One'), p(WORDS)])
  }, async path => {
    await page.goto(path);
    await heading(page, 'One').click();
    await expect(page.locator('main > article > [role=status]')).toHaveText('Link copied');
    await expect(page.getByText('Mine', {exact: true})).toBeVisible();
  }));

  test('that contains a link keeps it, and has a small link of its own', async ({page}) => {
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await page.goto('/sections/');
      await expect(page.locator('.gh-content a a')).toHaveCount(0);
      await expect(page.locator('.gh-content > h2').nth(1)).toHaveAccessibleName('The card with my own name on it');
      const own = page.locator('.gh-content h2').filter({hasText: 'my own name'}).getByRole('link', {name: 'Copy link to this section', exact: true});
      await own.focus();
      await page.keyboard.press('Enter');
      await expect(status(page)).toHaveText('Link copied');
      expect(await copied(page)).toMatch(/\/sections\/#the-card-with-my-own-name-on-it$/);
      await page.locator('.gh-content h2 a[href$="/about/"]').click();
      // Until it has loaded: Firefox can hang when a window changes size before that.
      await page.waitForURL(/\/about\/$/);
    }
  });

  test('with a link in it can be copied with the mouse from the words in the margin', async ({page}) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/sections/');
    const mixed = page.locator('.gh-content h2').filter({hasText: 'my own name'});
    await mixed.hover();
    expect(await hint(mixed)).toBe('Copy link');
    const {left, top, height} = await box(mixed);
    await page.mouse.move(left - 60, top + height / 2, {steps: 10});
    await page.mouse.down();
    await page.mouse.up();
    await expect(status(page)).toHaveText('Link copied');
  });

  test('in a card is not a link to a section', async ({page}) => withArticle({
    lexical: lexical([h(1, 'One'), h(6, 'Six'), card('html', {html: '<div><h2 id="inside">Inside</h2></div>'}), card('product', {productTitle: 'A product', productDescription: '', productButtonEnabled: false, productRatingEnabled: false}), p(WORDS)])
  }, async path => {
    await page.goto(path);
    await expect(page.locator('.section-link')).toHaveText(['One', 'Six']);
  }));

  test('links to itself on an ordinary page too, which has no contents list', async ({page}) => {
    const admin = await owner();
    const {id, slug} = await admin.page({title: 'A page', status: 'published', lexical: lexical(sections('One', 'Two', 'Three'))});
    try {
      await page.goto(`/${slug}/`);
      await heading(page, 'Two').click();
      await expect(status(page)).toHaveText('Link copied');
      expect(await copied(page)).toMatch(/\/#two$/);
      await expect(contents(page)).toHaveCount(0);
    } finally {
      await admin.request('DELETE', `pages/${id}/`);
    }
  });
});

test.describe('on a touch screen', () => {
  test.use(TOUCH);

  test('a heading opens the share sheet with its title and address', async ({page}) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', {value: async data => window.shared = data}));
    await page.goto('/sections/?ref=newsletter');
    await heading(page, 'What came out first').tap();
    await expect.poll(() => page.evaluate(() => window.shared)).toEqual({title: 'What came out first', url: expect.stringMatching(/\/sections\/#what-came-out-first$/)});
    expect(page.url()).toMatch(/#what-came-out-first$/);
    await expect(status(page)).toHaveText('');
  });

  test('a heading on two lines is shared with a space between them', async ({page}) => withArticle({
    lexical: lexical([h2('Line one', {type: 'linebreak', version: 1}, 'Line two'), p(WORDS)])
  }, async path => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', {value: async data => window.shared = data}));
    await page.goto(path);
    await page.locator('.gh-content > h2').tap();
    await expect.poll(() => page.evaluate(() => window.shared?.title)).toBe('Line one Line two');
  }));

  test('a heading copies its link where there is no share sheet, and nothing moves', async ({page, context}) => {
    await withClipboard(context);
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', {value: undefined}));
    await page.goto('/sections/');
    const first = heading(page, 'What came out first');
    const next = first.locator('+ p');
    const before = await top(next);
    await first.tap();
    await expect(status(page)).toHaveText('Link copied');
    expect(await hint(first)).toBe('Link copied');
    expect(await copied(page)).toMatch(/#what-came-out-first$/);
    expect(await top(next)).toBe(before);
  });

  test('the link icon never stands alone on a line, and is there for every heading', async ({page}) => {
    await page.goto('/sections/');
    await page.evaluate(() => document.fonts.ready);
    for (let width = 300; width <= 460; width += 4) {
      await page.setViewportSize({width, height: 844});
      const alone = await page.locator('.gh-content > h2').evaluateAll(headings => headings.flatMap(element => {
        const icon = getComputedStyle(element.querySelector('.section-link'), '::after');
        if (icon.maskImage === 'none' || icon.content === 'none') return [`no icon: ${element.textContent}`];
        // The lines the letters take, against the lines the heading takes.
        const range = document.createRange();
        range.selectNodeContents(element);
        const words = [...range.getClientRects()].filter(({width}) => width > 1);
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let last;
        while (walker.nextNode()) if (walker.currentNode.data.trim()) last = walker.currentNode;
        range.setStart(last, last.data.trimEnd().length - 1);
        range.setEnd(last, last.data.trimEnd().length);
        const letter = range.getBoundingClientRect();
        const line = parseFloat(getComputedStyle(element).lineHeight);
        const end = element.getBoundingClientRect().bottom;
        return words.length && end - letter.bottom < line / 2 ? [] : [element.textContent];
      }));
      expect(alone, `${width}px`).toEqual([]);
    }
  });

  test('headings and the contents are easy to tap', async ({page}) => {
    await page.goto('/sections/');
    for (const link of await page.locator('.gh-content > h2 > .section-link').all()) {
      expect(await link.evaluate(element => Math.max(...[...element.getClientRects()].map(({height}) => height)))).toBeGreaterThanOrEqual(44);
    }
    expect((await box(contents(page).locator('summary'))).height).toBeGreaterThanOrEqual(44);
    await contents(page).locator('summary').tap();
    for (const link of await contents(page).getByRole('link').all()) expect((await box(link)).height).toBeGreaterThanOrEqual(44);
  });
});

test.describe('the address of a section', () => {
  test('is different for headings that share one, and the first keeps its own', async ({page}) => {
    const {posts: [{html}]} = await (await owner()).request('GET', 'posts/slug/sections/?formats=html');
    expect(html.match(/id="notes"/g)).toHaveLength(2);
    await page.goto('/sections/');
    expect(await page.locator('.gh-content > h2').evaluateAll(all => all.slice(-2).map(({id}) => id))).toEqual(['notes', 'notes-1']);
    // Every other address is as Ghost wrote it.
    const written = [...html.matchAll(/<h2 id="([^"]*)"/g)].map(([, id]) => id).slice(0, -1);
    expect(await page.locator('.gh-content > h2').evaluateAll(all => all.slice(0, -1).map(({id}) => id))).toEqual(written);
  });

  test('takes the next free number', async ({page}) => withArticle({lexical: lexical([
    card('markdown', {markdown: '## Notes'}), p(WORDS), card('markdown', {markdown: '## Notes'}), h2('Notes 1'), card('markdown', {markdown: '## Notes'})
  ])}, async path => {
    await page.goto(path);
    expect(await page.locator('.gh-content > h2').evaluateAll(all => all.map(({id}) => id))).toEqual(['notes', 'notes-2', 'notes-1', 'notes-3']);
  }));

  test('brings the reader to the section, highlighted, however it is written', async ({page}) => {
    const encoded = encodeURIComponent('привет-мир');
    const cases = [['#привет-мир', 'Привет, мир'], [`#${encoded}`, 'Привет, мир'], [`#${encoded.toLowerCase()}`, 'Привет, мир'],
      ['#what-came-out-first', 'What came out first'], ['#the-card-with-my-own-name-on-it', null], ['#notes-1', null]];
    for (const size of [PHONE, DESKTOP]) {
      await page.setViewportSize(size);
      for (const [hash, name] of cases) {
        await page.goto('about:blank');
        await page.goto(`/sections/${hash}`);
        const target = name ? heading(page, name) : page.locator(`[id="${hash.slice(1)}"]`);
        await expect(target, hash).toHaveClass(/arrived/);
        await expect(target, hash).toBeInViewport();
        await expect(page.locator('.arrived')).toHaveCount(1);
      }
    }
  });

  test('works for a heading with a name the theme uses itself', async ({browser}) => withArticle({lexical: lexical(sections('One', 'Menu', 'Three'))}, async path => {
    for (const javaScriptEnabled of [true, false]) {
      const page = await (await browser.newContext({javaScriptEnabled})).newPage();
      await page.goto(`${path}#menu`);
      await expect(page.locator('.gh-content h2').nth(1)).toBeInViewport();
      await page.context().close();
    }
  }));

  test.describe(() => {
    test.use({highlightEnds: true});
    test('fades the highlight in about two seconds, or ends it at once for less motion', async ({page}) => {
      for (const reducedMotion of ['no-preference', 'reduce']) {
        await page.emulateMedia({reducedMotion});
        await page.goto('about:blank');
        await page.goto('/sections/#what-came-out-first');
        const first = heading(page, 'What came out first');
        const [start, later, duration] = await first.evaluate(element => {
          // Once more, as the first can be over before a busy computer has loaded the page.
          element.classList.remove('arrived');
          element.getBoundingClientRect();
          element.classList.add('arrived');
          const [animation] = element.getAnimations({subtree: true});
          animation.pause();
          const at = time => (animation.currentTime = time, getComputedStyle(element, '::before').backgroundColor);
          const colors = [at(0), at(1700)];
          const {duration} = animation.effect.getTiming();
          animation.play();
          return [...colors, duration];
        });
        expect(duration).toBe(2000);
        expect(start).not.toMatch(/\/ 0\)|, 0\)/);
        if (reducedMotion === 'reduce') expect(later).toBe(start);
        else expect(later).not.toBe(start);
        await expect(first).not.toHaveClass(/arrived/, {timeout: 4000});
      }
    });
  });

  test('stays in view while things above it load', async ({page}) => withArticle({lexical: lexical([
    p(WORDS), card('html', {html: '<div id="late"></div><script>addEventListener("load", () => setTimeout(() => document.getElementById("late").style.height = "600px", 400))</script>'}),
    ...sections('One', 'Two', 'Three', 'Four')
  ])}, async path => {
    for (const size of [PHONE, DESKTOP]) {
      await page.setViewportSize(size);
      await page.goto('about:blank');
      await page.goto(`${path}#three`);
      await page.waitForFunction(() => document.getElementById('late').offsetHeight === 600);
      await page.waitForTimeout(200);
      // Browsers scroll by whole pixels, and a busy WebKit stops one short now and then.
      expect(Math.abs(await top(heading(page, 'Three')) - 28)).toBeLessThan(2);
    }
  }));
});

test.describe('In this article', () => {
  test('lists the second-level headings, and leads to them', async ({page}) => {
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await page.goto('/sections/');
      const links = contents(page).getByRole('link');
      if (size === PHONE) {
        await expect(links.first()).toBeHidden();
        await contents(page).getByText('In this article').click();
      }
      await expect(links).toHaveText(['What came out first', 'The card with my own name on it', 'Привет, мир', LONG, 'Notes', 'Notes']);
      const before = await page.evaluate(() => scrollY);
      await links.nth(2).click();
      const target = heading(page, 'Привет, мир');
      await expect(target).toHaveClass(/arrived/);
      await expect.poll(async () => Math.abs(await top(target) - 28)).toBeLessThan(2);
      // Unlike a click on the heading, this is a step in the browser's history.
      await page.goBack();
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(before);
    }
  });

  test('sits in the margin on a desktop, under the date, and folded under the author on a phone', async ({page}) => {
    await page.goto('/keep-a-notebook/');
    for (const size of [DESKTOP, {width: 800, height: 900}, PHONE]) {
      await page.setViewportSize(size);
      // sections.js folds it when it hears of the new width, a moment after the page has it.
      await expect(contents(page).getByRole('link').first()).toBeVisible({visible: size !== PHONE});
      const [list, writer, title, text] = await Promise.all([contents(page), page.locator('.writer'), page.locator('h1'), page.locator('.gh-content > p').first()].map(box));
      expect(list.top).toBeGreaterThanOrEqual(writer.bottom);
      expect(Math.round(list.left)).toBe(Math.round(writer.left));
      if (size === PHONE) {
        expect(list.bottom).toBeLessThan(text.top);
      } else {
        expect(list.right).toBeLessThanOrEqual(title.left - 40);
      }
    }
  });

  test('fits with text at twice its size', async ({page}) => {
    for (const width of [320, 390, 800, 1024]) {
      await page.setViewportSize({width, height: 900});
      await page.goto('/sections/');
      await page.addStyleTag({content: ':root { font-size: 200%; }'});
      if (width < 800) await contents(page).locator('summary').click();
      const [list, text] = [await box(contents(page)), await box(page.locator('.gh-content > p').first())];
      expect(list.right <= text.left - 40 || list.bottom <= text.top, `${width}px`).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });

  test('names a heading on two lines, and one that is an image', async ({page}) => {
    const src = await picture();
    const drawn = (id, alt) => card('html', {html: `<h2 id="${id}"><img src="${src}" alt="${alt}" width="300"></h2>`});
    await withArticle({lexical: lexical([
      h2('Line one', {type: 'linebreak', version: 1}, 'Line two'), p(WORDS), drawn('nameless', ''), p(WORDS), drawn('ferry', 'The ferry'), p(WORDS), ...sections('Last')
    ])}, async path => {
      await page.setViewportSize(DESKTOP);
      await page.goto(path);
      await expect(page.locator('.section-link')).toHaveCount(4);
      const links = contents(page).getByRole('link');
      await expect(links).toHaveText(['Line one Line two', 'The ferry', 'Last']);
      expect(await links.evaluateAll(all => all.slice(1).map(link => link.hash))).toEqual(['#ferry', '#last']);
      await links.nth(1).click();
      await expect(page.locator('#ferry')).toHaveClass(/arrived/);
      await expect(page.locator('#nameless').getByRole('link')).toHaveAccessibleName('Copy link to this section');
    });
    // Three headings, and only two to list.
    await withArticle({lexical: lexical([drawn('nameless', ''), p(WORDS), ...sections('One', 'Two')])}, async path => {
      await page.goto(path);
      await expect(page.locator('.section-link')).toHaveCount(3);
      await expect(contents(page)).toBeHidden();
    });
  });

  test('needs three headings', async ({page}) => {
    for (const [names, shown] of [[['One', 'Two'], false], [['One', 'Two', 'Three'], true]]) {
      await withArticle({lexical: lexical([...sections(...names), h(3, 'Smaller'), p(WORDS)])}, async path => {
        await page.goto(path);
        await expect(page.locator('.section-link')).toHaveCount(names.length + 1);
        await expect(contents(page)).toBeVisible({visible: shown});
      });
    }
  });

  test('leaves alone a list the owner made', async ({page}) => withArticle({lexical: lexical([
    card('html', {html: '<div class="contents"><p class="title">My own list</p><ul><li><a href="#two">To two</a></li></ul></div>'}), ...sections('One', 'Two', 'Three')
  ])}, async path => {
    for (const show_contents of [true, false]) {
      await preview(page, {custom: {show_contents}});
      await page.setViewportSize(DESKTOP);
      await page.goto(path);
      await expect(page.locator('.section-link')).toHaveCount(3);
      await expect(page.locator('.gh-content .contents a')).toHaveText(['To two']);
      expect((await box(page.getByText('My own list'))).left).toBe(432);
      await page.getByRole('link', {name: 'To two'}).click();
      await expect(heading(page, 'Two')).toHaveClass(/arrived/);
      await page.unrouteAll();
    }
  }));

  test('can be turned off', async ({page}) => {
    await preview(page, {custom: {show_contents: false}});
    await page.goto('/sections/');
    await expect(page.locator('.section-link')).toHaveCount(6);
    await expect(contents(page)).toHaveCount(0);
  });

  test('is not shown without scripts, and headings keep their addresses', async ({browser}) => {
    const page = await (await browser.newContext({javaScriptEnabled: false})).newPage();
    await page.goto('/sections/#notes');
    await expect(page.getByRole('heading', {name: 'Notes'}).first()).toBeInViewport();
    await expect(contents(page)).toBeHidden();
  });

  test('is not shown where a content security policy stops the script that fills it', async ({page}) => {
    await page.route('**/sections/', async route => {
      const response = await route.fetch();
      await route.fulfill({response, headers: {...response.headers(), 'content-security-policy': "script-src 'self'"}});
    });
    for (const size of [PHONE, DESKTOP]) {
      await page.setViewportSize(size);
      await page.goto('/sections/');
      await expect(page.getByRole('heading', {name: 'Notes'}).first()).toBeVisible();
      await expect(contents(page)).toBeHidden();
    }
  });

  test('shares the margin with captions and full-width images, and never overlaps them', async ({page}) => {
    const src = await picture();
    const caption = 'The 7:40, which waits for nobody, seen from the slip on a morning when I was, for once, already standing on it.';
    for (const cardWidth of ['regular', 'wide', 'full']) {
      // Far enough down to be beside the list, not beside the author.
      await withArticle({title: 'Soup', lexical: lexical([p(WORDS), p(WORDS), p(WORDS), image({src, width: 2400, height: 1350, cardWidth, caption, alt: ''}), ...sections(...MANY)])}, async path => {
        await page.setViewportSize(DESKTOP);
        await page.goto(path);
        await expect(contents(page).getByRole('link')).toHaveCount(14);
        for (const width of [800, 900, 1000, 1024, 1440, 2200]) {
          await page.setViewportSize({width, height: 900});
          const [list, photo, words, text] = await Promise.all([contents(page), page.locator('.kg-image-card img'), page.locator('.kg-image-card figcaption'), page.locator('.gh-content > p').first()].map(box));
          const where = `${cardWidth} at ${width}px`;
          expect([apart(list, photo), apart(list, words)], where).toEqual([true, true]);
          if (cardWidth === 'full') expect([Math.round(photo.left), photo.width], where).toEqual([0, width]);
          else expect([photo.left, words.left].map(left => Math.abs(left - text.left) < .1), `${where}: ${photo.left}, ${words.left}, ${text.left}`).toEqual([true, true]);
          expect(await page.evaluate(() => document.documentElement.scrollWidth), where).toBe(width);
        }
      });
    }
  });

  test('moves nothing when the article arrives in parts', {tag: '@chromium'}, async ({page, baseURL}) => {
    // Only Chromium measures shifts, and shows an article before all of it is there as soon as this.
    // The same site, but the page stops for a moment just before the script that fills the list.
    const server = createServer(async (request, response) => {
      const answer = await fetch(baseURL + request.url);
      const body = Buffer.from(await answer.arrayBuffer());
      response.writeHead(answer.status, {'content-type': answer.headers.get('content-type') ?? ''});
      const pause = request.url.startsWith('/p/') ? body.indexOf('<div id="contents_filled"') : 0;
      response.write(body.subarray(0, pause));
      setTimeout(() => response.end(body.subarray(pause)), pause && 2500);
    });
    await new Promise(done => server.listen(0, done));
    try {
      const src = await picture();
      await withArticle({title: 'Soup', lexical: lexical([p(WORDS), image({src, width: 2400, height: 1350, cardWidth: 'full', caption: 'A caption.', alt: ''}), ...sections(...MANY)])}, async path => {
        await page.setViewportSize(DESKTOP);
        await page.goto(`http://localhost:${server.address().port}${path}`);
        await expect(page.locator('.section-link').first()).toBeAttached();
        const shift = await page.evaluate(() => new Promise(done => {
          let sum = 0;
          new PerformanceObserver(list => list.getEntries().forEach(({value}) => sum += value)).observe({type: 'layout-shift', buffered: true});
          setTimeout(() => done(sum), 300);
        }));
        expect(shift).toBeLessThan(.05);
        // On a phone the folded list has its height already, so the article doesn't wait for it.
        await page.setViewportSize(PHONE);
        await page.goto(`http://localhost:${server.address().port}${path}`);
        const [paint, end] = await page.evaluate(() => [performance.getEntriesByName('first-contentful-paint')[0].startTime, performance.getEntriesByType('navigation')[0].responseEnd]);
        expect(paint).toBeLessThan(end);
      });
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });

  test('moves nothing when its script is slow', {tag: '@chromium'}, async ({page}) => {
    await page.route('**/sections.js*', async route => {
      await new Promise(done => setTimeout(done, 800));
      await route.continue();
    });
    const src = await picture();
    await withArticle({title: 'Soup', lexical: lexical([p(WORDS), image({src, width: 2400, height: 1350, cardWidth: 'full', caption: 'A caption.', alt: ''}), ...sections(...MANY)])}, async path => {
      for (const where of [path, '/keep-a-notebook/', '/sections/']) {
        for (const size of [PHONE, DESKTOP]) {
          await page.setViewportSize(size);
          await page.goto(where);
          await expect(page.locator('.section-link').first()).toBeAttached();
          const shift = await page.evaluate(() => new Promise(done => {
            let sum = 0;
            new PerformanceObserver(list => list.getEntries().forEach(({value}) => sum += value)).observe({type: 'layout-shift', buffered: true});
            setTimeout(() => done(sum), 300);
          }));
          expect(shift, `${where} at ${size.width}px`).toBeLessThan(.05);
        }
      }
    });
  });
});

test('the title comes first in the page, and the keyboard goes in the order things are seen', async ({page}) => {
  await page.goto('/keep-a-notebook/');
  expect(await page.evaluate(() => document.querySelector('h1').compareDocumentPosition(document.querySelector('.writer')) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    const tops = await page.locator('main article').locator('a, summary').evaluateAll(all => all
      .filter(element => element.checkVisibility({visibilityProperty: true}) && element.closest('.opening'))
      .map(element => element.getBoundingClientRect().top));
    expect(tops.length).toBeGreaterThan(2);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
  }
});
