// Loads the homepage and the newest article of a live site, and fails if a page or one of its own styles or scripts doesn't
// load. The release workflow runs it after a release:
//   node scripts/check-live.mjs https://evanw.com/
import {setTimeout} from 'node:timers/promises';

const site = process.argv[2].replace(/\/*$/, '/');
const TRIES = 4;

for (let left = TRIES; left--;) {
  try {
    const sitemap = await load(`${site}sitemap-posts.xml`);
    const article = sitemap.match(/<loc>([^<]+)<\/loc>/)?.[1];
    if (!article) throw new Error(`${site}sitemap-posts.xml lists no article`);
    for (const page of [site, article]) await checkPage(page);
    break;
  } catch (error) {
    console.error(error.message);
    // Ghost can need a moment to change themes.
    if (left) await setTimeout(10_000);
    else process.exitCode = 1;
  }
}

async function checkPage(address) {
  // An address that no cache has seen.
  const html = await load(`${address}?check=${Date.now()}`);
  if (!html.trimEnd().endsWith('</html>')) throw new Error(`${address} ends halfway`);
  const files = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>|<script\b[^>]*\bsrc=[^>]*>/g)]
    .map(([tag]) => new URL(tag.match(/\b(?:href|src)="([^"]+)"/)[1].replaceAll('&amp;', '&'), address))
    .filter(({origin}) => origin === new URL(site).origin);
  if (!files.length) throw new Error(`${address} has no styles or scripts of its own`);
  await Promise.all(files.map(load));
  console.log(`${address} loads, with its ${files.length} styles and scripts.`);
}

async function load(address) {
  const answer = await fetch(address, {signal: AbortSignal.timeout(30_000)}).catch(error => {
    throw new Error(`${address} doesn't answer: ${error.cause?.code ?? error.message}`);
  });
  if (!answer.ok) throw new Error(`${address} answers ${answer.status}`);
  return answer.text();
}
