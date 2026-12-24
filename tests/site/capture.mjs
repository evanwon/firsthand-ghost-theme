// The half of `npm run shots` that runs in the Playwright container: see shots.mjs for the options.
// SHOTS_JOB says what to photograph, and the pictures go to /out (job.out in tests).
import {chromium, devices} from '@playwright/test';
import {readdirSync, rmSync} from 'node:fs';

const job = JSON.parse(process.env.SHOTS_JOB);
const out = job.out ?? '/out';
const problems = new Set();
const slug = value => value.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase();
// A file name starts with what was photographed, and each part keeps to itself: `_` only separates them,
// and `~` stands for a `/` inside the path.
const prefix = (path, width, scheme) => [path.split(/[/?#]+/).map(slug).filter(Boolean).join('~') || 'home', width, scheme, slug(job.who)].join('_');

removeEarlier();

const browser = await chromium.launch();
let run = 0;
for (const path of job.paths) {
  for (const width of job.widths) {
    for (const scheme of job.schemes) {
      await photograph(path, width, scheme, job.signIns?.[run++]);
    }
  }
}
await browser.close();

if (problems.size) {
  console.error(`\nFailed:\n${[...problems].map(problem => `  ${problem}`).join('\n')}`);
  process.exit(1);
}

/** Removes what earlier runs saved for the same pages, so that no old picture passes for a new one. */
function removeEarlier() {
  const starts = job.paths.flatMap(path => job.widths.flatMap(width => job.schemes.map(scheme => `${prefix(path, width, scheme)}_`)));
  for (const file of readdirSync(out)) {
    if (starts.some(start => file.startsWith(start) && /^(loaded|\d+-[^_]+)(_full(-\d+)?)?\.png$/.test(file.slice(start.length)))) rmSync(`${out}/${file}`);
  }
}

async function photograph(path, width, scheme, signIn) {
  const phone = width < 800;
  const where = `${path} at ${width}px, ${scheme}`;
  const context = await browser.newContext({
    baseURL: job.url,
    viewport: {width, height: phone ? (width < 360 ? 640 : 844) : 900},
    colorScheme: scheme,
    ...(phone && {isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: devices['Pixel 7'].userAgent})
  });
  const page = await context.newPage();
  const fail = message => problems.add(`${where}: ${message}`);

  // Whether the page is on its way somewhere else, so that a picture isn't taken halfway there.
  const navigation = {count: 0, busy: false};
  const isPage = request => request.isNavigationRequest() && request.frame() === page.mainFrame();
  page.on('request', request => {
    if (!isPage(request)) return;
    navigation.count++;
    navigation.busy = true;
  });
  page.on('load', () => navigation.busy = false);
  page.on('requestfailed', request => isPage(request) && (navigation.busy = false));
  // These answers leave the page where it is.
  page.on('response', response => isPage(response.request()) && [204, 205].includes(response.status()) && (navigation.busy = false));

  page.on('pageerror', error => fail(`script error: ${error.message}`));
  page.on('console', message => {
    // Chromium's own note about a failed request: the request is reported below, with its address.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) fail(`console error: ${message.text()}`);
  });
  page.on('requestfailed', request => {
    // ERR_ABORTED is the browser dropping a request it no longer wants, as when a click leaves the page.
    const reason = request.failure()?.errorText;
    if (reason !== 'net::ERR_ABORTED') fail(`request failed (${reason}): ${request.url()}`);
  });
  page.on('response', response => {
    // The page asked for may be the "not found" page, so its own status is not a failure.
    const asked = response.request().isNavigationRequest() && response.frame() === page.mainFrame();
    if (response.status() >= 400 && !asked) fail(`request answered ${response.status()}: ${response.url()}`);
  });

  try {
    if (signIn) {
      await page.goto(signIn);
      if (!(await context.cookies()).some(cookie => cookie.name === 'ghost-members-ssr')) throw new Error('signing in the member did not work');
    }
    const response = await page.goto(path);
    if (response.status() >= 400) console.log(`${where}: the page answered ${response.status()}`);
    const picture = async state => {
      await settleWhereItEnds(page, navigation, fail);
      await checkLayout(page, width, fail);
      await save(page, width, `${prefix(path, width, scheme)}_${state}`);
    };

    await picture(job.actions.length ? '0-loaded' : 'loaded');
    for (const [index, action] of job.actions.entries()) {
      await act(page, action);
      // A click or a key press can start a navigation a moment after it returns.
      await page.waitForTimeout(250);
      await picture(`${index + 1}-${slug(action).slice(0, 40).replace(/-$/, '')}`);
    }
  } catch (error) {
    // Playwright's errors go on with a long log; this tool's own go on with the choices.
    fail(error.message.startsWith('--do') ? error.message : error.message.split('\n')[0]);
  }
  await context.close();
}

/** Settles, and starts over if the page was replaced meanwhile. */
async function settleWhereItEnds(page, navigation, fail) {
  for (let attempt = 1; ; attempt++) {
    for (let waited = 0; navigation.busy && waited < 30_000; waited += 100) await page.waitForTimeout(100);
    const before = navigation.count;
    try {
      await settle(page, fail);
    } catch (error) {
      if (attempt < 5 && (navigation.busy || navigation.count !== before || error.message.includes('context was destroyed'))) continue;
      throw error;
    }
    if (navigation.count === before || attempt >= 5) return;
  }
}

/** Waits until the page looks finished: network quiet, fonts and images loaded, transitions over. */
async function settle(page, fail) {
  await page.waitForLoadState('load');
  await page.waitForLoadState('networkidle', {timeout: 10_000}).catch(() => fail('the network never went quiet'));
  const broken = await page.evaluate(async () => {
    await document.fonts.ready;
    const images = [...document.images].filter(image => image.getAttribute('src'));
    // Pictures below the screen would otherwise still be waiting to load.
    for (const image of images) image.loading = 'eager';
    const results = await Promise.all(images.map(image => Promise.race([
      image.decode().then(() => null, () => image.currentSrc || image.src),
      new Promise(done => setTimeout(done, 10_000, image.currentSrc || image.src))
    ])));
    await Promise.race([
      Promise.allSettled(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished)),
      new Promise(done => setTimeout(done, 3000))
    ]);
    return {
      images: results.filter(Boolean),
      // A font file that arrives but can't be decoded makes no failed request.
      // The theme's fallback fonts are ones a device may have: here, not having them is no failure.
      fonts: [...document.fonts].filter(font => font.status === 'error' && !font.family.includes('fallback')).map(font => `${font.family} ${font.weight} ${font.style}`)
    };
  });
  for (const source of broken.images) fail(`image did not load: ${source}`);
  for (const font of broken.fonts) fail(`font did not load: ${font}`);
}

/** Fails a page that scrolls sideways, naming what sticks out furthest. */
async function checkLayout(page, width, fail) {
  const overflow = await page.evaluate(width => {
    const root = document.documentElement;
    if (root.scrollWidth <= width) return null;
    const rtl = getComputedStyle(root).direction === 'rtl';
    // What is inside a box that scrolls or clips by itself doesn't widen the page.
    const contained = element => {
      for (let box = element.parentElement; box && box !== document.body && box !== root; box = box.parentElement) {
        if (getComputedStyle(box).overflowX !== 'visible') return true;
      }
      return false;
    };
    let furthest = null;
    const consider = (element, rect) => {
      const beyond = rtl ? -(rect.left + scrollX) : rect.right + scrollX - width;
      // At a tie the later one wins: it is the inner element.
      if (rect.width && beyond > 0.5 && beyond >= (furthest?.beyond ?? 0) && !contained(element)) furthest = {beyond, element};
    };
    const range = document.createRange();
    for (const element of document.body.querySelectorAll('*')) {
      consider(element, element.getBoundingClientRect());
      // A long word sticks out of its box without widening it.
      for (const child of element.childNodes) {
        if (child.nodeType !== Node.TEXT_NODE || !child.textContent.trim() || getComputedStyle(element).overflowX !== 'visible') continue;
        range.selectNodeContents(child);
        consider(element, range.getBoundingClientRect());
      }
    }
    let culprit = 'no element could be singled out';
    if (furthest) {
      const {element, beyond} = furthest;
      const classes = [...element.classList].map(name => `.${name}`).join('');
      const words = element.textContent.trim().replace(/\s+/g, ' ').slice(0, 40);
      culprit = `${element.localName}${element.id ? `#${element.id}` : ''}${classes}${words ? ` “${words}”` : ''} sticks out ${Math.round(beyond)}px`;
    }
    return `the page scrolls sideways: ${root.scrollWidth}px wide in a ${width}px window; ${culprit}`;
  }, width);
  if (overflow) fail(overflow);
}

async function act(page, action) {
  const [kind, ...rest] = action.split(':');
  const value = rest.join(':');
  if (kind === 'wait') return page.waitForTimeout(Number(value) || 1000);
  if (kind === 'back') {
    if (!(await page.evaluate(() => navigation.canGoBack))) throw new Error('--do back: there is no page to go back to');
    return page.goBack();
  }
  if (!value) throw new Error(`--do ${action}: expected ${kind}:<something>`);
  if (kind === 'press') return page.keyboard.press(value);
  if (kind === 'scroll') return page.locator(value).first().evaluate(element => element.scrollIntoView({behavior: 'instant', block: 'start'}), null, {timeout: 5000});
  if (kind === 'fill') {
    const [label, ...text] = value.split('=');
    return page.getByLabel(label).filter({visible: true}).first().fill(text.join('='), {timeout: 5000});
  }
  if (kind !== 'click' && kind !== 'tap') throw new Error(`--do ${action}: unknown action`);

  // `Sign in#2` is the second of several things named “Sign in”.
  const [, name, number] = value.match(/^(.*\S)#(\d+)$/) ?? [null, value, null];
  const found = await visibleNamed(page, name);
  if (!found.length) throw new Error(`--do ${action}: nothing visible is named “${name}”`);
  if (number === null && found.length > 1) {
    const choices = found.map((match, index) => `\n    ${name}#${index + 1}: ${match.description}`).join('');
    throw new Error(`--do ${action}: ${found.length} visible things are named “${name}”. Choose one, as in ${kind}:${name}#1${choices}`);
  }
  const match = found[Number(number ?? 1) - 1];
  if (!match) throw new Error(`--do ${action}: there are only ${found.length} visible things named “${name}”`);
  // A radio or checkbox drawn by its label sits underneath it, where a plain click can't reach.
  const force = ['radio', 'checkbox'].includes(await match.target.getAttribute('type'));
  await match.target[kind]({force, timeout: 5000});
}

/** The visible controls and texts with that name: exactly, or failing that in part. In page order. */
async function visibleNamed(page, name) {
  const roles = ['button', 'link', 'radio', 'checkbox', 'tab', 'menuitem', 'switch'];
  const locator = exact => roles.reduce((found, role) => found.or(page.getByRole(role, {name, exact})), page.getByText(name, {exact})).filter({visible: true});
  for (let waited = 0; waited < 5000; waited += 250) {
    for (const exact of [true, false]) {
      const handles = await locator(exact).elementHandles();
      if (handles.length) return controls(page, handles);
    }
    await page.waitForTimeout(250);
  }
  return [];
}

// A link and the words inside it, or a radio and its label, are one thing to choose.
async function controls(page, handles) {
  const found = await page.evaluate(elements => {
    const control = element => {
      const near = element.closest('a, button, summary, label, input, [role="button"], [role="link"], [role="tab"], [role="menuitem"]') ?? element;
      return near.control ?? near;
    };
    const all = elements.map(control);
    return all.map((thing, index) => {
      // Skip a repeat, and a wrapper of another match.
      if (all.indexOf(thing) !== index || all.some(other => other !== thing && thing.contains(other))) return null;
      const element = elements[index];
      const area = element.closest('dialog, [popover], header, nav, main, footer, aside');
      const {x, y} = element.getBoundingClientRect();
      const words = (element.textContent || element.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      const what = thing.localName === 'input' ? thing.type : thing.localName;
      return {index, description: `${what} “${words}”${area ? ` in ${area.localName}` : ''}, at ${Math.round(x)},${Math.round(y)}`};
    }).filter(Boolean);
  }, handles);
  return found.map(({index, description}) => ({target: handles[index], description}));
}

async function save(page, width, name) {
  const file = async (suffix, options) => {
    await page.screenshot({path: `${out}/${name}${suffix}.png`, ...options});
    console.log(`${job.shown}/${name}${suffix}.png`);
  };
  // Clipped to the width asked for: a phone shown a page that is too wide would otherwise zoom out.
  if (!job.full) return file('', {clip: {x: 0, y: 0, width, height: page.viewportSize().height}});

  // A phone that has zoomed out to fit a page that is too wide reports a window, and so a page, taller
  // than the content.
  const height = await page.evaluate(screen => {
    const {scrollHeight} = document.documentElement;
    if (scrollHeight > innerHeight) return scrollHeight;
    const end = document.body.getBoundingClientRect().bottom + scrollY + parseFloat(getComputedStyle(document.body).marginBottom);
    return Math.max(screen, Math.ceil(end));
  }, page.viewportSize().height);
  // A whole long page in one picture is too small to read once it is shown on a screen.
  const part = 1600;
  if (height <= part) return file('_full', {fullPage: true, clip: {x: 0, y: 0, width, height}});
  for (let y = 0, n = 1; y < height; y += part, n++) {
    await file(`_full-${n}`, {fullPage: true, clip: {x: 0, y, width, height: Math.min(part, height - y)}});
  }
}
