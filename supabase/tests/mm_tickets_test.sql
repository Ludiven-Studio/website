-- Pétanque Game's matchmaker: the queue's transactions. On a scratch database (never production):
--   psql -v ON_ERROR_STOP=1 -d <scratch db> -f supabase/tests/mm_tickets_test.sql
-- Stands in for Supabase's roles, applies the migration (twice), checks, then rolls everything back. now() is the
-- transaction's start throughout: the cases set entered_at and seen_at by hand where the order or the age matters.

begin;

do $$
begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end;
$$;

\ir ../migrations/20261214200000_mm_tickets.sql
-- Applied twice: a second db push of the same file must not fail.
\ir ../migrations/20261214200000_mm_tickets.sql

create function pg_temp.seek(p text, pts int default 7, rated boolean default false, account boolean default true,
	blocked text[] default '{}', proto text default '19', fmt int default 1) returns jsonb
language sql as $$
	select public.mm_seek(p, 'Nick ' || p, proto, fmt::smallint, pts::smallint, rated, account, 2::smallint, blocked);
$$;
create function pg_temp.open(p text) returns jsonb
language sql as $$ select public.mm_poll(p, 'session-' || p, false, null); $$;
create function pg_temp.poll(p text) returns jsonb
language sql as $$ select public.mm_poll(p, null, false, null); $$;
create function pg_temp.t(p text) returns public.mm_tickets
language sql as $$ select * from public.mm_tickets where player = p; $$;
-- A player waiting in its open game since `s` seconds, as if no search fitted it when it came.
create function pg_temp.host(p text, s int, pts int default 7) returns void
language sql as $$
	insert into public.mm_tickets (player, nick, proto, format, points, rated, account, session, entered_at)
	values (p, 'Nick ' || p, '19', 1, pts, false, true, 'session-' || p, now() - make_interval(secs => s));
$$;
-- Puts a ticket back in time: its entry `s` seconds ago, its sign of life `seen` seconds ago.
create function pg_temp.age(p text, s int, seen int default 0) returns void
language sql as $$
	update public.mm_tickets set entered_at = now() - make_interval(secs => s), seen_at = now() - make_interval(secs => seen) where player = p;
$$;

do $$
declare
	r jsonb;
	a public.mm_tickets;
	b public.mm_tickets;
begin
	-- Nobody waits: the first search waits, opens its game, still waits.
	r := pg_temp.seek('ana');
	if r->>'result' <> 'wait' or r->>'ticket' is null then raise exception 'the first search waits: %', r; end if;
	r := pg_temp.open('ana');
	if r->>'result' <> 'wait' or (pg_temp.t('ana')).session <> 'session-ana' then raise exception 'its game is offered once opened: %', r; end if;
	perform pg_temp.age('ana', 20);

	-- The next search that fits is given that game at once, and both tickets say so.
	r := pg_temp.seek('bob');
	if r->>'result' <> 'met' or r->'host'->>'session' <> 'session-ana' then raise exception 'the next search meets the first: %', r; end if;
	a := pg_temp.t('ana'); b := pg_temp.t('bob');
	if a.guest <> b.id or b.host <> a.id or b.session is not null then raise exception 'both tickets hold the meeting: % %', to_jsonb(a), to_jsonb(b); end if;
	if pg_temp.poll('ana')->>'result' <> 'given' then raise exception 'the host hears its game is being joined'; end if;
	if pg_temp.poll('bob')->>'result' <> 'met' then raise exception 'the guest keeps its meeting'; end if;

	-- A third player is not given the same game: it waits.
	r := pg_temp.seek('cat');
	if r->>'result' <> 'wait' then raise exception 'a game is given once: %', r; end if;
	-- Not even by name.
	r := public.mm_poll('cat', null, false, a.id);
	if r->>'result' <> 'busy' then raise exception 'nor picked once given: %', r; end if;

	-- A game opened but never seen again for 10 s is not given.
	perform pg_temp.open('cat');
	perform pg_temp.age('cat', 30, 11);
	r := pg_temp.seek('dan');
	if r->>'result' <> 'wait' then raise exception 'a silent game is not given: %', r; end if;
	perform public.mm_expire();
	if (pg_temp.t('cat')).id is not null then raise exception 'a silent ticket leaves the queue'; end if;
	delete from public.mm_tickets;

	-- Points and rating are preferences: not met until widened, then at the host's terms. Format and version are strict.
	perform pg_temp.seek('eve', 13); perform pg_temp.open('eve'); perform pg_temp.age('eve', 40);
	r := pg_temp.seek('fay', 7);
	if r->>'result' <> 'wait' then raise exception 'other points do not meet: %', r; end if;
	r := public.mm_poll('fay', null, true, null);
	if r->>'result' <> 'met' or (r->'host'->>'points')::int <> 13 then raise exception 'widened, it meets at the host''s points: %', r; end if;
	delete from public.mm_tickets;
	perform pg_temp.seek('gus', 7, false, true, '{}', '19', 2); perform pg_temp.open('gus'); perform pg_temp.age('gus', 40);
	perform pg_temp.seek('hal', 7, false, true, '{}', '18'); perform pg_temp.open('hal'); perform pg_temp.age('hal', 30);
	r := pg_temp.seek('ivy');
	if r->>'result' <> 'wait' then raise exception 'another format or version never meets: %', r; end if;
	r := public.mm_poll('ivy', null, true, null);
	if r->>'result' <> 'wait' then raise exception 'not even widened: %', r; end if;
	delete from public.mm_tickets;

	-- A rated game needs an account, widened or picked by name too; a rated search without an account is unrated.
	perform pg_temp.seek('jo', 7, true, true); perform pg_temp.open('jo'); perform pg_temp.age('jo', 40);
	r := pg_temp.seek('kim', 7, true, false);
	if (pg_temp.t('kim')).rated then raise exception 'no account, no rated search'; end if;
	r := public.mm_poll('kim', null, true, null);
	if r->>'result' <> 'wait' then raise exception 'a guest never joins a rated game: %', r; end if;
	r := public.mm_poll('kim', null, false, (pg_temp.t('jo')).id);
	if r->>'result' <> 'busy' then raise exception 'not even by name: %', r; end if;
	delete from public.mm_tickets;

	-- Blocked either way: never met.
	perform pg_temp.seek('lea', 7, false, true, '{max}'); perform pg_temp.open('lea'); perform pg_temp.age('lea', 40);
	r := pg_temp.seek('max');
	if r->>'result' <> 'wait' then raise exception 'one who blocked the other is never met: %', r; end if;
	delete from public.mm_tickets;
	perform pg_temp.seek('ned'); perform pg_temp.open('ned'); perform pg_temp.age('ned', 40);
	r := pg_temp.seek('oli', 7, false, true, '{ned}');
	if r->>'result' <> 'wait' then raise exception 'nor one blocked by the seeker: %', r; end if;
	delete from public.mm_tickets;

	-- Two players who opened their game at the same time: the younger joins the elder, never the other way.
	-- (both searched at once, found nobody, opened their game)
	insert into public.mm_tickets (player, nick, proto, format, points, rated, account, session, entered_at) values
		('pia', 'Pia', '19', 1, 7, false, true, 'session-pia', now() - interval '50 seconds'),
		('quo', 'Quo', '19', 1, 7, false, true, 'session-quo', now() - interval '49 seconds');
	r := pg_temp.poll('pia');
	if r->>'result' <> 'wait' then raise exception 'the elder keeps waiting in its game: %', r; end if;
	r := pg_temp.poll('quo');
	if r->>'result' <> 'met' or r->'host'->>'player' <> 'pia' then raise exception 'the younger joins the elder: %', r; end if;
	if (pg_temp.t('quo')).session is not null then raise exception 'the younger''s own game is no longer offered'; end if;
	delete from public.mm_tickets;

	-- « Partie déjà prise »: an older version came in first. That host goes, the player keeps its first entry and is
	-- given the next game at once.
	perform pg_temp.host('ray', 60);
	perform pg_temp.host('sue', 55);
	perform pg_temp.seek('tom'); perform pg_temp.age('tom', 10);
	if (pg_temp.t('tom')).host <> (pg_temp.t('ray')).id then raise exception 'the oldest game is given first'; end if;
	r := public.mm_taken((pg_temp.t('tom')).id);
	if r->>'result' <> 'met' or r->'host'->>'player' <> 'sue' then raise exception 'taken, the next game at once: %', r; end if;
	if (pg_temp.t('ray')).id is not null then raise exception 'the game taken leaves the queue'; end if;
	if (pg_temp.t('tom')).entered_at <> now() - interval '10 seconds' then raise exception 'its first entry is kept'; end if;
	delete from public.mm_tickets;

	-- Picked by name: that game, at its terms, whatever the seeker's preferences; never one's own.
	perform pg_temp.host('uma', 70, 13);
	perform pg_temp.host('vic', 60, 13);
	perform pg_temp.seek('wes', 7);
	r := public.mm_poll('wes', null, false, (pg_temp.t('vic')).id);
	if r->>'result' <> 'met' or r->'host'->>'player' <> 'vic' then raise exception 'a pick meets that player: %', r; end if;
	r := public.mm_poll('uma', null, false, (pg_temp.t('uma')).id);
	if r->>'result' <> 'busy' then raise exception 'never oneself: %', r; end if;
	delete from public.mm_tickets;

	-- A given game whose guest never came in 15 s goes back to the queue; the guest searches again.
	perform pg_temp.seek('xan'); perform pg_temp.open('xan'); perform pg_temp.age('xan', 80);
	perform pg_temp.seek('yan');
	update public.mm_tickets set given_at = now() - interval '16 seconds';
	perform public.mm_expire();
	if (pg_temp.t('xan')).guest is not null or (pg_temp.t('yan')).host is not null then raise exception 'an old meeting is undone'; end if;
	r := pg_temp.poll('yan');
	if r->>'result' <> 'met' then raise exception 'and can be made again: %', r; end if;

	-- A host gone while its guest joins: the guest is not given another game meanwhile, until it says the game was taken
	-- or 15 s have passed.
	delete from public.mm_tickets;
	perform pg_temp.host('aba', 90);
	perform pg_temp.host('abb', 80);
	perform pg_temp.seek('abc');
	if (pg_temp.t('abc')).host <> (pg_temp.t('aba')).id then raise exception 'the elder game is given'; end if;
	delete from public.mm_tickets where player = 'aba';
	r := pg_temp.poll('abc');
	if r->>'result' <> 'wait' or (pg_temp.t('abb')).guest is not null then raise exception 'a guest whose host left is not given another: %', r; end if;
	r := public.mm_taken((pg_temp.t('abc')).id);
	if r->>'result' <> 'met' or r->'host'->>'player' <> 'abb' then raise exception 'its join failed, it meets the next: %', r; end if;
	update public.mm_tickets set given_at = now() - interval '16 seconds' where player = 'abc';
	delete from public.mm_tickets where player = 'abb';
	perform pg_temp.host('abd', 70);
	perform public.mm_expire();
	r := pg_temp.poll('abc');
	if r->>'result' <> 'met' or r->'host'->>'player' <> 'abd' then raise exception 'or 15 s on: %', r; end if;
	delete from public.mm_tickets;
	perform pg_temp.host('xan', 80);
	perform pg_temp.seek('yan');
	update public.mm_tickets set given_at = now() - interval '16 seconds' where player = 'yan';
	perform public.mm_expire();
	r := pg_temp.poll('yan');
	if r->>'result' <> 'met' then raise exception 'and an undone meeting can be made again: %', r; end if;

	-- A new search of the same player replaces its last; a leave ends it and frees its game's guest.
	r := pg_temp.seek('yan');
	if (select count(*) from public.mm_tickets where player = 'yan') <> 1 or (pg_temp.t('xan')).guest <> (pg_temp.t('yan')).id then
		raise exception 'one ticket per player, its old meeting undone and made again with the new one';
	end if;
	delete from public.mm_tickets where player = 'yan';
	if (pg_temp.t('xan')).guest is not null then raise exception 'a guest gone frees the game it was given'; end if;
	if pg_temp.poll('nobody')->>'result' <> 'gone' then raise exception 'a player with no search hears so'; end if;

	-- The day's counters: searches and meetings, no id.
	if (select searches from public.mm_days) < 20 or (select meets from public.mm_days) < 7 then
		raise exception 'the day counts searches and meetings: %', (select to_jsonb(d) from public.mm_days d);
	end if;
end;
$$;

select 'mm_tickets_test: ok';
rollback;
