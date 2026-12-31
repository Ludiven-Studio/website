#!/bin/sh
# One player and eight bots through a whole tournament, against tournament_serve.sh. Prints each step.
#   sh supabase/tests/tournament_smoke.sh [port] [python]
PORT=${1:-8790}
PY=${2:-python3}
c() { curl -s -X POST "http://127.0.0.1:$PORT/" -H "x-test-player: $1" -H 'content-type: application/json' -d "$2"; }
j() { "$PY" -c "import sys,json; d=json.load(sys.stdin); print(eval(sys.argv[1]))" "$1"; }
S=$(c me '{"action":"test_slot","inMinutes":40,"players":8}' | j "d['slot']")
c me "{\"action\":\"enter\",\"slot\":$S,\"nick\":\"Moi\",\"elo\":1234}" >/dev/null
echo "pay 40 min before: $(c me "{\"action\":\"pay\",\"slot\":$S}")"
c me '{"action":"test_clock","seconds":2340}' >/dev/null
echo "pay 1 min before: $(c me "{\"action\":\"pay\",\"slot\":$S}" | j "d['state']['mine']")"
c me '{"action":"test_clock","seconds":70}' >/dev/null
c me '{"action":"test_tick"}' >/dev/null
for round in 1 2 3 4 5; do
	c me '{"action":"test_tick"}' >/dev/null
	st=$(c me "{\"action\":\"poll\",\"slot\":$S}")
	echo "round $round: $(echo "$st" | j "(d['state']['phase'], d['state']['round'], 'bye' if d['state']['bye'] else (d['state']['game'] or {}).get('nick'), (d['state']['game'] or {}).get('host'))")"
	G=$(echo "$st" | j "(d['state']['game'] or {}).get('id') or 0")
	if [ "$G" != 0 ]; then c me "{\"action\":\"test_rule\",\"game\":$G,\"winner\":\"me\"}" >/dev/null; fi
	c me '{"action":"test_tick"}' >/dev/null
done
c me '{"action":"test_tick"}' >/dev/null
echo "end: $(c me "{\"action\":\"poll\",\"slot\":$S}" | j "(d['state']['phase'], d['state']['place'], d['state']['of'], d['state']['prize'], [(r['nick'], r['pts'], r['ga'], r['place']) for r in d['state']['table']][:3])")"
echo "mine: $(c me '{"action":"mine"}' | j "d['prizes']")"
c me '{"action":"test_clock","seconds":0}' >/dev/null
