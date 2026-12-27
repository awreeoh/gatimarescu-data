#!/usr/bin/env bash
# Publishes changes to the `data` branch without clobbering what another job published meanwhile.
# Usage: scripts/publish-data.sh "<commit message>" <command...>
# The command edits ./site, which starts as a copy of the current `data` branch. The branch is replaced by one
# commit, but only if nobody pushed since the copy was taken (--force-with-lease); otherwise it starts again.
set -e
MSG="$1"; shift
URL="https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
for attempt in 1 2 3 4 5 6; do
  rm -rf site && mkdir site
  TIP=""
  if git fetch -q origin data 2>/dev/null; then TIP=$(git rev-parse FETCH_HEAD); git archive FETCH_HEAD | tar -x -C site; fi
  "$@"
  node scripts/list-files.mjs site
  ( cd site
    git init -q -b data .
    git config user.name "prices-bot"
    git config user.email "prices-bot@users.noreply.github.com"
    git add -A
    git commit -q -m "$MSG"
    git push -q --force-with-lease="data:${TIP}" "$URL" data:data ) && exit 0
  echo "data branch changed meanwhile, trying again ($attempt)"
  sleep $((RANDOM % 10 + 5))
done
echo "could not publish" >&2
exit 1
