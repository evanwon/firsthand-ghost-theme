// Has git run the hooks in scripts/hooks/. `npm ci` and the start of a Claude Code session run this.
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';

// Not in a copy without a repository, which may be inside one of something else.
if (existsSync('.git')) spawnSync('git', ['config', 'core.hooksPath', 'scripts/hooks'], {stdio: 'inherit'});
