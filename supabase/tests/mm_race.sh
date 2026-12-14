#!/bin/sh
# Pétanque Game's matchmaker: two hundred searches at once against sixty waiting games, through real sessions, while
# the waiting players poll, some widen or pick, some leave or find the game taken, and the queue is swept. No game may
# be given twice, no transaction may fail (a deadlock would), and every meeting must be held on both tickets. On a scratch server (never production):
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
q -f "$HERE/../migrations/20261214200000_mm_tickets.sql" >/dev/null 2>&1

# Sixty players waiting in their open game, half at 7 points, half at 13.
q -c "insert into public.mm_tickets (player, nick, proto, format, points, rated, account, session, entered_at)
	select 'h' || i, 'H' || i, '19', 1, case when i % 2 = 0 then 7 else 13 end, false, true, 's' || i, now() - make_interval(secs => 60 - i)
	from generate_series(1, 60) i"

# A search (7 or 13 points), sometimes widened or picking a waiting player at random right after.
cat > "$WORK/seek.sql" <<'EOF'
\set p random(1, 2000000000)
\set pts random(0, 1)
\set h random(1, 60)
\set act random(1, 4)
select public.mm_seek('s' || :p, 'S', '19', 1::smallint, (case when :pts = 0 then 7 else 13 end)::smallint, false, true, 1::smallint, '{}');
select case
	when :act = 1 then public.mm_poll('s' || :p, null, true, null)
	when :act = 2 then public.mm_poll('s' || :p, null, false, (select id from public.mm_tickets where player = 'h' || :h))
	else public.mm_poll('s' || :p, null, false, null) end;
EOF
# A waiting player's sign of life: it locks its own ticket while the searches look for it.
cat > "$WORK/poll.sql" <<'EOF'
\set h random(1, 60)
select public.mm_poll('h' || :h, null, false, null);
EOF
# With the sweep every call makes: a search that ends (cancelled, or in its game), one whose game was taken, one that
# opens its own game.
cat > "$WORK/leave.sql" <<'EOF'
select public.mm_expire();
delete from public.mm_tickets where id = (select id from public.mm_tickets where player like 's%' order by random() limit 1);
EOF
cat > "$WORK/taken.sql" <<'EOF'
select public.mm_expire();
select public.mm_taken(id) from public.mm_tickets where host is not null order by random() limit 1;
EOF
cat > "$WORK/open.sql" <<'EOF'
\set p random(1, 2000000000)
select public.mm_expire();
select public.mm_poll(player, 'g' || :p, false, null) from public.mm_tickets where player like 's%' and host is null order by random() limit 1;
EOF

out=$("$PGBENCH" $CONN -n -c 25 -j 5 -t 20 -f "$WORK/seek.sql@4" -f "$WORK/poll.sql@2" -f "$WORK/leave.sql@1" -f "$WORK/taken.sql@1" -f "$WORK/open.sql@1" mm_race 2>&1) || { echo "$out"; echo 'mm_race: FAIL, pgbench'; exit 1; }
failed=$(echo "$out" | sed -n 's/^number of failed transactions: \([0-9]*\).*/\1/p')
[ "${failed:-0}" = 0 ] || { echo "$out"; echo "mm_race: FAIL, $failed transactions failed"; exit 1; }

fail() { echo "mm_race: FAIL, $1"; exit 1; }
[ "$(q -c "select searches from public.mm_days")" -ge 150 ] || fail 'the searches ran'
# Each meeting on both tickets, each waiting game to one guest at most.
[ "$(q -c "select count(*) from public.mm_tickets g join public.mm_tickets h on h.id = g.host where h.guest is distinct from g.id")" = 0 ] ||
	fail 'a guest holds a game given to another'
[ "$(q -c "select count(*) from public.mm_tickets h join public.mm_tickets g on g.id = h.guest where g.host is distinct from h.id")" = 0 ] ||
	fail 'a game holds a guest who holds another'
[ "$(q -c "select count(*) - count(distinct host) from public.mm_tickets where host is not null")" = 0 ] ||
	fail 'a waiting game given twice'
# A search that skipped a game locked at that moment waits; its next sign of life finds it. After one round of them, no
# search waits while a free game fits it.
q -c "select count(public.mm_poll(player, null, false, null)) from public.mm_tickets where player like 's%' and host is null" >/dev/null
[ "$(q -c "select count(*) from public.mm_tickets s join public.mm_tickets h on h.session is not null and h.guest is null and h.host is null
	where s.player like 's%' and s.host is null and public.mm_fits(s, h, false)")" = 0 ] || fail 'a search waits while a game fits it'
met=$(q -c "select count(*) from public.mm_tickets where host is not null")
echo "mm_race: ok ($(q -c "select meets from public.mm_days") meetings, $met held now, none twice)"
