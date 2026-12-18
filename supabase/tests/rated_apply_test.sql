-- rated_apply, rated_expire and rated_disputes on a throwaway database (migrations 20261216090000, 20261216170000 and
-- 20261216180000 applied):
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_apply_test.sql. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at,
	two_player, two_tally, two_theirs, two_word, two_word_at)
values ('s1xxxx', 'short', 'pA0000', 'pB0000', '{}', 1000, 'won', now(), 'pB0000', '{}', 1000, 'lost', now());

-- A first ruling: both new players get their row, the match its winner.
select pg_temp.expect(public.rated_apply('s1xxxx', 'pA0000', now(), '{"one":"won","two":"lost","two_player":"pB0000"}',
	'[{"player":"pA0000","rating":1020,"games":1,"wins":1,"losses":0,"best":1020,"nick":"A","from_games":null},
	  {"player":"pB0000","rating":980,"games":1,"wins":0,"losses":1,"best":1000,"nick":"B","from_games":null}]'), 'ruled', 'first ruling');
select pg_temp.expect((select winner from public.rated_matches where session = 's1xxxx'), 'pA0000', 'winner kept');
select pg_temp.expect((select rating::text || ' ' || board_synced::text from public.ratings where player = 'pA0000'), '1020 false', 'A moved, lines to write');

-- The same ruling again (a lost reply, a second worker): nothing moves twice.
select pg_temp.expect(public.rated_apply('s1xxxx', 'pA0000', now(), '{"one":"won","two":"lost","two_player":"pB0000"}',
	'[{"player":"pA0000","rating":1040,"games":2,"wins":2,"losses":0,"best":1040,"nick":"A","from_games":1}]'), 'done', 'ruled once');
select pg_temp.expect((select games::text from public.ratings where player = 'pA0000'), '1', 'A counted once');

-- A second match of A computed from a stale read of A (no row): refused, nothing written.
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at,
	two_player, two_tally, two_theirs, two_word, two_word_at)
values ('s2xxxx', 'short', 'pA0000', 'pC0000', '{}', 1000, 'won', now(), 'pC0000', '{}', 1000, 'lost', now());
select pg_temp.expect(public.rated_apply('s2xxxx', 'pA0000', now(), '{"one":"won","two":"lost","two_player":"pC0000"}',
	'[{"player":"pA0000","rating":1020,"games":1,"wins":1,"losses":0,"best":1020,"nick":"A","from_games":null},
	  {"player":"pC0000","rating":980,"games":1,"wins":0,"losses":1,"best":1000,"nick":"C","from_games":null}]'), 'retry', 'stale tally refused');
select pg_temp.expect((select count(*)::text from public.ratings where player = 'pC0000'), '0', 'C not written on a retry');
select pg_temp.expect((select coalesce(ruled_at::text, 'open') from public.rated_matches where session = 's2xxxx'), 'open', 'match left open');
-- Read again, from A's 1 game: ruled.
select pg_temp.expect(public.rated_apply('s2xxxx', 'pA0000', now(), '{"one":"won","two":"lost","two_player":"pC0000"}',
	'[{"player":"pA0000","rating":1039,"games":2,"wins":2,"losses":0,"best":1039,"nick":"A","from_games":1},
	  {"player":"pC0000","rating":980,"games":1,"wins":0,"losses":1,"best":1000,"nick":"C","from_games":null}]'), 'ruled', 'fresh tally ruled');
select pg_temp.expect((select games::text || ' ' || rating::text from public.ratings where player = 'pA0000'), '2 1039', 'A moved twice');

-- Words that changed since the caller read the match: refused.
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at,
	two_player, two_tally, two_theirs)
values ('s3xxxx', 'classic', 'pD0000', 'pE0000', '{}', 1000, 'won', now() - interval '20 minutes', 'pE0000', '{}', 1000);
-- Said seconds after the first word: near words, so both won is a dispute (a win a minute ahead would stand, 20261217210000).
update public.rated_matches set two_word = 'won', two_word_at = now() - interval '19 minutes 55 seconds' where session = 's3xxxx';
select pg_temp.expect(public.rated_apply('s3xxxx', 'pD0000', now(), '{"one":"won","two":null,"two_player":"pE0000"}',
	'[{"player":"pD0000","rating":1020,"games":1,"wins":1,"losses":0,"best":1020,"nick":"D","from_games":null},
	  {"player":"pE0000","rating":980,"games":1,"wins":0,"losses":1,"best":1000,"nick":"E","from_games":null}]'), 'retry', 'a word came meanwhile');

-- Nobody won: ruled with no rating moved.
select pg_temp.expect(public.rated_apply('s3xxxx', null, now(), '{"one":"won","two":"won","two_player":"pE0000"}', '[]'), 'ruled', 'nobody');
select pg_temp.expect((select count(*)::text from public.ratings where player in ('pD0000', 'pE0000')), '0', 'no rating for nobody');

-- Disputes (20261216180000): both said they won in s3, so D and E count one each; an agreed match counts none.
select pg_temp.expect((select string_agg(player || ' ' || disputes || ' ' || flagged, ', ' order by player) from public.rated_disputes),
	'pD0000 1 false, pE0000 1 false', 'one dispute each');
insert into public.rated_matches (session, mode, one_player, other, one_tally, one_theirs, one_word, one_word_at,
	two_player, two_tally, two_theirs, two_word, two_word_at, ruled_at)
values ('s7xxxx', 'short', 'pD0000', 'pF0000', '{}', 1000, 'won', now(), 'pF0000', '{}', 1000, 'void', now(), now()),
	('s8xxxx', 'short', 'pG0000', 'pD0000', '{}', 1000, 'lost', now(), 'pD0000', '{}', 1000, 'lost', now(), now()),
	('s9xxxx', 'short', 'pD0000', 'pH0000', '{}', 1000, 'void', now(), 'pH0000', '{}', 1000, 'void', now(), now());
select pg_temp.expect((select disputes || ' ' || flagged from public.rated_disputes where player = 'pD0000'), '3 true',
	'a third dispute flags D; both void is no dispute');
select pg_temp.expect((select count(*)::text from public.rated_disputes where player in ('pA0000', 'pB0000', 'pH0000')), '0',
	'agreed matches count none');

-- An unknown match: refused.
select pg_temp.expect(public.rated_apply('nosuch', null, now(), '{}', '[]'), 'retry', 'unknown match');

-- Purge: a match ruled over 30 days ago leaves its session in rated_seen.
update public.rated_matches set ruled_at = now() - interval '31 days' where session = 's1xxxx';
select public.rated_expire();
select pg_temp.expect((select count(*)::text from public.rated_matches where session = 's1xxxx'), '0', 'purged');
select pg_temp.expect((select count(*)::text from public.rated_seen where session = 's1xxxx'), '1', 'seen kept');
select pg_temp.expect((select count(*)::text from public.rated_matches where session = 's2xxxx'), '1', 'a recent one kept');

select 'rated_apply tests: all passed' as result;
