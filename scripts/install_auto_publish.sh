#!/bin/bash
# Publishes the site from the Studio every ten minutes, reading the database only.
# Run once on the Studio. It adds its own LaunchAgent and leaves the intake, the
# paused org.nonarkara.airdnd-publish job and the database as they are.
#
#   pause:  touch  <release>/state/publish.paused
#   resume: rm     <release>/state/publish.paused
set -u
ROOT="${AIRDND_ROOT:-/Volumes/Data/AirDnD}"
D="$ROOT/deploy/release-20261225"
NODE_BIN="${NODE_BIN:-/opt/homebrew/bin/node}"
LABEL=org.nonarkara.airdnd-release
AGENTS="$HOME/Library/LaunchAgents"
PLIST="$AGENTS/$LABEL.plist"
LOG="$HOME/Library/Logs/airdnd/release.log"
stop() { echo "$1. Nothing was changed."; exit 1; }

[ -f "$D/site/scripts/publish_snapshot.sh" ] || stop "No release folder at $D (this is not the Studio)"
[ -x "$NODE_BIN" ] || stop "No node at $NODE_BIN"
account=$("$NODE_BIN" -p "require('$ROOT/media-build/.wrangler/cache/wrangler-account.json').account.id" 2>/dev/null)
[ -n "$account" ] || stop "No remembered Cloudflare account"

# The alerts watch the intake that is really running, wherever its job says it is.
intake=$(plutil -extract EnvironmentVariables.AIRDND_INTAKE_DIR raw -o - "$AGENTS/org.nonarkara.airdnd-intake.plist" 2>/dev/null) || intake=
watch_intake=
if [ -n "$intake" ]; then
  watch_intake="<key>INTAKE_LOG</key><string>$intake/runtime/logs/intake.log</string>
    <key>AIRDND_ENV_FILE</key><string>$intake/.env</string>"
fi

mkdir -p "$AGENTS" "${LOG%/*}"
# Started through node: macOS already lets it read the Data drive, as the intake does.
cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE_BIN</string>
    <string>-e</string>
    <string>process.exit(require('child_process').spawnSync('/bin/bash',[process.env.AIRDND_DEPLOY_DIR+'/scripts/publish_snapshot.sh'],{stdio:'inherit'}).status ?? 1)</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>${NODE_BIN%/*}:/opt/homebrew/opt/postgresql@17/bin:/usr/local/bin:/usr/bin:/bin</string>
    <key>AIRDND_DEPLOY_DIR</key><string>$D/site</string>
    <key>AIRDND_STATE_DIR</key><string>$D/state</string>
    <key>AIRDND_LOG_DIR</key><string>$D/logs</string>
    <key>MEDIA_BUILD_DIR</key><string>$D/media</string>
    <key>AIRDND_INTAKE_DIR</key><string>$D/none</string>
    <key>DATABASE_URL</key><string>postgresql://localhost:5432/airdnd</string>
    <key>PGOPTIONS</key><string>-c default_transaction_read_only=on</string>
    <key>PHOTO_FILING_SECONDS</key><string>60</string>
    <key>CLOUDFLARE_ACCOUNT_ID</key><string>$account</string>
    $watch_intake
  </dict>
  <key>StartInterval</key><integer>600</integer>
  <key>RunAtLoad</key><true/>
  <key>Nice</key><integer>5</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST

target="gui/$(id -u)"
launchctl bootout "$target/$LABEL" 2>/dev/null
launchctl enable "$target/$LABEL" 2>/dev/null
launchctl bootstrap "$target" "$PLIST" || { echo "macOS would not load the job. Paste this whole output to Claude."; exit 1; }

echo "Automatic publishing is on: every 10 minutes, and once right now."
envfile="$intake/.env"
if [ -n "$intake" ] && grep -q '^TELEGRAM_BOT_TOKEN=.' "$envfile" 2>/dev/null && grep -q '^TELEGRAM_NOTIFY_CHAT_ID=.' "$envfile"; then
  echo "Failure alerts: to your Telegram."
else
  echo "Failure alerts: written to $D/state/alerts.log only (no Telegram chat set)."
fi
asleep=$(pmset -g 2>/dev/null | awk '$1=="sleep"{print $2}')
if [ -n "$asleep" ] && [ "$asleep" != 0 ]; then echo "Warning: this Mac sleeps after $asleep minutes idle. Nothing publishes while it sleeps."; fi
echo "Pause it with: touch $D/state/publish.paused"
