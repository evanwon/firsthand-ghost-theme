// Starts a real Ghost with this theme and a fixture's content.
//   npm run site              keeps the writer site running until Ctrl+C
//   npm test -- <args>        runs Playwright against that site, or against a new one
import {createHash, randomBytes} from 'node:crypto';
import {mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {createServer as createSocket} from 'node:net';
import {join, relative} from 'node:path';
import {docker, ensureImage, exited, hostPath, playwright, remove, removeAll, root, stopping, track, untrack} from './docker.mjs';
import {connect} from './ghost.mjs';

const GHOST_IMAGE = process.env.GHOST_IMAGE || 'ghost:6.85.0-bookworm';
// Where `npm run site` says it is running, so that other commands can find it. It holds no password.
const STATE = join(root, 'node_modules/.cache/firsthand-site.json');

// What the container runs instead of Ghost's own entrypoint.
// - Ghost's entrypoint, started as root, takes ownership of everything under content/, which fails on the
//   read-only theme. So do the little that is needed here, then start it as Ghost's own user.
// - A watcher stops Ghost when this process's end of stdin closes, which removes the container even if
//   Node is killed and never gets to clean up.
const ENTRYPOINT = [
  'chown node "$GHOST_CONTENT" "$GHOST_CONTENT/themes"',
  'exec 3<&0',
  'gosu node docker-entrypoint.sh node current/index.js 3<&- & app=$!',
  '(cat <&3 >/dev/null; kill $app) &',
  'wait $app'
].join('\n');

export async function startSite(name, port, {container = `firsthand-${name}`} = {}) {
  const url = `http://localhost:${port}`;
  if (await answers(url)) throw new Error(`Something is already serving ${url}. Stop it first.`);
  await ensureImage(GHOST_IMAGE);

  const env = {
    NODE_ENV: 'development',
    url,
    database__client: 'sqlite3',
    database__connection__filename: '/var/lib/ghost/content/data/test.db',
    security__staffDeviceVerification: 'false',
    // Ghost makes each email and then drops it: nobody hears from a test site, and a signup form succeeds.
    mail__transport: 'stub',
    // Otherwise the site refuses signups for ten minutes after five from one address, or nine in all, and the owner
    // for an hour after a hundred sign-ins.
    spam__global_block__freeRetries: '1000',
    spam__user_login__freeRetries: '1000',
    spam__member_login__freeRetries: '1000',
    // Nothing about a test site needs to ask other services.
    privacy__useGravatar: 'false',
    privacy__useUpdateCheck: 'false'
  };
  const child = docker([
    'run', '--rm', '-i', '--name', container, '-p', `127.0.0.1:${port}:2368`,
    ...Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]),
    '-v', `${hostPath(join(root, 'theme'))}:/var/lib/ghost/content/themes/firsthand:ro`,
    '--entrypoint', 'sh', GHOST_IMAGE, '-c', ENTRYPOINT
  ], {stdio: ['pipe', 'pipe', 'pipe']});
  track(container);
  // 125 means `docker run` itself failed, so a container by this name is someone else's: leave it.
  child.once('exit', code => code === 125 && untrack(container));

  let log = '';
  const keep = chunk => log = (log + chunk).slice(-8000);
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);

  try {
    await ready(url, child, () => log);
    const credentials = {email: 'owner@example.com', password: randomBytes(24).toString('base64url')};
    const admin = await connect(url, credentials);
    const {default: seed} = await import(`./fixtures/${name}.mjs`);
    await seed(admin);
    return {name, url, admin, credentials, child, stop: () => remove(container)};
  } catch (error) {
    if (child.exitCode !== 125) await remove(container);
    throw error;
  }
}

async function ready(url, child, log) {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Ghost stopped while starting:\n${log()}`);
    try {
      const response = await fetch(`${url}/ghost/api/admin/authentication/setup/`, {signal: AbortSignal.timeout(5000)});
      // A database that is still being created answers with an error, and so does a Ghost still booting.
      if (response.ok && log().includes('Ghost booted')) return;
    } catch {}
    await new Promise(done => setTimeout(done, 500));
  }
  throw new Error(`Ghost did not start within three minutes:\n${log()}`);
}

async function answers(url) {
  try {
    await fetch(url, {signal: AbortSignal.timeout(2000)});
    return true;
  } catch {
    return false;
  }
}

/** Changes when a running site would no longer match the files here. Edits inside templates and CSS show up live. */
export function fixtureHash(name) {
  const hash = createHash('sha256').update(GHOST_IMAGE);
  const files = dir => readdirSync(join(root, dir), {recursive: true, withFileTypes: true})
    .filter(entry => entry.isFile())
    .map(entry => relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .sort();
  for (const file of [`tests/site/fixtures/${name}.mjs`, 'tests/site/fixtures/cards.mjs', ...files('tests/site/fixtures/images'), 'tests/site/ghost.mjs', 'tests/site/lexical.mjs', 'theme/package.json', ...files('theme/locales')]) {
    hash.update(file).update(readFileSync(join(root, file)));
  }
  // Ghost notices a new or removed template only when the theme is activated.
  hash.update(files('theme').filter(file => file.endsWith('.hbs')).join());
  return hash.digest('hex');
}

/** The site `npm run site` is keeping, with its owner's password asked for over this computer only, or null. */
export async function runningSite() {
  try {
    const state = JSON.parse(readFileSync(STATE, 'utf8'));
    const response = await fetch(state.control, {signal: AbortSignal.timeout(2000)});
    const {id, credentials} = await response.json();
    // Another program may have taken the port since.
    return id === state.id ? {...state, credentials} : null;
  } catch {
    return null;
  }
}

async function offer(site, hash) {
  const id = randomBytes(8).toString('hex');
  const server = createServer((request, response) => {
    // A web page can't use another name to reach this.
    if (!request.headers.host.startsWith('127.0.0.1:')) return response.writeHead(403).end();
    response.end(JSON.stringify({id, credentials: site.credentials}));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  mkdirSync(join(STATE, '..'), {recursive: true});
  writeFileSync(STATE, JSON.stringify({id, url: site.url, hash, control: `http://127.0.0.1:${server.address().port}`}));
  process.on('exit', () => rmSync(STATE, {force: true}));
  return server;
}

function freePort() {
  return new Promise(done => {
    const socket = createSocket().listen(0, '127.0.0.1', () => {
      const {port} = socket.address();
      socket.close(() => done(port));
    });
  });
}

async function keepSite() {
  if (await runningSite()) throw new Error('The writer site is already running.');
  console.log('Starting Ghost…');
  const site = await startSite('writer', 2368);
  const server = await offer(site, fixtureHash('writer'));
  console.log(`\nThe writer site is at ${site.url} (Ghost Admin at ${site.url}/ghost/).`);
  console.log('Edits to templates and CSS show on reload. Press Ctrl+C to stop.');
  const code = await exited(site.child);
  server.close();
  throw new Error(`Ghost stopped (exit ${code}).`);
}

async function test(args) {
  const found = await runningSite();
  let site = found?.hash === fixtureHash('writer') ? found : null;
  if (!site) {
    // Leave a running site alone, even one that is out of date: take another port and container name.
    const port = found ? await freePort() : 2368;
    console.log(found ? 'The running site is out of date. Starting another one…' : 'Starting Ghost…');
    site = await startSite('writer', port, found ? {container: `firsthand-writer-${port}`} : {});
  }
  return playwright(['node', 'node_modules/@playwright/test/cli.js', 'test', ...args], {env: {
    SITE_URL: site.url,
    SITE_EMAIL: site.credentials.email,
    SITE_PASSWORD: site.credentials.password,
    ...(process.env.CI && {CI: process.env.CI})
  }});
}

if (import.meta.main) {
  const [command, ...args] = process.argv.slice(2);
  let code = 1;
  try {
    if (command === 'site') await keepSite();
    else if (command === 'test') code = await test(args);
    else throw new Error('Use: node tests/site/start.mjs site | test [Playwright arguments]');
  } catch (error) {
    if (!stopping) console.error(error.message);
  } finally {
    await removeAll();
  }
  process.exit(code);
}
