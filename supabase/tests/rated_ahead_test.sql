-- A win said well ahead of the other word stands (20261217210000), on a throwaway database (the rated migrations applied):
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_ahead_test.sql. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at, one_how,
	two_player, two_tally, two_theirs, two_word, two_word_at, two_how, ruled_at) values
	('qa1xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now(), null, 'qB0000', '{}', 1000, 'void', now() + interval '2 minutes', null, now()),
	('qa2xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now() + interval '2 minutes', null, 'qB0000', '{}', 1000, 'won', now(), null, now()),
	('qa3xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now(), null, 'qB0000', '{}', 1000, 'void', now() + interval '3 seconds', null, now()),
	('qa4xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'void', now(), null, 'qB0000', '{}', 1000, 'won', now() + interval '2 minutes', null, now()),
	('qa5xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now(), null, 'qB0000', '{}', 1000, 'won', now() + interval '2 minutes', 'played', now()),
	('qa6xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', null, null, 'qB0000', '{}', 1000, 'won', now(), null, now());
select pg_temp.expect((select string_agg(player || ' ' || disputes, ', ' order by player) from public.rated_disputes
	where player in ('qA0000', 'qB0000')), 'qA0000 4, qB0000 4',
	'a win a minute ahead: none; near words, a late win, a win played out, a time unknown: disputes');

delete from public.rated_matches where session like 'qa_xxx';
select 'rated_ahead_test ok';
