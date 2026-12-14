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
create function pg_temp.tk(p text) returns uuid
language sql as $$ select id from public.mm_tickets where player = p; $$;
create function pg_temp.t(p text) returns public.mm_tickets
language sql as $$ select * from public.mm_tickets where player = p; $$;
create function pg_temp.open(p text) returns jsonb
language sql as $$ select public.mm_poll(p, pg_temp.tk(p), 'session-' || p, false, null); $$;
create function pg_temp.poll(p text) returns jsonb
language sql as $$ select public.mm_poll(p, pg_temp.tk(p), null, false, null); $$;
create function pg_temp.widen(p text) returns jsonb
language sql as $$ select public.mm_poll(p, pg_temp.tk(p), null, true, null); $$;
create function pg_temp.pick(p text, q text) returns jsonb
language sql as $$ select public.mm_poll(p, pg_temp.tk(p), null, false, pg_temp.tk(q)); $$;
create function pg_temp.taken(p text) returns jsonb
language sql as $$ select public.mm_taken(p, pg_temp.tk(p), (pg_temp.t(p)).host); $$;
create function pg_temp.leave(p text) returns jsonb
language sql as $$ select public.mm_leave(p, pg_temp.tk(p)); $$;
-- A player waiting in its open game since `s` seconds, as if no search fitted it when it came (it blocks `blocked`, so
-- that two such games do not fit each other).
create function pg_temp.host(p text, s int, pts int default 7, blocked text[] default '{}') returns void
language sql as $$
	insert into public.mm_tickets (player, nick, proto, format, points, rated, account, session, entered_at, blocked)
	values (p, 'Nick ' || p, '19', 1, pts, false, true, 'session-' || p, now() - make_interval(secs => s), blocked);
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
	old uuid;
begin
	-- Nobody waits: the first search waits, opens its game, still waits.
	r := pg_temp.seek('ana');
	if r->>'result' is distinct from 'wait' or r->>'ticket' is null then raise exception 'the first search waits: %', r; end if;
	r := pg_temp.open('ana');
	if r->>'result' is distinct from 'wait' or (pg_temp.t('ana')).session is distinct from 'session-ana' then
		raise exception 'its game is offered once opened: %', r;
	end if;
	perform pg_temp.age('ana', 20);

	-- The next search that fits is given that game at once, and both tickets say so.
	r := pg_temp.seek('bob');
	if r->>'result' is distinct from 'met' or r->'host'->>'session' is distinct from 'session-ana' then raise exception 'the next search meets the first: %', r; end if;
	a := pg_temp.t('ana'); b := pg_temp.t('bob');
	if a.guest is distinct from b.id or b.host is distinct from a.id or b.session is not null then
		raise exception 'both tickets hold the meeting: % %', to_jsonb(a), to_jsonb(b);
	end if;
	if pg_temp.poll('ana')->>'result' is distinct from 'given' then raise exception 'the host hears its game is being joined'; end if;
	if pg_temp.poll('bob')->>'result' is distinct from 'met' then raise exception 'the guest keeps its meeting'; end if;

	-- A third player is not given the same game: it waits. Not even by name.
	r := pg_temp.seek('cat');
	if r->>'result' is distinct from 'wait' then raise exception 'a game is given once: %', r; end if;
	r := pg_temp.pick('cat', 'ana');
	if r->>'result' is distinct from 'busy' then raise exception 'nor picked once given: %', r; end if;

	-- A game opened but never seen again for 10 s is not given, and leaves the queue.
	perform pg_temp.open('cat');
	perform pg_temp.age('cat', 30, 11);
	r := pg_temp.seek('dan');
	if r->>'result' is distinct from 'wait' then raise exception 'a silent game is not given: %', r; end if;
	perform public.mm_expire();
	if pg_temp.tk('cat') is not null then raise exception 'a silent ticket leaves the queue'; end if;
	delete from public.mm_tickets;

	-- Points and rating are preferences: not met until widened, and the server takes the widening only from 25 s on
	-- (the phone offers it at 30); then at the host's terms. Format, version and the test lane are strict.
	perform pg_temp.seek('eve', 13); perform pg_temp.open('eve'); perform pg_temp.age('eve', 40);
	r := pg_temp.seek('fay', 7);
	if r->>'result' is distinct from 'wait' then raise exception 'other points do not meet: %', r; end if;
	r := pg_temp.widen('fay');
	if r->>'result' is distinct from 'wait' or (pg_temp.t('fay')).widened then raise exception 'no widening before 25 s: %', r; end if;
	perform pg_temp.age('fay', 26);
	r := pg_temp.widen('fay');
	if r->>'result' is distinct from 'met' or (r->'host'->>'points')::int is distinct from 13 then raise exception 'widened, it meets at the host''s points: %', r; end if;
	delete from public.mm_tickets;
	perform pg_temp.seek('gus', 7, false, true, '{}', '19', 2); perform pg_temp.open('gus'); perform pg_temp.age('gus', 40);
	perform pg_temp.seek('hal', 7, false, true, '{}', '18'); perform pg_temp.open('hal'); perform pg_temp.age('hal', 35);
	perform pg_temp.seek('hap', 7, false, true, '{}', '19-test'); perform pg_temp.open('hap'); perform pg_temp.age('hap', 30);
	r := pg_temp.seek('ivy');
	if r->>'result' is distinct from 'wait' then raise exception 'another format, version or lane never meets: %', r; end if;
	perform pg_temp.age('ivy', 26);
	r := pg_temp.widen('ivy');
	if r->>'result' is distinct from 'wait' then raise exception 'not even widened: %', r; end if;
	delete from public.mm_tickets;

	-- A rated game needs an account, widened or picked by name too; a rated search without an account is unrated.
	perform pg_temp.seek('jo', 7, true, true); perform pg_temp.open('jo'); perform pg_temp.age('jo', 40);
	r := pg_temp.seek('kim', 7, true, false);
	if (pg_temp.t('kim')).rated then raise exception 'no account, no rated search'; end if;
	perform pg_temp.age('kim', 26);
	r := pg_temp.widen('kim');
	if r->>'result' is distinct from 'wait' then raise exception 'a guest never joins a rated game: %', r; end if;
	r := pg_temp.pick('kim', 'jo');
	if r->>'result' is distinct from 'busy' then raise exception 'not even by name: %', r; end if;
	delete from public.mm_tickets;

	-- Blocked either way: never met.
	perform pg_temp.seek('lea', 7, false, true, '{max}'); perform pg_temp.open('lea'); perform pg_temp.age('lea', 40);
	r := pg_temp.seek('max');
	if r->>'result' is distinct from 'wait' then raise exception 'one who blocked the other is never met: %', r; end if;
	delete from public.mm_tickets;
	perform pg_temp.seek('ned'); perform pg_temp.open('ned'); perform pg_temp.age('ned', 40);
	r := pg_temp.seek('oli', 7, false, true, '{ned}');
	if r->>'result' is distinct from 'wait' then raise exception 'nor one blocked by the seeker: %', r; end if;
	delete from public.mm_tickets;

	-- Two players who opened their game at the same time: the younger joins the elder, never the other way, whichever
	-- calls first. (both searched at once, found nobody, opened their game)
	insert into public.mm_tickets (player, nick, proto, format, points, rated, account, session, entered_at) values
		('pia', 'Pia', '19', 1, 7, false, true, 'session-pia', now() - interval '50 seconds'),
		('quo', 'Quo', '19', 1, 7, false, true, 'session-quo', now() - interval '49 seconds');
	r := pg_temp.poll('pia');
	if r->>'result' is distinct from 'given' then raise exception 'the elder''s game goes to the younger: %', r; end if;
	r := pg_temp.poll('quo');
	if r->>'result' is distinct from 'met' or r->'host'->>'player' is distinct from 'pia' then raise exception 'the younger joins the elder: %', r; end if;
	if (pg_temp.t('quo')).session is not null then raise exception 'the younger''s own game is no longer offered'; end if;
	delete from public.mm_tickets;

	-- The search waiting longest is served first, even when a younger one calls first (Codex's review, 14/12).
	perform pg_temp.seek('ola'); perform pg_temp.age('ola', 20);
	perform pg_temp.host('gam', 5);
	r := pg_temp.seek('neo');
	if r->>'result' is distinct from 'wait' then raise exception 'a younger search calling first leaves the game to the elder: %', r; end if;
	if (pg_temp.t('ola')).host is distinct from pg_temp.tk('gam') then raise exception 'the elder is given it'; end if;
	r := pg_temp.poll('ola');
	if r->>'result' is distinct from 'met' or r->'host'->>'player' is distinct from 'gam' then raise exception 'and hears it at its next call: %', r; end if;
	delete from public.mm_tickets;

	-- « Partie déjà prise »: an older version came in first. The player keeps its first entry, is given the next game at
	-- once and never that one again; the host's ticket stays for its own phone. A « taken » sent twice changes nothing.
	perform pg_temp.host('ray', 60, 7, '{sue}');
	perform pg_temp.host('sue', 55);
	perform pg_temp.seek('tom'); perform pg_temp.age('tom', 10);
	if (pg_temp.t('tom')).host is distinct from pg_temp.tk('ray') then raise exception 'the oldest game is given first'; end if;
	old := pg_temp.tk('ray');
	r := pg_temp.taken('tom');
	if r->>'result' is distinct from 'met' or r->'host'->>'player' is distinct from 'sue' then raise exception 'taken, the next game at once: %', r; end if;
	if pg_temp.tk('ray') is null or (pg_temp.t('ray')).guest is not null then raise exception 'the host taken keeps its ticket, free again'; end if;
	if not ('session-ray' = any ((pg_temp.t('tom')).tried)) then raise exception 'the game taken is remembered'; end if;
	if (pg_temp.t('tom')).entered_at is distinct from now() - interval '10 seconds' then raise exception 'its first entry is kept'; end if;
	r := public.mm_taken('tom', pg_temp.tk('tom'), old);
	if r->>'result' is distinct from 'met' or (pg_temp.t('sue')).guest is distinct from pg_temp.tk('tom') then
		raise exception 'a « taken » sent twice leaves the next meeting: %', r;
	end if;
	r := pg_temp.poll('ray');
	if r->>'result' is distinct from 'wait' or (pg_temp.t('ray')).guest is not null then raise exception 'the game taken is never given back to it: %', r; end if;
	r := public.mm_taken('ray', pg_temp.tk('tom'), pg_temp.tk('sue'));
	if r->>'result' is distinct from 'gone' or (pg_temp.t('sue')).guest is distinct from pg_temp.tk('tom') then
		raise exception 'nobody says « taken » for another''s search: %', r;
	end if;
	delete from public.mm_tickets;

	-- Picked by name: that game, at its terms, whatever the seeker's preferences; never one's own.
	perform pg_temp.host('uma', 70, 13, '{vic}');
	perform pg_temp.host('vic', 60, 13);
	perform pg_temp.seek('wes', 7);
	r := pg_temp.pick('wes', 'vic');
	if r->>'result' is distinct from 'met' or r->'host'->>'player' is distinct from 'vic' then raise exception 'a pick meets that player: %', r; end if;
	r := pg_temp.pick('uma', 'uma');
	if r->>'result' is distinct from 'busy' then raise exception 'never oneself: %', r; end if;
	delete from public.mm_tickets;

	-- A line tapped before searching: the search starts on that game, not on an elder one that fits as well.
	perform pg_temp.host('ela', 90, 7);
	perform pg_temp.host('elb', 60, 7);
	r := public.mm_seek('elc', 'Nick elc', '19', 1::smallint, 7::smallint, false, true, 2::smallint, '{}', pg_temp.tk('elb'));
	if r->>'result' is distinct from 'met' or r->'host'->>'player' is distinct from 'elb' then raise exception 'a seek with a pick meets that one: %', r; end if;
	r := public.mm_seek('eld', 'Nick eld', '19', 1::smallint, 7::smallint, false, true, 2::smallint, '{}', pg_temp.tk('elb'));
	if r->>'result' is distinct from 'busy' or r->>'ticket' is null then raise exception 'a pick already given is busy, the search kept: %', r; end if;
	delete from public.mm_tickets;

	-- A given game whose guest never came in 15 s goes back to the queue; the guest searches again, never given that
	-- game again (Codex's review: the pair formed again at once), though it may still pick it by name.
	perform pg_temp.seek('xan'); perform pg_temp.open('xan'); perform pg_temp.age('xan', 80);
	perform pg_temp.seek('yan');
	if (pg_temp.t('yan')).host is distinct from pg_temp.tk('xan') then raise exception 'they meet'; end if;
	update public.mm_tickets set given_at = now() - interval '16 seconds' where player = 'yan';
	perform public.mm_expire();
	if (pg_temp.t('xan')).guest is not null or (pg_temp.t('yan')).host is not null then raise exception 'an old meeting is undone'; end if;
	if pg_temp.poll('yan')->>'result' is distinct from 'wait' or pg_temp.poll('xan')->>'result' is distinct from 'wait' then
		raise exception 'and not made again by itself';
	end if;
	r := pg_temp.pick('yan', 'xan');
	if r->>'result' is distinct from 'met' then raise exception 'but by name: %', r; end if;
	delete from public.mm_tickets;

	-- A host gone while its guest joins: the guest is not given another game meanwhile, nor offers its own (Codex's
	-- review: a late poll offered it), until it says the game was taken or 15 s have passed.
	perform pg_temp.host('aba', 90, 7, '{abb}');
	perform pg_temp.host('abb', 80);
	perform pg_temp.seek('abc');
	if (pg_temp.t('abc')).host is distinct from pg_temp.tk('aba') then raise exception 'the elder game is given'; end if;
	old := pg_temp.tk('aba');
	perform pg_temp.leave('aba');
	r := pg_temp.poll('abc');
	if r->>'result' is distinct from 'wait' or (pg_temp.t('abb')).guest is not null then raise exception 'a guest whose host left is not given another: %', r; end if;
	r := pg_temp.open('abc');
	if (pg_temp.t('abc')).session is not null then raise exception 'nor offers its own game while it joins: %', to_jsonb(pg_temp.t('abc')); end if;
	r := public.mm_taken('abc', pg_temp.tk('abc'), old);
	if r->>'result' is distinct from 'met' or r->'host'->>'player' is distinct from 'abb' then raise exception 'its join failed, it meets the next: %', r; end if;
	update public.mm_tickets set given_at = now() - interval '16 seconds' where player = 'abc';
	perform pg_temp.leave('abb');
	perform pg_temp.host('abd', 70);
	perform public.mm_expire();
	r := pg_temp.poll('abc');
	if r->>'result' is distinct from 'met' or r->'host'->>'player' is distinct from 'abd' then raise exception 'or 15 s on: %', r; end if;
	delete from public.mm_tickets;

	-- One search per Unity game (Codex's review): a game another search offers is not taken.
	perform pg_temp.seek('dup'); perform pg_temp.open('dup');
	perform pg_temp.seek('cop', 13);
	perform public.mm_poll('cop', pg_temp.tk('cop'), 'session-dup', false, null);
	if (pg_temp.t('cop')).session is not null then raise exception 'a game is offered by one search only'; end if;
	delete from public.mm_tickets;

	-- A new search replaces the last; a call naming the old one, sent late, never touches the new; nobody ends another's.
	perform pg_temp.host('xen', 80);
	perform pg_temp.seek('yin');
	old := pg_temp.tk('yin');
	r := pg_temp.seek('yin');
	if (select count(*) from public.mm_tickets where player = 'yin') <> 1 or (pg_temp.t('xen')).guest is distinct from pg_temp.tk('yin')
		or pg_temp.tk('yin') = old then
		raise exception 'one ticket per player, its old meeting undone and made again with the new one';
	end if;
	if public.mm_poll('yin', old, 'session-yin', true, null)->>'result' is distinct from 'gone' then raise exception 'a late poll hears its search is gone'; end if;
	perform public.mm_leave('yin', old);
	perform public.mm_leave('zed', pg_temp.tk('yin'));
	if pg_temp.tk('yin') is null then raise exception 'a late leave, or another''s, ends nothing'; end if;
	perform pg_temp.leave('yin');
	if pg_temp.tk('yin') is not null or (pg_temp.t('xen')).guest is not null then raise exception 'a guest gone frees the game it was given'; end if;
	if public.mm_poll('nobody', gen_random_uuid(), null, false, null)->>'result' is distinct from 'gone' then raise exception 'a player with no search hears so'; end if;

	-- The list: the others of its version still searching, neither blocked, the longest waiting first; never oneself.
	delete from public.mm_tickets;
	perform pg_temp.host('lb1', 50, 7, '{lb2,lb3,lb4}');
	perform pg_temp.host('lb2', 40, 13, '{lb3,lb4}');
	perform pg_temp.host('lb3', 30, 7, '{lme,lb4}');
	perform pg_temp.seek('lb4', 7, false, true, '{}', '18');
	perform pg_temp.seek('lme', 7, false, true, '{lb1}');
	r := public.mm_list(pg_temp.tk('lme'));
	if (r->>'searching')::int is distinct from 1 or r->'rows'->0->>'player' is distinct from 'lb2' or r->'me'->>'player' is distinct from 'lme' then
		raise exception 'the list shows who it may see: %', r;
	end if;
	if public.mm_list(gen_random_uuid()) is not null then raise exception 'no list for a search gone'; end if;
	-- Before any search, the same list for whoever looks, by its id and its blocks.
	r := public.mm_look('lme', '19', '{lb1}');
	if (r->>'searching')::int is distinct from 1 or r->'rows'->0->>'player' is distinct from 'lb2' then raise exception 'a look sees the same: %', r; end if;
	r := public.mm_look('new', '19', '{}');
	if (r->>'searching')::int is distinct from 4 or r->'rows'->0->>'player' is distinct from 'lb1' then raise exception 'one who blocked nobody sees them all: %', r; end if;
	if (public.mm_look('new', '19', '{lb1,lb2,lb3,lme}')->>'searching')::int is distinct from 0 then raise exception 'blocks hide them'; end if;

	-- The day's counters: searches and meetings, no id.
	if (select searches from public.mm_days) < 20 or (select meets from public.mm_days) < 10 then
		raise exception 'the day counts searches and meetings: %', (select to_jsonb(d) from public.mm_days d);
	end if;
end;
$$;

select 'mm_tickets_test: ok';
rollback;
