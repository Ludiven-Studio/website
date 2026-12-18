#!/usr/bin/env bash
# Two matches of one player ruled at once on a throwaway database (after rated_apply_test.sql): the second waits for the
# first's lock on the player's rating, then answers 'retry', so the caller reads the rating again. No lost update.
# Usage: PSQL="psql -h localhost -p 55439 -U t -d postgres" bash supabase/tests/rated_apply_race.sh
set -euo pipefail
q() { $PSQL -v ON_ERROR_STOP=1 -qtA "$@"; }
q -c "insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at,
	two_player, two_tally, two_theirs, two_word, two_word_at) values
	('s5xxxx','short','pA0000','pF0000','{}',1000,'won',now(),'pF0000','{}',1000,'lost',now()),
	('s6xxxx','short','pA0000','pG0000','{}',1000,'won',now(),'pG0000','{}',1000,'lost',now());"
rows() { echo "[{\"player\":\"pA0000\",\"rating\":1057,\"games\":3,\"wins\":3,\"losses\":0,\"best\":1057,\"nick\":\"A\",\"from_games\":2},
	{\"player\":\"$1\",\"rating\":980,\"games\":1,\"wins\":0,\"losses\":1,\"best\":1000,\"nick\":\"x\",\"from_games\":null}]"; }
words() { echo "{\"one\":\"won\",\"two\":\"lost\",\"two_player\":\"$1\"}"; }
out=$(mktemp)
(q -c "begin; select public.rated_apply('s5xxxx','pA0000',now(),'$(words pF0000)','$(rows pF0000)'); select pg_sleep(3); commit;" > "$out") &
sleep 1
second=$(q -c "select public.rated_apply('s6xxxx','pA0000',now(),'$(words pG0000)','$(rows pG0000)');")
wait
first=$(head -1 "$out"); rm -f "$out"
[ "$first" = ruled ] || { echo "first: $first"; exit 1; }
[ "$second" = retry ] || { echo "second: $second, want retry"; exit 1; }
[ "$(q -c "select games from public.ratings where player = 'pA0000'")" = 3 ] || { echo "A's games"; exit 1; }
echo 'rated_apply race: passed'
