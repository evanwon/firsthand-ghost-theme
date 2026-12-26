// Makes the two of the fixtures' pictures that aren't photos: the stamp, from stamp.svg, as a JPEG because Ghost makes no
// resized copies of SVG, and a silent video of three seconds, in which the ferry of cover.jpg goes by.
// Run after changing one of those, in the Playwright container:
//   node tests/site/fixtures/images/make.mjs
import {spawnSync} from 'node:child_process';
import {globSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from '@playwright/test';

const browser = await chromium.launch();
const stamp = await browser.newPage({viewport: {width: 320, height: 400}});
await stamp.setContent(`<style>body { margin: 0; } svg { display: block; width: 320px; height: 400px; }</style>
  ${await readFile(join(import.meta.dirname, 'stamp.svg'), 'utf8')}`);
await stamp.screenshot({path: join(import.meta.dirname, 'stamp.jpg'), type: 'jpeg', quality: 80});

const page = await browser.newPage({viewport: {width: 640, height: 360}});
const cover = (await readFile(join(import.meta.dirname, 'cover.jpg'))).toString('base64');
await page.setContent(`<style>body { margin: 0; overflow: hidden; } img { display: block; width: 960px; height: 540px; }</style><img alt="" src="data:image/jpeg;base64,${cover}">`);
await page.locator('img').evaluate(img => img.decode());
const frames = [];
for (let at = 0; at < 30; at++) {
  await page.evaluate(x => document.querySelector('img').style.translate = `${-x}px -100px`, at * 8);
  frames.push(await page.screenshot({type: 'jpeg', quality: 95}));
}
await browser.close();
// Playwright's own ffmpeg, which only makes WebM.
const [ffmpeg] = globSync('/ms-playwright/ffmpeg-*/ffmpeg-linux');
const {status, stderr} = spawnSync(ffmpeg, [
  '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '10', '-i', 'pipe:0', '-c:v', 'libvpx-vp9', '-b:v', '200k', '-an', join(import.meta.dirname, 'ferry.webm')
], {input: Buffer.concat(frames)});
if (status !== 0) throw new Error(`${stderr}`);
