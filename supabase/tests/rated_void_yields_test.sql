-- A void yields to a result played out or a loss said (20261217180000), on a throwaway database (the rated migrations
-- applied): psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_void_yields_test.sql. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at, one_how,
	two_player, two_tally, two_theirs, two_word, two_word_at, two_how, ruled_at) values
	('qv1xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now(), 'played', 'qB0000', '{}', 1000, 'void', now(), null, now()),
	('qv2xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'void', now(), null, 'qB0000', '{}', 1000, 'lost', now(), 'left', now()),
	('qv3xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'void', now(), null, 'qB0000', '{}', 1000, 'lost', now(), 'closed', now()),
	('qv4xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now(), 'played', 'qB0000', '{}', 1000, 'won', now(), 'played', now()),
	('qv5xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now(), null, 'qB0000', '{}', 1000, 'void', now(), null, now());
select pg_temp.expect((select string_agg(player || ' ' || disputes, ', ' order by player) from public.rated_disputes
	where player in ('qA0000', 'qB0000')), 'qA0000 2, qB0000 2',
	'a void against a win played out or a loss said: none; both won, or a win not played out against a void: disputes');

delete from public.rated_matches where session like 'qv_xxx';
select 'rated_void_yields_test ok';
