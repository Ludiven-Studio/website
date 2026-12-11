#!/bin/sh
# Pétanque Game's games over days: two requests at once for the same move number, through two real sessions, never
# cross their writes (async_move locks the game). On a scratch server (never production):
#   sh supabase/tests/async_move_twins.sh "<psql connection options>"     e.g. "-h localhost -p 55440 -U postgres"
# Makes a throwaway database async_twins, applies the async migrations, runs the cases, drops it.
set -eu
CONN=$1
HERE=$(cd "$(dirname "$0")" && pwd)
q() { psql $CONN -d async_twins -v ON_ERROR_STOP=1 -qtA "$@"; }
psql $CONN -d postgres -qc 'drop database if exists async_twins' -c 'create database async_twins'
trap 'psql $CONN -d postgres -qc "drop database if exists async_twins"' EXIT
q -c "do \$\$ begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end \$\$;" 2>/dev/null
for m in 20261209200000_async_games 20261209200100_async_games_ground 20261211180000_async_move; do
	q -f "$HERE/../migrations/$m.sql" >/dev/null 2>&1
done
q -c "insert into public.async_games (id, mode, points, proto, status, host, guest, host_kit, guest_kit, seed, turn, deadline) values
	('00000000-0000-0000-0000-000000000001', 'daily1', 13, '18', 'playing', 'h', 'g', '{}', '{}', 1, 0, now() + interval '1 day'),
	('00000000-0000-0000-0000-000000000002', 'daily1', 13, '18', 'playing', 'h', 'g', '{}', '{}', 2, 0, now() + interval '1 day')"

# One call held in its transaction 2 s after the move, the twin sent meanwhile; prints the twin's answer.
call() { echo "select public.async_move('$1', 0, 0::smallint, '$2', null, 1::smallint, $3::smallint, 0::smallint, now() + interval '1 day', false, null)->>'result'"; }
twin() {
	q -c "begin; $(call "$1" "$2" "$3"); select pg_sleep(2); commit;" >/dev/null &
	sleep 0.5
	q -c "$(call "$1" "$4" "$5")"
	wait
}

fail() { echo "async_move_twins: FAIL, $1"; exit 1; }

# The same move twice at once: the first counts it, the twin waits for the lock and gets a replay.
got=$(twin 00000000-0000-0000-0000-000000000001 '{"x": 1}' 2 '{"x": 1}' 2)
[ "$got" = replay ] || fail "the same move twice at once: the twin got « $got », want « replay »"
[ "$(q -c "select moves || ' ' || score0 from public.async_games where id = '00000000-0000-0000-0000-000000000001'")" = '1 2' ] ||
	fail 'the game counted the move once'
[ "$(q -c "select count(*) || ' ' || max(move::text) from public.async_moves where game = '00000000-0000-0000-0000-000000000001'")" = '1 {"x": 1}' ] ||
	fail 'one row, the move'

# Two different moves at once from the same account (two phones): the first stands, the second is refused; the row and
# the score are the first's.
got=$(twin 00000000-0000-0000-0000-000000000002 '{"x": 1}' 2 '{"x": 9}' 5)
[ "$got" = 'out of order' ] || fail "two moves at once: the second got « $got », want « out of order »"
[ "$(q -c "select moves || ' ' || score0 || ' ' || (select move::text from public.async_moves where game = g.id and n = 0) from public.async_games g where id = '00000000-0000-0000-0000-000000000002'")" = '1 2 {"x": 1}' ] ||
	fail 'the game is scored from the move in its row'

echo 'async_move_twins: ok'
