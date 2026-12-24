// Every docker command goes through here, because on Windows Docker runs inside WSL.
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';

const windows = process.platform === 'win32';

export const root = resolve(import.meta.dirname, '../..');
export const PLAYWRIGHT_IMAGE = 'mcr.microsoft.com/playwright:v1.66.1-noble';

export function hostPath(path) {
  if (!windows) return resolve(path);
  return resolve(path).replace(/^([A-Za-z]):/, (match, drive) => `/mnt/${drive.toLowerCase()}`).replaceAll('\\', '/');
}

export function docker(args, opts) {
  return windows ? spawn('wsl.exe', ['-e', 'docker', ...args], opts) : spawn('docker', args, opts);
}

export function exited(child) {
  return new Promise((done, fail) => {
    if (child.exitCode !== null) return done(child.exitCode);
    child.once('error', fail);
    child.once('exit', code => done(code ?? 1));
  });
}

/** Downloads an image on first use, with Docker's own progress, so it doesn't count against a startup timeout. */
export async function ensureImage(image) {
  if (await exited(docker(['image', 'inspect', image], {stdio: 'ignore'})) === 0) return;
  if (await exited(docker(['pull', image], {stdio: 'inherit'})) !== 0) throw new Error(`Could not download ${image}`);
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
 * Runs a command in the Playwright container, against sites on this computer.
 * The repository is at /repo. Returns the exit code.
 */
export async function playwright(command, {env = {}, mounts = []} = {}) {
  await ensureImage(PLAYWRIGHT_IMAGE);
  const container = `firsthand-playwright-${process.pid}`;
  const user = windows ? [] : ['--user', `${process.getuid()}:${process.getgid()}`, '-e', 'HOME=/tmp'];
  track(container);
  try {
    return await exited(docker([
      'run', '--rm', '--init', '--ipc=host', '--network', 'host', '--name', container, ...user,
      '-v', `${hostPath(root)}:/repo`, '-w', '/repo',
      ...mounts.flatMap(([from, to]) => ['-v', `${hostPath(from)}:${to}`]),
      ...Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]),
      PLAYWRIGHT_IMAGE, ...command
    ], {stdio: ['ignore', 'inherit', 'inherit']}));
  } finally {
    await remove(container);
  }
}
