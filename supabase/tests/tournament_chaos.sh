#!/bin/sh
# tournament_chaos.ts on a scratch database of its own. Loopback only.
#   sh supabase/tests/tournament_chaos.sh <port> <user> <minutes> [seed] [one] [db prefix]     (PSQL: the psql to run)
set -eu
PORT=$1; USER_=$2; MIN=$3; SEED=${4:-1}; ONE=${5:-}; DB=${6:-tour}_chaos
HERE=$(cd "$(dirname "$0")" && pwd)
q() { "${PSQL:-psql}" -h 127.0.0.1 -p "$PORT" -U "$USER_" -v ON_ERROR_STOP=1 -q "$@"; }
q -d postgres -c "drop database if exists $DB" -c "create database $DB" 2>/dev/null
q -d "$DB" -f "$HERE/../mm-db/20261228020000_tournaments.sql" -f "$HERE/tournament_local.sql" >/dev/null 2>&1
exec deno run --no-lock --node-modules-dir=none -A "$HERE/tournament_chaos.ts" "$PORT" "$USER_" "$DB" "$MIN" "$SEED" $ONE
