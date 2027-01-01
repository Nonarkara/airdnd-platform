#!/bin/bash
# publish_snapshot.sh — keep https://sabaisabai-airdnd.pages.dev within minutes
# of the Telegram intake, at $0.
#
# Run every few minutes by the M3 LaunchAgent org.nonarkara.airdnd-publish
# (see scripts/launchd/). Each run:
#   1. fast-forwards the deploy checkout to origin/main (code changes ship too)
#   2. brings the intake's own checkout to the same revision
#   3. opens new Google Maps links, files another slice of old photos
#   4. rebuilds public/data.json + feed.json from local Postgres
#   5. recomputes the statistics from the archive (research files once a day)
#   6. exits quietly if nothing changed and the live site is still this build
#   7. publishes newly referenced photos to airdnd-media (pruning any it cannot serve)
#   8. builds behind guard:no-supabase and deploys with wrangler (Direct Upload)
# To stop publishing for a while (after rolling the site back by hand, say):
#   touch "$AIRDND_STATE_DIR/publish.paused"     and delete it to go on
# Deploys are spaced at least MIN_DEPLOY_INTERVAL seconds apart (default 600).
set -uo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

REPO="${AIRDND_DEPLOY_DIR:-/Volumes/Data/AirDnD/deploy/airdnd-platform}"
STATE_DIR="${AIRDND_STATE_DIR:-/Volumes/Data/AirDnD/state}"
LOG_DIR="${AIRDND_LOG_DIR:-/Volumes/Data/AirDnD/logs}"
MIN_DEPLOY_INTERVAL="${MIN_DEPLOY_INTERVAL:-600}"
SITE_URL="https://sabaisabai-airdnd.pages.dev"
mkdir -p "$STATE_DIR" "$LOG_DIR"
log() { echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] $*"; }

LOCK="$STATE_DIR/publish.lock"
# A lock is abandoned only when its publisher is gone: a slow run may well pass
# 30 minutes, and a second one would build into the same folder.
holder_alive() { local pid; pid=$(cat "$LOCK/pid" 2>/dev/null) && ps -p "$pid" -o command= 2>/dev/null | grep -q publish_snapshot; }
if ! mkdir "$LOCK" 2>/dev/null; then
  if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +30 2>/dev/null)" ] && ! holder_alive; then rm -rf "$LOCK"; mkdir "$LOCK"; else exit 0; fi
fi
echo $$ > "$LOCK/pid"
trap 'rm -rf "$LOCK"' EXIT

# Every run past the rate limit reports to the watchdog, which alerts the
# owner's Telegram on repeated failure, stale content or a silent intake.
watch() { node "$REPO/scripts/ops_watch.mjs" --event "$1" ${2:+--detail "$2"} >> "$LOG_DIR/ops-watch.log" 2>&1; }
fail() { log "$1"; watch fail "$1"; exit 1; }

# First, and even when paused: the intake needs the database too.
[ -f "$REPO/scripts/db_guard.sh" ] && { bash "$REPO/scripts/db_guard.sh" >> "$LOG_DIR/db-guard.log" 2>&1 || log "warn: database not answering (see db-guard.log)"; }

now=$(date +%s)
RECEIPT="$STATE_DIR/verified_release"
read -r last last_revision last_hash 2>/dev/null < "$RECEIPT" || {
  last=0
  last_revision=
  last_hash=
}
if [ $((now - last)) -lt "$MIN_DEPLOY_INTERVAL" ]; then exit 0; fi
# The watchdog still runs, so a forgotten pause turns into a "listings are old" alert.
if [ -f "$STATE_DIR/publish.paused" ]; then watch unchanged; exit 0; fi

cd "$REPO" || { log "deploy dir missing: $REPO"; exit 1; }
# Put back every file this job rewrites, one path at a time: given one path git
# does not know, a single checkout restores nothing, and then the update below fails.
for path in data.json feed.json feed_meta.json funnel.json data research.json patterns.json sociology.json; do
  git checkout -q -- "public/$path" 2>/dev/null
done
before=$(git rev-parse HEAD)
git fetch -q origin main && git merge -q --ff-only origin/main || fail "could not fast-forward to origin/main"
after=$(git rev-parse HEAD)
# Reinstall when dependencies changed, or when the install is incomplete:
# Oct 2026 node_modules lost `dotenv` and `vite` and every run failed for 11
# days. --include=dev because the build tools are devDependencies and a
# NODE_ENV=production in the job's environment would otherwise skip them.
install_ok() { node -e "require.resolve('dotenv');require.resolve('vite/package.json')" >/dev/null 2>&1; }
if ! install_ok || ! git diff --quiet "$before" "$after" -- package-lock.json; then
  log "dependencies changed or incomplete ($before -> $after) — npm ci"
  npm ci --include=dev --no-audit --no-fund --ignore-scripts > "$LOG_DIR/publish-npm-ci.log" 2>&1 || fail "npm ci failed (see publish-npm-ci.log)"
  install_ok || fail "npm ci finished but dotenv/vite are still missing (see publish-npm-ci.log)"
fi

# The intake runs from its own checkout. Nothing used to update it, so fixes to
# the scraper never reached the job that needed them.
bash scripts/update_intake.sh "$after" >> "$LOG_DIR/intake-update.log" 2>&1 || log "warn: intake checkout not updated (see intake-update.log)"

# Each step is short and picks up where it stopped; neither blocks a release.
node scripts/resolve_map_links.js >> "$LOG_DIR/publish-refresh.log" 2>&1 || log "warn: map links not opened this run"
# Filing is the one step that writes to the database, so it drops the read-only
# setting the release job runs with. It only fills the photo library, ends early
# once there is nothing left, and is kept short where the job runs often, so a
# long filing run never delays new listings.
env -u PGOPTIONS node scripts/build_photo_library.js --seconds "${PHOTO_FILING_SECONDS:-600}" >> "$LOG_DIR/publish-photos.log" 2>&1 || log "warn: photo library step failed (see publish-photos.log)"

node scripts/refresh_public_snapshot.js > "$LOG_DIR/publish-refresh.log" 2>&1 || fail "snapshot refresh failed (see publish-refresh.log)"
node scripts/refresh_feed_snapshot.js >> "$LOG_DIR/publish-refresh.log" 2>&1 || log "warn: feed refresh failed — keeping previous feed.json"

# Statistics. A failed build never blocks a release: the last good files are
# kept in the state folder and carry their own dates.
STATS="$STATE_DIR/stats"
mkdir -p "$STATS"
if node scripts/build_market_stats.js >> "$LOG_DIR/publish-stats.log" 2>&1; then
  cp public/data/market.json "$STATS/market.json"
else
  log "warn: market statistics failed — keeping the previous figures (see publish-stats.log)"
fi
# Once a day, and at once when a release changes what these scripts write.
if [ -z "$(find "$STATS/research.stamp" -mmin -1440 -newer scripts/compute_research.js -newer scripts/compute_patterns.js -newer scripts/compute_sociology.js 2>/dev/null)" ]; then
  # Stamped first: a failing daily job retries tomorrow, not every two minutes.
  touch "$STATS/research.stamp"
  for name in research patterns sociology; do
    if node "scripts/compute_$name.js" >> "$LOG_DIR/publish-stats.log" 2>&1; then
      cp "public/$name.json" "$STATS/$name.json"
    else
      log "warn: compute_$name failed — keeping the previous file (see publish-stats.log)"
    fi
  done
fi
[ -f "$STATS/market.json" ] && cp "$STATS/market.json" public/data/market.json
for name in research patterns sociology; do
  [ -f "$STATS/$name.json" ] && cp "$STATS/$name.json" "public/$name.json"
done

content_hash=$( (cat public/data.json; node -e "process.stdout.write(JSON.stringify(require('./public/feed.json')))" ) | shasum -a 256 | cut -d' ' -f1)
# "Already published" is only true if the live site still serves this build.
# Two misses in a row, because one can be the network.
live_is_ours() { node scripts/verify_live_build.js "$SITE_URL" "$STATE_DIR/live_entry" >> "$LOG_DIR/publish-deploy.log" 2>&1; }
if [ "$content_hash" = "$last_hash" ] && [ "$last_revision" = "$after" ]; then
  if live_is_ours || { sleep 20; live_is_ours; }; then
    watch unchanged
    exit 0
  fi
  log "the live site is not the build of $after — publishing it again"
  watch replaced
fi
latest=$(node -e "const d=require('./public/data.json');console.log(d.map(x=>x.postedAt||x.updatedAt||'').sort().pop())")
log "new content (latest listing $latest) — publishing"

node scripts/sync_media.js --prune-snapshots >> "$LOG_DIR/publish-media.log" 2>&1 || fail "media sync failed (see publish-media.log)"
npm run build > "$LOG_DIR/publish-build.log" 2>&1 || fail "build failed (see publish-build.log)"
# The Studio's own monitor reads this file to see which build is live and how old its data is.
node -e 'require("fs").writeFileSync("dist/release.json",JSON.stringify({frontendVersion:process.argv[1].slice(0,7),asOf:new Date().toISOString(),directory:require("./public/data.json").length})+"\n")' "$after" \
  || fail "could not write release.json"
node scripts/guard_no_supabase.js --dist >> "$LOG_DIR/publish-build.log" 2>&1 || fail "guard refused dist"
npx wrangler pages deploy dist --project-name sabaisabai-airdnd --branch main \
  --commit-hash "$after" --commit-message "auto snapshot $latest" >> "$LOG_DIR/publish-deploy.log" 2>&1 \
  || fail "wrangler deploy failed (see publish-deploy.log)"

verified=false
for attempt in 1 2 3 4; do
  if node scripts/verify_published_snapshot.js dist "$SITE_URL" >> "$LOG_DIR/publish-deploy.log" 2>&1; then
    verified=true
    break
  fi
  if [ "$attempt" -lt 4 ]; then sleep 10; fi
done
[ "$verified" = true ] || fail "live verification failed for $after (see publish-deploy.log)"

node scripts/verify_live_build.js --record dist "$STATE_DIR/live_entry"
printf '%s %s %s\n' "$(date +%s)" "$after" "$content_hash" > "$RECEIPT.tmp" &&
  mv "$RECEIPT.tmp" "$RECEIPT" || fail "could not save verified release"
log "deployed and verified $after · latest listing $latest"
watch ok
