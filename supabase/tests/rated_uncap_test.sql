-- The 1300 cap's ratings given back once, on a throwaway database (the four rated migrations applied, not 20261217160000):
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_uncap_test.sql, from the repo's root. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

-- uC said 1502 (best 1550) at its first applied 7-point match, seeded at 1300, now 1310; its 13 points said 1250.
-- uK said 1100. uS said 1200 first, then 1400. uN said 1600 in a match counted for nobody, then 1250.
insert into public.rated_matches (session, mode, started_at, one_player, other, one_tally, one_theirs, one_word, two_player,
	two_tally, two_theirs, two_word, winner, ruled_at) values
	('uc1xxx', 'short', now() - interval '3 h', 'uC0000', 'uK0000', '{"rating":1502,"games":208,"wins":208,"losses":18,"best":1550}',
		1100, 'won', 'uK0000', '{"rating":1100,"games":5,"wins":2,"losses":3,"best":1100}', 1502, 'lost', 'uC0000', now() - interval '3 h'),
	('uc2xxx', 'classic', now() - interval '3 h', 'uC0000', 'uK0000', '{"rating":1250,"games":20,"wins":12,"losses":8,"best":1260}',
		1100, 'won', 'uK0000', '{"rating":1100,"games":5,"wins":2,"losses":3,"best":1100}', 1250, 'lost', 'uC0000', now() - interval '3 h'),
	('us1xxx', 'short', now() - interval '2 h', 'uS0000', 'uK0000', '{"rating":1200,"games":9,"wins":5,"losses":4,"best":1200}',
		1100, 'won', 'uK0000', '{"rating":1090,"games":6,"wins":2,"losses":4,"best":1100}', 1200, 'lost', 'uS0000', now() - interval '2 h'),
	('us2xxx', 'short', now() - interval '1 h', 'uS0000', 'uK0000', '{"rating":1400,"games":10,"wins":6,"losses":4,"best":1400}',
		1100, 'won', 'uK0000', '{"rating":1080,"games":7,"wins":2,"losses":5,"best":1100}', 1400, 'lost', 'uS0000', now() - interval '1 h'),
	('un1xxx', 'short', now() - interval '2 h', 'uN0000', 'uK0000', '{"rating":1600,"games":30,"wins":20,"losses":10,"best":1600}',
		1100, 'won', 'uK0000', '{"rating":1090,"games":6,"wins":2,"losses":4,"best":1100}', 1600, 'won', null, now() - interval '2 h'),
	('un2xxx', 'short', now() - interval '1 h', 'uN0000', 'uK0000', '{"rating":1250,"games":30,"wins":20,"losses":10,"best":1600}',
		1100, 'won', 'uK0000', '{"rating":1080,"games":7,"wins":2,"losses":5,"best":1100}', 1250, 'lost', 'uN0000', now() - interval '1 h');
insert into public.ratings (player, mode, rating, games, wins, losses, best, nick, updated_at, board_synced) values
	('uC0000', 'short', 1310, 209, 209, 18, 1310, 'C', now() - interval '3 h', true),
	('uC0000', 'classic', 1256, 21, 13, 8, 1260, 'C', now() - interval '3 h', true),
	('uK0000', 'short', 1070, 8, 2, 6, 1100, 'K', now() - interval '1 h', true),
	('uS0000', 'short', 1215, 11, 7, 4, 1215, 'S', now() - interval '1 h', true),
	('uN0000', 'short', 1258, 31, 21, 10, 1600, 'N', now() - interval '1 h', true);

\i supabase/migrations/20261217160000_rated_uncap.sql

select pg_temp.expect((select rating || ' ' || best || ' ' || board_synced from public.ratings where player = 'uC0000' and mode = 'short'),
	'1512 1550 false', 'the cut 7-point rating given back, its best as the phone said, the line written again');
select pg_temp.expect((select rating || ' ' || board_synced from public.ratings where player = 'uC0000' and mode = 'classic'),
	'1256 true', 'a mode under the cap left alone');
select pg_temp.expect((select rating::text from public.ratings where player = 'uK0000'), '1070', 'a player under the cap left alone');
select pg_temp.expect((select rating::text from public.ratings where player = 'uS0000'), '1215', 'only the first applied match seeded');
select pg_temp.expect((select rating::text from public.ratings where player = 'uN0000'), '1258', 'a match counted for nobody seeded nothing');
select pg_temp.expect((select string_agg(player || ' ' || mode || ' ' || said || ' ' || added, ',') from public.rating_fixes),
	'uC0000 short 1502 202', 'one fix, kept');

-- Run again: nothing is added twice.
\i supabase/migrations/20261217160000_rated_uncap.sql
select pg_temp.expect((select rating::text from public.ratings where player = 'uC0000' and mode = 'short'), '1512', 'given back once only');
select pg_temp.expect((select count(*)::text from public.rating_fixes), '1', 'still one fix');

delete from public.rating_fixes where player like 'u_0000';
delete from public.ratings where player like 'u_0000';
delete from public.rated_matches where session like 'u__xxx';
select 'rated_uncap_test ok';
