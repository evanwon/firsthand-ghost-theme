// Draws the fixtures' photographs from the drawings in art/, with grain and uneven light so that
// cropping and layout can be judged. JPEG, because Ghost makes no resized copies of SVG. Also a silent video of three
// seconds, in which the ferry of cover.svg goes by.
// Run after changing a drawing, in the Playwright container:
//   node tests/site/fixtures/images/make.mjs
import {spawnSync} from 'node:child_process';
import {globSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from '@playwright/test';

const PICTURES = [
  ['portrait', 'portrait', 1600, 2000],
  ['guest', 'guest', 1600, 2000],
  ['cover', 'cover', 2400, 1350],
  ['notebook', 'notebook', 2000, 1250],
  ['stack', 'stack', 1800, 1200],
  ['shelf', 'shelf', 1200, 1800],
  ['stapled', 'stapled', 1200, 1200],
  ['harbor', 'harbor', 1980, 660],
  ['stamp', 'stamp', 320, 400]
];

const browser = await chromium.launch();
for (const [name, art, width, height] of PICTURES) {
  const svg = await readFile(join(import.meta.dirname, 'art', `${art}.svg`), 'utf8');
  const page = await browser.newPage({viewport: {width, height}});
  await page.setContent(`<style>
    body { margin: 0; }
    body > svg { display: block; width: ${width}px; height: ${height}px; }
    .light, .grain { position: fixed; inset: 0; width: 100%; height: 100%; }
    .light { background: radial-gradient(ellipse at 35% 30%, #fff2 0, transparent 45%, #0006 115%); }
    .grain { mix-blend-mode: overlay; opacity: .22; }
  </style>${svg}<div class="light"></div>
  <svg class="grain"><filter id="noise"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="3" seed="7"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#noise)"/></svg>`);
  await page.screenshot({path: join(import.meta.dirname, `${name}.jpg`), type: 'jpeg', quality: 80});
  await page.close();
}

const page = await browser.newPage({viewport: {width: 640, height: 360}});
await page.setContent(`<style>body { margin: 0; overflow: hidden; } svg { display: block; width: 960px; height: 540px; }</style>
  ${await readFile(join(import.meta.dirname, 'art', 'cover.svg'), 'utf8')}`);
const frames = [];
for (let at = 0; at < 30; at++) {
  await page.evaluate(x => document.querySelector('svg').style.translate = `${-x}px -120px`, at * 8);
  frames.push(await page.screenshot({type: 'jpeg', quality: 95}));
}
await browser.close();
// Playwright's own ffmpeg, which only makes WebM.
const [ffmpeg] = globSync('/ms-playwright/ffmpeg-*/ffmpeg-linux');
const {status, stderr} = spawnSync(ffmpeg, [
  '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '10', '-i', 'pipe:0', '-c:v', 'libvpx-vp9', '-b:v', '200k', '-an', join(import.meta.dirname, 'ferry.webm')
], {input: Buffer.concat(frames)});
if (status !== 0) throw new Error(`${stderr}`);
