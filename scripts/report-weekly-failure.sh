#!/usr/bin/env bash
# Writes on GitHub that the weekly check (.github/workflows/check.yml) failed: as a comment on the open issue about it, or
# as a new issue. Needs GH_TOKEN, GH_REPO, GHOST_IMAGE and RUN_URL.
set -euo pipefail
title="Weekly check failed"

body="The check failed with \`$GHOST_IMAGE\` and the newest gscan: $RUN_URL

To repeat it on your own computer:

- The tests: download that image again with \`docker pull\`, then run \`GHOST_IMAGE=$GHOST_IMAGE npm test\`.
- gscan: run \`npm install --no-save --min-release-age=7 gscan@latest\`, then \`npm run lint:theme\`. Afterwards, \`npm install\` brings the usual version back.

Close this issue when a check has passed: that doesn't happen by itself."

# A list, not a search: GitHub's search finds a new issue only after a while.
issue=$(gh issue list --state open --limit 1000 --json number,title --jq "map(select(.title == \"$title\"))[0].number // empty")
if [ -n "$issue" ]; then
  gh issue comment "$issue" --body "$body"
else
  gh issue create --title "$title" --body "$body"
fi
