#!/bin/sh
# The way back of the tournament service, on a local copy of the stats server's game side: one database like mm-db
# holding the matchmaker's queue and the tournament tables, the matchmaker and the tournament service beside it. The
# tournament service stops; the matchmaker still answers and its queue still works, the tables are as they were.
# Never production.   PSQL="psql -h 127.0.0.1 -p 56493 -U t" sh supabase/tests/tournament_remove.sh
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
case "$PSQL" in *"-h 127.0.0.1"*|*"-h localhost"*) ;; *) echo 'refused: loopback only'; exit 2 ;; esac
HOST=127.0.0.1; PGP=$(printf '%s\n' "$PSQL" | sed -n 's/.*-p \([0-9]*\).*/\1/p'); PGU=$(printf '%s\n' "$PSQL" | sed -n 's/.*-U \([A-Za-z0-9_]*\).*/\1/p')
q() { $PSQL -d tm_mm -v ON_ERROR_STOP=1 -qtA "$@"; }
fail() { echo "FAIL: $*"; stop; exit 1; }
code() { curl -s -o /dev/null -w '%{http_code}' -X POST "http://127.0.0.1:$1/" -H 'content-type: application/json' ${3:+-H "$3"} -d "$2"; }
mm=; tp=
stop() { for p in $mm $tp; do kill $p 2>/dev/null; done; for port in 8000 8794; do
	for w in $(netstat -ano | grep "127.0.0.1:$port .*LISTENING" | awk '{print $5}' | sort -u); do taskkill //PID $w //F >/dev/null 2>&1; done; done; }
$PSQL -d postgres -qc 'drop database if exists tm_mm' -c 'create database tm_mm' >/dev/null 2>&1
# mm-db as the matchmaker's deploy makes it, then the tournaments' migration twice on top.
q -f "$(git -C "$HERE" rev-parse --show-toplevel)/../../ops/matchmaker/roles.sql" >/dev/null 2>&1 || q -c "do \$\$ begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end \$\$;"
q -f "$HERE/../migrations/20261214200000_mm_tickets.sql" >/dev/null 2>&1 || fail "the queue's migration"
q -1 -f "$HERE/../mm-db/20261228020000_tournaments.sql" >/dev/null 2>&1 || fail "the tournaments on mm-db"
q -1 -f "$HERE/../mm-db/20261228020000_tournaments.sql" >/dev/null 2>&1 || fail "the tournaments laid again"
q -f "$HERE/tournament_local.sql" >/dev/null 2>&1
GAME_DB_HOST=$HOST GAME_DB_PORT=$PGP GAME_DB_USER=$PGU GAME_DB_NAME=tm_mm GAME_DB_LOCAL=1 UNITY_PROJECT_ID=p UNITY_ENVIRONMENT_ID=e \
	deno run --no-lock --node-modules-dir=none -A "$HERE/../functions/matchmaker/index.ts" >/dev/null 2>&1 & mm=$!
T_DB_HOST=$HOST T_DB_PORT=$PGP T_DB_USER=$PGU T_DB_NAME=tm_mm T_DB_LOCAL=1 GAME_DB_HOST=$HOST GAME_DB_PORT=$PGP GAME_DB_USER=$PGU \
	GAME_DB_NAME=tm_mm GAME_DB_LOCAL=1 TOURNAMENT_TEST=1 HOST=127.0.0.1 PORT=8794 \
	deno run --no-lock --node-modules-dir=none -A "$HERE/../functions/tournament/index.ts" >/dev/null 2>&1 & tp=$!
n=0; until [ "$(code 8000 '{"action":"look"}')" = 401 ] && [ "$(code 8794 '{"action":"list"}' 'x-test-player: probe01')" = 200 ]; do
	n=$((n + 1)); [ $n -lt 60 ] || fail "the two services never answered"; sleep 1; done
before=$(q -c "select (select count(*) from public.mm_tickets) || '/' || (select count(*) from public.tournaments) || '/' || (select count(*) from information_schema.tables where table_schema = 'public')")
echo "both up; queue/tournaments/tables: $before"
# The way back: the tournament service stopped.
kill $tp 2>/dev/null; for w in $(netstat -ano | grep "127.0.0.1:8794 .*LISTENING" | awk '{print $5}' | sort -u); do taskkill //PID $w //F >/dev/null 2>&1; done
sleep 2
[ "$(code 8794 '{"action":"list"}' 'x-test-player: probe01')" = 000 ] || fail "the tournament service still answers"
[ "$(code 8000 '{"action":"look"}')" = 401 ] || fail "the matchmaker stopped answering"
q -c "select public.mm_expire()" >/dev/null || fail "the queue's clock"
after=$(q -c "select (select count(*) from public.mm_tickets) || '/' || (select count(*) from public.tournaments) || '/' || (select count(*) from information_schema.tables where table_schema = 'public')")
[ "$after" = "$before" ] || fail "rows or tables changed: $before then $after"
echo "tournament stopped; matchmaker 401 as before, queue clock ok, queue/tournaments/tables: $after"
stop
echo "tournament_remove: ok"
