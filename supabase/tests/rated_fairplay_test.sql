-- Fair play on a throwaway database (the four rated migrations applied, after rated_apply_test.sql or alone):
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_fairplay_test.sql. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

-- Five matches W won after L left, ruled the same UTC day: W is owed coins for the first three only.
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at, one_how,
	two_player, two_tally, two_theirs, two_word, two_word_at, two_how)
select 'fp' || i || 'xxx', 'short', 'pW0000', 'pL0000', '{}', 1000, 'won', now(), 'gone', 'pL0000', '{}', 1000, 'lost', now(), 'left'
from generate_series(1, 5) i;
select pg_temp.expect(public.rated_apply('fp' || i || 'xxx', 'pW0000', now(),
	'{"one":"won","two":"lost","two_player":"pL0000"}'::jsonb,
	('[{"player":"pW0000","rating":1000,"games":' || i || ',"wins":' || i || ',"losses":0,"best":1000,"nick":"W","from_games":'
		|| case when i = 1 then 'null' else (i - 1)::text end || '},
	  {"player":"pL0000","rating":1000,"games":' || i || ',"wins":0,"losses":' || i || ',"best":1000,"nick":"L","from_games":'
		|| case when i = 1 then 'null' else (i - 1)::text end || '}]')::jsonb, 'pL0000'), 'ruled', 'fair-play ruling ' || i)
from generate_series(1, 5) i;
select pg_temp.expect((select count(*)::text from public.rated_matches where abandoned_by = 'pL0000'), '5', 'five abandons by L');
select pg_temp.expect((select count(*)::text from public.rated_matches where comp_to = 'pW0000'), '3', 'W owed three times a day at most');

-- A match lost on a connection cut: no abandon, nothing owed (the function passes no abandoner).
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at, one_how,
	two_player, two_tally, two_theirs, two_word, two_word_at, two_how)
values ('fpcutxx', 'short', 'pX0000', 'pY0000', '{}', 1000, 'won', now(), 'gone', 'pY0000', '{}', 1000, 'lost', now(), 'cut');
select pg_temp.expect(public.rated_apply('fpcutxx', 'pX0000', now(), '{"one":"won","two":"lost","two_player":"pY0000"}',
	'[{"player":"pX0000","rating":1020,"games":1,"wins":1,"losses":0,"best":1020,"nick":"X","from_games":null},
	  {"player":"pY0000","rating":980,"games":1,"wins":0,"losses":1,"best":1000,"nick":"Y","from_games":null}]'), 'ruled', 'cut');
select pg_temp.expect((select coalesce(abandoned_by, '-') || ' ' || coalesce(comp_to, '-') from public.rated_matches
	where session = 'fpcutxx'), '- -', 'no abandon, nothing owed');

-- A claim, as the function makes it: only the player owed, once.
update public.rated_matches set comp_claimed_at = now() where session = 'fp1xxx' and comp_to = 'pL0000' and comp_claimed_at is null;
select pg_temp.expect((select coalesce(comp_claimed_at::text, 'open') from public.rated_matches where session = 'fp1xxx'), 'open',
	'another player cannot claim it');
update public.rated_matches set comp_claimed_at = now() where session = 'fp1xxx' and comp_to = 'pW0000' and comp_claimed_at is null;
select pg_temp.expect((select count(*)::text from public.rated_matches where comp_to = 'pW0000' and comp_claimed_at is null), '2',
	'two left to claim');

select 'rated fair-play tests: all passed' as result;
