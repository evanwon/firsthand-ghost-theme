// Runs a command in the Playwright container, where each site is then at the address it has on this computer:
//   node tests/site/forward.mjs <port>=<the Ghost container's address> … -- <command>
import {spawn} from 'node:child_process';
import {connect, createServer} from 'node:net';

const args = process.argv.slice(2);
const split = args.indexOf('--');

for (const [port, address] of args.slice(0, split).map(site => site.split('='))) {
  createServer({noDelay: true}, browser => {
    const ghost = connect({host: address, port: 2368, noDelay: true});
    browser.pipe(ghost).pipe(browser);
    // Whichever side ends suddenly, the other then does, too.
    for (const [one, other] of [[browser, ghost], [ghost, browser]]) one.on('error', () => {}).on('close', () => other.destroy());
  }).listen(port, '127.0.0.1');
}

const [command, ...rest] = args.slice(split + 1);
spawn(command, rest, {stdio: 'inherit'}).on('close', code => process.exit(code ?? 1));
