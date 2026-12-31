-- Pétanque Game's tournaments and referral (mm-db, 20261228020000). On a scratch database (never production):
--   psql -v ON_ERROR_STOP=1 -d <scratch db> -f supabase/tests/tournaments_test.sql
-- Applies the migration twice, plays tournaments through, then rolls everything back. now() is the transaction's start:
-- the cases set times by hand.

begin;
\ir ../mm-db/20261228020000_tournaments.sql
\ir ../mm-db/20261228020000_tournaments.sql

-- A tournament started 10 minutes ago, with `n` players present (paid, seen) and `away` entered but not there.
create function pg_temp.t(n int, away int default 0) returns bigint
language plpgsql as $$
declare
	t bigint;
begin
	insert into public.tournaments (starts_at) values (now() - interval '10 minutes' - make_interval(secs => n + (select count(*) from public.tournaments) * 0.001)) returning id into t;
	insert into public.t_entries (tournament, player, nick, elo, paid_at, seen_at)
	select t, 'p' || t || '_' || i, 'P' || i, 1000 + i * 10, now() - interval '20 minutes', now() - interval '11 minutes' from generate_series(1, n) i;
	insert into public.t_entries (tournament, player, nick, elo, paid_at)
	select t, 'x' || t || '_' || i, 'X' || i, 1500, now() - interval '20 minutes' from generate_series(1, away) i;
	return t;
end;
$$;
-- Every open game of `t`'s current rounds won by the side with the higher Elo.
create function pg_temp.play(t bigint) returns int
language plpgsql as $$
declare
	g record;
	n int := 0;
begin
	for g in select x.* from public.t_games x join public.t_pools p on p.tournament = x.tournament and p.pool = x.pool
		where x.tournament = t and x.ruled_at is null and x.round = p.round loop
		perform public.t_rule(g.id, (select player from public.t_entries where tournament = t and player in (g.a, g.b) order by elo desc limit 1), 'rated');
		n := n + 1;
	end loop;
	return n;
end;
$$;

-- The friend's phone reports ref_games finished matches over two days (the clock moved on by a day, then back).
create function pg_temp.qualify(f text) returns void
language plpgsql as $$
declare
	o integer := (select offset_s from public.t_clock);
	k integer;
begin
	for k in 1 .. 5 loop
		if k = 4 then update public.t_clock set offset_s = o + 86400; end if;
		update public.t_clock set offset_s = offset_s + 200;
		perform public.r_game(f, f || '-match-' || k);
	end loop;
	update public.t_clock set offset_s = o;
end;
$$;

do $$
declare
	t bigint;
	t2 bigint;
	r jsonb;
	n int;
	g record;
	pr int[];
	w text;
	y text;
begin
	-- Each call alone before its check: Postgres may evaluate the two sides of an « or » in either order.
	-- The slots: two a weekday, three on Saturday and Sunday, in Paris time, never twice.
	perform public.t_plan();
	perform public.t_plan();
	if (select count(*) from public.tournaments) <> (select count(*) from (select distinct starts_at from public.tournaments) x) then raise exception 'a slot twice'; end if;
	if exists (select 1 from public.tournaments where extract(isodow from starts_at at time zone 'Europe/Paris') < 6
		and to_char(starts_at at time zone 'Europe/Paris', 'HH24:MI') = '14:00') then raise exception '14:00 only at weekends'; end if;
	if not exists (select 1 from public.tournaments where to_char(starts_at at time zone 'Europe/Paris', 'HH24:MI') = '21:00') then raise exception 'the 21:00 slot'; end if;

	-- Entering, leaving, paying only from 30 min before.
	insert into public.tournaments (starts_at) values (now() + interval '2 hours') returning id into t;
	if public.t_enter('ann', t, 'Ann', 1200::smallint) <> 'ok' then raise exception 'enter'; end if;
	if public.t_pay('ann', t) <> 'early' then raise exception 'paid 2 h before'; end if;
	w := public.t_leave('ann', t);
	if w <> 'ok' or exists (select 1 from public.t_entries where tournament = t) then raise exception 'leave'; end if;
	update public.tournaments set starts_at = now() + interval '20 minutes' where id = t;
	perform public.t_enter('ann', t, 'Ann', 1200::smallint);
	w := public.t_pay('ann', t);
	if w <> 'ok' or (select paid_at from public.t_entries where tournament = t) is null then raise exception 'pay 20 min before'; end if;
	update public.tournaments set starts_at = now() - interval '1 second' where id = t;
	if public.t_enter('bob', t, 'Bob', 1200::smallint) <> 'closed' then raise exception 'entering after the start'; end if;

	-- Paid by a video: no refund if cancelled; by coins: refunded.
	declare
		tv bigint;
	begin
		insert into public.tournaments (starts_at) values (now() + interval '10 minutes' + interval '7 seconds') returning id into tv;
		perform public.t_enter('vid', tv, 'V', 1000::smallint); perform public.t_enter('coi', tv, 'C', 1000::smallint);
		if public.t_pay('vid', tv, 'video') <> 'ok' or public.t_pay('coi', tv) <> 'ok' or public.t_pay('vid', tv, 'gems') <> 'unknown' then raise exception 'pay by'; end if;
		if (select x->>'paidBy' from jsonb_array_elements(public.t_slots('vid')->'slots') x where (x->>'id')::bigint = tv) <> 'video' then raise exception 'the list says how it was paid: %', public.t_slots('vid'); end if;
		if public.t_pay('vid', tv, 'coins') <> 'ok' then raise exception 'paid again'; end if;
		if public.t_state('vid', tv)->'state'->>'paidBy' <> 'video' then raise exception 'the first payment stays'; end if;
		update public.tournaments set starts_at = now() - interval '1 second' - random() * interval '1 second' where id = tv;
		perform public.t_start(tv);
		if (public.t_state('vid', tv)->'state'->>'refund')::boolean or not (public.t_state('coi', tv)->'state'->>'refund')::boolean
			or public.t_state('vid', tv)->'state'->>'paidBy' <> 'video' then raise exception 'refund by how it was paid: %', public.t_state('vid', tv); end if;
	end;

	-- Under 6 present: cancelled, nobody drawn.
	t := pg_temp.t(5, 3);
	perform public.t_tick();
	if (select status from public.tournaments where id = t) <> 'cancelled' or exists (select 1 from public.t_pools where tournament = t) then raise exception 'under 6, cancelled'; end if;

	-- 17 present, 2 away: pools of 9 and 8, the away ones out, Elo dealt evenly, each pool its first round at its wave.
	t := pg_temp.t(17, 2);
	perform public.t_tick();
	if (select status from public.tournaments where id = t) <> 'running' then raise exception 'running'; end if;
	if (select array_agg(size order by pool) from public.t_pools where tournament = t) <> array[9, 8]::smallint[] then raise exception 'pools 9 + 8: %', (select array_agg(size order by pool) from public.t_pools where tournament = t); end if;
	if exists (select 1 from public.t_entries where tournament = t and player like 'x%' and (not out or pool is not null)) then raise exception 'the away ones are out, not drawn'; end if;
	if (public.t_state('x' || t || '_1', t)->'state'->>'mine') <> 'out' then raise exception 'an away one is told out'; end if;
	if abs((select avg(elo) from public.t_entries where tournament = t and pool = 1) - (select avg(elo) from public.t_entries where tournament = t and pool = 2)) > 15 then raise exception 'pools as strong'; end if;
	if (select count(*) from public.t_games where tournament = t and round = 1 and pool = 1) <> 5 or (select count(*) from public.t_games where tournament = t and round = 1 and how = 'bye') <> 1 then
		raise exception 'round 1: four games and a bye in the pool of 9';
	end if;
	perform public.t_tick();
	if (select count(*) from public.t_games where tournament = t and round = 1) <> 9 then raise exception 'a tick again draws nothing twice'; end if;
	-- Seed 1 meets the first of the bottom half.
	if not exists (select 1 from public.t_games x join public.t_entries a on a.tournament = x.tournament and a.player = x.a join public.t_entries b on b.tournament = x.tournament and b.player = x.b
		where x.tournament = t and x.pool = 2 and x.round = 1 and a.seed = 1 and b.seed = 5) then raise exception 'top half against bottom half'; end if;

	-- Five rounds played (three pool rounds, the semis with the places games, the final and third): never the same pair
	-- twice in the pool while it can be helped, one bye each at most and only in the pool, places 1..n.
	for n in 1 .. 4 loop
		perform pg_temp.play(t);
		perform public.t_tick();
	end loop;
	-- After the semis' round, the places games' players are done: their places and prizes at once.
	if exists (select 1 from public.t_entries where tournament = t and pool_rank > 4 and place is null) then raise exception 'places 5+ settled after the semis'; end if;
	if exists (select 1 from public.t_entries where tournament = t and pool_rank <= 4 and place is not null) then raise exception 'places 1-4 wait for the final'; end if;
	r := public.t_state((select player from public.t_entries where tournament = t and pool = 1 and pool_rank = 6), t);
	if not (r->'state'->>'done')::boolean or (r->'state'->>'place')::int not in (5, 6) or r->'state'->'kinds' <> '["pool", "pool", "pool", "place"]'::jsonb then raise exception 'a 6th done at once: %', r; end if;
	r := public.t_state((select player from public.t_entries where tournament = t and pool = 1 and pool_rank = 1), t);
	if (r->'state'->>'done')::boolean or r->'state'->'kinds' <> '["pool", "pool", "pool", "semi", "final"]'::jsonb or r->'state'->'game'->>'kind' <> 'final'
		or jsonb_array_length(r->'state'->'finals') <> 7 or r->'state'->'finals'->2->>'me' <> 'a' or r->'state'->'finals'->2->>'kind' <> 'final' or r->'state'->'finals'->2->>'a' is null then raise exception 'the 1st in the final: %', r; end if;
	perform pg_temp.play(t);
	perform public.t_tick();
	if (select status from public.tournaments where id = t) <> 'done' then raise exception 'done after five rounds: %', (select jsonb_agg(to_jsonb(p)) from public.t_pools p where tournament = t); end if;
	if exists (select 1 from public.t_games where tournament = t and kind = 'pool' and b is not null group by least(a, b), greatest(a, b) having count(*) > 1) then raise exception 'a rematch in the pool'; end if;
	if exists (select 1 from public.t_games where tournament = t and how = 'bye' and kind = 'pool' group by a having count(*) > 1) then raise exception 'two byes in the pool'; end if;
	for g in select pool, size from public.t_pools where tournament = t loop
		if (select array_agg(place order by place) from public.t_entries where tournament = t and pool = g.pool) <> (select array_agg(i::smallint order by i) from generate_series(1, g.size) i) then
			raise exception 'places 1..% in pool %', g.size, g.pool;
		end if;
		if (select count(*) from public.t_games x where x.tournament = t and x.pool = g.pool) <> 3 * ceil(g.size / 2.0) + 2 + ceil((g.size - 4) / 2.0) + 2 then
			raise exception 'the games of pool %: %', g.pool, (select count(*) from public.t_games x where x.tournament = t and x.pool = g.pool);
		end if;
		-- Won by the higher Elo all along: the final's winner is the pool's best Elo, the semis 1v4 and 2v3 by the pool's rank.
		if (select player from public.t_entries where tournament = t and pool = g.pool and place = 1) <> (select player from public.t_entries where tournament = t and pool = g.pool order by elo desc limit 1) then
			raise exception 'the best wins pool %', g.pool;
		end if;
		if (select array_agg((e.pool_rank + f.pool_rank)::int order by x.id) from public.t_games x join public.t_entries e on e.tournament = x.tournament and e.player = x.a
			join public.t_entries f on f.tournament = x.tournament and f.player = x.b where x.tournament = t and x.pool = g.pool and x.kind = 'semi') <> array[5, 5] then raise exception 'semis 1v4, 2v3'; end if;
	end loop;
	-- The pot: 100 a player, all of it, to the first six.
	if (select sum(coins) from public.t_rewards w join public.t_entries e on 't' || e.tournament || ':' || e.player = w.id where e.tournament = t and e.pool = 1) <> 900 then raise exception 'the pot of 9 is 900'; end if;
	if (select count(*) from public.t_rewards where id like 't' || t || ':%') <> 12 then raise exception 'six prizes a pool'; end if;
	-- Raphaël's tables.
	if public.t_prizes(8, 800) <> array[320, 200, 120, 80, 40, 40] or public.t_prizes(16, 1600) <> array[500, 320, 220, 160, 100, 100, 60, 60, 40, 40] then raise exception 'the prize tables'; end if;
	pr := public.t_prizes(6, 600);
	if (select sum(x) from unnest(pr) x) <> 600 or array_length(pr, 1) <> 6 then raise exception 'six players: %', pr; end if;
	pr := public.t_prizes(13, 1300);
	if (select sum(x) from unnest(pr) x) <> 1300 or exists (select 1 from unnest(pr) x where x % 10 <> 0) then raise exception 'thirteen: %', pr; end if;
	-- The 1st's state and prizes: the place, the pot's share, the table without any Unity id.
	r := public.t_rewards_of((select player from public.t_entries where tournament = t and pool = 1 and place = 1), 'prize');
	if jsonb_array_length(r->'list') <> 1 or (r->'list'->0->>'place')::int <> 1 or (r->'list'->0->>'of')::int <> 9 or (r->'list'->0->>'slot')::bigint <> t then raise exception 'prizes: %', r; end if;
	r := public.t_state((select player from public.t_entries where tournament = t and pool = 1 and place = 1), t);
	if r->'state'->>'phase' <> 'over' or (r->'state'->>'place')::int <> 1 or (r->'state'->>'prize')::int <> (select coins from public.t_rewards where id = 't' || t || ':' || (select player from public.t_entries where tournament = t and pool = 1 and place = 1))
		or jsonb_array_length(r->'state'->'table') <> 9 or r::text ~ 'p[0-9]+_[0-9]' then raise exception 'the state at the end: %', r; end if;
	if jsonb_array_length(public.t_rewards_of('someone', 'prize')->'list') <> 0 then raise exception 'nobody else sees a prize'; end if;

	-- Forfeits and the late round: a side never seen loses at forfeit_s; nobody seen, nobody wins; past the deadline, nobody.
	t2 := pg_temp.t(6);
	perform public.t_tick();
	update public.t_pools set round_at = now() - interval '4 minutes', deadline = now() + interval '12 minutes' where tournament = t2;
	select * into g from public.t_games where tournament = t2 and round = 1 order by id limit 1;
	update public.t_games set a_seen_at = now() where id = g.id;
	update public.t_games set a_seen_at = now(), b_seen_at = now() where tournament = t2 and round = 1 and id <> g.id;
	perform public.t_tick();
	if (select winner from public.t_games where id = g.id) is distinct from g.a or (select how from public.t_games where id = g.id) <> 'forfeit' then raise exception 'the side seen wins by forfeit'; end if;
	if exists (select 1 from public.t_games where tournament = t2 and round = 1 and id <> g.id and ruled_at is not null) then raise exception 'both seen: rated-match rules'; end if;
	update public.t_pools set deadline = now() - interval '7 minutes' where tournament = t2;
	perform public.t_tick();
	if exists (select 1 from public.t_games where tournament = t2 and round = 1 and how is distinct from 'forfeit' and how is distinct from 'none') then raise exception 'past the deadline, nobody'; end if;
	if (select round from public.t_pools where tournament = t2) <> 2 then raise exception 'and round 2 starts'; end if;

	-- rated-match's ruling: a match of other players is void; the right one counts once.
	select * into g from public.t_games where tournament = t2 and round = 2 order by id limit 1;
	update public.t_games set session = 'sess-' || g.id where id = g.id;
	if (select jsonb_array_length(public.t_waiting())) < 1 then raise exception 'waiting for rated-match'; end if;
	if not public.t_rated(g.id, 'sess-' || g.id, now(), g.a, 'intruder', g.a) or (select how from public.t_games where id = g.id) <> 'void' then raise exception 'another player in the match: void'; end if;
	select * into g from public.t_games where tournament = t2 and round = 2 and b is not null and ruled_at is null order by id limit 1;
	update public.t_games set session = 'sess-' || g.id where id = g.id;
	-- Another match than the one the game names now (renamed since the read), or an older match of the same two: ignored.
	if public.t_rated(g.id, 'sess-other', now(), g.b, g.a, g.b) or public.t_rated(g.id, 'sess-' || g.id, now() - interval '2 hours', g.b, g.a, g.b)
		or (select ruled_at from public.t_games where id = g.id) is not null then raise exception 'another or an older match ruled the game'; end if;
	if not public.t_rated(g.id, 'sess-' || g.id, now(), g.b, g.a, g.b) or public.t_rated(g.id, 'sess-' || g.id, now(), g.b, g.a, g.b) then raise exception 'ruled once'; end if;
	if (select winner from public.t_games where id = g.id) is distinct from g.b then raise exception 'the winner rated-match said'; end if;

	-- The service down 5 minutes: the open deadlines move on by it.
	update public.t_clock set beat_at = now() - interval '5 minutes';
	update public.t_pools set deadline = now() + interval '10 minutes' where tournament = t2;
	perform public.t_tick();
	-- Back from it, no start in the 30 s after: the phones ask again first.
	declare
		tb bigint := pg_temp.t(6);
	begin
		perform public.t_tick();
		if (select status from public.tournaments where id = tb) <> 'planned' then raise exception 'started right after a gap'; end if;
		update public.t_clock set back_at = back_at - interval '20 seconds';
		perform public.t_tick();
		if (select status from public.tournaments where id = tb) <> 'planned' then raise exception 'started 20 s after a gap'; end if;
		update public.t_clock set back_at = back_at - interval '10 seconds';
		perform public.t_tick();
		if (select status from public.tournaments where id = tb) <> 'running' then raise exception 'not started 30 s after a gap'; end if;
		delete from public.tournaments where id = tb;
	end;
	if (select deadline from public.t_pools where tournament = t2) < now() + interval '14 minutes' then raise exception 'deadline moved by the gap'; end if;

	-- A host names its game once; the guest sees it, the host does not need it.
	select * into g from public.t_games where tournament = t2 and round = 2 and ruled_at is null and b is not null order by id limit 1;
	if public.t_session(case when g.host = g.a then g.b else g.a end, g.id, 'evil') <> 'refused' then raise exception 'only the host names the game'; end if;
	-- Its Unity game dies before the other joins: a new name, three times at most, the same name again changes nothing,
	-- never a name another game holds.
	if public.t_session(g.host, g.id, 'u-old1') <> 'ok' then raise exception 'named'; end if;
	if public.t_session(g.host, g.id, 'u-old1') <> 'ok' then raise exception 'the same name again'; end if;
	if public.t_session(g.host, g.id, 'u-old2') <> 'ok' or public.t_session(g.host, g.id, 'u-old3') <> 'ok' then raise exception 'renamed'; end if;
	update public.t_games set session = 'u-taken' where id = (select id from public.t_games where id <> g.id and session is null order by id limit 1);
	if public.t_session(g.host, g.id, 'u-taken') <> 'refused' then raise exception 'another game''s name'; end if;
	if public.t_session(g.host, g.id, 'u-123') <> 'ok' or public.t_session(g.host, g.id, 'u-456') <> 'refused' then raise exception 'renamed three times at most'; end if;
	update public.t_games set session = null where session = 'u-taken';
	perform public.t_seen(case when g.host = g.a then g.b else g.a end);
	r := public.t_state(case when g.host = g.a then g.b else g.a end, t2);
	if r->'state'->'game'->>'session' is distinct from 'u-123' or (r->'state'->'game'->>'host')::boolean then raise exception 'the guest gets the session: %', r; end if;
	if (select case when g.host = g.a then b_seen_at else a_seen_at end from public.t_games where id = g.id) is null then raise exception 'a poll marks the player at its game'; end if;
	r := public.t_state(g.host, t2);
	if r->'state'->'game'->>'session' <> '' or r->'state'->'game'->>'nick' is null or (r->'state'->>'next')::bigint - (r->>'now')::bigint not between 3000 and 15000 then raise exception 'the host: the other''s name, no session, next in 3-15 s: %', r; end if;
	if r::text ~ 'p[0-9]+_[0-9]' then raise exception 'no Unity id in a view: %', r; end if;

	-- The test clock: an hour on, then back.
	update public.t_clock set offset_s = 3600;
	if public.t_now() - now() <> interval '1 hour' then raise exception 'the test clock'; end if;
	update public.t_clock set offset_s = 0;

	-- Referral.
	update public.t_settings set ref_max = 2, ref_typed_max = 2;
	if public.r_code('spo') <> public.r_code('spo') then raise exception 'one code'; end if;
	if public.r_enter('spo', public.r_code('spo'), now()) <> 'self' then raise exception 'self'; end if;
	if public.r_enter('old', public.r_code('spo'), now() - interval '8 days') <> 'played' then raise exception 'a first launch 8 days old: not new'; end if;
	if public.r_enter('f1', 'nope', now()) <> 'unknown' then raise exception 'unknown code'; end if;
	if public.r_enter('f1', lower(public.r_code('spo')), now() - interval '6 days') <> 'ok' then raise exception 'a friend'; end if;
	if public.r_enter('f1', public.r_code('other'), now()) <> 'used' then raise exception 'one sponsor ever'; end if;
	perform public.r_enter('f2', public.r_code('spo'), now());
	if public.r_enter('f3', public.r_code('spo'), now()) <> 'full' then raise exception 'the cap on codes typed'; end if;
	if public.r_game('nobody', 'm-00000001') <> 'none' then raise exception 'no code, nothing counted'; end if;
	-- Five matches on one day: not yet; a call sent again counts once; one too soon after the last is refused and counted.
	-- From the next noon, Paris time: a run near midnight would otherwise see two days here.
	update public.t_clock set offset_s = extract(epoch from ((((now() at time zone 'Europe/Paris') + interval '12 hours')::date + time '12:00') at time zone 'Europe/Paris') - now())::integer;
	for n in 1 .. 5 loop
		update public.t_clock set offset_s = offset_s + 200;
		perform public.r_game('f1', 'f1-day1-' || n);
	end loop;
	for n in 6 .. 14 loop
		update public.t_clock set offset_s = offset_s + 200;
		perform public.r_game('f1', 'f1-day1-' || n);
	end loop;
	if (select cardinality(ends) from public.r_links where friend = 'f1') <> 10 then raise exception 'ten end times at most'; end if;
	if public.r_game('f1', 'f1-day1-14') <> 'ok' or (select played from public.r_links where friend = 'f1') <> 5 then raise exception 'a call sent again counts once'; end if;
	if exists (select 1 from public.t_rewards where kind = 'referral') then raise exception 'five matches on one day are not enough'; end if;
	if public.r_game('f1', 'f1-too-soon') <> 'soon' then raise exception 'three minutes apart'; end if;
	if (select sum(ref_soon) from public.t_days) < 1 then raise exception 'the soon ones counted'; end if;
	-- A time far ahead is taken as now.
	if public.r_game('f2', 'f2-ahead', now() + interval '1 hour') <> 'ok' then raise exception 'ahead'; end if;
	if (select ends[1] from public.r_links where friend = 'f2') > public.t_now() + interval '1 minute' then raise exception 'ahead: taken as now'; end if;
	if public.r_game('f1', 'f1-before', now() - interval '1 day') <> 'old' then raise exception 'a time in the future or before the code'; end if;
	-- The phone's own clock plays no part: the server's day changes.
	update public.t_clock set offset_s = offset_s + 86400;
	if public.r_game('f1', 'f1-day2-1') <> 'ok' then raise exception 'the second day'; end if;
	if (select qualified_at from public.r_links where friend = 'f1') is null then raise exception 'five matches on two days qualify'; end if;
	if (select cardinality(matches) from public.r_links where friend = 'f1') <> 0 then raise exception 'match ids emptied once qualified'; end if;
	update public.t_clock set offset_s = offset_s + 300;
	if public.r_game('f1', 'f1-day2-2') <> 'done' then raise exception 'qualified once'; end if;
	update public.t_clock set offset_s = 0;
	if (select array_agg(player || ':' || coins) from public.t_rewards where kind = 'referral') <> array['spo:500'] then raise exception 'the sponsor 500, the friend nothing: %', (select array_agg(player || ':' || coins) from public.t_rewards where kind = 'referral'); end if;
	r := public.r_view('spo');
	if jsonb_array_length(r->'friends') <> 2 or (r->>'reward')::int <> 500 or (r->>'games')::int <> 5 or (r->>'days')::int <> 2 or r::text ~ 'f[0-9]' then raise exception 'the sponsor sees counts only: %', r; end if;
	if exists (select 1 from public.t_rewards where kind = 'referral' and id like '%' || md5('f1') || '%') then raise exception 'a reward named after the friend'; end if;
	-- Played offline on two days, sent together later, in any order: each counted at its own end time.
	update public.t_settings set ref_max = 5, ref_typed_max = 5;
	update public.t_clock set offset_s = 0;
	perform public.r_enter('off', public.r_code('spo2'), null);
	update public.r_links set entered_at = now() - interval '3 days' where friend = 'off';
	if public.r_game('off', 'off-1', now() - interval '2 days') <> 'ok' or public.r_game('off', 'off-3', now() - interval '2 days' + interval '20 minutes') <> 'ok'
		or public.r_game('off', 'off-2', now() - interval '2 days' + interval '10 minutes') <> 'ok' then raise exception 'offline, day one'; end if;
	if public.r_game('off', 'off-2b', now() - interval '2 days' + interval '11 minutes') <> 'soon' then raise exception 'three minutes from any counted'; end if;
	if public.r_game('off', 'off-4', now() - interval '1 day') <> 'ok' then raise exception 'the fourth'; end if;
	if exists (select 1 from public.t_rewards where player = 'spo2') then raise exception 'four: not yet'; end if;
	if public.r_game('off', 'off-5', now() - interval '1 day' + interval '5 minutes') <> 'ok' then raise exception 'the fifth'; end if;
	if not exists (select 1 from public.t_rewards where player = 'spo2') then raise exception 'five offline on two days'; end if;
	if (select cardinality(ends) + cardinality(matches) from public.r_links where friend = 'off') <> 0 then raise exception 'end times emptied once qualified'; end if;
	update public.t_settings set ref_max = 2, ref_typed_max = 2;
	-- A setting that brings places to 0: no row for them (the phone would wait 30 days), the others paid.
	declare
		tz bigint;
	begin
		update public.t_settings set prize_per_head = 1;
		tz := pg_temp.t(8);
		perform public.t_tick();
		for n in 1 .. 5 loop perform pg_temp.play(tz); perform public.t_tick(); end loop;
		if exists (select 1 from public.t_rewards where id like 't' || tz || ':%' and (coins < 1 or coins > 5000)) then raise exception 'a prize row out of 1..5000'; end if;
		if (select count(*) from public.t_rewards where id like 't' || tz || ':%') >= 6 then raise exception 'places at 0 got rows: %', public.t_prizes(8, 8); end if;
		if (select status from public.tournaments where id = tz) <> 'done' then raise exception 'the tournament ends all the same'; end if;
		update public.t_settings set prize_per_head = 100;
	end;
	-- The phone tells a prize from a reward by the id's first letter (the game's docs/tournois-1041.md): keep it.
	if exists (select 1 from public.t_rewards where (kind = 'prize' and id !~ '^t') or (kind = 'referral' and id !~ '^r')) then raise exception 'ids: t for a prize, r for a reward'; end if;
	-- A prize taken: once per attempt; another attempt (a second phone, an older save) is told it is taken.
	select id, player into w, y from public.t_rewards where kind = 'prize' and claimed_at is null order by id limit 1;
	if public.t_take(y, w, 'att-aaaaaaaa') <> 'yes' then raise exception 'take'; end if;
	for n in 1 .. 10 loop
		if public.t_take(y, w, 'att-aaaaaaaa') <> 'yes' then raise exception 'the same attempt again'; end if;
	end loop;
	if public.t_take(y, w, 'att-bbbbbbbb') <> 'taken' then raise exception 'another attempt'; end if;
	if public.t_take('someone-else', w, 'att-cccccccc') <> 'unknown' then raise exception 'another account''s prize'; end if;
	if (select count(*) from public.t_rewards where id = w) <> 1 or not (public.t_rewards_of(y, 'prize')->'list'->0 ? 'taken') then raise exception 'one row, marked taken'; end if;
	update public.t_rewards set created_at = now() - interval '31 days' where id = w;
	if public.t_take(y, w, 'att-aaaaaaaa') <> 'unknown' then raise exception 'past its time'; end if;
	update public.t_rewards set created_at = now() where id = w;

	-- Rows by hand for 13 to 15 players: no place earns less when one more player comes, from 6 to 16.
	update public.t_settings set prize_rows = '{"13": [490, 310, 200, 130, 70, 60, 40], "14": [490, 310, 210, 140, 80, 70, 50, 50], "15": [500, 310, 210, 150, 90, 80, 60, 60, 40]}';
	if public.t_prizes(13, 1300) <> array[490, 310, 200, 130, 70, 60, 40] or public.t_prizes(15, 1500) <> array[500, 310, 210, 150, 90, 80, 60, 60, 40] then raise exception 'rows by hand'; end if;
	for n in 6 .. 15 loop
		pr := public.t_prizes(n + 1, (n + 1) * 100);
		if exists (select 1 from unnest(public.t_prizes(n, n * 100)) with ordinality a(v, k) where v > coalesce(pr[k], 0)) then raise exception 'a place earns less at % players: % then %', n + 1, public.t_prizes(n, n * 100), pr; end if;
	end loop;
	update public.t_settings set prize_rows = '{}';
	-- A free entry: the prizes come from prize_per_head, not from the fees.
	if length(public.r_code('len6')) <> 6 then raise exception 'codes of six'; end if;
	update public.t_settings set entry_coins = 0;
	if public.t_prizes(8, 8 * (select prize_per_head from public.t_settings)) <> array[320, 200, 120, 80, 40, 40] then raise exception 'free entry, same prizes'; end if;
	update public.t_settings set entry_coins = 100;
	-- The trial: from 22:30 Paris until midnight, a slot every 20 minutes, 2 players enough, free, no prize; a tournament
	-- started before midnight ends after it; then the normal slots, by themselves, none before open_from.
	declare
		day0 date := (now() at time zone 'Europe/Paris')::date + 5;
		tr bigint;
		gid bigint;
		sl jsonb;
	begin
		delete from public.tournaments where status = 'planned' and not exists (select 1 from public.t_entries e where e.tournament = tournaments.id);
		update public.t_clock set offset_s = extract(epoch from ((day0 + time '22:30') at time zone 'Europe/Paris') - now())::integer;
		update public.t_settings set trial_every_min = 20, trial_until = (day0 + 1)::timestamp at time zone 'Europe/Paris', open_from = (day0 + 3 + time '18:00') at time zone 'Europe/Paris';
		perform public.t_plan();
		if (select count(*) from public.tournaments where trial and status = 'planned') <> 4 then raise exception 'trial slots 22:40 to 23:40: %', (select array_agg(starts_at at time zone 'Europe/Paris' order by starts_at) from public.tournaments where trial); end if;
		if exists (select 1 from public.tournaments where not trial and status = 'planned' and starts_at < (day0 + 3 + time '18:00') at time zone 'Europe/Paris') then raise exception 'no public slot before open_from'; end if;
		sl := public.t_slots('tr1');
		if (sl->>'opens')::bigint <> (extract(epoch from (day0 + 3 + time '18:00') at time zone 'Europe/Paris') * 1000)::bigint or not (sl->'slots'->0->>'test')::boolean
			or (sl->'slots'->0->>'fee')::int <> 0 or (sl->'slots'->0->>'min')::int <> 2 then raise exception 'list in the trial: %', sl; end if;
		select id into tr from public.tournaments where trial order by starts_at desc limit 1;
		perform public.t_enter('tr1', tr, 'Un', 1000::smallint);
		perform public.t_enter('tr2', tr, 'Deux', 1100::smallint);
		update public.t_clock set offset_s = offset_s + 50 * 60;
		perform public.t_pay('tr1', tr); perform public.t_pay('tr2', tr);
		update public.t_clock set offset_s = offset_s + 19 * 60;
		perform public.t_seen('tr1'); perform public.t_seen('tr2');
		update public.t_clock set offset_s = offset_s + 2 * 60;
		perform public.t_tick();
		if (select status from public.tournaments where id = tr) <> 'running' then raise exception 'two players start a trial'; end if;
		-- After midnight: four rounds, each a rematch, then the end.
		update public.t_clock set offset_s = offset_s + 30 * 60;
		-- Ruled from the two phones' words: one alone waits, two agreeing rule, a third player is refused.
		select id into gid from public.t_games where tournament = tr and ruled_at is null;
		if public.t_word('tr1', gid, 'won') <> 'ok' or (select ruled_at from public.t_games where id = gid) is not null then raise exception 'one word waits'; end if;
		if public.t_word('someone', gid, 'won') <> 'refused' then raise exception 'another player''s word'; end if;
		if exists (select 1 from jsonb_array_elements(public.t_waiting()) wt(v) where (wt.v->>'id')::bigint = gid) then raise exception 'rated-match never asked for a trial game'; end if;
		perform public.t_word('tr2', gid, 'lost');
		if (select winner from public.t_games where id = gid) <> 'tr1' or (select how from public.t_games where id = gid) <> 'words' then raise exception 'two words agreeing rule'; end if;
		perform public.t_tick();
		for k in 2 .. 4 loop
			select id into gid from public.t_games where tournament = tr and ruled_at is null;
			perform public.t_word('tr1', gid, 'won'); perform public.t_word('tr2', gid, case when k = 3 then 'won' else 'lost' end);
			perform public.t_tick();
		end loop;
		if (select how from public.t_games where tournament = tr and round = 3) <> 'void' then raise exception 'two words disagreeing void'; end if;
		if (select status from public.tournaments where id = tr) <> 'done' or (select count(*) from public.t_games where tournament = tr) <> 4 then raise exception 'the trial ends after midnight: %', (select status from public.tournaments where id = tr); end if;
		if exists (select 1 from public.t_rewards where id like 't' || tr || ':%') then raise exception 'no prize in a trial'; end if;
		if (public.t_state('tr1', tr)->'state'->>'test')::boolean is not true or (public.t_state('tr1', tr)->'state'->>'refund')::boolean then raise exception 'the state says test'; end if;
		perform public.t_plan();
		if exists (select 1 from public.tournaments where trial and starts_at > now()) and exists (select 1 from public.tournaments where trial and status = 'planned' and starts_at > (day0 + 1)::timestamp at time zone 'Europe/Paris') then raise exception 'no trial slot after midnight'; end if;
		update public.t_clock set offset_s = extract(epoch from ((day0 + 3 + time '12:00') at time zone 'Europe/Paris') - now())::integer;
		perform public.t_plan();
		if not exists (select 1 from public.tournaments where not trial and starts_at = (day0 + 3 + time '18:30') at time zone 'Europe/Paris') then raise exception 'the normal slots come back by themselves'; end if;
		if exists (select 1 from public.tournaments where not trial and status = 'planned' and starts_at < (day0 + 3 + time '18:00') at time zone 'Europe/Paris') then raise exception 'still none before open_from'; end if;
		-- Every 30 minutes: on :00 and :30. A step that is no divisor of 60 is refused (the slots would drift each hour).
		delete from public.tournaments where status = 'planned' and not exists (select 1 from public.t_entries e where e.tournament = tournaments.id);
		update public.t_clock set offset_s = extract(epoch from ((day0 + 5 + time '22:10') at time zone 'Europe/Paris') - now())::integer;
		update public.t_settings set trial_every_min = 30, trial_until = (day0 + 6)::timestamp at time zone 'Europe/Paris', open_from = (day0 + 9)::timestamp at time zone 'Europe/Paris';
		perform public.t_plan();
		if (select array_agg(to_char(starts_at at time zone 'Europe/Paris', 'HH24:MI') order by starts_at) from public.tournaments where trial and status = 'planned')
			<> array['22:30', '23:00', '23:30'] then raise exception 'trial every 30 min: %', (select array_agg(starts_at at time zone 'Europe/Paris' order by starts_at) from public.tournaments where trial and status = 'planned'); end if;
		begin
			update public.t_settings set trial_every_min = 240;
			raise exception 'a trial step of 240 min taken';
		exception when check_violation then null;
		end;
		delete from public.tournaments where status = 'planned' and not exists (select 1 from public.t_entries e where e.tournament = tournaments.id);
		update public.t_settings set trial_until = null, open_from = null, trial_every_min = 30;
		update public.t_clock set offset_s = 0;
	end;

	-- Prize shares are settings.
	update public.t_settings set prize_small = '[1, 1]';
	if public.t_prizes(8, 100) <> array[50, 50] then raise exception 'prize shares from the settings: %', public.t_prizes(8, 100); end if;
	update public.t_settings set prize_small = '[320, 200, 120, 80, 40, 40]';

	-- A friend that qualifies, erases its account and comes back, eleven times: ten rewards at most for the sponsor.
	update public.t_settings set ref_max = 10, ref_typed_max = 50;
	for i in 1 .. 11 loop
		perform public.r_enter('again' || i, public.r_code('farm'), now());
		perform pg_temp.qualify('again' || i);
		perform public.t_forget(array['again' || i]);
	end loop;
	if (select count(*) from public.t_rewards where player = 'farm' and kind = 'referral') <> 10 then raise exception 'farming a sponsor: % rewards', (select count(*) from public.t_rewards where player = 'farm'); end if;
	if public.r_enter('again12', public.r_code('farm'), now()) <> 'full' then raise exception 'full after ten, even with no link left'; end if;
	-- Ten friends who never play do not close the code: an eleventh who plays pays the sponsor. Fifty typed close it.
	for i in 1 .. 10 loop perform public.r_enter('idle' || i, public.r_code('honest'), now()); end loop;
	if public.r_enter('player11', public.r_code('honest'), now()) <> 'ok' then raise exception 'the eleventh friend'; end if;
	perform pg_temp.qualify('player11');
	if (select count(*) from public.t_rewards where player = 'honest') <> 1 or (public.r_view('honest')->>'rewarded')::int <> 1 then raise exception 'the eleventh pays: %', public.r_view('honest'); end if;
	for i in 12 .. 50 loop perform public.r_enter('idle' || i, public.r_code('honest'), now()); end loop;
	if public.r_enter('idle51', public.r_code('honest'), now()) <> 'full' then raise exception 'fifty typed close a code'; end if;
	update public.t_settings set ref_max = 2;

	-- An account erased: its referral rows, rewards and coming entries go; a tournament's table keeps a nameless line.
	perform public.t_forget(array['spo', (select player from public.t_entries where tournament = t and place = 2 and pool = 1)]);
	if exists (select 1 from public.r_codes where player = 'spo') or exists (select 1 from public.r_links where sponsor = 'spo') or exists (select 1 from public.t_rewards where player = 'spo') then raise exception 'referral rows of an erased account'; end if;
	if (select count(*) from public.t_entries where tournament = t and pool = 1 and player like 'gone:%' and nick = '') <> 1 then raise exception 'a nameless line'; end if;

	-- Missed while the service was off: found again from rated-match's hashes.
	perform public.r_code('late');
	if public.t_forget_hashes(array[encode(sha256(convert_to('petanque-erase:late', 'UTF8')), 'hex')]) <> 0 and exists (select 1 from public.r_codes where player = 'late') then raise exception 'forgotten from its hash'; end if;
	if exists (select 1 from public.r_codes where player = 'late') then raise exception 'forgotten from its hash'; end if;

	-- A sponsor away for two months still finds its reward; gone after 12 months; a prize goes after 30 days.
	update public.t_clock set offset_s = 60 * 86400;
	perform public.t_purge();
	if jsonb_array_length(public.t_rewards_of('farm', 'referral')->'list') <> 10 then raise exception 'referral rewards kept past 30 days'; end if;
	if exists (select 1 from public.t_rewards where kind = 'prize') then raise exception 'prizes go after 30 days'; end if;
	update public.t_clock set offset_s = 370 * 86400;
	perform public.t_purge();
	if exists (select 1 from public.t_rewards where player = 'farm') then raise exception 'referral rewards go after 12 months'; end if;
	update public.t_clock set offset_s = 0;

	-- The day's totals, no id.
	if (select tournaments from public.t_days where day = (now() at time zone 'Europe/Paris')::date) < 3 or (select cancelled from public.t_days where day = (now() at time zone 'Europe/Paris')::date) < 1 or (select codes from public.t_days where day = (now() at time zone 'Europe/Paris')::date) <> 63 or (select sum(qualified) from public.t_days) <> 13 then
		raise exception 'totals: %', (select to_jsonb(d) from public.t_days d where day = (now() at time zone 'Europe/Paris')::date);
	end if;
end;
$$;

-- The points formula: scores, points and goal average, byes, forfeits, the order, the finals for 2 to 13 players.
do $$
declare
	t bigint;
	g public.t_games;
	g2 public.t_games;
	g3 public.t_games;
	e public.t_entries;
	r jsonb;
	n int;
	k int;
	sz int;
begin
	update public.t_settings set prize_per_head = 100;
	-- A score kept at the target (9-5 is 7-5, 9-8 is 7-6); the winner behind is no score (7-4, as a bye); a forfeit 7-4 for the
	-- side seen and 0-7 for the other; nobody: 0 point each.
	t := pg_temp.t(6);
	perform public.t_tick();
	select * into g from public.t_games where tournament = t and round = 1 order by id limit 1;
	select * into g2 from public.t_games where tournament = t and round = 1 order by id offset 1 limit 1;
	select * into g3 from public.t_games where tournament = t and round = 1 order by id offset 2 limit 1;
	perform public.t_rule(g.id, g.a, 'rated', 9, 5);
	perform public.t_rule(g2.id, g2.b, 'forfeit');
	perform public.t_rule(g3.id, null, 'none');
	if (select array[a_score, b_score] from public.t_games where id = g.id) <> array[7, 5]::smallint[] then raise exception 'capped at 7: %', (select array[a_score, b_score] from public.t_games where id = g.id); end if;
	select * into e from public.t_entries where tournament = t and player = g.a;
	if (e.pts, e.scored, e.conceded, e.wins) <> (3, 7, 5, 1) then raise exception 'the winner: %', to_jsonb(e); end if;
	select * into e from public.t_entries where tournament = t and player = g.b;
	if (e.pts, e.scored, e.conceded, e.wins) <> (1, 5, 7, 0) then raise exception 'the loser: %', to_jsonb(e); end if;
	-- The forfeit's row shows what the side seen counts (7-4), and says it was a forfeit.
	if (select array[a_score, b_score] from public.t_games where id = g2.id) <> array[4, 7]::smallint[] then raise exception 'the forfeit''s score'; end if;
	select * into e from public.t_entries where tournament = t and player = g2.b;
	if (e.pts, e.scored, e.conceded) <> (3, 7, 4) then raise exception 'the side seen: %', to_jsonb(e); end if;
	select * into e from public.t_entries where tournament = t and player = g2.a;
	if (e.pts, e.scored, e.conceded) <> (0, 0, 7) then raise exception 'the absent: %', to_jsonb(e); end if;
	if exists (select 1 from public.t_entries where tournament = t and player in (g3.a, g3.b) and (pts, scored, conceded) <> (0, 0, 0)) then raise exception 'nobody'; end if;
	-- Same points, the goal average first: the forfeit's +3 before the 7-5's +2.
	if (select rank from public.t_order(t, 1::smallint) where player = g2.b) <> 1 or (select rank from public.t_order(t, 1::smallint) where player = g.a) <> 2 then raise exception 'points then goal average'; end if;
	perform public.t_tick();
	select * into g from public.t_games where tournament = t and round = 2 order by id limit 1;
	perform public.t_rule(g.id, g.a, 'rated', 5, 6);
	if (select array[a_score, b_score] from public.t_games where id = g.id) <> array[7, 4]::smallint[] then raise exception 'the winner behind: no score'; end if;
	select * into g from public.t_games where tournament = t and round = 2 order by id offset 1 limit 1;
	perform public.t_rule(g.id, g.b, 'rated', 9, 8);
	if (select array[a_score, b_score] from public.t_games where id = g.id) <> array[6, 7]::smallint[] then raise exception '9-8 is 7-6'; end if;
	-- The formula is the one of the start: a change of the settings now leaves it alone.
	update public.t_settings set pool_rounds = 1, finals = 0;
	if (public.t_rules(t)->>'pool_rounds')::int <> 3 or public.t_rounds(t, 1::smallint) <> 5 then raise exception 'the formula copied at the start'; end if;
	if (public.t_slots('nobody')->'formula'->>'poolRounds')::int <> 1 then raise exception 'the list tells today''s formula'; end if;
	update public.t_settings set pool_rounds = 3, finals = 4;
	if public.t_slots('nobody')->'formula' <> '{"poolRounds": 3, "win": 3, "loss": 1, "absent": 0, "finals": 4, "target": 7, "limit": 600, "byeFor": 7, "byeAgainst": 4}'::jsonb then raise exception 'the formula in the list: %', public.t_slots('nobody')->'formula'; end if;
	-- A semi-final nobody won: the better ranked goes on.
	perform pg_temp.play(t); perform public.t_tick();
	perform pg_temp.play(t); perform public.t_tick();
	select * into g from public.t_games where tournament = t and kind = 'semi' order by id limit 1;
	if (select pool_rank from public.t_entries where tournament = t and player = g.a) <> 1 then raise exception 'the 1st is a in the first semi'; end if;
	perform public.t_rule(g.id, null, 'void');
	perform pg_temp.play(t); perform public.t_tick();
	if not exists (select 1 from public.t_games where tournament = t and kind = 'final' and g.a in (a, b)) then raise exception 'a void semi: the better ranked in the final'; end if;
	if not exists (select 1 from public.t_games where tournament = t and kind = 'third' and g.b in (a, b)) then raise exception 'and the other in the third place'; end if;
	if (select count(*) from public.t_entries where tournament = t and place is not null) <> 2 then raise exception '5th and 6th placed before the final'; end if;
	-- A final nobody won: the better ranked of the two wins it.
	select * into g from public.t_games where tournament = t and kind = 'final';
	if (select pool_rank from public.t_entries where tournament = t and player = g.a) > (select pool_rank from public.t_entries where tournament = t and player = g.b) then raise exception 'the final''s a is the better ranked'; end if;
	perform public.t_rule(g.id, null, 'none');
	if (select place from public.t_entries where tournament = t and player = g.a) is not null then raise exception 'not placed before the round ends'; end if;
	perform pg_temp.play(t); perform public.t_tick();
	if (select status from public.tournaments where id = t) <> 'done' then raise exception 'six: done'; end if;
	if (select place from public.t_entries where tournament = t and player = g.a) <> 1 then raise exception 'a void final: the better ranked is 1st'; end if;

	-- 2 to 16 players through: places 1..n, everyone done, the right number of games, one bye each at most in the pool.
	foreach sz in array array[2, 3, 4, 5, 6, 7, 9, 13, 16] loop
		t := pg_temp.t(sz);
		if sz < 6 then update public.tournaments set trial = true where id = t; end if;
		perform public.t_tick();
		k := 0;
		while (select status from public.tournaments where id = t) = 'running' and k < 8 loop
			perform pg_temp.play(t); perform public.t_tick();
			k := k + 1;
		end loop;
		if (select status from public.tournaments where id = t) <> 'done' then raise exception '% players: not done after % rounds', sz, k; end if;
		if k <> (case when sz >= 4 then 5 else 4 end) then raise exception '% players: % rounds', sz, k; end if;
		if (select array_agg(place order by place) from public.t_entries where tournament = t) <> (select array_agg(i::smallint order by i) from generate_series(1, sz) i) then
			raise exception '% players: places %', sz, (select array_agg(place order by place) from public.t_entries where tournament = t);
		end if;
		if exists (select 1 from public.t_games where tournament = t and how = 'bye' and kind = 'pool' group by a having count(*) > 1) and sz > 2 then raise exception '% players: two byes', sz; end if;
		if exists (select 1 from public.t_entries x where x.tournament = t and not (public.t_state(x.player, t)->'state'->>'done')::boolean) then raise exception '% players: someone not done', sz; end if;
		if (select count(*) from public.t_games where tournament = t and kind = 'final') <> 1 then raise exception '% players: one final', sz; end if;
		if sz >= 4 and (select count(*) from public.t_games where tournament = t and kind = 'semi') <> 2 then raise exception '% players: two semis', sz; end if;
		if (select player from public.t_entries where tournament = t and place = 1) <> (select player from public.t_entries where tournament = t order by elo desc limit 1) then raise exception '% players: the best wins', sz; end if;
	end loop;

	-- Two players in a trial: three pool games against each other, then the final; the 3rd of three is done after the pool.
	t := pg_temp.t(3);
	update public.tournaments set trial = true where id = t;
	perform public.t_tick();
	for n in 1 .. 3 loop perform pg_temp.play(t); perform public.t_tick(); end loop;
	r := public.t_state((select player from public.t_entries where tournament = t and pool_rank = 3), t);
	if not (r->'state'->>'done')::boolean or (r->'state'->>'waiting')::boolean or (r->'state'->>'place')::int <> 3 or r->'state'->'kinds' <> '["pool", "pool", "pool", "place"]'::jsonb then raise exception 'the 3rd of three: %', r; end if;
	r := public.t_state((select player from public.t_entries where tournament = t and pool_rank = 1), t);
	if (r->'state'->>'done')::boolean or r->'state'->'kinds' <> '["pool", "pool", "pool", "final"]'::jsonb or (r->'state'->>'rounds')::int <> 4
		or r->'state'->'finals' <> jsonb_build_array(jsonb_build_object('kind', 'final', 'places', '[1, 2]'::jsonb, 'a', r->'state'->'finals'->0->>'a', 'b', r->'state'->'finals'->0->>'b', 'sa', null, 'sb', null, 'how', null, 'w', null, 'me', 'a'), r->'state'->'finals'->1) then
		raise exception 'the 1st of three: %', r;
	end if;
	-- In the pool, the path is the pool's only.
	t := pg_temp.t(8);
	perform public.t_tick();
	r := public.t_state((select player from public.t_entries where tournament = t order by elo desc limit 1), t);
	if r->'state'->'kinds' <> '["pool", "pool", "pool"]'::jsonb or (r->'state'->>'rounds')::int <> 3 or r->'state'->'finals' <> '[]'::jsonb
		or r->'state'->'game'->>'kind' <> 'pool' or (r->'state'->'game'->>'target')::int <> 7 or (r->'state'->'game'->>'limit')::int <> 600 or (r->'state'->'table'->0->>'rank')::int < 1 then raise exception 'in the pool: %', r; end if;

	-- A trial game ruled by both phones' words: their scores when they agree, mirrored; else no score.
	t := pg_temp.t(4);
	update public.tournaments set trial = true where id = t;
	perform public.t_tick();
	select * into g from public.t_games where tournament = t and round = 1 order by id limit 1;
	perform public.t_word(g.a, g.id, 'won', 7, 3);
	perform public.t_word(g.b, g.id, 'lost', 3, 7);
	if (select array[a_score, b_score] from public.t_games where id = g.id) <> array[7, 3]::smallint[] then raise exception 'agreed words: %', (select to_jsonb(x) from public.t_games x where id = g.id); end if;
	select * into g from public.t_games where tournament = t and round = 1 order by id offset 1 limit 1;
	perform public.t_word(g.a, g.id, 'lost', 2, 7);
	perform public.t_word(g.b, g.id, 'won', 7, 4);
	if (select array[a_score, b_score] from public.t_games where id = g.id) <> array[4, 7]::smallint[] then raise exception 'words with two scores: no score'; end if;
	-- A word alone in a trial (the other phone left for good): it rules 90 s later, no score; a game nobody spoke of
	-- (both still playing) is left alone; a late second word changes nothing; never outside a trial.
	t := pg_temp.t(10);
	update public.tournaments set trial = true where id = t;
	perform public.t_tick();
	n := (select offset_s from public.t_clock);
	perform public.t_word(x.a, x.id, 'won', 7, 1) from (select * from public.t_games where tournament = t and round = 1 order by id offset 0 limit 1) x;
	perform public.t_word(x.b, x.id, 'lost') from (select * from public.t_games where tournament = t and round = 1 order by id offset 1 limit 1) x;
	perform public.t_word(x.a, x.id, 'lost') from (select * from public.t_games where tournament = t and round = 1 order by id offset 2 limit 1) x;
	perform public.t_word(x.b, x.id, 'won') from (select * from public.t_games where tournament = t and round = 1 order by id offset 3 limit 1) x;
	-- The fifth game: nobody spoke. A null word is refused and starts no clock; even an old word_at without a word rules nothing.
	select * into g from public.t_games where tournament = t and round = 1 order by id offset 4 limit 1;
	if public.t_word(g.a, g.id, null) <> 'refused' or (select word_at from public.t_games where id = g.id) is not null then raise exception 'a null word'; end if;
	update public.t_clock set offset_s = n + 30;
	perform public.t_word(x.a, x.id, 'won') from (select * from public.t_games where tournament = t and round = 1 order by id offset 0 limit 1) x;
	if (select word_at from public.t_games where tournament = t and round = 1 order by id limit 1) <> now() + make_interval(secs => n) then raise exception 'the same word again moved the clock'; end if;
	update public.t_clock set offset_s = n + 89;
	perform public.t_tick();
	if exists (select 1 from public.t_games where tournament = t and ruled_at is not null) then raise exception 'a word alone ruled at 89 s'; end if;
	update public.t_games set word_at = public.t_now() - interval '10 minutes' where id = g.id;
	update public.t_clock set offset_s = n + 90;
	perform public.t_tick();
	select jsonb_agg(case when x.ruled_at is null then 'open' else x.how || ':' || case x.winner when x.a then 'a' when x.b then 'b' else '-' end || ':' || x.a_score || '-' || x.b_score end order by x.id)
		into r from public.t_games x where x.tournament = t and x.round = 1;
	if r is distinct from '["words:a:7-4", "words:a:7-4", "words:b:4-7", "words:b:4-7", "open"]'::jsonb then raise exception 'a word alone at 90 s: %', r; end if;
	-- Points once: the winner's win, the loser's loss; a late second word, even one that disagrees, changes nothing.
	select * into g from public.t_games where tournament = t and round = 1 order by id limit 1;
	perform public.t_word(g.b, g.id, 'won');
	if (select array[winner, how] from public.t_games where id = g.id) is distinct from array[g.a, 'words']
		or (select array[pts, wins, scored, conceded]::int[] from public.t_entries where tournament = t and player = g.a) is distinct from array[3, 1, 7, 4]
		or (select array[pts, wins, scored, conceded]::int[] from public.t_entries where tournament = t and player = g.b) is distinct from array[1, 0, 4, 7] then
		raise exception 'a late second word: %', (select jsonb_agg(to_jsonb(e2)) from public.t_entries e2 where tournament = t and player in (g.a, g.b));
	end if;
	-- The silent game's phones speak at last: they agree, and the rule of two words stands.
	select * into g from public.t_games where tournament = t and round = 1 order by id offset 4 limit 1;
	perform public.t_word(g.b, g.id, 'won', 7, 5); perform public.t_word(g.a, g.id, 'lost', 5, 7);
	if (select array[a_score, b_score] from public.t_games where id = g.id) is distinct from array[5, 7]::smallint[] then raise exception 'two words after the lone ones'; end if;
	-- A word alone from before this rule (no word_at) waits for the cutoff, both sides seen: then nobody, as before.
	perform public.t_tick();
	select * into g from public.t_games where tournament = t and round = 2 order by id limit 1;
	if g.id is null then raise exception 'no second round'; end if;
	update public.t_games set a_word = 'won', a_seen_at = public.t_now(), b_seen_at = public.t_now() where id = g.id;
	update public.t_clock set offset_s = n + 90 + 400;
	perform public.t_tick();
	if (select ruled_at from public.t_games where id = g.id) is not null then raise exception 'a word without word_at ruled before the cutoff'; end if;
	update public.t_clock set offset_s = n + 90 + 960 + 360 + 5;
	perform public.t_tick();
	if (select array[how, coalesce(winner, '-')] from public.t_games where id = g.id) is distinct from array['none', '-'] then raise exception 'a word without word_at at the cutoff: %', (select to_jsonb(x) from public.t_games x where id = g.id); end if;
	-- Outside a trial, a word alone is never read.
	update public.t_clock set offset_s = n;
	t := pg_temp.t(8);
	perform public.t_tick();
	select * into g from public.t_games where tournament = t and round = 1 order by id limit 1;
	update public.t_games set a_word = 'won', word_at = public.t_now() - interval '10 minutes' where id = g.id;
	perform public.t_tick();
	if (select ruled_at from public.t_games where id = g.id) is not null then raise exception 'a word alone ruled a public game'; end if;
	-- One tournament at a time: a player still in one cannot pay the next; once placed, it can.
	insert into public.tournaments (starts_at) values (now() + interval '10 minutes' + interval '3 seconds') returning id into n;
	select * into e from public.t_entries where tournament = t and place is null limit 1;
	perform public.t_enter(e.player, n, 'Busy', 1000::smallint);
	if public.t_pay(e.player, n) <> 'busy' then raise exception 'paid while in a running tournament'; end if;
	update public.t_entries set place = 9 where tournament = t and player = e.player;
	if public.t_pay(e.player, n) <> 'ok' then raise exception 'placed: free for the next'; end if;
	-- A settings change while a tournament runs: its delays and its prize table stay those of its start.
	t := pg_temp.t(8);
	perform public.t_tick();
	update public.t_settings set forfeit_s = 1, round_s = 60, prize_per_head = 1;
	update public.t_pools set round_at = now() - interval '30 seconds' where tournament = t;
	perform public.t_tick();
	if exists (select 1 from public.t_games where tournament = t and ruled_at is not null) then raise exception 'a forfeit by a setting changed mid-tournament'; end if;
	for k in 1 .. 5 loop perform pg_temp.play(t); perform public.t_tick(); end loop;
	if (select sum(coins) from public.t_rewards where id like 't' || t || ':%') <> 800 then raise exception 'the pot of the start: %', (select sum(coins) from public.t_rewards where id like 't' || t || ':%'); end if;
	if (select round_s from public.t_settings) = 60 then update public.t_settings set forfeit_s = 180, round_s = 960, prize_per_head = 100; end if;
	-- In the finals, a game ruled gives its places at once, even while a semi still plays; the final too, before the third.
	t := pg_temp.t(8);
	perform public.t_tick();
	for k in 1 .. 3 loop perform pg_temp.play(t); perform public.t_tick(); end loop;
	select * into g from public.t_games where tournament = t and kind = 'place' order by id limit 1;
	perform public.t_rule(g.id, g.a, 'rated', 7, 2);
	perform public.t_tick();
	if (select count(*) from public.t_entries where tournament = t and player in (g.a, g.b) and place is not null) <> 2
		or not exists (select 1 from public.t_rewards where id = 't' || t || ':' || g.a) then raise exception 'places and prize at once'; end if;
	if (select status from public.tournaments where id = t) <> 'running' or not exists (select 1 from public.t_games where tournament = t and kind = 'semi' and ruled_at is null) then raise exception 'a semi still open'; end if;
	r := public.t_state(g.a, t);
	if not (r->'state'->>'done')::boolean or (r->'state'->>'place')::int is null then raise exception 'done with its place: %', r; end if;
	-- Someone with no pool (out, or not entered): not waiting, no polling.
	r := public.t_state('nobody-here', t);
	if (r->'state'->>'waiting')::boolean or r->'state'->>'next' is not null then raise exception 'no pool: %', r; end if;
	-- rated-match's agreed score, each side's.
	t := pg_temp.t(6);
	perform public.t_tick();
	select * into g from public.t_games where tournament = t and round = 1 order by id limit 1;
	update public.t_games set session = 'sc-' || g.id where id = g.id;
	perform public.t_rated(g.id, 'sc-' || g.id, now(), g.b, g.a, g.a, 4, 7);
	if (select array[a_score, b_score] from public.t_games where id = g.id) <> array[7, 4]::smallint[] then raise exception 'rated-match''s score, by side'; end if;
end;
$$;

-- A statement stopped by the service's timeout (T_DB_STATEMENT_MS) in the middle of a tick leaves the tournament as it
-- was, and the next tick goes on: each call is one function, all or nothing. Made slow here by a trigger.
create function public.t_test_slow() returns trigger language plpgsql as $$ begin perform pg_sleep(0.3); return new; end $$;
create temp table slow as select pg_temp.t(8) as t;
select public.t_tick() is not null as paired;
select pg_temp.play(t) > 0 as played from slow;
create temp table slow_before as select (select md5(string_agg(x::text, ',' order by x.id)) from public.t_games x where x.tournament = slow.t) g,
	(select md5(string_agg(e::text, ',' order by e.player)) from public.t_entries e where e.tournament = slow.t) e,
	(select md5(string_agg(p::text, ',' order by p.pool)) from public.t_pools p where p.tournament = slow.t) p from slow;
create trigger t_test_slow before insert on public.t_games for each row execute function public.t_test_slow();
savepoint slow_tick;
set local statement_timeout = '100ms';
\set ON_ERROR_STOP 0
\echo 'tournaments_test: the timeout below is expected'
select public.t_tick();
\set ON_ERROR_STOP 1
rollback to savepoint slow_tick;
drop trigger t_test_slow on public.t_games;
do $$
declare
	t bigint := (select t from slow);
	k int;
begin
	if (select count(*) from public.t_games where tournament = t and round = 2) > 0
		or (select g from slow_before) is distinct from (select md5(string_agg(x::text, ',' order by x.id)) from public.t_games x where x.tournament = t)
		or (select e from slow_before) is distinct from (select md5(string_agg(e::text, ',' order by e.player)) from public.t_entries e where e.tournament = t)
		or (select p from slow_before) is distinct from (select md5(string_agg(p::text, ',' order by p.pool)) from public.t_pools p where p.tournament = t)
		then raise exception 'a tick stopped by the timeout left something'; end if;
	for k in 1 .. 6 loop perform public.t_tick(); perform pg_temp.play(t); end loop;
	perform public.t_tick();
	if (select status from public.tournaments where id = t) <> 'done'
		or (select count(distinct place) from public.t_entries where tournament = t) <> 8 then raise exception 'the next ticks end it: %', (select status from public.tournaments where id = t); end if;
end;
$$;

select 'tournaments_test: ok';
rollback;
