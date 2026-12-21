-- « conceded » (20261221170000): a match one side gave up, said by both phones. On a throwaway database (the rated migrations
-- applied): psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_conceded_test.sql. Raises on failure.

insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at, one_how,
	two_player, two_tally, two_theirs, two_word, two_word_at, two_how) values
	('qc1xxx', 'short', 'qW0000', 'qX0000', '{}', 1000, 'won', now(), 'conceded', 'qX0000', '{}', 1000, 'lost', now(), 'conceded');
do $$ begin
	if (select count(*) from public.rated_matches where session = 'qc1xxx' and one_how = 'conceded' and two_how = 'conceded') <> 1 then
		raise exception 'conceded not kept';
	end if;
end $$;

delete from public.rated_matches where session = 'qc1xxx';
select 'rated_conceded_test ok';
