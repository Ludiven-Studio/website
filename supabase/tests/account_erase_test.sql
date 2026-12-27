-- The deletion finished by the server (20261218120000, 20261227020000), on a throwaway database (the shot prizes', async games' and rated
-- migrations applied): psql -v ON_ERROR_STOP=1 -f supabase/tests/account_erase_test.sql. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

create or replace function pg_temp.refused(q text) returns text language plpgsql as $$
begin
	execute q;
	return 'taken';
exception when others then
	return 'refused';
end $$;

-- A request: the clear id for the sweep, its hash for 30 days, the first try after the phone's own steps.
select public.account_erase_ask('eA0000', 900);
select pg_temp.expect((select (next_at between now() + interval '14 minutes' and now() + interval '16 minutes')::text
	from public.account_erasures where player = 'eA0000'), 'true', 'the first try 15 minutes on');
select pg_temp.expect((select count(*)::text from public.account_erased where id_hash = public.account_erase_hash('eA0000')
	and not finished), '1', 'its hash kept, unfinished');
select pg_temp.expect((select count(*)::text from public.account_erased where id_hash like '%eA0000%'), '0', 'no clear id in the hash');
select pg_temp.expect(public.account_erased_has('eA0000')::text, 'true', 'a deleted player is known');
select pg_temp.expect(public.account_erased_has('eB0000')::text, 'false', 'another is not');
select pg_temp.expect(public.account_erased_has(null)::text, 'false', 'nobody is not');
select pg_temp.expect(pg_temp.refused($q$select public.account_erase_ask('gone:x', 0)$q$), 'refused', 'a tombstone is no player');
select pg_temp.expect(pg_temp.refused($q$select public.account_erase_ask('', 0)$q$), 'refused', 'an empty id is no player');

-- Asked again (the phone runs its deletion again): the try stays where it was, the hash's day moves.
update public.account_erased set erased_at = now() - interval '3 days' where id_hash = public.account_erase_hash('eA0000');
select public.account_erase_ask('eA0000', 0);
select pg_temp.expect((select (next_at > now() + interval '10 minutes')::text from public.account_erasures where player = 'eA0000'),
	'true', 'asked again, its try unmoved');
select pg_temp.expect((select (erased_at > now() - interval '1 minute')::text from public.account_erased
	where id_hash = public.account_erase_hash('eA0000')), 'true', 'asked again, the hash''s day moved');

-- Not due yet: the sweep takes nothing.
select pg_temp.expect((select count(*)::text from public.account_erase_due(5)), '0', 'nothing due before its time');

-- Due: taken once, pushed back 5 minutes, then 10.
update public.account_erasures set next_at = now() - interval '1 second' where player = 'eA0000';
select pg_temp.expect((select string_agg(player || ' ' || done::text, ',') from public.account_erase_due(5)), 'eA0000 {}', 'due once');
select pg_temp.expect((select (tries = 1 and next_at between now() + interval '4 minutes' and now() + interval '6 minutes')::text
	from public.account_erasures where player = 'eA0000'), 'true', 'the next try 5 minutes on');
select pg_temp.expect((select count(*)::text from public.account_erase_due(5)), '0', 'taken, not due twice');
update public.account_erasures set next_at = now() - interval '1 second' where player = 'eA0000';
select count(*) from public.account_erase_due(5);
select pg_temp.expect((select (tries = 2 and next_at between now() + interval '9 minutes' and now() + interval '11 minutes')::text
	from public.account_erasures where player = 'eA0000'), 'true', 'then 10 minutes on');
update public.account_erasures set tries = 40, next_at = now() - interval '1 second' where player = 'eA0000';
select count(*) from public.account_erase_due(5);
select pg_temp.expect((select (next_at between now() + interval '119 minutes' and now() + interval '121 minutes')::text
	from public.account_erasures where player = 'eA0000'), 'true', 'two hours at most');

-- M41: a start read before the forget and written after it brings the deleted player into no match.
select pg_temp.expect(pg_temp.refused($q$insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs,
	one_nick) values ('em1xxx', 'short', 'eA0000', 'eB0000', '{}', 1000, 'Alice')$q$), 'refused', 'a first start of a deleted player');
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_nick)
	values ('em2xxx', 'short', 'eB0000', 'eA0000', '{}', 1000, 'Bruno');
select pg_temp.expect(pg_temp.refused($q$update public.rated_matches set two_player = 'eA0000', two_tally = '{}', two_theirs = 1000
	where session = 'em2xxx'$q$), 'refused', 'a second start of a deleted player');
select pg_temp.expect(pg_temp.refused($q$update public.rated_matches set two_player = 'eC0000', two_tally = '{}', two_theirs = 1000
	where session = 'em2xxx'$q$), 'taken', 'another player''s second start');
select pg_temp.expect(pg_temp.refused($q$update public.rated_matches set one_word = 'won', one_word_at = now()
	where session = 'em2xxx'$q$), 'taken', 'a word in a match of others');

-- M38: no ranking line of the deleted player is written again; the others' are.
insert into public.rated_board_again (player, mode, rating, nick, due_at) values ('eA0000', 'short', 1040, 'Alice', now()),
	('eB0000', 'short', 1010, 'Bruno', now());
select pg_temp.expect((select string_agg(player, ',' order by player) from public.rated_board_again), 'eB0000',
	'the deleted player''s line left out');

-- What the tables keep of the player: rated-match's, async-game's (as its forget does it), the shooting prizes.
insert into public.ratings (player, mode, rating, games, wins, losses, best, nick) values
	('eD0000', 'short', 1040, 12, 7, 5, 1060, 'Denis'), ('eB0000', 'short', 1010, 12, 6, 6, 1030, 'Bruno');
insert into public.async_games (id, mode, points, proto, status, host, host_kit, guest, guest_kit, seed, deadline) values
	('00000000-0000-0000-0000-000000000001', 'daily1', 7, '18', 'playing', 'eD0000', '{"Nick": "Denis"}', 'eB0000', '{"Nick": "Bruno"}', 1, now()),
	('00000000-0000-0000-0000-000000000002', 'daily1', 7, '18', 'playing', 'eB0000', '{"Nick": "Bruno"}', 'eD0000', '{"Nick": "Denis"}', 2, now()),
	('00000000-0000-0000-0000-000000000003', 'daily3', 13, '18', 'open', 'eD0000', '{"Nick": "Denis"}', null, null, 3, null),
	('00000000-0000-0000-0000-000000000004', 'daily1', 7, '18', 'playing', 'eB0000', '{"Nick": "Bruno"}', 'eC0000', '{"Nick": "Chloé"}', 4, now());
insert into public.shot_prizes (board, period, player_id, rank, score, coins) values
	('shots_day', '2026-12-16', 'eD0000', 1, 48, 500), ('shots_day', '2026-12-16', 'eB0000', 2, 45, 300);
insert into public.shot_prizes_draft_head (board, period, total) values ('shots_day', '2026-12-17', 2);
insert into public.shot_prizes_draft (board, period, player_id, rank, score, coins) values
	('shots_day', '2026-12-17', 'eD0000', 1, 48, 500), ('shots_day', '2026-12-17', 'eB0000', 2, 45, 300);
select public.account_erase_ask('eD0000', 0);
select public.account_erase_tables('eD0000');
select pg_temp.expect((select count(*)::text from public.ratings where player = 'eD0000'), '0', 'its ratings deleted');
select pg_temp.expect((select string_agg(status || ' ' || coalesce(winner::text, '-') || ' ' || host || ' ' || coalesce(guest, '-')
	|| ' ' || (deadline is null)::text, ',' order by id) from public.async_games),
	'over 1 gone eB0000 true,over 0 eB0000 gone true,playing - eB0000 eC0000 false',
	'its games under way lost, its open game gone, the others'' untouched');
select pg_temp.expect((select string_agg(score0 || '-' || score1, ',' order by id) from public.async_games), '0-7,7-0,0-0',
	'the ones lost, at their points');
select pg_temp.expect((select count(*)::text from public.async_games where host_kit->>'Nick' = 'Denis' or guest_kit->>'Nick' = 'Denis'),
	'0', 'its name in no game');
select pg_temp.expect((select string_agg(player_id, ',') from public.shot_prizes), 'eB0000', 'its shooting prizes deleted');
select pg_temp.expect((select string_agg(player_id, ',') from public.shot_prizes_draft), 'eB0000', 'and those of the day under way');
select public.account_erase_tables('eD0000');
select pg_temp.expect((select count(*)::text from public.async_games), '3', 'safe to run again');
select pg_temp.expect(pg_temp.refused($q$select public.account_erase_tables('gone')$q$), 'refused', 'never the games'' tombstone');

-- The steps: finished once all four are done, and its hash says so.
select pg_temp.expect(public.account_erase_step('eD0000', 'boards')::text, 'false', 'one step');
select pg_temp.expect(public.account_erase_step('eD0000', 'boards')::text, 'false', 'a step twice');
select pg_temp.expect((select done::text from public.account_erasures where player = 'eD0000'), '{boards}', 'a step kept once');
select public.account_erase_step('eD0000', 'saves');
select public.account_erase_step('eD0000', 'tables');
select pg_temp.expect(public.account_erase_step('eD0000', 'account')::text, 'true', 'the four done');
select pg_temp.expect((select (finished_at is not null)::text from public.account_erasures where player = 'eD0000'), 'true', 'finished');
select pg_temp.expect((select finished::text from public.account_erased where id_hash = public.account_erase_hash('eD0000')),
	'true', 'its hash says finished');
update public.account_erasures set next_at = now() - interval '1 second' where player = 'eD0000';
select pg_temp.expect((select count(*)::text from public.account_erase_due(5) where player = 'eD0000'), '0', 'a finished one is never due');
select pg_temp.expect(pg_temp.refused($q$select public.account_erase_step('eD0000', 'other')$q$), 'refused', 'no such step');
select pg_temp.expect(public.account_erase_step('eZ0000', 'boards')::text, 'false', 'a step of no request');

-- 48 h on, the clear id goes, done or not; never due past it. 30 days on, the hash goes.
select public.account_erase_ask('eE0000', 0);
update public.account_erasures set asked_at = now() - interval '47 hours', next_at = now() - interval '1 second' where player = 'eE0000';
select pg_temp.expect((select count(*)::text from public.account_erase_due(5) where player = 'eE0000'), '1', 'due before 48 h');
update public.account_erasures set asked_at = now() - interval '49 hours', next_at = now() - interval '1 second'
	where player in ('eA0000', 'eE0000');
update public.account_erasures set asked_at = now() - interval '49 hours' where player = 'eD0000';
select pg_temp.expect((select count(*)::text from public.account_erase_due(5)), '0', 'never due past 48 h');
update public.account_erased set erased_at = now() - interval '31 days' where id_hash = public.account_erase_hash('eE0000');
select pg_temp.expect(public.account_erase_purge()::text, '{"hashes": 1, "dropped": 3, "unfinished": 2}', 'the purge');
select pg_temp.expect((select count(*)::text from public.account_erasures), '0', 'no clear id left');
select pg_temp.expect((select count(*)::text from public.account_erased), '2', 'the recent hashes kept');
select pg_temp.expect(public.account_erased_has('eE0000')::text, 'false', 'a hash 30 days old forgotten');
select pg_temp.expect(public.account_erased_has('eA0000')::text, 'true', 'a recent one kept');

-- The cron jobs, made where pg_cron is: none here, so the sweep's call is checked alone.
select public.account_erase_call();
select pg_temp.expect((select (url = 'https://stats.ludiven-studio.fr/fn/rated-match' and body->>'action' = 'sweep')::text
	from net.calls order by id desc limit 1), 'true', 'the sweep''s call');

select 'account_erase_test: all checks passed';
