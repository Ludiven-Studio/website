#!/usr/bin/env bash
# Ten times today's players on a scratch Postgres (never production): fills a database with a month of their matches, says
# what it weighs, then plays their busiest hour, times TIMES, against the local servers (game_servers_load.ts).
#   PSQL="psql -h localhost -p 55461 -U t" PG=localhost:55461 PGUSER=t [TIMES=10] [SECONDS_=60] bash supabase/tests/game_db_load.sh
# Volumes of 2026-12-25 times ten: 15,800 rated matches a day kept 30 days, 60,000 rated players, 400 games over days a day
# kept 30 days. The weight of a move and of a pitch are guesses.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=load_direct
bash supabase/tests/game_db_setup.sh $DB >/dev/null 2>&1
q() { $PSQL -d $DB -v ON_ERROR_STOP=1 -qtA "$@"; }
q >/dev/null <<'SQL'
-- Unity's ids are 28 characters long.
create function pid(n int) returns text language sql immutable as $$ select substr(md5('p' || n), 1, 28) $$;
insert into rated_matches (session, mode, started_at, one_player, other, one_tally, one_theirs, one_nick, one_word, one_word_at, one_how,
	two_player, two_tally, two_theirs, two_nick, two_word, two_word_at, two_how, ruled_at, winner, disputed)
select substr(md5('s' || i), 1, 22), case when i % 4 = 0 then 'classic' else 'short' end, t, a, b, tal, 1000, 'Joueur ' || i % 60000, 'won', t + interval '8 min', 'played',
	b, tal, 1000, 'Joueur ' || (i * 7) % 60000, 'lost', t + interval '8 min', 'played', t + interval '8 min', a, false
from (select i, now() - make_interval(secs => i * 5.46) as t, pid((random() * random() * 60000)::int) as a, pid(60001 + (random() * random() * 60000)::int) as b,
	'{"rating": 1034, "games": 57, "wins": 30, "losses": 27, "best": 1101}'::jsonb as tal from generate_series(1, 474000) i) x;
insert into ratings (player, mode, rating, games, wins, losses, best, nick) select pid(i), m, 1000 + i % 300, 50, 25, 25, 1100, 'Joueur ' || i
	from generate_series(1, 60000) i, unnest(array['short', 'classic']) m where m = 'short' or i % 3 = 0;
insert into async_games (mode, points, proto, status, host, guest, host_kit, guest_kit, seed, turn, deadline, moves, winner, reason, created_at, updated_at)
select 'daily1', 13, '19', case when i <= 1500 then 'playing' else 'over' end, pid((random() * 20000)::int), pid(60001 + (random() * 20000)::int), k, k, i, 0,
	case when i <= 1500 then now() + interval '20 hours' end, 25, case when i > 1500 then 0 end, case when i > 1500 then 'score' end, now() - make_interval(mins => i * 3), now() - make_interval(mins => (i * 3.4)::int)
from generate_series(1, 12000) i, (select '{"Nick": "Joueur 12345", "Boule": "boule_or", "Avatar": "avatar_marcel_07", "Outfit": "outfit_ete", "Rating": 1034}'::jsonb k) x;
insert into async_moves (game, n, side, move, ruling, at) select id, n, n % 2, jsonb_build_object('a', random(), 'b', random(), 'c', repeat('x', 180)), jsonb_build_object('r', repeat('y', 120)), created_at
	from async_games, generate_series(0, 24) n;
insert into async_states (game, k, state) select id, k, jsonb_build_object('balls', repeat('z', 700)) from async_games, generate_series(1, 25, 2) k;
vacuum analyze;
SQL
q -c "select relname || ': ' || pg_size_pretty(pg_total_relation_size(oid)) || ', ' || reltuples::int || ' rows' from pg_class
	where relkind = 'r' and relnamespace = 'public'::regnamespace and pg_total_relation_size(oid) > 1000000 order by pg_total_relation_size(oid) desc" \
	-c "select 'the whole database: ' || pg_size_pretty(pg_database_size('$DB'))"
deno run -A --no-lock --node-modules-dir=none supabase/tests/game_servers_load.ts "$PG" "${TIMES:-10}" "${SECONDS_:-60}"
