// The half of `npm run shots` that runs in the Playwright container: see shots.mjs for the options.
// SHOTS_JOB says what to photograph, and the pictures go to /out.
import {chromium, devices} from '@playwright/test';

const job = JSON.parse(process.env.SHOTS_JOB);
const problems = new Set();
const slug = value => value.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40).replace(/^-|-$/g, '').toLowerCase();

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
    await settle(page, fail);

    const name = [slug(path) || 'home', width, scheme, job.who].join('_');
    await save(page, job.actions.length ? `${name}_0-loaded` : `${name}_loaded`);
    for (const [index, action] of job.actions.entries()) {
      await act(page, action);
      await settle(page, fail);
      await save(page, `${name}_${index + 1}-${slug(action)}`);
    }
  } catch (error) {
    fail(error.message.split('\n')[0]);
  }
  await context.close();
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
    return results.filter(Boolean);
  });
  for (const source of broken) fail(`image did not load: ${source}`);
}

async function act(page, action) {
  const [kind, ...rest] = action.split(':');
  const value = rest.join(':');
  if (kind === 'wait') return page.waitForTimeout(Number(value) || 1000);
  if (!value) throw new Error(`--do ${action}: expected ${kind}:<something>`);
  if (kind === 'press') return page.keyboard.press(value);
  if (kind === 'scroll') return page.locator(value).first().evaluate(element => element.scrollIntoView({behavior: 'instant', block: 'start'}), null, {timeout: 5000});
  if (kind === 'fill') {
    const [label, ...text] = value.split('=');
    return page.getByLabel(label).filter({visible: true}).first().fill(text.join('='), {timeout: 5000});
  }
  if (kind !== 'click' && kind !== 'tap') throw new Error(`--do ${action}: unknown action`);

  const named = ['button', 'link', 'radio', 'checkbox', 'tab', 'menuitem', 'switch']
    .reduce((found, role) => found.or(page.getByRole(role, {name: value, exact: true})), page.getByText(value, {exact: true}));
  const target = named.filter({visible: true}).first();
  await target.waitFor({timeout: 5000}).catch(() => {
    throw new Error(`--do ${action}: nothing visible is named “${value}”`);
  });
  // A radio or checkbox drawn by its label sits underneath it, where a plain click can't reach.
  const force = ['radio', 'checkbox'].includes(await target.getAttribute('type'));
  await target[kind]({force, timeout: 5000});
}

async function save(page, name) {
  const file = async (suffix, options) => {
    await page.screenshot({path: `/out/${name}${suffix}.png`, ...options});
    console.log(`${job.shown}/${name}${suffix}.png`);
  };
  if (!job.full) return file('', {});

  const {width, height} = await page.evaluate(() => ({width: innerWidth, height: document.documentElement.scrollHeight}));
  // A whole long page in one picture is too small to read once it is shown on a screen.
  const part = 1600;
  if (height <= part) return file('_full', {fullPage: true});
  for (let y = 0, n = 1; y < height; y += part, n++) {
    await file(`_full-${n}`, {fullPage: true, clip: {x: 0, y, width, height: Math.min(part, height - y)}});
  }
}
