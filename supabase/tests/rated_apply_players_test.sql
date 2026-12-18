-- rated_apply checks both players, the winner and the leaver (20261218100000), on a throwaway database (the rated
-- migrations applied): psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_apply_players_test.sql. Each check raises on
-- failure; nothing is kept.
begin;

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_nick, one_word, one_word_at,
	two_player, two_tally, two_theirs, two_nick, two_word, two_word_at) values
	-- Both said they won: counted for nobody, no rating moved.
	('fy1xxx', 'short', 'fY0000', 'fX0000', '{}', 1000, 'Paul', 'won', now(), 'fX0000', '{}', 1000, 'Quentin', 'won', now()),
	('fy2xxx', 'short', 'fW0000', 'fV0000', '{}', 1000, 'Rémi', 'won', now(), 'fV0000', '{}', 1000, 'Sarah', 'lost', now());

-- The server read fy1xxx, then fY0000 was forgotten before its void was applied.
select public.rated_forget('fY0000');
select pg_temp.expect(public.rated_apply('fy1xxx', null, now(),
	'{"one": "won", "two": "won", "one_player": "fY0000", "two_player": "fX0000"}', '[]', null),
	'retry', 'a void read before its first player was forgotten: ruled again on the match as it stands');
select pg_temp.expect((select ruled_at is null from public.rated_matches where session = 'fy1xxx')::text, 'true', 'nothing written');
select pg_temp.expect(public.rated_apply('fy1xxx', null, now(),
	format('{"one": "won", "two": "won", "one_player": "%s", "two_player": "fX0000"}',
		(select one_player from public.rated_matches where session = 'fy1xxx'))::jsonb, '[]', null),
	'ruled', 'read again: ruled');

-- A winner or a leaver who is not in the match is never written.
select pg_temp.expect(public.rated_apply('fy2xxx', 'fZ0000', now(),
	'{"one": "won", "two": "lost", "two_player": "fV0000"}', '[]', null), 'retry', 'a winner not in the match');
select pg_temp.expect(public.rated_apply('fy2xxx', null, now(),
	'{"one": "won", "two": "lost", "two_player": "fV0000"}', '[]', 'fZ0000'), 'retry', 'a leaver not in the match');
-- A server that sends no one_player (deployed before) still rules.
select pg_temp.expect(public.rated_apply('fy2xxx', null, now(),
	'{"one": "won", "two": "lost", "two_player": "fV0000"}', '[]', null), 'ruled', 'one_player not sent: as before');

rollback;
