// Pictures of the running theme, to look at: npm run shots -- --task 3 --path / --width 390,1440 --scheme light,dark
// Uses the site `npm run site` is keeping, or starts one for this run. capture.mjs takes the pictures,
// in the Playwright container, so they look the same on every computer.
import {mkdirSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {playwright, removeAll, root, stopping} from './docker.mjs';
import {connect} from './ghost.mjs';
import {fixtureHash, runningSite, SITES, startSite} from './start.mjs';

const USAGE = `npm run shots -- [options]
  --task <n>           save in shots/task-<n>/
  --out <folder>       save somewhere else
  --path <path>        page to open, repeatable (default /)
  --width <list>       widths, such as 320,390,800,1440 (default 390,1440). Under 800 is a touch phone
  --scheme <list>      light, dark or light,dark (default light): what the reader's device asks for
  --do <action>        repeatable, in order, with a picture after each:
                       click:<name>  tap:<name>  press:<key>  fill:<label>=<value>  scroll:<selector>  wait[:ms]  back
                       When several things have the name, add #2 to choose the second, as in click:Sign in#2
  --full               the whole page, a long one cut into readable parts
  --member <email>     signed in as that member, such as free@example.com or paid@example.com
  --site <name or url> another site, such as difficult, or one running anywhere (default: writer)
It first removes earlier pictures of the same path, width, scheme and member from the folder.
It fails, after saving the pictures, if a page has a script error, a failed request, a broken image or
web font, or scrolls sideways. It takes none if the running site is older than the files here.`;

const list = value => value.split(',').map(item => item.trim()).filter(Boolean);

// Git Bash rewrites an argument such as /about/ into a Windows path. Undo that.
function sitePath(path) {
  const git = process.env.EXEPATH?.replaceAll('\\', '/').replace(/\/(bin)?$/, '');
  const slashed = path.replaceAll('\\', '/');
  const plain = git && slashed.startsWith(git) ? slashed.slice(git.length) : slashed;
  if (/^[A-Za-z]:/.test(plain)) throw new Error(`--path ${path} is not a path on the site. In Git Bash, set MSYS_NO_PATHCONV=1.`);
  return `/${plain.replace(/^\/+/, '')}`;
}

async function main() {
  const {values} = parseArgs({options: {
    task: {type: 'string'},
    out: {type: 'string'},
    path: {type: 'string', multiple: true, default: ['/']},
    width: {type: 'string', default: '390,1440'},
    scheme: {type: 'string', default: 'light'},
    do: {type: 'string', multiple: true, default: []},
    full: {type: 'boolean', default: false},
    member: {type: 'string'},
    site: {type: 'string', default: 'writer'},
    help: {type: 'boolean'}
  }});
  if (values.help) return console.log(USAGE), 0;

  const widths = list(values.width).map(Number);
  const schemes = list(values.scheme);
  if (!widths.every(width => width >= 200)) throw new Error(`--width ${values.width} is not a list of widths`);
  if (!schemes.every(scheme => scheme === 'light' || scheme === 'dark')) throw new Error(`--scheme takes light, dark or light,dark`);
  const paths = values.path.map(sitePath);
  const out = resolve(root, values.out ?? (values.task ? `shots/task-${values.task}` : 'shots'));
  mkdirSync(out, {recursive: true});

  let url = values.site.replace(/\/$/, '');
  let credentials = null;
  let site = null;
  if (SITES[url]) {
    const name = url;
    const running = await runningSite(name);
    // Pictures of an out-of-date site would pass for pictures of the files here.
    if (running && running.hash !== await fixtureHash(name)) {
      throw new Error('The running site is older than the files here. Restart `npm run site`, then take the pictures again.');
    }
    if (!running) console.log('The site isn’t running. Starting it for these pictures…');
    site = running ?? await startSite(name);
    ({url, credentials} = site);
  }

  // A sign-in address for each picture run: each gets a fresh browser.
  let signIns = null;
  if (values.member) {
    if (!credentials) throw new Error('--member needs a site by name: only its owner can sign a member in.');
    const admin = await connect(url, credentials);
    const {members} = await admin.request('GET', `members/?filter=${encodeURIComponent(`email:'${values.member}'`)}`);
    if (!members.length) throw new Error(`The site has no member ${values.member}`);
    signIns = [];
    for (let i = 0; i < paths.length * widths.length * schemes.length; i++) signIns.push(await admin.signInUrl(members[0].id));
  }

  const shown = relative(root, out).startsWith('..') ? out : relative(root, out);
  const job = {url, paths, widths, schemes, actions: values.do, full: values.full, signIns, who: values.member?.split('@')[0] ?? 'visitor', shown: shown.replaceAll('\\', '/')};
  return playwright(['node', 'tests/site/capture.mjs'], site && [site], {env: {SHOTS_JOB: JSON.stringify(job)}, mounts: [[out, '/out']]});
}

let code = 1;
try {
  code = await main();
} catch (error) {
  if (!stopping) console.error(error.message);
} finally {
  await removeAll();
}
process.exit(code);
