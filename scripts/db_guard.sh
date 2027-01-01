#!/bin/bash
# db_guard.sh — bring the local PostgreSQL back after an unclean shutdown.
#
# On 31 Dec 2026 a reboot left postmaster.pid behind, and macOS had given its
# process number to an unrelated service. PostgreSQL took that as "another copy
# is running" and refused to start, so intake and publishing stopped for a day.
#
# It acts only when ALL of these are true: the database does not answer at all,
# a lock for our port exists, the process it names is not PostgreSQL, and no
# PostgreSQL process is using that data folder. The lock is renamed, not deleted.
# Safe to run at any time. Exit 0: the database answers. 1: it does not.
# `--where` only reports which data folders it watches for this port.
set -u
URL="${DATABASE_URL:-postgresql://localhost:5432/airdnd}"
PORT=$(printf '%s' "$URL" | sed -nE 's#^[a-z]+://[^/]*:([0-9]+)(/.*)?$#\1#p')
PORT="${PORT:-5432}"
WAIT="${DB_GUARD_WAIT:-60}"
AGENTS="${DB_GUARD_AGENTS:-$HOME/Library/LaunchAgents}"
SOCKET_DIR="${DB_GUARD_SOCKET_DIR:-/tmp}"
say() { echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] db_guard: $*"; }

# Every data folder this Mac might serve the port from.
data_dirs() {
  if [ -n "${DB_GUARD_DATA_DIRS:-}" ]; then printf '%s\n' $DB_GUARD_DATA_DIRS; return; fi
  for plist in "$AGENTS"/*postgres*.plist; do
    [ -f "$plist" ] && tr -d '\n' < "$plist" | grep -oE '<string>-D</string>[[:space:]]*<string>[^<]+' | sed 's#.*<string>##'
  done
  ls -d /opt/homebrew/var/postgresql@* /opt/homebrew/var/postgres /usr/local/var/postgres* 2>/dev/null
}

if [ "${1:-}" = --where ]; then
  found=1
  while IFS= read -r dir; do
    [ -f "$dir/postmaster.pid" ] && [ "$(sed -n 4p "$dir/postmaster.pid")" = "$PORT" ] && { echo "port $PORT: $dir"; found=0; }
  done < <(data_dirs | sort -u)
  [ "$found" = 0 ] || echo "no running data folder for port $PORT was found: the guard would not help here"
  exit "$found"
fi

command -v pg_isready >/dev/null 2>&1 || { say "pg_isready not found; cannot check"; exit 0; }
# 0 accepting, 1 starting or recovering, 2 no answer.
answers() { pg_isready -q -h localhost -p "$PORT"; [ $? -ne 2 ]; }
answers && exit 0

is_postgres() { case "$(ps -p "$1" -o comm= 2>/dev/null)" in *postgres*|*postmaster*) return 0 ;; *) return 1 ;; esac; }
in_use() { ps -axo command= 2>/dev/null | grep -E '(^|/)(postgres|postmaster)( |$)' | grep -qF -- "$1"; }

cleared=
while IFS= read -r dir; do
  lock="$dir/postmaster.pid"
  [ -f "$lock" ] || continue
  [ "$(sed -n 4p "$lock")" = "$PORT" ] || continue
  pid=$(sed -n 1p "$lock")
  case "$pid" in ''|*[!0-9]*) say "unreadable lock in $dir; left alone"; continue ;; esac
  if is_postgres "$pid" || in_use "$dir"; then say "PostgreSQL is running in $dir; left alone"; continue; fi
  stamp=$(date +%s)
  mv "$lock" "$lock.stale-$stamp" || { say "could not rename $lock"; continue; }
  say "stale lock in $dir (process $pid is not PostgreSQL); renamed"
  # The socket lock carries the same process number and blocks a start the same way.
  socket="$SOCKET_DIR/.s.PGSQL.$PORT.lock"
  [ -f "$socket" ] && [ "$(sed -n 1p "$socket")" = "$pid" ] && mv "$socket" "$socket.stale-$stamp" && say "renamed $socket"
  cleared="$dir"
done < <(data_dirs | sort -u)

[ -n "$cleared" ] || { say "port $PORT does not answer and no stale lock was found"; exit 1; }

wait_for() { i=0; while [ "$i" -lt "$1" ]; do answers && return 0; sleep 1; i=$((i + 1)); done; answers; }
# Its launchd job keeps retrying on its own; push it if it does not.
wait_for "$WAIT" && { say "database is back"; exit 0; }
for plist in "$AGENTS"/*postgres*.plist; do
  [ -f "$plist" ] && grep -qF -- "$cleared" "$plist" || continue
  label=$(basename "$plist" .plist)
  launchctl kickstart -k "gui/$(id -u)/$label" && say "restarted $label"
done
wait_for "$WAIT" && { say "database is back"; exit 0; }
say "lock cleared but the database still does not answer"
exit 1
