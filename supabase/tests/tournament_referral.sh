#!/bin/sh
# The referral through the service, against tournament_serve.sh: a code, a friend, five matches over two days, a call
# sent again, two calls at once, one too soon. Exits 1 on the first wrong answer.
#   sh supabase/tests/tournament_referral.sh [port] [python]
PORT=${1:-8790}
PY=${2:-python3}
c() { curl -s -X POST "http://127.0.0.1:$PORT/" -H "x-test-player: $1" -H 'content-type: application/json' -d "$2"; }
j() { "$PY" -c "import sys,json; d=json.load(sys.stdin); print(eval(sys.argv[1]))" "$1"; }
fail() { echo "FAIL: $*"; c sponsor01 '{"action":"test_clock","seconds":0}' >/dev/null; exit 1; }
step() { c sponsor01 "{\"action\":\"test_clock\",\"seconds\":$1}" >/dev/null; }
F=friend$$
c sponsor01 '{"action":"test_clock","seconds":0}' >/dev/null
CODE=$(c sponsor01 '{"action":"code"}' | j "d['code']")
R0=$(c sponsor01 '{"action":"code"}' | j "d['rewarded']")
NOW=$("$PY" -c "import time; print(int(time.time()*1000))")
OLD=$((NOW - 8 * 86400000))
[ "$(c old$$ "{\"action\":\"use\",\"code\":\"$CODE\",\"since\":$OLD}" | j "d.get('error')")" = played ] || fail "a first launch 8 days old"
[ "$(c $F "{\"action\":\"use\",\"code\":\"$CODE\",\"since\":$NOW}" | j "d.get('ok')")" = True ] || fail "use"
T=0
for k in 1 2 3; do
	T=$((T + 200)); step $T
	[ "$(c $F "{\"action\":\"game\",\"id\":\"$F-m$k\"}" | j "d.get('counted')")" = ok ] || fail "game $k"
	sleep 1
done
[ "$(c $F "{\"action\":\"game\",\"id\":\"$F-m3\"}" | j "d.get('counted')")" = ok ] || fail "a call sent again"
# Two calls at once, other ids: one counts, the other is too soon.
T=$((T + 200)); step $T
A=$(mktemp); B=$(mktemp)
c $F "{\"action\":\"game\",\"id\":\"$F-p1\"}" > "$A" & c $F "{\"action\":\"game\",\"id\":\"$F-p2\"}" > "$B" & wait
R=$(cat "$A" "$B" | tr -d '\n'); rm -f "$A" "$B"
case $R in *'"counted":"ok"'*'"error":"soon"'*|*'"error":"soon"'*'"counted":"ok"'*) ;; *) fail "two at once: $R";; esac
sleep 1
[ "$(c sponsor01 '{"action":"code"}' | j "d['friends'][-1]['played']")" = 4 ] || fail "four counted"
# The next day, by the server's clock.
T=$((T + 86400)); step $T
[ "$(c $F "{\"action\":\"game\",\"id\":\"$F-d2\"}" | j "d.get('counted')")" = ok ] || fail "day two"
V=$(c sponsor01 '{"action":"code"}')
[ "$(echo "$V" | j "d['rewarded']")" = $((R0 + 1)) ] || fail "rewarded: $V"
[ "$(c sponsor01 '{"action":"rewards"}' | j "sum(r['coins'] for r in d['rewards'])")" -ge 500 ] || fail "the sponsor's 500"
sleep 1
[ "$(c $F "{\"action\":\"game\",\"id\":\"$F-d2b\"}" | j "d.get('counted')")" = done ] || fail "once"
# The reward taken from two phones at once, other attempts: one yes, one taken; the same attempt again: yes.
W=$(c sponsor01 '{"action":"rewards"}' | j "[r['id'] for r in d['rewards'] if not r['taken']][-1]")
A=$(mktemp); B=$(mktemp)
c sponsor01 "{\"action\":\"take\",\"prize\":\"$W\",\"attempt\":\"phone-one-$$\"}" > "$A" & c sponsor01 "{\"action\":\"take\",\"prize\":\"$W\",\"attempt\":\"phone-two-$$\"}" > "$B" & wait
R=$(cat "$A" "$B" | tr -d '\n'); rm -f "$A" "$B"
case $R in *'"take":"yes"'*'"take":"taken"'*|*'"take":"taken"'*'"take":"yes"'*) ;; *) fail "two takes at once: $R";; esac
sleep 2
case $R in *'"take":"yes"'*'"take":"taken"'*) WIN=phone-one-$$;; *) WIN=phone-two-$$;; esac
[ "$(c sponsor01 "{\"action\":\"take\",\"prize\":\"$W\",\"attempt\":\"$WIN\"}" | j "d.get('take')")" = yes ] || fail "the same attempt again"
[ "$(c other$$ "{\"action\":\"take\",\"prize\":\"$W\",\"attempt\":\"$WIN\"}" | j "d.get('error')")" = unknown ] || fail "another account's reward"
[ "$(c sponsor01 '{"action":"rewards"}' | j "[r['taken'] for r in d['rewards'] if r['id'] == '$W'][0]")" = True ] || fail "marked taken"
# Played offline on two days, sent on the third: each counted at its own end time.
sleep 10 # the sponsor's calls above fill its 10 calls in 10 s
c sponsor01 '{"action":"test_clock","seconds":0}' >/dev/null
G=off$$
NOW=$("$PY" -c "import time; print(int(time.time()*1000))")
R0=$(c sponsor01 '{"action":"code"}' | j "d['rewarded']")
[ "$(c $G "{\"action\":\"use\",\"code\":\"$CODE\",\"since\":$NOW}" | j "d.get('ok')")" = True ] || fail "use, offline friend"
step 172800
for at in $((NOW + 600000)) $((NOW + 1200000)) $((NOW + 1800000)) $((NOW + 87000000)) $((NOW + 87600000)); do
	[ "$(c $G "{\"action\":\"game\",\"id\":\"$G-$at\",\"at\":$at}" | j "d.get('counted')")" = ok ] || fail "offline match at $at"
done
[ "$(c $G "{\"action\":\"game\",\"id\":\"$G-old\",\"at\":$((NOW - 60000))}" | j "d.get('counted')")" = done ] || fail "after: done"
[ "$(c sponsor01 '{"action":"code"}' | j "d['rewarded']")" = $((R0 + 1)) ] || fail "offline friend rewarded"
c sponsor01 '{"action":"test_clock","seconds":0}' >/dev/null
echo "tournament_referral: ok"
