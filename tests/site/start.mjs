// Starts a real Ghost with this theme and a fixture's content.
//   npm run site              keeps the writer's site running until Ctrl+C
//   npm run site -- <names>   keeps others from SITES, such as `difficult new`
//   npm test                  runs every test, against sites of its own
//   npm test -- <args>        runs these tests, against the sites they need that are running already, or else new ones
import {spawnSync} from 'node:child_process';
import {createHash, randomBytes, randomInt} from 'node:crypto';
import {existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {createServer as createSocket} from 'node:net';
import {join, relative} from 'node:path';
import {docker, ensureImage, exited, hostPath, playwright, remove, removeAll, root, stopping, track, untrack} from './docker.mjs';
import {connect} from './ghost.mjs';

const GHOST_IMAGE = process.env.GHOST_IMAGE || 'ghost:6.85.0-bookworm';
// The pre-push hook, which works in a folder of its own, shares the one of the folder it was started from.
const CACHE = process.env.FIRSTHAND_CACHE || join(root, 'node_modules/.cache');

export const SITES = {
  // Marit Osei, a fictional writer with some of everything.
  writer: {port: 2368},
  // Ghost as it is after setup.
  new: {port: 2369},
  // In Arabic, with everything too long and nothing to look at.
  difficult: {port: 2370},
  // The writer's site at an address that isn't the root.
  subfolder: {port: 2371, path: '/blog', fixture: 'writer'},
  // The writer's site again, for Firefox and WebKit: one Ghost can't keep up with every test at once.
  browsers: {port: 2372, fixture: 'writer'}
};

// Where `npm run site` says a site is running, so that other commands can find it. It holds no password.
const stateFile = name => join(CACHE, `firsthand-${name}.json`);

// What the container runs instead of Ghost's own entrypoint.
// - Ghost's entrypoint, started as root, takes ownership of everything under content/, which fails on the
//   read-only theme. So do the little that is needed here, then start it as Ghost's own user.
// - A watcher stops Ghost when this process's end of stdin closes, which removes the container even if
//   Node is killed and never gets to clean up.
const ENTRYPOINT = [
  'chown node "$GHOST_CONTENT" "$GHOST_CONTENT/themes" "$GHOST_CONTENT/files"',
  'exec 3<&0',
  'gosu node docker-entrypoint.sh node current/index.js 3<&- & app=$!',
  '(cat <&3 >/dev/null; kill $app) &',
  'wait $app'
].join('\n');

/**
 * Starts a site from SITES on its own port or, when it is `own`, on a free one and under a name with this process's number, so
 * that it can't get in the way of another. When it is `fast`, Ghost keeps templates in memory, as on a real site, and doesn't
 * notice when one changes. It then answers twice as fast.
 */
export async function startSite(name, {own = false, fast = false} = {}) {
  const {port: usual, path = '', fixture = name} = SITES[name];
  if (!own && await answers(`http://localhost:${usual}`)) throw new Error(`Something is already serving http://localhost:${usual}. Stop it first.`);
  const port = own ? await freePort() : usual;
  const container = `firsthand-${name}${own ? `-${process.pid}` : ''}`;
  const url = `http://localhost:${port}${path}`;
  const apps = await ghostApps();

  const env = {
    NODE_ENV: fast ? 'production' : 'development',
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
    privacy__useUpdateCheck: 'false',
    ...Object.fromEntries(apps.files.map(({setting, file}) => [setting, `${url}/content/files/apps/${file}`]))
  };
  const child = docker([
    'run', '--rm', '-i', '--name', container, '-p', `127.0.0.1:${port}:2368`,
    ...Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]),
    '-v', `${hostPath(join(root, 'theme'))}:/var/lib/ghost/content/themes/firsthand:ro`,
    '-v', `${hostPath(apps.dir)}:/var/lib/ghost/content/files/apps:ro`,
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
    const {default: seed} = await import(`./fixtures/${fixture}.mjs`);
    await seed(admin);
    return {name, container, url, admin, credentials, child, stop: () => remove(container)};
  } catch (error) {
    if (child.exitCode !== 125) await remove(container);
    throw error;
  }
}

let apps;
/**
 * Ghost's windows, search, comments and announcement bar, which every Ghost site loads from a CDN. The test sites serve
 * copies of them, so that no page needs the internet. Returns the folder, and which setting each file is for.
 */
function ghostApps() {
  return apps ??= (async () => {
    const dir = join(CACHE, `apps-${(await ensureImage(GHOST_IMAGE)).replace(':', '-')}`);
    const list = join(dir, 'files.json');
    if (!existsSync(list)) {
      const child = docker(['run', '--rm', '--entrypoint', 'cat', GHOST_IMAGE, 'current/core/shared/config/defaults.json'], {stdio: ['ignore', 'pipe', 'inherit']});
      const settings = JSON.parse((await child.stdout.setEncoding('utf8').toArray()).join(''));
      const files = [];
      const unfinished = `${dir}-${process.pid}`;
      mkdirSync(unfinished, {recursive: true});
      for (const app of ['portal', 'sodoSearch', 'comments', 'announcementBar']) {
        for (const key of ['url', 'styles'].filter(key => settings[app][key])) {
          const address = settings[app][key].replace('{version}', settings[app].version);
          const response = await fetch(address);
          if (!response.ok) throw new Error(`${address} answered ${response.status}`);
          const file = `${app}${key === 'url' ? '.js' : '.css'}`;
          writeFileSync(join(unfinished, file), Buffer.from(await response.arrayBuffer()));
          files.push({setting: `${app}__${key}`, file});
        }
      }
      writeFileSync(join(unfinished, 'files.json'), JSON.stringify(files));
      renameSync(unfinished, dir);
    }
    return {dir, files: JSON.parse(readFileSync(list, 'utf8'))};
  })();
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
export async function fixtureHash(name) {
  const hash = createHash('sha256').update(await ensureImage(GHOST_IMAGE));
  const files = dir => readdirSync(join(root, dir), {recursive: true, withFileTypes: true})
    .filter(entry => entry.isFile())
    .map(entry => relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .sort();
  for (const file of [`tests/site/fixtures/${SITES[name].fixture ?? name}.mjs`, 'tests/site/fixtures/cards.mjs', ...files('tests/site/fixtures/images'), 'tests/site/ghost.mjs', 'tests/site/lexical.mjs', 'theme/package.json', ...files('theme/locales')]) {
    hash.update(file).update(readFileSync(join(root, file)));
  }
  // Ghost notices a new or removed template only when the theme is activated.
  hash.update(files('theme').filter(file => file.endsWith('.hbs')).join());
  return hash.digest('hex');
}

/** The site of that name that `npm run site` is keeping, with its owner's password asked for over this computer only, or null. */
export async function runningSite(name = 'writer') {
  try {
    const state = JSON.parse(readFileSync(stateFile(name), 'utf8'));
    const response = await fetch(state.control, {signal: AbortSignal.timeout(2000)});
    const {id, credentials} = await response.json();
    // Another program may have taken the port since.
    return id === state.id ? {...state, container: `firsthand-${name}`, credentials} : null;
  } catch {
    return null;
  }
}

async function offer(site) {
  const id = randomBytes(8).toString('hex');
  const server = createServer((request, response) => {
    // A web page can't use another name to reach this.
    if (!request.headers.host.startsWith('127.0.0.1:')) return response.writeHead(403).end();
    response.end(JSON.stringify({id, credentials: site.credentials}));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  mkdirSync(CACHE, {recursive: true});
  writeFileSync(stateFile(site.name), JSON.stringify({id, url: site.url, hash: await fixtureHash(site.name), control: `http://127.0.0.1:${server.address().port}`}));
  process.on('exit', () => rmSync(stateFile(site.name), {force: true}));
}

let nextPort = randomInt(20_000, 30_000);
/**
 * A port nothing uses, from below those that Windows and Linux hand out by themselves (from 32768). One of theirs can be taken
 * by any connection before Docker has it, and Windows can't tell which ones are taken inside WSL.
 */
async function freePort() {
  for (;;) {
    const port = nextPort++;
    const socket = createSocket();
    const free = await new Promise(done => socket.once('error', () => done(false)).listen(port, '127.0.0.1', () => done(true)));
    if (!free) continue;
    await new Promise(done => socket.close(done));
    return port;
  }
}

async function keepSites(names) {
  for (const name of names) {
    if (!SITES[name]) throw new Error(`There is no site called ${name}. Choose from ${Object.keys(SITES).join(', ')}.`);
    if (await runningSite(name)) throw new Error(`The ${name} site is already running.`);
  }
  console.log('Starting Ghost…');
  const sites = await Promise.all(names.map(name => startSite(name)));
  for (const site of sites) {
    await offer(site);
    console.log(`\nThe ${site.name} site is at ${site.url}/ (Ghost Admin at ${site.url}/ghost/).`);
  }
  console.log('\nEdits to templates and CSS show on reload. Press Ctrl+C to stop.');
  const code = await Promise.race(sites.map(({child}) => exited(child)));
  throw new Error(`Ghost stopped (exit ${code}).`);
}

const PLAYWRIGHT = 'node_modules/@playwright/test/cli.js';

/** The sites the chosen tests need: the writer's, and those they have as a tag, such as `@difficult`. */
function sitesFor(args) {
  const {stdout} = spawnSync(process.execPath, [PLAYWRIGHT, 'test', ...args, '--list', '--reporter=json'], {cwd: root, encoding: 'utf8', maxBuffer: 1e9});
  // Playwright says what is wrong with the arguments when it runs.
  const {suites = []} = stdout.startsWith('{') ? JSON.parse(stdout) : {};
  const tags = ({specs = [], suites = []}) => [...specs.flatMap(({tags}) => tags), ...suites.flatMap(tags)];
  const wanted = new Set(['writer', ...suites.flatMap(tags), ...args.length ? [] : ['browsers']]);
  return Object.keys(SITES).filter(name => wanted.has(name));
}

async function test(args) {
  const sites = await Promise.all(sitesFor(args).map(async name => {
    const running = args.length ? await runningSite(name) : null;
    let site = running?.hash === await fixtureHash(name) ? running : null;
    if (!site) {
      // Leave a running site alone, even one that is out of date.
      console.log(running ? `The running ${name} site is out of date. Starting another one…` : `Starting the ${name} site…`);
      site = await startSite(name, {own: true, fast: true});
    }
    return {...site, name};
  }));
  const known = Object.fromEntries(sites.map(({name, url, credentials}) => [name, {url, ...credentials}]));
  return playwright(['node', PLAYWRIGHT, 'test', ...args], sites, {env: {SITES: JSON.stringify(known), ...Object.fromEntries(['CI', 'GHOST_IMAGE'].filter(name => process.env[name]).map(name => [name, process.env[name]]))}});
}

if (import.meta.main) {
  const [command, ...args] = process.argv.slice(2);
  let code = 1;
  try {
    if (command === 'site') await keepSites(args.length ? args : ['writer']);
    else if (command === 'test') code = await test(args);
    else throw new Error('Use: node tests/site/start.mjs site [names] | test [Playwright arguments]');
  } catch (error) {
    if (!stopping) console.error(error.message);
  } finally {
    await removeAll();
  }
  process.exit(code);
}
