// Footnotes, the Copy button on code, and links to a quoted passage. `/footnotes/` has two Markdown cards with notes,
// and `/code/` has code from Ghost's code card and from a Markdown card.
import {expect, test} from '@playwright/test';
import {owner, preview, withArticle} from './helpers.mjs';
import {card, code, h2, lexical, p} from './site/lexical.mjs';

test.describe.configure({mode: 'parallel'});

const PHONE = {width: 390, height: 844};
const DESKTOP = {width: 1440, height: 900};
const WORDS = 'You stand on the slip with your bag and watch the boat get smaller, and then you go home and make the coffee you skipped.';
const LONG = Array(12).fill(p(WORDS));

const markdown = text => card('markdown', {markdown: text});
const numbers = page => page.locator('.gh-content .footnote-ref a');
const notes = page => page.locator('.gh-content .footnote-item');
const back = note => note.getByRole('link', {name: /^Back/});
const status = page => page.getByRole('main').getByRole('status');
const copied = page => page.evaluate(() => navigator.clipboard.readText());
const top = locator => locator.evaluate(element => element.getBoundingClientRect().top);
const width = page => page.evaluate(() => document.documentElement.scrollWidth);
/** What a finger or the mouse finds this far from the middle of an element. */
const hits = (locator, x, y) => locator.evaluate((element, [x, y]) => {
  const {left, top, width, height} = element.getBoundingClientRect();
  return element.contains(document.elementFromPoint(left + width / 2 + x, top + height / 2 + y));
}, [x, y]);

test.describe('a footnote', () => {
  test('is reached from its number, in the same card, and leads back to it', async ({page}) => {
    for (const size of [PHONE, DESKTOP]) {
      await page.setViewportSize(size);
      await page.goto('/footnotes/');
      await expect(numbers(page)).toHaveText(['[1]', '[2]', '[2]', '[3]', '[4]', '[1]', '[2]', '[2]']);
      const words = ['With water from', 'The pot does not', 'The pot does not', 'There are two schools', 'Mugs, in practice', 'It was six', 'Badly', 'Badly'];
      for (const [index, start] of words.entries()) {
        const number = numbers(page).nth(index);
        const note = notes(page).filter({hasText: start});
        await number.evaluate(element => element.scrollIntoView({block: 'center'}));
        const before = await top(number);
        await number.click();
        await expect(note, start).toHaveClass(/arrived/);
        await expect(note).toBeInViewport();
        await expect(page.locator('.arrived')).toHaveCount(1);
        await back(note).click();
        await expect(number, start).toHaveClass(/arrived/);
        await expect(page.locator('.arrived')).toHaveCount(1);
        // Where the reader left it in the window, so the lines around it are the same ones.
        expect(Math.abs(await top(number) - before), start).toBeLessThan(2);
      }
    }
  });

  test('goes back to the text with the browser’s Back too, and shows the number again', async ({page}) => {
    await page.setViewportSize(PHONE);
    await page.goto('/footnotes/');
    const number = numbers(page).nth(2);
    await number.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    await number.click();
    await expect(notes(page).nth(1)).toHaveClass(/arrived/);
    await page.goBack();
    await expect(number).toHaveClass(/arrived/);
    expect(await page.evaluate(() => scrollY)).toBe(before);
    await expect(page).toHaveURL(/\/footnotes\/$/);
  });

  test('works by keyboard, and has names for screen readers', async ({page}) => {
    await page.goto('/footnotes/');
    const number = page.getByRole('link', {name: 'Note 2', exact: true}).nth(1);
    await expect(number).toHaveText('[2]');
    await number.focus();
    await page.keyboard.press('Enter');
    await expect(notes(page).nth(1)).toHaveClass(/arrived/);
    await page.keyboard.press('Tab');
    const link = notes(page).nth(1).getByRole('link', {name: 'Back to number 2 in the text', exact: true});
    await expect(link).toBeFocused();
    await expect(link).toHaveText('Back');
    await page.keyboard.press('Enter');
    await expect(number).toBeFocused();
  });

  test('is highlighted for a reader who arrives at its address', async ({page}) => {
    for (const [hash, target] of [['#fn1', notes(page).first()], ['#fnref1', numbers(page).first()], ['#fnref2:1', numbers(page).nth(2)], ['#fn2-1', notes(page).nth(5)]]) {
      await page.goto('about:blank');
      await page.goto(`/footnotes/${hash}`);
      await expect(target, hash).toHaveClass(/arrived/);
      await expect(target, hash).toBeInViewport();
    }
    // Nobody came from a number, so the first one that cites the note it is.
    await page.goto('about:blank');
    await page.goto('/footnotes/#fn2');
    await back(notes(page).nth(1)).click();
    await expect(numbers(page).nth(1)).toHaveClass(/arrived/);
  });

  test('has an address of its own, whatever else has the same one', async ({page}) => withArticle({lexical: lexical([
    h2('fn1'), ...LONG, markdown('One.[^1]\n\n[^1]: First.'), h2('fn1 1'), ...LONG, markdown('Two.[^1]\n\n[^1]: Second.'),
    card('html', {html: '<p id="fn2">Mine</p>'}), ...LONG, markdown('Three.[^1] Four.[^2]\n\n[^1]: Third.\n\n[^2]: Fourth.')
  ])}, async path => {
    await page.goto(path);
    const ids = await page.locator('.gh-content [id]').evaluateAll(all => all.map(({id}) => id));
    expect(new Set(ids).size).toBe(ids.length);
    await expect(page.locator('.gh-content > h2').first()).toHaveAttribute('id', 'fn1');
    for (const [index, words] of ['First.', 'Second.', 'Third.', 'Fourth.'].entries()) {
      await numbers(page).nth(index).click();
      await expect(notes(page).filter({hasText: words})).toHaveClass(/arrived/);
      await back(notes(page).nth(index)).click();
      await expect(numbers(page).nth(index)).toHaveClass(/arrived/);
    }
  }));

  test('works on an ordinary page', async ({page}) => {
    const admin = await owner();
    const {id, slug} = await admin.page({title: 'A page', status: 'published', lexical: lexical([markdown('One.[^a]\n\n[^a]: First.'), ...LONG, markdown('Two.[^b]\n\n[^b]: Second.')])});
    try {
      await page.goto(`/${slug}/`);
      await numbers(page).nth(1).click();
      await expect(notes(page).nth(1)).toHaveClass(/arrived/);
      await back(notes(page).nth(1)).click();
      await expect(numbers(page).nth(1)).toHaveClass(/arrived/);
    } finally {
      await admin.request('DELETE', `pages/${id}/`);
    }
  });

  test('of the first card works without scripts', async ({browser}) => {
    const page = await (await browser.newContext({javaScriptEnabled: false, viewport: PHONE})).newPage();
    await page.goto('/footnotes/');
    await numbers(page).first().click();
    await expect(notes(page).first()).toBeInViewport();
    await notes(page).first().locator('.footnote-backref').click();
    await expect(numbers(page).first()).toBeInViewport();
    await page.context().close();
  });

  test('has a number that doesn’t change the lines, and never starts one', async ({page}) => withArticle({lexical: lexical([
    markdown('It was late.[^1] And then “again”[^1] and (again)[^1] and again,[^1] all of it.[^1]\n\n[^1]: A note.'), p('It was late.')
  ])}, async path => {
    await page.goto(path);
    const [text, plain] = [page.locator('.gh-content > p').first(), page.locator('.gh-content > p').last()];
    for (let size = 200; size <= 420; size += 3) {
      await page.setViewportSize({width: size, height: 844});
      const line = await plain.evaluate(element => parseFloat(getComputedStyle(element).lineHeight));
      const [height, alone] = await text.evaluate(element => [element.offsetHeight, [...element.querySelectorAll('sup')].filter(sup => {
        const range = document.createRange();
        range.setStart(sup.previousSibling, sup.previousSibling.length - 1);
        range.setEnd(sup.previousSibling, sup.previousSibling.length);
        return sup.getBoundingClientRect().left < range.getBoundingClientRect().left;
      }).length]);
      expect(alone, `${size}px`).toBe(0);
      expect(Math.abs(height / line - Math.round(height / line)), `${size}px`).toBeLessThan(.05);
    }
  }));

  test('in a heading is not part of the heading’s words', async ({page}) => withArticle({lexical: lexical([
    markdown('## Why tea[^1] matters\n\nWords.\n\n## Two[^1]\n\nWords.\n\n[^1]: A note.'), h2('Three'), p(WORDS)
  ])}, async path => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', {value: async data => window.shared = data}));
    await page.setViewportSize(DESKTOP);
    await page.goto(path);
    await expect(numbers(page).first()).toHaveText('[1]');
    const list = page.locator('.opening .contents a');
    await expect(list).toHaveText(['Why tea matters', 'Two', 'Three']);
    expect(await list.allTextContents()).toEqual(['Why tea matters', 'Two', 'Three']);
    await expect(page.locator('.gh-content > h2').first()).toHaveAccessibleName('Why tea matters');
    await numbers(page).first().click();
    await expect(notes(page).first()).toHaveClass(/arrived/);
  }));

  test('is written in the text color while it is highlighted', async ({page}) => {
    // So that it is readable with every accent.
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.goto('/footnotes/');
    const color = (locator, part) => locator.evaluate((element, part) => getComputedStyle(element, part).color, part);
    const ink = await color(page.locator('body'));
    // This note cites another, so there is a number in it.
    const [number, note] = [numbers(page).nth(5), notes(page).nth(4)];
    const all = () => Promise.all([color(note, '::marker'), color(back(note)), color(note.locator('.footnote-ref a'))]);
    expect([await color(number), ...await all()]).not.toContain(ink);
    await number.click();
    await expect(note).toHaveClass(/arrived/);
    expect(await all()).toEqual([ink, ink, ink]);
    await back(note).click();
    await expect(number).toHaveClass(/arrived/);
    expect(await color(number)).toBe(ink);
  });

  test('fits a 320px window, and text at twice its size', async ({page}) => {
    await page.setViewportSize({width: 320, height: 700});
    await page.goto('/footnotes/');
    expect(await width(page)).toBe(320);
    await page.addStyleTag({content: ':root { font-size: 200%; }'});
    expect(await width(page)).toBe(320);
  });
});

test.describe('on a touch screen', () => {
  test.use({viewport: PHONE, isMobile: true, hasTouch: true});

  test('footnote numbers and Back are easy to tap', async ({page}) => {
    await page.goto('/footnotes/');
    const number = numbers(page).first();
    await number.evaluate(element => element.scrollIntoView({block: 'center'}));
    for (const [x, y] of [[0, -20], [0, 20], [-12, 0], [20, 0]]) expect(await hits(number, x, y), `${x}, ${y}`).toBe(true);
    // Two side by side: the middle of each is its own.
    for (const index of [3, 4]) {
      await numbers(page).nth(index).evaluate(element => element.scrollIntoView({block: 'center'}));
      expect(await hits(numbers(page).nth(index), 0, 0)).toBe(true);
    }
    for (const note of await notes(page).all()) {
      await back(note).evaluate(element => element.scrollIntoView({block: 'center'}));
      for (const y of [-21, 21]) expect(await hits(back(note), 0, y)).toBe(true);
    }
  });

  test('a footnote number leaves room to tap what is beside it', async ({page}) => withArticle({lexical: lexical([
    markdown('Three.[^1][^2][^3]\n\n## A heading[^1]\n\nWords.\n\n[^1]: One.\n\n[^2]: Two.\n\n[^3]: Three.')
  ])}, async path => {
    await page.goto(path);
    await numbers(page).first().evaluate(element => element.scrollIntoView({block: 'center'}));
    for (const index of [0, 1, 2]) {
      const number = numbers(page).nth(index);
      // Almost to its edges, which browsers round to whole pixels.
      const half = await number.evaluate(element => element.getBoundingClientRect().width / 2 - 2);
      for (const x of [-half, 0, half]) expect(await hits(number, x, 0), `${index}, ${x}`).toBe(true);
    }
    // In a heading, the link icon comes next.
    const [end, icon] = await page.locator('.gh-content > h2').evaluate(heading => [
      heading.querySelector('.footnote-ref a').getBoundingClientRect().right, heading.querySelector('.section-link').getBoundingClientRect()
    ].map(value => value.right ? {x: value.left + 2, y: value.top + value.height / 2} : value));
    expect(icon.x).toBeGreaterThanOrEqual(end);
    expect(await page.evaluate(({x, y}) => document.elementFromPoint(x, y).className, icon)).toBe('section-link');
  }));

  test('Copy is as high as a finger, and covers no code', async ({page}) => {
    await page.goto('/code/');
    await expect(page.locator('.gh-content .code')).toHaveCount(3);
    for (const block of await page.locator('.gh-content .code').all()) {
      const [button, text] = await Promise.all([block.getByRole('button'), block.locator('code')].map(part => part.evaluate(element => {
        const {top, bottom, width, height} = element.getBoundingClientRect();
        return {top, bottom, width, height};
      })));
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.width).toBeGreaterThanOrEqual(44);
      expect(button.bottom).toBeLessThanOrEqual(text.top);
    }
  });
});

test.describe('code', () => {
  test.beforeEach(({context}) => context.grantPermissions(['clipboard-read', 'clipboard-write']));

  test('has a Copy button that copies exactly the code and says so for two seconds', async ({page}) => {
    const {posts: [{lexical: source}]} = await (await owner()).request('GET', 'posts/slug/code/?formats=lexical');
    const [program, line] = JSON.parse(source).root.children.filter(({type}) => type === 'codeblock').map(({code}) => code);
    const table = 'Monday     basil, fern\nTuesday    fern\nWednesday  fern, fern, fern';
    await page.goto('/code/');
    // The code in a sentence has none.
    const buttons = page.locator('.gh-content').getByRole('button');
    await expect(buttons).toHaveText(['Copy', 'Copy', 'Copy']);
    for (const [index, code] of [program, line, table].entries()) {
      await buttons.nth(index).click();
      await expect(buttons.nth(index)).toHaveText('Copied');
      await expect(status(page)).toHaveText('Copied');
      expect(await copied(page)).toBe(code);
    }
    await page.waitForTimeout(1500);
    await expect(buttons.nth(2)).toHaveText('Copied');
    await expect(buttons).toHaveText(['Copy', 'Copy', 'Copy']);
    await expect(status(page)).toHaveText('');
  });

  test('is copied by keyboard', async ({page}) => {
    await page.goto('/code/');
    const button = page.getByRole('button', {name: 'Copy', exact: true}).nth(1);
    await page.getByRole('button', {name: 'Copy', exact: true}).first().focus();
    // The code comes first, because in a narrower window it may have to scroll.
    await page.keyboard.press('Tab');
    await expect(page.locator('.gh-content pre').nth(1)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(status(page)).toHaveText('Copied');
    expect(await copied(page)).toBe('node water.js');
  });

  test('is copied as written after the owner’s highlighter has changed it', async ({page}) => withArticle({
    lexical: lexical([card('codeblock', {code: 'if (a < b) {\n  c();\n}', language: 'js'})]),
    codeinjection_foot: `<script>addEventListener('DOMContentLoaded', () => {
      for (const code of document.querySelectorAll('pre code')) code.innerHTML = code.textContent.split('\\n').map((line, index) => '<b>' + (index + 1) + '</b><i>' + line.replace('<', '&lt;') + '</i>').join('\\n');
    })</script>`
  }, async path => {
    await page.goto(path);
    await expect(page.locator('pre b')).toHaveCount(3);
    await page.getByRole('button', {name: 'Copy', exact: true}).click();
    await expect(status(page)).toHaveText('Copied');
    expect(await copied(page)).toBe('if (a < b) {\n  c();\n}');
  }));

  test('that can’t be copied is selected instead', async ({page}) => {
    await page.addInitScript(() => navigator.clipboard.writeText = async () => { throw new DOMException('No', 'NotAllowedError'); });
    await page.goto('/code/');
    const button = page.locator('.gh-content').getByRole('button').nth(1);
    await button.click();
    await expect(button).toHaveText('Selected');
    await expect(status(page)).toHaveText('Selected');
    expect(await page.evaluate(() => getSelection().toString())).toBe('node water.js');
  });

  test('scrolls inside its block, and the button never covers it, in any language', async ({page}) => {
    // Ghost fills in the words, so change them on the way.
    let words;
    await page.route('**/code/', async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/data-code-(copy|copied|failed)="[^"]*"/g, (all, state) => `data-code-${state}="${words[state]}"`);
      await route.fulfill({response, body});
    });
    for (words of [
      {copy: 'Copy', copied: 'Copied', failed: 'Selected'},
      {copy: 'Kopieren', copied: 'Kopiert', failed: 'Ausgewählt'},
      {copy: 'Копировать', copied: 'Скопировано', failed: 'Выделено'}
    ]) {
      for (const size of [320, 390, 800, 1440]) {
        await page.setViewportSize({width: size, height: 844});
        await page.goto('/code/');
        const block = page.locator('.gh-content .code').first();
        const [pre, button] = [block.locator('pre'), block.getByRole('button')];
        await expect(button).toHaveText(words.copy);
        expect(await pre.evaluate(element => (element.scrollLeft = 9999, element.scrollLeft)), `${size}px`).toBeGreaterThan(0);
        for (const state of ['copy', 'copied', 'failed']) {
          if (state === 'copied') await button.click();
          if (state === 'failed') {
            await page.evaluate(() => navigator.clipboard.writeText = async () => { throw new DOMException('No', 'NotAllowedError'); });
            await button.click();
          }
          await expect(button).toHaveText(words[state]);
          expect(await width(page)).toBe(size);
          const [own, code] = [await button.boundingBox(), await pre.evaluate(element => {
            const {left, top} = element.getBoundingClientRect();
            return {right: left + element.clientLeft + element.clientWidth, top: top + element.clientTop};
          })];
          expect(own.x + own.width).toBeLessThanOrEqual(size);
          expect(own.x >= code.right - .5 || own.y + own.height <= code.top + .5, `${words[state]}, ${size}px`).toBe(true);
        }
      }
    }
  });

  test('without any text has no button', async ({page}) => withArticle({lexical: lexical([
    markdown('```\n```\n\n```\n  \n```\n\n```\none\n```')
  ])}, async path => {
    await page.goto(path);
    await expect(page.locator('.gh-content pre')).toHaveCount(3);
    await expect(page.locator('.gh-content').getByRole('button')).toHaveCount(1);
  }));

  test('has no button and no room for one without scripts', async ({browser}) => {
    const page = await (await browser.newContext({javaScriptEnabled: false})).newPage();
    await page.goto('/code/');
    await expect(page.locator('.gh-content button')).toHaveCount(0);
    expect(await page.locator('.gh-content pre').nth(1).evaluate(element => element.offsetHeight)).toBeLessThan(70);
    await page.context().close();
  });
});

test('nothing moves when the scripts for footnotes and code arrive late', async ({page}) => {
  for (const [path, size] of [['/footnotes/', PHONE], ['/footnotes/', DESKTOP], ['/code/', PHONE], ['/code/', DESKTOP]]) {
    await page.setViewportSize(size);
    await page.route('**/assets/js/{sections,code}.js*', async route => (await new Promise(done => setTimeout(done, 600)), route.continue()));
    await page.goto(path, {waitUntil: 'commit'});
    const places = () => page.locator('.gh-content').evaluate(content => [...content.querySelectorAll(':scope > :not(h2)')].flatMap(child => {
      const box = child.getBoundingClientRect();
      const code = (child.querySelector('code'))?.getBoundingClientRect();
      return [box.top + scrollY, box.height, code && code.top + scrollY].map(Math.round);
    }));
    await page.locator('.foot').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const before = await places();
    await expect(page.locator('.gh-content .code, .gh-content .section-link').first()).toBeAttached();
    expect(await places(), `${path} ${size.width}`).toEqual(before);
  }
});

test('a quoted passage is highlighted in the accent color, and readable with any accent', async ({page}) => {
  for (const c of ['#0b57d0', '#ffe600', '#ffffff', '#000000', '#00ff00']) {
    for (const colorScheme of ['light', 'dark']) {
      await page.unrouteAll();
      await preview(page, {c});
      await page.emulateMedia({colorScheme});
      await page.goto('/footnotes/#:~:text=everyone%20is%20sure');
      const contrast = await page.locator('.gh-content > p').first().evaluate(element => {
        const style = getComputedStyle(element, '::target-text');
        const canvas = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
        const luminance = color => {
          canvas.fillStyle = color;
          canvas.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
          return .2126 * r + .7152 * g + .0722 * b;
        };
        const pair = [luminance(style.color), luminance(style.backgroundColor), luminance(getComputedStyle(document.body).backgroundColor)];
        const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        return {text: ratio(pair[0], pair[1]), page: ratio(pair[1], pair[2])};
      });
      expect(contrast.text, `${c} ${colorScheme}`).toBeGreaterThan(4.5);
      expect(contrast.page, `${c} ${colorScheme}`).toBeGreaterThan(1.15);
    }
  }
});
