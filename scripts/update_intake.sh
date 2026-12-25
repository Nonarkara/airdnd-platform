#!/bin/bash
# Bring the intake's checkout to the published revision and restart the intake
# if its code changed. Called by publish_snapshot.sh; safe to run by hand.
#
# It never discards anything: local edits, another branch or local commits stop
# the update with a message, and the intake keeps running on what it has.
set -uo pipefail
INTAKE="${AIRDND_INTAKE_DIR:-/Volumes/Data/AirDnD/intake/airdnd-platform}"
LABEL="org.nonarkara.airdnd-intake"
target="${1:-origin/main}"
say() { echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] $*"; }

[ -d "$INTAKE/.git" ] || { say "no intake checkout at $INTAKE"; exit 0; }
cd "$INTAKE" || exit 1
branch=$(git rev-parse --abbrev-ref HEAD)
[ "$branch" = main ] || { say "intake checkout is on '$branch', not main — left alone"; exit 1; }
git fetch -q origin main || { say "could not reach origin"; exit 1; }
before=$(git rev-parse HEAD)
[ "$before" = "$(git rev-parse "$target")" ] && exit 0

code="scripts src/lib package.json package-lock.json"
# shellcheck disable=SC2086
git diff --quiet HEAD -- $code || { say "intake checkout has local code edits — left alone"; exit 1; }
git merge -q --ff-only "$target" || { say "intake checkout cannot fast-forward to $target"; exit 1; }
# shellcheck disable=SC2086
if git diff --quiet "$before" HEAD -- $code; then say "updated to $(git rev-parse --short HEAD), no intake code changed"; exit 0; fi

if ! git diff --quiet "$before" HEAD -- package-lock.json; then
  npm ci --include=dev --no-audit --no-fund --ignore-scripts || {
    # Go back to the revision the installed packages belong to.
    say "npm ci failed — returning to $before"; git reset -q --keep "$before"; npm ci --include=dev --no-audit --no-fund --ignore-scripts; exit 1; }
fi
node --check scripts/telegram_scraper.js || { say "scraper does not parse — returning to $before"; git reset -q --keep "$before"; exit 1; }
if launchctl kickstart -k "gui/$(id -u)/$LABEL"; then say "intake restarted on $(git rev-parse --short HEAD)"
else say "intake updated to $(git rev-parse --short HEAD) but could not be restarted"; exit 1; fi
