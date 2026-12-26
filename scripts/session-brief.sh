#!/usr/bin/env bash
# Printed at the start of a Claude Code session: the open issues and pull requests.
cd "$(dirname "$0")/.." || exit 0

node scripts/turn-on-hooks.mjs

echo "Open issues:"
gh issue list --limit 30 2>/dev/null || echo "  GitHub could not be reached."
echo
echo "Open pull requests:"
gh pr list --limit 30 2>/dev/null || echo "  GitHub could not be reached."
exit 0
