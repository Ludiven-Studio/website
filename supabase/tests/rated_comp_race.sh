#!/usr/bin/env bash
# One winner paid by two rulings at once, a 7 and a 13 points, two coins already paid today (20261218100000), on a
# throwaway database: the second waits for the first and pays nothing, three a UTC day at most.
# Usage: PSQL="psql -h localhost -p 55439 -U t -d postgres" bash supabase/tests/rated_comp_race.sh
set -euo pipefail
q() { $PSQL -v ON_ERROR_STOP=1 -qtA "$@"; }
q -c "delete from public.rated_matches where session like 'cr%'; delete from public.ratings where player like 'cW%';
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at,
	two_player, two_tally, two_theirs, two_word, two_word_at, winner, ruled_at, abandoned_by, comp_to) values
	('cr1xxx','short','cW0000','cA0000','{}',1000,'won',now(),'cA0000','{}',1000,'lost',now(),'cW0000',now(),'cA0000','cW0000'),
	('cr2xxx','short','cW0000','cB0000','{}',1000,'won',now(),'cB0000','{}',1000,'lost',now(),'cW0000',now(),'cB0000','cW0000');
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at,
	two_player, two_tally, two_theirs, two_word, two_word_at) values
	('cr3xxx','short','cW0000','cC0000','{}',1000,'won',now(),'cC0000','{}',1000,'lost',now()),
	('cr4xxx','classic','cW0000','cD0000','{}',1000,'won',now(),'cD0000','{}',1000,'lost',now());"
rows() { echo "[{\"player\":\"cW0000\",\"rating\":1020,\"games\":1,\"wins\":1,\"losses\":0,\"best\":1020,\"nick\":\"W\",\"from_games\":null},
	{\"player\":\"$1\",\"rating\":980,\"games\":1,\"wins\":0,\"losses\":1,\"best\":1000,\"nick\":\"x\",\"from_games\":null}]"; }
words() { echo "{\"one\":\"won\",\"two\":\"lost\",\"two_player\":\"$1\"}"; }
out=$(mktemp)
(q -c "begin; select public.rated_apply('cr3xxx','cW0000',now(),'$(words cC0000)','$(rows cC0000)','cC0000'); select pg_sleep(3); commit;" > "$out") &
sleep 1
second=$(q -c "select public.rated_apply('cr4xxx','cW0000',now(),'$(words cD0000)','$(rows cD0000)','cD0000');")
wait
first=$(head -1 "$out"); rm -f "$out"
[ "$first" = ruled ] || { echo "first: $first"; exit 1; }
[ "$second" = ruled ] || { echo "second: $second, want ruled"; exit 1; }
paid=$(q -c "select count(*) from public.rated_matches where comp_to = 'cW0000'")
q -c "delete from public.rated_matches where session like 'cr%'; delete from public.ratings where player like 'cW%' or player in ('cC0000','cD0000');"
[ "$paid" = 3 ] || { echo "coins paid to W today: $paid, want 3"; exit 1; }
echo 'rated comp race: passed'
