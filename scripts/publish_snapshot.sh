#!/bin/bash
# publish_snapshot.sh — keep https://sabaisabai-airdnd.pages.dev within minutes
# of the Telegram intake, at $0.
#
# Run every few minutes by the M3 LaunchAgent org.nonarkara.airdnd-publish
# (see scripts/launchd/). Each run:
#   1. fast-forwards the deploy checkout to origin/main (code changes ship too)
#   2. rebuilds public/data.json + feed.json from local Postgres
#      (+ the Firestore delta while the cloud intake still writes there)
#   3. recomputes the statistics from the archive (research files once a day)
#   4. exits quietly if the listings/feed content did not change
#   5. publishes newly referenced photos to airdnd-media (pruning any it cannot serve)
#   6. builds behind guard:no-supabase and deploys with wrangler (Direct Upload)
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
if ! mkdir "$LOCK" 2>/dev/null; then
  if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then rm -rf "$LOCK"; mkdir "$LOCK"; else exit 0; fi
fi
trap 'rm -rf "$LOCK"' EXIT

# Every run past the rate limit reports to the watchdog, which alerts the
# owner's Telegram on repeated failure, stale content or a silent intake.
watch() { node "$REPO/scripts/ops_watch.mjs" --event "$1" ${2:+--detail "$2"} >> "$LOG_DIR/ops-watch.log" 2>&1; }
fail() { log "$1"; watch fail "$1"; exit 1; }

now=$(date +%s)
RECEIPT="$STATE_DIR/verified_release"
read -r last last_revision last_hash 2>/dev/null < "$RECEIPT" || {
  last=0
  last_revision=
  last_hash=
}
if [ $((now - last)) -lt "$MIN_DEPLOY_INTERVAL" ]; then exit 0; fi

cd "$REPO" || { log "deploy dir missing: $REPO"; exit 1; }
git checkout -q -- public/data.json public/feed.json public/feed_meta.json public/funnel.json public/data/market.json public/research.json public/patterns.json public/sociology.json public/data/place_photos public/data/place_photos_index.json 2>/dev/null
git clean -fdq -- public/data/place_photos 2>/dev/null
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

node scripts/refresh_public_snapshot.js > "$LOG_DIR/publish-refresh.log" 2>&1 || fail "snapshot refresh failed (see publish-refresh.log)"
node scripts/refresh_feed_snapshot.js >> "$LOG_DIR/publish-refresh.log" 2>&1 || log "warn: feed refresh failed — keeping previous feed.json"
if ! node scripts/build_place_photos.js >> "$LOG_DIR/publish-refresh.log" 2>&1 \
  || node -e "process.exit(require('./public/data/place_photos_index.json').meta?.degraded ? 0 : 1)"; then
  log "warn: place galleries failed — keeping committed shards"
  git clean -fdq -- public/data/place_photos 2>/dev/null
  git checkout -q -- public/data/place_photos public/data/place_photos_index.json
fi

# Statistics. A failed build never blocks a release: the last good files are
# kept in the state folder and carry their own dates.
STATS="$STATE_DIR/stats"
mkdir -p "$STATS"
if node scripts/build_market_stats.js >> "$LOG_DIR/publish-stats.log" 2>&1; then
  cp public/data/market.json "$STATS/market.json"
else
  log "warn: market statistics failed — keeping the previous figures (see publish-stats.log)"
fi
if [ -z "$(find "$STATS/research.stamp" -mmin -1440 2>/dev/null)" ]; then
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

content_hash=$( (cat public/data.json; node -e "const f=require('./public/feed.json');const g=require('./public/data/place_photos_index.json');delete g.meta.generatedAt;process.stdout.write(JSON.stringify([f,g]))" ) | shasum -a 256 | cut -d' ' -f1)
if [ "$content_hash" = "$last_hash" ] && [ "$last_revision" = "$after" ]; then
  watch unchanged
  exit 0
fi
latest=$(node -e "const d=require('./public/data.json');console.log(d.map(x=>x.postedAt||x.updatedAt||'').sort().pop())")
log "new content (latest listing $latest) — publishing"

node scripts/sync_media.js --prune-snapshots >> "$LOG_DIR/publish-media.log" 2>&1 || fail "media sync failed (see publish-media.log)"
npm run build > "$LOG_DIR/publish-build.log" 2>&1 || fail "build failed (see publish-build.log)"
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

printf '%s %s %s\n' "$(date +%s)" "$after" "$content_hash" > "$RECEIPT.tmp" &&
  mv "$RECEIPT.tmp" "$RECEIPT" || fail "could not save verified release"
log "deployed and verified $after · latest listing $latest"
watch ok
