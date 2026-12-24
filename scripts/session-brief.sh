#!/usr/bin/env bash
# Printed at the start of a Claude Code session: what is open, and where the build stands.
cd "$(dirname "$0")/.." || exit 0

# Turn the hooks on only once there is one: git silently runs nothing from a missing folder.
[ -f scripts/hooks/pre-push ] && git config core.hooksPath scripts/hooks

echo "Open issues (in-flight work is on \"Build Firsthand version 1\"):"
gh issue list --limit 30 2>/dev/null || echo "  GitHub could not be reached."
echo
gh issue view 1 --json body,comments --jq '.body, (.comments[-1] // empty | "\nLatest comment:\n" + .body)' 2>/dev/null
exit 0
