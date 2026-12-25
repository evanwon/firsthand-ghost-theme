// Puts the version that a release sends to Ghost in theme/, for .github/workflows/release.yml. It changes the files there, so
// try it in a clone, on a branch called main:
//   GITHUB_REF=refs/heads/main GITHUB_RUN_NUMBER=12 VERSION=main node scripts/prepare-release.mjs
//
// VERSION is what a person typed: `main`, or the tag of an earlier release. Main becomes a new version, 1.0.<run number>. An
// earlier release keeps the number it had, because it is the same theme: Ghost Admin then shows which one is live.
import {execFileSync} from 'node:child_process';
import {appendFileSync, readFileSync, writeFileSync} from 'node:fs';

const {VERSION = '', GITHUB_REF, GITHUB_RUN_NUMBER, GITHUB_OUTPUT} = process.env;

// No shell is involved, so nothing in VERSION can run.
const git = (...args) => execFileSync('git', args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
/** The commit of a tag, or an empty string if there is no such tag among those that `args` select. */
const tagged = (tag, ...args) => git('for-each-ref', '--format=%(if)%(*objectname)%(then)%(*objectname)%(else)%(objectname)%(end)', ...args, `refs/tags/${tag}`);

try {
  const {version, commit, isNew} = choose();
  // Also removes files that the version didn't have.
  if (!isNew) git('restore', `--source=${commit}`, '--', 'theme');
  const theme = JSON.parse(readFileSync('theme/package.json', 'utf8'));
  writeFileSync('theme/package.json', `${JSON.stringify({...theme, version}, null, 2)}\n`);
  console.log(`Version ${version} is the theme of commit ${commit}${isNew ? '' : ', released before'}.`);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `version=${version}\ncommit=${commit}\nnew=${isNew}\n`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

function choose() {
  // GitHub lets a person start the workflow on any branch, and HEAD is then that branch.
  if (GITHUB_REF !== 'refs/heads/main') throw new Error('Start the release on the branch main.');

  if (VERSION === 'main') {
    if (!/^[1-9]\d*$/.test(GITHUB_RUN_NUMBER)) throw new Error('GITHUB_RUN_NUMBER is not a number.');
    const version = `1.0.${GITHUB_RUN_NUMBER}`;
    const commit = git('rev-parse', 'HEAD');
    const existing = tagged(`v${version}`);
    // Someone made the tag by hand, or GitHub counts from 1 again, as it does when the workflow's file gets another name.
    if (existing && existing !== commit) throw new Error(`v${version} is already the tag of another commit, ${existing}.`);
    // The tag is there when a run that was released is run again.
    return {version, commit, isNew: !existing};
  }

  if (!/^v\d+\.\d+\.\d+$/.test(VERSION)) throw new Error(`${JSON.stringify(VERSION)} is neither main nor a release's tag, such as v1.0.12.`);
  const commit = tagged(VERSION);
  if (!commit) throw new Error(`There is no tag ${VERSION}.`);
  // Anyone who can push a branch can also push a tag, but what gets the Ghost key's trust has been on main.
  if (!tagged(VERSION, '--merged=HEAD')) throw new Error(`The commit of ${VERSION} is not on main.`);
  return {version: VERSION.slice(1), commit, isNew: false};
}
