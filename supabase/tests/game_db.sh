#!/usr/bin/env bash
# Pétanque Game's servers asking Postgres directly (functions/_shared/gameDb.ts), against the REST way: the client call by
# call (game_db_parity.ts), the three servers through the same games (game_servers_twin.ts), then the servers on a wire cut
# at random (game_db_cuts.ts; SEED, MATCHES, RATE to do more), then two calls on one row (game_servers_races.ts). On a scratch Postgres
# only, never production; it makes the databases, starts a PostgREST on the REST one, and stops it at the end.
# BASE=<commit>: the REST side then runs the servers as they were at that commit.
#   PSQL="psql -h localhost -p 55461 -U t" PG=localhost:55461 PGUSER=t POSTGREST=<postgrest binary> bash supabase/tests/game_db.sh [parity|twin|cuts|races]
set -euo pipefail
cd "$(dirname "$0")/../.."
ONLY=${1:-all}
PORT=${REST_PORT:-3061}
RUN=(deno run -A --no-lock --node-modules-dir=none)
rest=''
base=''
trap '[ -z "$rest" ] || kill $rest 2>/dev/null || true; [ -z "$base" ] || rm -r "$base"' EXIT
stage() {
	[ -z "$rest" ] || { kill "$rest" 2>/dev/null || true; wait "$rest" 2>/dev/null || true; rest=''; }
	for d in "$1_rest" "$1_direct"; do
		$PSQL -d postgres -qtAc "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = '$d'" >/dev/null
		bash supabase/tests/game_db_setup.sh "$d" >/dev/null
	done
	PGRST_DB_URI="postgres://$PGUSER@$PG/$1_rest" PGRST_DB_ANON_ROLE=service_role PGRST_SERVER_PORT=$PORT PGRST_SERVER_HOST=127.0.0.1 \
		PGRST_LOG_LEVEL=crit PGRST_DB_POOL=20 "$POSTGREST" 2>/dev/null & rest=$!
	for _ in $(seq 60); do curl -s "http://127.0.0.1:$PORT/ratings" | grep -q '^\[' && return; sleep 0.25; done
	echo 'PostgREST does not answer'; exit 1
}
if [ "$ONLY" = all ] || [ "$ONLY" = parity ]; then stage parity; "${RUN[@]}" supabase/tests/game_db_parity.ts "http://127.0.0.1:$PORT" "$PG"; fi
if [ -n "${BASE:-}" ]; then
	base=$(mktemp -d)
	git archive "$BASE" supabase/functions | tar -x -C "$base"
	export BASE_FUNCTIONS=$(cd "$base/supabase/functions" && (pwd -W 2>/dev/null || pwd))
fi
if [ "$ONLY" = all ] || [ "$ONLY" = twin ]; then stage twin; "${RUN[@]}" supabase/tests/game_servers_twin.ts "http://127.0.0.1:$PORT" "$PG"; fi
if [ "$ONLY" = all ] || [ "$ONLY" = cuts ]; then
	bash supabase/tests/game_db_setup.sh cuts_direct >/dev/null 2>&1
	"${RUN[@]}" supabase/tests/game_db_cuts.ts "$PG" "${SEED:-1}" "${MATCHES:-60}" "${RATE:-0.004}"
fi
if [ "$ONLY" = all ] || [ "$ONLY" = races ]; then
	bash supabase/tests/game_db_setup.sh races_direct >/dev/null 2>&1
	BASE_FUNCTIONS='' "${RUN[@]}" supabase/tests/game_servers_races.ts "$PG"
fi
