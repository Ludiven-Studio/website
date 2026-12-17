-- A deleted account is forgotten (20261218090000), on a throwaway database (the rated migrations applied):
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_forget_test.sql. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

insert into public.ratings (player, mode, rating, games, wins, losses, best, nick) values
	('fA0000', 'short', 1040, 12, 7, 5, 1060, 'Alice'), ('fA0000', 'classic', 980, 3, 1, 2, 1000, 'Alice'),
	('fB0000', 'short', 1010, 12, 6, 6, 1030, 'Bruno');
insert into public.rated_board_again (player, mode, rating, nick, due_at) values
	('fA0000', 'short', null, 'Alice', now()), ('fB0000', 'short', null, 'Bruno', now());
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_nick, one_word, one_word_at,
	two_player, two_tally, two_theirs, two_nick, two_word, two_word_at, winner, ruled_at, abandoned_by, comp_to) values
	-- A ruled match A lost by leaving: B was paid for it.
	('fm1xxx', 'short', 'fA0000', 'fB0000', '{}', 1010, 'Alice', 'lost', now(), 'fB0000', '{}', 1040, 'Bruno', 'won', now(),
		'fB0000', now(), 'fA0000', 'fB0000'),
	-- A ruled match A won as the second side.
	('fm2xxx', 'short', 'fB0000', 'fA0000', '{}', 1040, 'Bruno', 'lost', now(), 'fA0000', '{}', 1010, 'Alice', 'won', now(),
		'fA0000', now(), null, 'fA0000'),
	-- A match B started against A, A's start not in yet.
	('fm3xxx', 'classic', 'fB0000', 'fA0000', '{}', 980, 'Bruno', null, null, null, null, null, '', null, null, null, null, null, null),
	-- A match between others.
	('fm4xxx', 'short', 'fC0000', 'fB0000', '{}', 1010, 'Chloé', null, null, 'fB0000', '{}', 1000, 'Bruno', null, null,
		null, null, null, null);

select pg_temp.expect(public.rated_forget('fA0000')::text, '{"modes": ["classic", "short"], "matches": 3}',
	'the modes it held a rating in, and its matches');

select pg_temp.expect((select count(*)::text from public.ratings where player = 'fA0000'), '0', 'its ratings deleted');
select pg_temp.expect((select string_agg(player, ',') from public.rated_board_again), 'fB0000', 'its lines to write again deleted');
select pg_temp.expect((select count(*)::text from public.rated_matches where 'fA0000' in (one_player, two_player, other,
	coalesce(winner, ''), coalesce(abandoned_by, ''), coalesce(comp_to, ''))), '0', 'its id nowhere in the matches');
select pg_temp.expect((select count(*)::text from public.rated_matches where 'Alice' in (one_nick, two_nick)), '0', 'its nick nowhere');

-- One tombstone a match, the same in every column of it, never a valid player id.
select pg_temp.expect((select (one_player = abandoned_by and one_player like 'gone:%' and winner = 'fB0000' and comp_to = 'fB0000')::text
	from public.rated_matches where session = 'fm1xxx'), 'true', 'a lost match: the abandon is the tombstone, B keeps the win and its coins');
select pg_temp.expect((select (two_player = winner and two_player = comp_to and two_player like 'gone:%' and other = two_player)::text
	from public.rated_matches where session = 'fm2xxx'), 'true', 'a won match: winner, coins and other the tombstone');
select pg_temp.expect((select (other like 'gone:%' and one_player = 'fB0000' and one_nick = 'Bruno')::text
	from public.rated_matches where session = 'fm3xxx'), 'true', 'a match waiting for its start: the other is the tombstone');
select pg_temp.expect((select (a.one_player <> b.two_player)::text from public.rated_matches a, public.rated_matches b
	where a.session = 'fm1xxx' and b.session = 'fm2xxx'), 'true', 'no tombstone links two matches');
select pg_temp.expect((select (one_player = 'fC0000' and one_nick = 'Chloé' and two_player = 'fB0000')::text
	from public.rated_matches where session = 'fm4xxx'), 'true', 'the others'' matches untouched');
select pg_temp.expect((select string_agg(player || ' ' || rating, ',' order by player) from public.ratings
	where player like 'f_0000'), 'fB0000 1010',
	'the others'' ratings untouched');

-- Asked again (the phone's deletion goes on from the start after a failure): nothing left, nothing changed.
select pg_temp.expect(public.rated_forget('fA0000')::text, '{"modes": [], "matches": 0}', 'forgetting twice');

-- A ruling read before the forget names the player: it is sent back to read the match again, and writes no rating.
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_nick, one_word, one_word_at,
	two_player, two_tally, two_theirs, two_nick, two_word, two_word_at) values
	('fm5xxx', 'short', 'fD0000', 'fB0000', '{}', 1010, 'Denis', 'won', now(), 'fB0000', '{}', 1000, 'Bruno', 'lost', now());
select public.rated_forget('fD0000');
select pg_temp.expect(public.rated_apply('fm5xxx', 'fD0000', now(), '{"one":"won","two":"lost","two_player":"fB0000"}',
	'[{"player":"fD0000","rating":1020,"games":1,"wins":1,"losses":0,"best":1020,"nick":"Denis","from_games":null},
	  {"player":"fB0000","rating":990,"games":13,"wins":6,"losses":7,"best":1030,"nick":"Bruno","from_games":12}]'),
	'retry', 'a ruling naming a forgotten player');
select pg_temp.expect((select count(*)::text from public.ratings where player = 'fD0000'), '0', 'no rating written for it');
-- Read again, the ruling names only the side still there: it rules, the other side's rating moves.
select pg_temp.expect(public.rated_apply('fm5xxx', (select one_player from public.rated_matches where session = 'fm5xxx'), now(),
	'{"one":"won","two":"lost","two_player":"fB0000"}',
	'[{"player":"fB0000","rating":990,"games":13,"wins":6,"losses":7,"best":1030,"nick":"Bruno","from_games":12}]'),
	'ruled', 'the ruling read again');
select pg_temp.expect((select rating::text from public.ratings where player = 'fB0000' and mode = 'short'), '990', 'B lost the match');

do $$ begin
	perform public.rated_forget('gone:x');
	raise exception 'a tombstone forgotten';
exception when others then
	if sqlerrm not like 'rated_forget: no player%' then raise; end if;
end $$;

delete from public.rated_matches where session like 'fm_xxx';
delete from public.ratings where player like 'f_0000';
delete from public.rated_board_again where player like 'f_0000';
select 'rated_forget_test ok';
