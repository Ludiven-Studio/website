#!/bin/sh
# The tournament service on this PC, for the game's tests: two scratch databases on a local Postgres (mm-db's tables
# with the test helpers, and Supabase's rated tables), then the service on 127.0.0.1 with TOURNAMENT_TEST=1. A call
# names its player with the header x-test-player; test_clock, test_tick, test_rule and test_slot move it along
# (functions/tournament/index.ts). Never on the server.
#   sh supabase/tests/tournament_serve.sh "<psql connection options>" [port] [db prefix]   e.g. "-h 127.0.0.1 -p 56493 -U t" 8790
# KEEP=1 keeps the two databases and lays the newest SQL on them (a restart on new code).
set -eu
CONN=$1
PORT=${2:-8790}
DB=${3:-tour}
case $DB in *[!a-z_]*|'') echo 'refused: db prefix'; exit 2;; esac
if ! printf '%s\n' "$CONN" | grep -qxE '( *(-h (127\.0\.0\.1|localhost)|-p [0-9]+|-U [A-Za-z0-9_]+))+ *'; then
	echo "refused: -h 127.0.0.1 (or localhost), -p and -U only"; exit 2
fi
HOST=$(printf '%s\n' "$CONN" | sed -n 's/.*-h \([^ ]*\).*/\1/p')
PGPORT=$(printf '%s\n' "$CONN" | sed -n 's/.*-p \([0-9]*\).*/\1/p')
PGUSER=$(printf '%s\n' "$CONN" | sed -n 's/.*-U \([A-Za-z0-9_]*\).*/\1/p')
HERE=$(cd "$(dirname "$0")" && pwd)
q() { psql $CONN -v ON_ERROR_STOP=1 -q "$@"; }
if [ "${KEEP:-}" = 1 ]; then
	q -d ${DB}_mm -f "$HERE/../mm-db/20261228020000_tournaments.sql" -f "$HERE/tournament_local.sql" >/dev/null 2>&1
else
q -d postgres -c "drop database if exists ${DB}_mm" -c "create database ${DB}_mm" -c "drop database if exists ${DB}_sb" -c "create database ${DB}_sb" 2>/dev/null
q -d ${DB}_mm -f "$HERE/../mm-db/20261228020000_tournaments.sql" -f "$HERE/tournament_local.sql" >/dev/null 2>&1
q -d ${DB}_sb -c "do \$\$ begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end \$\$;" -f "$HERE/../migrations/20261216090000_rated_matches.sql" >/dev/null 2>&1
# Of the account deletion, only the two tables the service reads (the rest needs every earlier migration).
q -d ${DB}_sb -c "create table public.account_erasures (player text primary key, asked_at timestamptz not null default now());
	create table public.account_erased (id_hash text primary key, erased_at timestamptz not null default now());" >/dev/null
fi
echo "tournament service on http://127.0.0.1:$PORT/ (Ctrl+C to stop)"
T_DB_HOST=$HOST T_DB_PORT=$PGPORT T_DB_USER=$PGUSER T_DB_NAME=${DB}_mm T_DB_LOCAL=1 \
GAME_DB_HOST=$HOST GAME_DB_PORT=$PGPORT GAME_DB_USER=$PGUSER GAME_DB_NAME=${DB}_sb GAME_DB_LOCAL=1 \
TOURNAMENT_TEST=1 HOST=127.0.0.1 PORT=$PORT exec deno run --no-lock --node-modules-dir=none -A "$HERE/../functions/tournament/index.ts"
