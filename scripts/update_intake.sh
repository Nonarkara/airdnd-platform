#!/bin/bash
# Bring the intake's checkout to the published revision and restart the intake
# if its code changed. Called by publish_snapshot.sh; safe to run by hand.
#
# Local code edits, another branch or local commits stop the update with a
# message, and the intake keeps running on what it has. Only the generated
# files under public/ are put back, because the intake rewrites them itself.
#
# Packages are installed beside the checkout and swapped in, so an interrupted
# install never leaves the intake without them. $STATE/intake_revision records
# what the intake was last restarted on; until it matches, every run tries again.
set -uo pipefail
INTAKE="${AIRDND_INTAKE_DIR:-/Volumes/Data/AirDnD/intake/airdnd-platform}"
STATE_DIR="${AIRDND_STATE_DIR:-/Volumes/Data/AirDnD/state}"
LABEL="org.nonarkara.airdnd-intake"
BEHIND="$STATE_DIR/intake_behind"      # present while updates fail; ops_watch.mjs reads it
RUNNING="$STATE_DIR/intake_revision"
say() { echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] $*"; }
stop() { say "$1"; [ -f "$BEHIND" ] || echo "$1" > "$BEHIND"; exit 1; }

# On the Studio the intake job starts through a wrapper and its own code, which is
# not in this repository. A job that does not run our scraper is not ours to touch.
job=$(launchctl print "gui/$(id -u)/$LABEL" 2>/dev/null)
if [ -n "$job" ] && [[ "$job" != *scripts/telegram_scraper.js* ]]; then
  rm -f "$BEHIND"; say "the intake job runs something else; leaving it alone"; exit 0
fi

[ -d "$INTAKE/.git" ] || { say "no intake checkout at $INTAKE"; exit 0; }
mkdir -p "$STATE_DIR"
cd "$INTAKE" || exit 1
branch=$(git rev-parse --abbrev-ref HEAD)
[ "$branch" = main ] || stop "intake checkout is on '$branch', not main"
git fetch -q origin main || stop "could not reach origin"
target=$(git rev-parse --verify -q "${1:-origin/main}^{commit}") || stop "unknown revision ${1:-origin/main}"
before=$(git rev-parse HEAD)
running=$(cat "$RUNNING" 2>/dev/null)
if [ "$before" = "$target" ] && [ "$running" = "$target" ]; then rm -f "$BEHIND"; exit 0; fi

code="scripts src/lib package.json package-lock.json"
# shellcheck disable=SC2086
git diff --quiet HEAD -- $code || stop "intake checkout has local code edits"
git merge-base --is-ancestor "$before" "$target" || stop "intake checkout has commits that are not on main"

# Install first: until this succeeds nothing about the running intake changes.
want=$(git rev-parse "$target:package-lock.json")
if [ "$(cat node_modules/.airdnd-lock 2>/dev/null)" != "$want" ]; then
  stage="$(dirname "$INTAKE")/.intake-install"
  rm -rf "$stage"; mkdir -p "$stage"
  git show "$target:package.json" > "$stage/package.json"
  git show "$target:package-lock.json" > "$stage/package-lock.json"
  (cd "$stage" && npm ci --include=dev --no-audit --no-fund --ignore-scripts) || { rm -rf "$stage"; stop "npm ci failed"; }
  [ -d "$stage/node_modules/dotenv" ] || { rm -rf "$stage"; stop "npm ci finished without dotenv"; }
  echo "$want" > "$stage/node_modules/.airdnd-lock"
  [ ! -d node_modules ] || mv node_modules "$stage/previous" || stop "could not swap packages"
  mv "$stage/node_modules" node_modules || { mv "$stage/previous" node_modules; stop "could not swap packages"; }
  rm -rf "$stage"
fi

for file in data.json feed.json feed_meta.json funnel.json data/market.json research.json patterns.json sociology.json; do
  git checkout -q -- "public/$file" 2>/dev/null
done
git merge -q --ff-only "$target" || stop "intake checkout cannot fast-forward"
node --check scripts/telegram_scraper.js || { git reset -q --keep "$before"; stop "the new scraper does not parse"; }

# shellcheck disable=SC2086
if [ -n "$running" ] && git diff --quiet "$running" "$target" -- $code 2>/dev/null; then
  say "updated to $(git rev-parse --short HEAD), no intake code changed"
else
  launchctl kickstart -k "gui/$(id -u)/$LABEL" || stop "updated to $(git rev-parse --short HEAD) but the intake could not be restarted"
  say "intake restarted on $(git rev-parse --short HEAD)"
fi
echo "$target" > "$RUNNING"
rm -f "$BEHIND"
