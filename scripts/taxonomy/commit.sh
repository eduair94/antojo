#!/usr/bin/env bash
# Commits data/taxonomy and pushes it to main (used by the "Taxonomy refresh"
# workflow after each part, so a part that fails later never loses this one).
# Somebody may have pushed meanwhile: the commit is replayed on top.
# Writes pushed=true to the step's outputs when something changed.
set -euo pipefail

git add data/taxonomy
if git diff --cached --quiet; then
  echo "$1: no changes." >> "${GITHUB_STEP_SUMMARY:-/dev/stdout}"
  exit 0
fi
git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -m "$1"
for attempt in 1 2 3; do
  git fetch origin main
  git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' rebase FETCH_HEAD
  if git push origin HEAD:main; then
    echo 'pushed=true' >> "${GITHUB_OUTPUT:-/dev/stdout}"
    exit 0
  fi
  sleep $((attempt * 5))
done
echo "$1: could not push after 3 attempts." >&2
exit 1
