-- « unsure » and the dispute flag rated-match writes as it rules (20261218170000), on a throwaway database (the rated migrations
-- applied): psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_scores_test.sql. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

create or replace function pg_temp.refused(sql text, what text) returns void language plpgsql as $$
begin
	execute sql;
	raise exception '%: taken', what;
exception when check_violation then null;
end $$;

-- A guest unsure whether its host's board ended the match says so; a word the server does not know is refused.
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, two_player, two_tally, two_theirs, two_word, two_word_at, two_how)
	values ('qs1xxx', 'short', 'qS0000', 'qT0000', '{}', 1000, 'qT0000', '{}', 1000, 'void', now(), 'unsure');
select pg_temp.refused($q$update public.rated_matches set one_how = 'bogus' where session = 'qs1xxx'$q$, 'an unknown how');

-- The disputes view takes the flag rated-match wrote: a match it ruled on the score is no dispute, whatever the words; one it
-- flagged is. A match ruled before the flag (null) is read by the rules of then: here a won against a won, a dispute.
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at, one_how,
	two_player, two_tally, two_theirs, two_word, two_word_at, two_how, ruled_at, disputed) values
	('qs2xxx', 'short', 'qU0000', 'qV0000', '{}', 1000, 'won', now(), 'played', 'qV0000', '{}', 1000, 'won', now(), 'played', now(), false),
	('qs3xxx', 'short', 'qU0000', 'qV0000', '{}', 1000, 'won', now(), 'played', 'qV0000', '{}', 1000, 'won', now(), 'played', now(), true),
	('qs4xxx', 'short', 'qU0000', 'qV0000', '{}', 1000, 'won', now(), 'played', 'qV0000', '{}', 1000, 'won', now(), 'played', now(), null),
	('qs5xxx', 'short', 'qU0000', 'qV0000', '{}', 1000, 'won', now(), 'played', 'qV0000', '{}', 1000, 'lost', now(), 'played', now(), null);
select pg_temp.expect((select string_agg(player || ' ' || disputes, ', ' order by player) from public.rated_disputes
	where player in ('qU0000', 'qV0000')), 'qU0000 2, qV0000 2', 'the flag when written, the rules of then when null');

-- The scores stay in rated-match's journal: none here.
select pg_temp.expect((select count(*)::text from information_schema.columns where table_name = 'rated_matches'
	and column_name like '%score%'), '0', 'no score column');

delete from public.rated_matches where session like 'qs_xxx';
select 'rated_scores_test ok';
