#!/bin/sh
# Pétanque Game's matchmaker: two hundred searches at once against sixty waiting games, through real sessions, while
# the waiting players poll, some searches widen or pick, leave, open their own game or find the game taken, hosts
# leave while their guest says « taken », calls name stale tickets, and the queue is swept. No transaction may fail (a
# deadlock would), no game may be given twice, and every meeting must be held on both tickets. On a scratch server
# (never production):
#   sh supabase/tests/mm_race.sh "<psql connection options>" [<bin folder holding psql and pgbench>]
# Makes a throwaway database mm_race, applies the migration, runs the race, checks, drops it.
set -eu
CONN=$1
BIN=${2:-}
PSQL=${BIN:+$BIN/}psql
PGBENCH=${BIN:+$BIN/}pgbench
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=$(mktemp -d)
q() { "$PSQL" $CONN -d mm_race -v ON_ERROR_STOP=1 -qtA "$@"; }
"$PSQL" $CONN -d postgres -qc 'drop database if exists mm_race' -c 'create database mm_race'
trap '"$PSQL" $CONN -d postgres -qc "drop database if exists mm_race"; rm -rf "$WORK"' EXIT
q -c "do \$\$ begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end \$\$;" 2>/dev/null
q -f "$HERE/../migrations/20261214200000_mm_tickets.sql" -f "$HERE/../migrations/20261227010000_mm_full_games.sql" >/dev/null 2>&1

# Sixty players waiting in their open game, half at 7 points, half at 13, as if no search fitted them when they came
# (they block each other, so that they wait for the searches).
q -c "insert into public.mm_tickets (player, nick, proto, format, points, rated, account, session, entered_at, blocked)
	select 'h' || i, 'H' || i, '19', 1, case when i % 2 = 0 then 7 else 13 end, false, true, 's' || i, now() - make_interval(secs => 60 - i),
		array(select 'h' || j from generate_series(1, 60) j where j <> i)
	from generate_series(1, 60) i"

# A search (7 or 13 points), right after it widens (taken only past 25 s), picks a waiting player at random, or polls.
cat > "$WORK/seek.sql" <<'EOF'
\set p random(1, 2000000000)
\set pts random(0, 1)
\set h random(1, 60)
\set act random(1, 4)
select public.mm_seek('s' || :p, 'S', '19', 1::smallint, (case when :pts = 0 then 7 else 13 end)::smallint, false, true, 1::smallint, '{}');
select public.mm_poll(player, id, session, :act = 1, case when :act = 2 then (select id from public.mm_tickets where player = 'h' || :h) end)
from public.mm_tickets where player = 's' || :p;
EOF
# A waiting player's sign of life.
cat > "$WORK/poll.sql" <<'EOF'
\set h random(1, 60)
select public.mm_poll(player, id, session, false, null) from public.mm_tickets where player = 'h' || :h;
EOF
# A search that ends: cancelled, or in its game.
cat > "$WORK/leave.sql" <<'EOF'
select public.mm_leave(player, id) from (select player, id from public.mm_tickets where player like 's%' order by random() limit 1) x;
EOF
# A host whose game is being joined leaves (it is in its match) while its guest may be saying « taken ».
cat > "$WORK/hostleave.sql" <<'EOF'
select public.mm_leave(player, id) from (select player, id from public.mm_tickets where guest is not null order by random() limit 1) x;
EOF
# A guest whose game was taken.
cat > "$WORK/taken.sql" <<'EOF'
select public.mm_taken(player, id, host) from (select player, id, host from public.mm_tickets where host is not null order by random() limit 1) x;
EOF
# Calls naming a ticket or a host that is not theirs (sent late, or twice): they change nothing.
cat > "$WORK/stale.sql" <<'EOF'
select public.mm_taken(player, id, gen_random_uuid()), public.mm_leave(player, gen_random_uuid())
from (select player, id from public.mm_tickets where player like 's%' order by random() limit 1) x;
EOF
# A search that opens its own game.
cat > "$WORK/open.sql" <<'EOF'
\set p random(1, 2000000000)
select public.mm_poll(player, id, 'g' || :p, false, null) from (select player, id from public.mm_tickets where player like 's%' and host is null order by random() limit 1) x;
EOF
# The sweep pg_cron runs.
cat > "$WORK/expire.sql" <<'EOF'
select public.mm_expire();
EOF

status=0
out=$("$PGBENCH" $CONN -n -c 25 -j 5 -t 24 -f "$WORK/seek.sql@6" -f "$WORK/poll.sql@3" -f "$WORK/leave.sql@1" -f "$WORK/hostleave.sql@2" \
	-f "$WORK/taken.sql@2" -f "$WORK/stale.sql@1" -f "$WORK/open.sql@1" -f "$WORK/expire.sql@1" mm_race 2>&1) || status=$?
fail() { echo "mm_race: FAIL, $1"; exit 1; }
failed=$(echo "$out" | sed -n 's/^number of failed transactions: \([0-9]*\).*/\1/p')
[ "$status" = 0 ] && [ -n "$failed" ] || { echo "$out"; fail "pgbench ended with $status"; }
[ "$failed" = 0 ] || { echo "$out" | grep -i 'deadlock\|error' | head -5; fail "$failed transactions failed"; }

[ "$(q -c "select searches from public.mm_days")" -ge 150 ] || fail 'the searches ran'
# Each meeting on both tickets, each waiting game to one guest at most.
[ "$(q -c "select count(*) from public.mm_tickets g join public.mm_tickets h on h.id = g.host where h.guest is distinct from g.id")" = 0 ] ||
	fail 'a guest holds a game given to another'
[ "$(q -c "select count(*) from public.mm_tickets h join public.mm_tickets g on g.id = h.guest where g.host is distinct from h.id")" = 0 ] ||
	fail 'a game holds a guest who holds another'
[ "$(q -c "select count(*) - count(distinct host) from public.mm_tickets where host is not null")" = 0 ] ||
	fail 'a waiting game given twice'
[ "$(q -c "select count(*) from public.mm_tickets where session is not null and (host is not null or given_at is not null)")" = 0 ] ||
	fail 'a guest offers its own game'
# After one round of signs of life, the longest waiting first, no search waits while a free game may go to it.
q -c "select count(public.mm_poll(player, id, session, false, null)) from (select player, id, session from public.mm_tickets
	where player like 's%' and host is null order by entered_at, id) x" >/dev/null
[ "$(q -c "select count(*) from public.mm_tickets s join public.mm_tickets h on h.session is not null and h.id <> s.id and public.mm_free(h)
	where s.player like 's%' and public.mm_free(s) and public.mm_fits(s, h, false) and not (h.session = any (s.tried))
		and (s.session is null or (h.entered_at, h.id) < (s.entered_at, s.id) or not public.mm_fits(h, s, false))")" = 0 ] || fail 'a search waits while a game fits it'
met=$(q -c "select count(*) from public.mm_tickets where host is not null")
echo "mm_race: ok ($(q -c "select meets from public.mm_days") meetings, $met held now, none twice)"
