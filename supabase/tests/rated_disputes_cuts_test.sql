-- Cut matches are no disputes (20261217170000), on a throwaway database (the rated migrations applied):
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_disputes_cuts_test.sql. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

-- qA against qB, five matches the phones disagree on, each counted for nobody.
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at, one_how,
	two_player, two_tally, two_theirs, two_word, two_word_at, two_how, ruled_at) values
	('qc1xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now(), 'gone', 'qB0000', '{}', 1000, 'won', now(), 'gone', now()),
	('qc2xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now(), 'gone', 'qB0000', '{}', 1000, 'void', now(), null, now()),
	('qc3xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'lost', now(), 'cut', 'qB0000', '{}', 1000, 'void', now(), null, now()),
	('qc4xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now(), 'played', 'qB0000', '{}', 1000, 'won', now(), 'played', now()),
	('qc5xxx', 'short', 'qA0000', 'qB0000', '{}', 1000, 'won', now(), 'played', 'qB0000', '{}', 1000, 'void', now(), null, now());
select pg_temp.expect((select string_agg(player || ' ' || disputes || ' ' || flagged, ', ' order by player) from public.rated_disputes
	where player in ('qA0000', 'qB0000')), 'qA0000 1 false, qB0000 1 false',
	'both won as the other left, a win against a void after a cut, a cut against a void: none; both won played out: a dispute;
	a win played out against a void: none since 20261217180000');

delete from public.rated_matches where session like 'qc_xxx';
select 'rated_disputes_cuts_test ok';
