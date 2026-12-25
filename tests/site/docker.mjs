// Every docker command goes through here, because on Windows Docker runs inside WSL.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const windows = process.platform === 'win32';

export const root = resolve(import.meta.dirname, '../..');
// The browsers in the image have to be those of the installed Playwright, which Dependabot updates.
export const PLAYWRIGHT_IMAGE = `mcr.microsoft.com/playwright:v${createRequire(import.meta.url)('@playwright/test/package.json').version}-noble`;

export function hostPath(path) {
  if (!windows) return resolve(path);
  return resolve(path).replace(/^([A-Za-z]):/, (match, drive) => `/mnt/${drive.toLowerCase()}`).replaceAll('\\', '/');
}

/**
 * Runs docker. On Windows its output comes through this process, because wsl.exe breaks a pipe that it is handed: in Git
 * Bash, `npm test | tail` then crashes with a segmentation fault, and even a run that passed ends with an error.
 */
export function docker(args, {stdio, ...opts}) {
  if (!windows) return spawn('docker', args, {stdio, ...opts});
  const [input, ...outputs] = typeof stdio === 'string' ? [stdio, stdio, stdio] : stdio;
  const targets = [process.stdout, process.stderr];
  const through = outputs.map((output, i) => output === 'inherit' && !targets[i].isTTY);
  const child = spawn('wsl.exe', ['-e', 'docker', ...args], {stdio: [input, ...outputs.map((output, i) => through[i] ? 'pipe' : output)], ...opts});
  through.forEach((yes, i) => yes && [child.stdout, child.stderr][i].pipe(targets[i], {end: false}));
  return child;
}

export function exited(child) {
  return new Promise((done, fail) => {
    if (child.exitCode !== null) return done(child.exitCode);
    child.once('error', fail);
    // Not 'exit', after which the last of its output may still be on its way.
    child.once('close', code => done(code ?? 1));
  });
}

/**
 * Downloads an image on first use, with Docker's own progress, so it doesn't count against a startup timeout. Returns its id,
 * which is another one once `docker pull` has brought a newer image of the same name.
 */
export async function ensureImage(image) {
  const id = async () => {
    const child = docker(['image', 'inspect', '--format', '{{.Id}}', image], {stdio: ['ignore', 'pipe', 'ignore']});
    const [output] = await Promise.all([child.stdout.setEncoding('utf8').toArray(), exited(child)]);
    return output.join('').trim();
  };
  const here = await id();
  if (here) return here;
  if (await exited(docker(['pull', image], {stdio: 'inherit'})) !== 0) throw new Error(`Could not download ${image}`);
  return id();
}

const running = new Set();

export async function remove(container) {
  // In its own process group, so a second Ctrl+C doesn't interrupt the removal.
  await exited(docker(['rm', '--force', '--volumes', container], {stdio: 'ignore', detached: !windows}));
  running.delete(container);
}

/** Marks a container as this process's to remove, however the process ends. */
export function track(container) {
  running.add(container);
}

export function untrack(container) {
  running.delete(container);
}

export async function removeAll() {
  await Promise.all([...running].map(remove));
}

// Ctrl+C on Windows also reaches the wsl.exe processes, whose sudden exit isn't worth reporting.
export let stopping = false;

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
  process.on(signal, async () => {
    stopping = true;
    await removeAll();
    process.exit(130);
  });
}

/**
 * Runs a command in the Playwright container, where these sites are at the addresses they have on this computer.
 * The repository is at /repo. Returns the exit code.
 *
 * The container has a network of its own, not this computer's: that one changes whenever any container starts or stops, and
 * Chromium then drops every request it is waiting for. Without `sites`, for an address that isn't one, it has this computer's.
 */
export async function playwright(command, sites, {env = {}, mounts = []} = {}) {
  await ensureImage(PLAYWRIGHT_IMAGE);
  const network = sites ? [] : ['--network', 'host'];
  if (sites) {
    const inspect = docker(['inspect', '--format', '{{.NetworkSettings.Networks.bridge.IPAddress}}', ...sites.map(({container}) => container)], {stdio: ['ignore', 'pipe', 'inherit']});
    const addresses = (await inspect.stdout.setEncoding('utf8').toArray()).join('').trim().split(/\s+/);
    command = ['node', 'tests/site/forward.mjs', ...sites.map(({url}, i) => `${new URL(url).port}=${addresses[i]}`), '--', ...command];
  }
  const container = `firsthand-playwright-${process.pid}`;
  const user = windows ? [] : ['--user', `${process.getuid()}:${process.getgid()}`, '-e', 'HOME=/tmp'];
  track(container);
  try {
    return await exited(docker([
      'run', '--rm', '--init', '--ipc=host', ...network, '--name', container, ...user,
      '-v', `${hostPath(root)}:/repo`, '-w', '/repo',
      ...mounts.flatMap(([from, to]) => ['-v', `${hostPath(from)}:${to}`]),
      ...Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]),
      PLAYWRIGHT_IMAGE, ...command
    ], {stdio: ['ignore', 'inherit', 'inherit']}));
  } finally {
    await remove(container);
  }
}
