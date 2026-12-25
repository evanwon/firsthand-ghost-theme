// Draws the fixtures' photographs from the drawings in art/, with grain and uneven light so that
// cropping and layout can be judged. JPEG, because Ghost makes no resized copies of SVG.
// Run after changing a drawing, in the Playwright container:
//   node tests/site/fixtures/images/make.mjs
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
await browser.close();
