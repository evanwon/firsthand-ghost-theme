// The picture tool (tests/site/capture.mjs) is what every Visual Check relies on, so it is checked too,
// against small pages served from here.
import {expect, test} from '@playwright/test';
import {spawn} from 'node:child_process';
import {mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {join} from 'node:path';

const PAGES = {
  '/': `<a href="/second">Go on</a> <button onclick="this.after(' tapped with ' + event.pointerType)">Menu</button>`,
  '/second': '<button onclick="this.textContent = \'Pressed\'">On second</button>',
  '/wide': '<p>Narrow</p><div class="wide" style="width: 600px">Too wide</div>',
  '/word': `<h1 id="title">${'long'.repeat(30)}</h1>`,
  '/scroller': '<div style="overflow-x: auto"><div style="width: 900px">Scrolls by itself</div></div>',
  '/font': '<style>@font-face { font-family: Broken; src: url(/broken.woff2) } p { font-family: Broken }</style><p>Text</p>',
  '/twice': `<header><a href="#top">Sign in</a></header><main><a href="/second">Sign in</a> <a href="#more">Sign in to comment</a>
    <label><input type="radio" name="s"><span>Dark</span></label></main>`
};

let server;
let url;
test.beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url === '/broken.woff2') return response.end('not a font');
    const body = PAGES[request.url];
    response.writeHead(body ? 200 : 404, {'Content-Type': 'text/html; charset=utf-8'});
    // Slow enough that a tool which doesn't wait for a navigation is caught out.
    setTimeout(() => response.end(`<!DOCTYPE html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,">${body}`), request.url === '/second' ? 700 : 0);
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${server.address().port}`;
});
test.afterAll(() => server.close());

async function shots(out, {paths = ['/'], widths = [390], actions = [], full = false} = {}) {
  const job = {url, paths, widths, schemes: ['light'], actions, full, signIns: null, who: 'visitor', shown: 'out', out};
  const child = spawn(process.execPath, ['tests/site/capture.mjs'], {env: {...process.env, SHOTS_JOB: JSON.stringify(job)}});
  let output = '';
  child.stdout.on('data', chunk => output += chunk);
  child.stderr.on('data', chunk => output += chunk);
  const code = await new Promise(done => child.on('close', done));
  return {code, output, files: readdirSync(out).sort()};
}

function folder(info, name = '') {
  const path = info.outputPath(name);
  mkdirSync(path, {recursive: true});
  return path;
}

const pngWidth = file => readFileSync(file).readUInt32BE(16);

test('a key that opens another page is waited for, and later actions run', async ({}, info) => {
  const result = await shots(folder(info), {actions: ['press:Tab', 'press:Enter', 'click:On second']});
  expect(result.output).not.toContain('Failed:');
  expect(result.files).toContain('home_390_light_visitor_3-click-on-second.png');
  expect(result.code).toBe(0);
});

test('back returns to the page before', async ({}, info) => {
  const result = await shots(folder(info), {actions: ['click:Go on', 'back', 'tap:Menu']});
  expect(result.output).not.toContain('Failed:');
  expect(result.files).toContain('home_390_light_visitor_3-tap-menu.png');
  expect(result.code).toBe(0);
});

test('earlier pictures of the same page, width, scheme and reader are removed, and no others', async ({}, info) => {
  const out = folder(info);
  const stale = ['loaded_full-1', 'loaded_full-3', '0-loaded', '2-click-menu', 'loaded_full'].map(state => `home_390_light_visitor_${state}.png`);
  const others = ['home_390_dark_visitor_loaded', 'home_1440_light_visitor_loaded', 'home_390_light_free_loaded', 'second_390_light_visitor_loaded',
    'home~second_390_light_visitor_loaded', 'soup_390_light_visitor_loaded', 'soup-and-bread_390_light_visitor_loaded'].map(name => `${name}.png`);
  for (const file of [...stale, ...others]) writeFileSync(join(out, file), 'old');

  let result = await shots(out);
  expect(result.files).toEqual(['home_390_light_visitor_loaded.png', ...others].sort());

  result = await shots(out, {full: true});
  expect(result.files).toEqual(['home_390_light_visitor_loaded_full.png', ...others].sort());

  // A run for /soup/ (not found here, which is allowed) leaves the longer name alone.
  result = await shots(out, {paths: ['/soup/']});
  expect(result.files).toContain('soup-and-bread_390_light_visitor_loaded.png');
  expect(readFileSync(join(out, 'soup_390_light_visitor_loaded.png'), 'utf8')).not.toBe('old');
});

for (const [path, culprit] of [['/wide', 'div.wide'], ['/word', 'h1#title']]) {
  test(`a page that scrolls sideways fails, and ${culprit} is named`, async ({}, info) => {
    for (const full of [false, true]) {
      const out = folder(info, String(full));
      const result = await shots(out, {paths: [path], full});
      expect(result.output).toMatch(/scrolls sideways: \d+px wide in a 390px window/);
      expect(result.output).toContain(culprit);
      expect(result.code).toBe(1);
      // Still saved, and still as wide as the phone asked for.
      expect(result.files).toHaveLength(1);
      expect(pngWidth(join(out, result.files[0]))).toBe(780);
    }
  });
}

test('a box that scrolls by itself is not a page that scrolls sideways', async ({}, info) => {
  const result = await shots(folder(info), {paths: ['/scroller'], widths: [390, 1440]});
  expect(result.output).not.toContain('Failed:');
  expect(result.code).toBe(0);
});

test('a web font that does not load fails, by name', async ({}, info) => {
  const result = await shots(folder(info), {paths: ['/font']});
  expect(result.output).toContain('font did not load: Broken');
  expect(result.code).toBe(1);
});

test('a name that matches several things lists them, and #2 chooses one', async ({}, info) => {
  let result = await shots(folder(info), {paths: ['/twice'], actions: ['click:Sign in']});
  expect(result.code).toBe(1);
  expect(result.output).toContain('2 visible things are named “Sign in”');
  expect(result.output).toMatch(/Sign in#1: a .*in header/);
  expect(result.output).toMatch(/Sign in#2: a .*in main/);
  expect(result.output).not.toContain('to comment');

  result = await shots(folder(info), {paths: ['/twice'], actions: ['click:Sign in#2', 'click:On second']});
  expect(result.output).not.toContain('Failed:');
  expect(result.code).toBe(0);

  // A part of a name works when nothing has exactly that name; a radio and its label are one thing.
  result = await shots(folder(info), {paths: ['/twice'], actions: ['click:to comment', 'click:Dark']});
  expect(result.output).not.toContain('Failed:');
  expect(result.code).toBe(0);
});
