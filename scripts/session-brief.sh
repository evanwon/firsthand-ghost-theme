#!/usr/bin/env bash
# Printed at the start of a Claude Code session: the open issues and pull requests.
cd "$(dirname "$0")/.." || exit 0

node scripts/turn-on-hooks.mjs

# Anybody can open one here, and Claude reads what this prints. So only the owner's and this repository's bots' titles are
# shown, and the others are counted.
list() {
  gh "$1" list --limit 100 --json number,title,author --jq '
    (["evanwon", "app/dependabot", "app/github-actions"]) as $known
    | map(select(.author.login | IN($known[]))) as $ours
    | ($ours[] | "  #\(.number) \(.title)"),
      (length - ($ours | length) | select(. > 0) | "  and \(.) by other people, not shown")' 2>/dev/null || echo "  GitHub could not be reached."
}

echo "Open issues:"
list issue
echo
echo "Open pull requests:"
list pr
exit 0
