# Studio runbook

Written 1 Jan 2027. The Studio is the only home of this system.

## The chain

Telegram channels → intake (`org.nonarkara.airdnd-intake`) → PostgreSQL on port
5432 and photos on the Data drive → publisher (`org.nonarkara.airdnd-release`,
from `deploy/release-20261225`) → Cloudflare Pages.

## What broke before, and what now covers it

| Outage | Cause | Now |
|---|---|---|
| 11 Oct | a Telegram call hung | each intake cycle has a time limit |
| 17–28 Oct | packages missing from the deploy folder | the publisher reinstalls them |
| 31 Dec | stale `postmaster.pid` after a reboot | `scripts/db_guard.sh`, run first by every publish |

## To do once on the Studio

1. Take the new publisher (every 10 minutes instead of 3 hours):
   ```
   D=/Volumes/Data/AirDnD/deploy/release-20261225/site
   git -C "$D" pull --ff-only && bash "$D/scripts/install_auto_publish.sh"
   ```
2. Confirm the guard watches the right database folder:
   ```
   bash "$D/scripts/db_guard.sh" --where
   ```
   It must print `port 5432: <folder>`. If it does not, set `DB_GUARD_DATA_DIRS`
   to that folder in the publisher's job.
3. Check the outage of 31 Dec left no hole. The intake pages back after an
   outage only so far. Count stored messages per channel per day around it; if a
   channel has a hole, `node scripts/backfill_local.js --since … --until …
   --dry-run` shows what Telegram still holds.
4. Keep hand edits out of the release folder: one changed tracked file stops it
   from taking updates. Commit fixes and notes to GitHub instead, including the
   intake wrapper, which exists nowhere else.

## What comes through

`state/ledger/intake.csv` in the release folder: every day, channel and kind,
with how many messages had new words, repeated ones, or had none. Nothing is
deleted from the database. The site's Findings page shows the last 30 days.
