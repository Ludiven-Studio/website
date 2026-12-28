#!/bin/sh
# The tournament service stopped and started again in each phase of a tournament (before the start, at the start, mid
# round with a game named, after the end), on the databases tournament_serve.sh made: the tournament goes on to the
# same end. Local only.   [DB=<prefix>] sh supabase/tests/tournament_restart.sh "<psql options>" [port] [python]
set -u
CONN=$1; PORT=${2:-8791}; PY=${3:-python3}
HOST=$(printf '%s\n' "$CONN" | sed -n 's/.*-h \([^ ]*\).*/\1/p'); PGPORT=$(printf '%s\n' "$CONN" | sed -n 's/.*-p \([0-9]*\).*/\1/p'); PGUSER=$(printf '%s\n' "$CONN" | sed -n 's/.*-U \([A-Za-z0-9_]*\).*/\1/p')
case "$HOST" in 127.0.0.1|localhost) ;; *) echo 'refused: loopback only'; exit 2 ;; esac
HERE=$(cd "$(dirname "$0")" && pwd)
pid=
up() {
	T_DB_HOST=$HOST T_DB_PORT=$PGPORT T_DB_USER=$PGUSER T_DB_NAME=${DB:-tour}_mm T_DB_LOCAL=1 GAME_DB_HOST=$HOST GAME_DB_PORT=$PGPORT GAME_DB_USER=$PGUSER \
	GAME_DB_NAME=${DB:-tour}_sb GAME_DB_LOCAL=1 TOURNAMENT_TEST=1 HOST=127.0.0.1 PORT=$PORT deno run --no-lock --node-modules-dir=none -A "$HERE/../functions/tournament/index.ts" > /dev/null 2>&1 &
	pid=$!
	for i in $(seq 1 60); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && return; sleep 0.5; done; echo 'did not start'; exit 1
}
down() { kill "$pid"; wait "$pid" 2>/dev/null; echo "  (stopped and started again: $1)"; up; }
c() { curl -s -X POST "http://127.0.0.1:$PORT/" -H "x-test-player: $1" -H 'content-type: application/json' -d "$2"; }
j() { "$PY" -c "import sys,json; d=json.load(sys.stdin); print(eval(sys.argv[1]))" "$1"; }
up
S=$(c rs '{"action":"test_slot","inMinutes":40,"players":7}' | j "d['slot']")
c rs "{\"action\":\"enter\",\"slot\":$S,\"nick\":\"Moi\",\"elo\":1500}" >/dev/null
c rs '{"action":"test_clock","seconds":2340}' >/dev/null
c rs "{\"action\":\"pay\",\"slot\":$S}" >/dev/null
down 'paid, before the start'
c rs "{\"action\":\"poll\",\"slot\":$S}" >/dev/null
c rs '{"action":"test_clock","seconds":70}' >/dev/null
c rs '{"action":"test_tick"}' >/dev/null
down 'just started'
for round in 1 2 3 4 5; do
	c rs '{"action":"test_tick"}' >/dev/null
	st=$(c rs "{\"action\":\"poll\",\"slot\":$S}")
	G=$(echo "$st" | j "(d['state']['game'] or {}).get('id') or 0"); H=$(echo "$st" | j "(d['state']['game'] or {}).get('host')")
	echo "round $round: $(echo "$st" | j "(d['state']['phase'], d['state']['round'])") game $G host $H"
	if [ "$G" != 0 ]; then
		[ "$H" = True ] && c rs "{\"action\":\"session\",\"slot\":$S,\"game\":$G,\"session\":\"u-restart-$G\"}" >/dev/null
		[ "$round" = 2 ] && down 'mid round, game named'
		[ "$H" = True ] && echo "  named again after restart: $(c rs "{\"action\":\"session\",\"slot\":$S,\"game\":$G,\"session\":\"u-other-$G\"}")"
		c rs "{\"action\":\"test_rule\",\"game\":$G,\"winner\":\"rs\"}" >/dev/null
	fi
	c rs '{"action":"test_tick"}' >/dev/null
done
c rs '{"action":"test_tick"}' >/dev/null
down 'after the end'
echo "end: $(c rs "{\"action\":\"poll\",\"slot\":$S}" | j "(d['state']['phase'], d['state']['place'], d['state']['of'], d['state']['prize'])")"
echo "mine: $(c rs '{"action":"mine"}' | j "[(p['slot'], p['coins']) for p in d['prizes']]")"
c rs '{"action":"test_clock","seconds":0}' >/dev/null
kill "$pid"
