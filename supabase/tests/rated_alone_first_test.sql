-- The word said alone ten minutes before the other rules (20261218130000), on a throwaway database (the rated migrations
-- applied): psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_alone_first_test.sql. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at, one_how,
	two_player, two_tally, two_theirs, two_word, two_word_at, two_how, ruled_at) values
	('qf1xxx', 'short', 'qF0000', 'qG0000', '{}', 1000, 'won', now(), 'played', 'qG0000', '{}', 1000, 'won', now() + interval '10 minutes 5 seconds', 'played', now()),
	('qf2xxx', 'short', 'qF0000', 'qG0000', '{}', 1000, 'won', now() + interval '11 minutes', 'played', 'qG0000', '{}', 1000, 'won', now(), 'played', now()),
	('qf3xxx', 'short', 'qF0000', 'qG0000', '{}', 1000, 'won', now(), 'played', 'qG0000', '{}', 1000, 'won', now() + interval '9 minutes', 'played', now()),
	('qf4xxx', 'short', 'qF0000', 'qG0000', '{}', 1000, 'won', null, 'played', 'qG0000', '{}', 1000, 'won', now(), 'played', now());
select pg_temp.expect((select string_agg(player || ' ' || disputes, ', ' order by player) from public.rated_disputes
	where player in ('qF0000', 'qG0000')), 'qF0000 2, qG0000 2',
	'a word alone ten minutes first, either side: none; within ten minutes, a time unknown: disputes');

delete from public.rated_matches where session like 'qf_xxx';
select 'rated_alone_first_test ok';
