-- A first match counted for nobody keeps each player the server held nothing of where they started it (rated-match's
-- seeds, docs/classement-fins.md M34), on a throwaway database (the rated migrations applied):
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_void_seed_test.sql. Each check raises on failure; nothing is kept.
begin;

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_nick, one_word, one_word_at,
	two_player, two_tally, two_theirs, two_nick, two_word, two_word_at) values
	-- Both said they won: counted for nobody. sA0000 plays its first rated match; sB0000 is held already.
	('sv1xxx', 'short', 'sA0000', 'sB0000', '{"rating":1000,"games":0,"wins":0,"losses":0,"best":1000}', 1150, 'Paul',
		'won', now(), 'sB0000', '{"rating":1150,"games":9,"wins":5,"losses":4,"best":1160}', 1000, 'Quentin', 'won', now());
insert into public.ratings (player, mode, rating, games, wins, losses, best, nick, updated_at, board_synced)
	values ('sB0000', 'short', 1150, 9, 5, 4, 1160, 'Quentin', now(), true);

select pg_temp.expect(public.rated_apply('sv1xxx', null, now(),
	'{"one": "won", "two": "won", "one_player": "sA0000", "two_player": "sB0000"}',
	'[{"player": "sA0000", "rating": 1000, "games": 0, "wins": 0, "losses": 0, "best": 1000, "nick": "Paul", "from_games": null}]',
	null), 'ruled', 'a void with the new player kept where they started');
select pg_temp.expect((select winner from public.rated_matches where session = 'sv1xxx'), null, 'counted for nobody');
select pg_temp.expect((select rating || '/' || games from public.ratings where player = 'sA0000' and mode = 'short'), '1000/0',
	'the new player kept at their start, not at what their phone counts next');
select pg_temp.expect((select rating || '/' || games from public.ratings where player = 'sB0000' and mode = 'short'), '1150/9',
	'the player held already: unmoved');
select pg_temp.expect((select board_synced from public.ratings where player = 'sA0000' and mode = 'short')::text, 'false',
	'its line to write');

rollback;
