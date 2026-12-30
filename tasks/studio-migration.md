# Moving to the Studio, removing from the M3 and M5L

Written 27 Dec 2026.

**Dropped by the owner on 30 Dec 2026.** The Studio is the only home and nothing
is copied from the M3 or M5L. The one thing that still matters: a job left running
on an old Mac could disrupt the Studio (step 4).

The original notes: Do the steps in order. Nothing is deleted before step 4.

## 1. Rescue what only exists on each Mac (run on the M3, then the M5L)

```
curl -fsSLO https://raw.githubusercontent.com/Nonarkara/airdnd-platform/main/scripts/rescue_before_removal.sh
bash rescue_before_removal.sh
```

It reads only. It writes `airdnd-rescue-<mac>-<date>` on the Desktop: every
branch and commit, stashes, uncommitted and new files, `.env` and session
files, the local database if one is running. Photos are listed, not copied.
It must end with `RESCUE COMPLETE`. AirDrop the folder to the Studio. It holds
secrets: never put it in a cloud folder or on GitHub (the repository is public).

## 2. Get the code on the Studio

```
cd /Volumes/Data/Projects/airdnd-platform   # the existing checkout
git status                                  # anything listed: rescue it first (step 1 script)
git fetch --all --prune && git checkout main && git pull --ff-only
npm ci
```

All branches arrive with `git fetch`; `git branch -r` lists them.

## 3. Confirm the Studio holds the data

- The database: the Studio's publisher reads it read-only, and the notes of
  26 Dec say the regular publisher is paused **until the database move is
  done**. Do not touch the M3's database until that move is confirmed.
- The photos under `AirDnD/photos` on the Data drive.
- The intake starts through a wrapper that is **not in this repository**. Run
  the step 1 script on the Studio too, so one copy of that code exists.
- The newest listing on the live site is from today.

## 4. Remove from the M3 and M5L

Stop the jobs first. Two Macs on one Telegram session revoke it, and an old
publisher would overwrite the site with old data.

```
for j in ~/Library/LaunchAgents/*airdnd*.plist ~/Library/LaunchAgents/*sabai*.plist; do
  [ -f "$j" ] && launchctl bootout gui/$(id -u) "$j" 2>/dev/null; [ -f "$j" ] && mv "$j" "$j.off"
done
launchctl list | grep -iE 'airdnd|sabai' || echo "none left"
```

Then delete the folders named in the rescue `REPORT.txt`, and sign out of
Cloudflare on that Mac (`npx wrangler logout`).

## Not upgraded

- `node-telegram-bot-api` stays on 0.67: version 2 is a rewrite, so
  `scripts/telegram_bot.js` needs porting.
- `telegram` (GramJS) pulls an old HTML parser with a high advisory; its
  suggested "fix" is a downgrade.
