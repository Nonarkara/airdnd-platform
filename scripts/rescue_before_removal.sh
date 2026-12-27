#!/bin/bash
# Run on a Mac BEFORE removing this project from it (M3, M5L).
# Collects everything GitHub does not have into one folder on the Desktop.
# It only reads: nothing is deleted, stopped, committed or pushed.
#
#   bash rescue_before_removal.sh
#
# The folder holds secrets (.env, sessions). Move it by AirDrop or a USB drive,
# never by email, a cloud folder or GitHub (the repository is public).
set -u
umask 077
OUT="${RESCUE_OUT:-$HOME/Desktop/airdnd-rescue-$(hostname -s)-$(date +%Y%m%d-%H%M)}"
mkdir -p "$OUT" || exit 1
REPORT="$OUT/REPORT.txt"
say() { echo "$*" | tee -a "$REPORT"; }
problems=0

say "Rescue of $(hostname -s), $(date)"
# shellcheck disable=SC2086
roots=${RESCUE_ROOTS:-"$HOME /Volumes"}
n=0
while IFS= read -r gitdir; do
  repo=$(dirname "$gitdir")
  git -C "$repo" remote -v 2>/dev/null | grep -qi 'airdnd-platform' || continue
  n=$((n + 1)); d="$OUT/clone-$n"; mkdir -p "$d"
  say ""; say "clone-$n: $repo"
  # All branches and commits, pushed or not.
  git -C "$repo" bundle create "$d/all-branches.bundle" --all >/dev/null 2>&1 \
    || { say "  FAILED to bundle the commits"; problems=1; }
  i=0
  for rev in $(git -C "$repo" stash list --format=%H 2>/dev/null); do
    i=$((i + 1)); git -C "$repo" stash show -p --binary --include-untracked "$rev" > "$d/stash-$i.patch" 2>/dev/null \
      || git -C "$repo" stash show -p --binary "$rev" > "$d/stash-$i.patch"
  done
  git -C "$repo" diff --binary HEAD > "$d/uncommitted.patch" 2>/dev/null
  # New files git has never seen, plus ignored files that cannot be rebuilt.
  list="$d/files.list"
  {
    git -C "$repo" ls-files --others --exclude-standard
    (cd "$repo" && ls -d .env .env.* credentials.json token.json google-credentials.json \
      .sabai-scraper-state.json .maps_cache.json .geocoder_cache.json data logs 2>/dev/null)
  } | grep -v -e '^node_modules/' -e '^dist' | sort -u > "$list"
  if [ -s "$list" ]; then
    tar -C "$repo" -czf "$d/files.tar.gz" -T "$list" 2>/dev/null \
      || { say "  FAILED to copy some files (see files.list)"; problems=1; }
  fi
  say "  branch $(git -C "$repo" rev-parse --abbrev-ref HEAD) at $(git -C "$repo" rev-parse --short HEAD), $i stash(es), $(wc -l < "$list" | tr -d ' ') extra file(s)"
done < <(for r in $roots; do find "$r" -maxdepth 6 -name .git -not -path '*/node_modules/*' -not -path "$OUT/*" 2>/dev/null; done | sort -u)
[ "$n" -gt 0 ] || { say "No copy of airdnd-platform found under: $roots"; problems=1; }

# The background jobs, so the Studio can see how this Mac ran them.
mkdir -p "$OUT/launchagents"
cp "$HOME"/Library/LaunchAgents/*airdnd* "$HOME"/Library/LaunchAgents/*sabai* "$OUT/launchagents/" 2>/dev/null
say ""; say "Background jobs still loaded here:"
{ launchctl list 2>/dev/null | grep -iE 'airdnd|sabai' || echo "  none"; } | tee -a "$REPORT"

# The local database, if this Mac has one.
PGDUMP=$(command -v pg_dump || ls /opt/homebrew/opt/postgresql*/bin/pg_dump 2>/dev/null | tail -1)
say ""
if [ -n "$PGDUMP" ] && "$PGDUMP" -Fc -f "$OUT/airdnd-db.dump" "${DATABASE_URL:-postgresql://localhost:5432/airdnd}" 2>>"$REPORT"; then
  say "Database saved: airdnd-db.dump ($(du -h "$OUT/airdnd-db.dump" | cut -f1))"
else
  rm -f "$OUT/airdnd-db.dump"; say "No database was saved (none running here, or pg_dump failed)."
fi

# Photos are too large to copy blind: report them so they can be moved on purpose.
say ""; say "Photo folders (NOT copied):"
for p in /Volumes/*/AirDnD/photos; do [ -d "$p" ] && say "  $(du -sh "$p" 2>/dev/null)"; done

say ""
say "Folder: $OUT ($(du -sh "$OUT" | cut -f1))"
[ "$problems" = 0 ] && say "RESCUE COMPLETE" || say "RESCUE INCOMPLETE - do not delete anything yet"
exit "$problems"
