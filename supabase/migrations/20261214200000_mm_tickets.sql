-- Pétanque Game's matchmaker (docs/serveur-rencontres.md in the game's repo; Raphaël's answers of 13/12): the players
-- searching an online game, in the order they came. A player who waits still opens their public Unity game, which older
-- versions find in Unity's list; this queue only hands each waiting game to one player of this version. The game itself
-- is played through Unity as before. A row lives while its search does; the days keep counters without any id.

create table if not exists public.mm_tickets (
	id uuid primary key default gen_random_uuid(),
	-- One search per Unity player id: a new search replaces the last.
	player text not null unique,
	nick text not null default '',
	proto text not null,
	format smallint not null check (format between 1 and 3),
	points smallint not null check (points in (7, 13)),
	-- A rated game needs an account (as today); the server keeps rated false without one.
	rated boolean not null,
	account boolean not null,
	-- The rating's tier, shown to the others, never filtered on.
	tier smallint not null default 0 check (tier between 0 and 9),
	-- The Unity ids this player blocked: never met, never listed.
	blocked text[] not null default '{}',
	-- After 30 s the player may drop the points and rating preferences.
	widened boolean not null default false,
	-- Its public Unity game, once opened, while it is offered: one ticket per game.
	session text,
	entered_at timestamptz not null default now(),
	seen_at timestamptz not null default now(),
	-- A waiting game given: the guest's ticket on the host's row (one guest at most), the host's on the guest's, and
	-- when, on the guest's. A host gone (its ticket deleted) leaves the guest's given_at: it is joining, not searching.
	guest uuid unique references public.mm_tickets (id) on delete set null,
	host uuid references public.mm_tickets (id) on delete set null,
	given_at timestamptz,
	-- The games it failed to join in this search (found taken, or not joined in 15 s): never given them again, though
	-- it may still pick one by name.
	tried text[] not null default '{}'
);
create index if not exists mm_tickets_queue on public.mm_tickets (proto, format, entered_at);
create index if not exists mm_tickets_host on public.mm_tickets (host);
create unique index if not exists mm_tickets_session on public.mm_tickets (session) where session is not null;

-- Searches, meetings and the time waited before a meeting, per UTC day: to tune the 30 s, nothing else.
create table if not exists public.mm_days (
	day date primary key,
	searches integer not null default 0,
	meets integer not null default 0,
	wait_s bigint not null default 0
);

alter table public.mm_tickets enable row level security;
alter table public.mm_days enable row level security;

-- One change of the queue at a time, until the transaction ends: every change takes it before touching a row, so two
-- never wait on each other's rows (a guest's « taken » and its host's leave locked their rows in opposite orders, through
-- the foreign keys' set null). The queue holds tens of players, each change a few milliseconds.
create or replace function public.mm_lock() returns void
language sql
set search_path = ''
as $$
	select pg_advisory_xact_lock(626121420);
$$;

-- Whether seeker `s` may be given host `h`'s waiting game. `p_pick`: the seeker asked for this player by name, so it
-- plays at the host's terms whatever its own preferences. The same rules as _shared/matchmaking.ts and the game's
-- Core/MatchRules.cs, checked against the same cases (functions/_shared/matchmaking.json).
create or replace function public.mm_fits(s public.mm_tickets, h public.mm_tickets, p_pick boolean) returns boolean
language sql
immutable
set search_path = ''
as $$
	select s.player <> h.player
		and s.proto = h.proto
		and s.format = h.format
		and not (s.player = any (h.blocked))
		and not (h.player = any (s.blocked))
		and (not h.rated or s.account)
		and (p_pick or s.widened or (s.points = h.points and s.rated = h.rated));
$$;

-- Searching and alive: neither given a game, nor joining one, nor its own game being joined.
create or replace function public.mm_free(t public.mm_tickets) returns boolean
language sql
stable
set search_path = ''
as $$
	select t.guest is null and t.host is null and t.given_at is null and t.seen_at >= now() - interval '10 seconds';
$$;

-- A game failed added to a search's list, the last 20 kept.
create or replace function public.mm_tried(p_tried text[], p_session text) returns text[]
language sql
immutable
set search_path = ''
as $$
	select case when p_session is null or p_session = any (p_tried) then p_tried
		else (p_tried || p_session)[greatest(1, cardinality(p_tried) - 18):] end;
$$;

-- Tickets silent for 10 s leave the queue (the app killed, the network cut: its Unity game dies as today). A guest that
-- has not joined its game in 15 s searches again, never given that game again; the game goes back to the others. Every
-- change runs it first, and pg_cron every minute, so a silent ticket is gone within a minute even when nobody searches.
create or replace function public.mm_expire() returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
	perform public.mm_lock();
	delete from public.mm_tickets where seen_at < now() - interval '10 seconds';
	update public.mm_tickets g set tried = public.mm_tried(g.tried, h.session)
	from public.mm_tickets h
	where h.id = g.host and g.given_at < now() - interval '15 seconds';
	update public.mm_tickets set guest = null
	where guest in (select id from public.mm_tickets where given_at < now() - interval '15 seconds');
	update public.mm_tickets set host = null, given_at = null where given_at < now() - interval '15 seconds';
end;
$$;

-- Hands host `p_host`'s game to `p_guest`: both rows hold it, the guest's own game no longer offered (its phone leaves
-- it to join the host's), the day counts it. Returns the host's row.
create or replace function public.mm_give(p_host uuid, p_guest uuid) returns public.mm_tickets
language plpgsql
set search_path = ''
as $$
declare
	h public.mm_tickets;
	g public.mm_tickets;
begin
	update public.mm_tickets set guest = p_guest where id = p_host returning * into h;
	update public.mm_tickets set host = p_host, given_at = now(), session = null where id = p_guest returning * into g;
	insert into public.mm_days (day, meets, wait_s)
	values ((now() at time zone 'utc')::date, 1, greatest(0, extract(epoch from now() - least(g.entered_at, h.entered_at)))::bigint)
	on conflict (day) do update set meets = public.mm_days.meets + 1, wait_s = public.mm_days.wait_s + excluded.wait_s;
	return h;
end;
$$;

-- The search waiting longest that may be given waiting game `h`: of two players with a game open, the younger joins the
-- elder, never the other way.
create or replace function public.mm_first_for(h public.mm_tickets) returns uuid
language sql
stable
set search_path = ''
as $$
	select t.id from public.mm_tickets t
	where t.id <> h.id and public.mm_free(t)
		and (t.session is null or (h.entered_at, h.id) < (t.entered_at, t.id))
		and not (h.session = any (t.tried))
		and public.mm_fits(t, h, false)
	order by t.entered_at, t.id
	limit 1;
$$;

-- Settles ticket `p_ticket`: `p_pick`'s game if it asked for a player by name; else each waiting game it may join goes to
-- the search waiting longest for it, this one or an elder, whoever calls first; then its own game, if it has one, to the
-- search waiting longest for it. Returns { result: 'met', host } (the game to join), 'given' (its own game is being
-- joined), 'wait', 'busy' (the player picked is no longer free) or 'gone' (no such ticket). Run under mm_lock.
create or replace function public.mm_match(p_ticket uuid, p_pick uuid default null) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
	s public.mm_tickets;
	h public.mm_tickets;
	g uuid;
	n integer := 0;
begin
	perform public.mm_lock();
	select * into s from public.mm_tickets where id = p_ticket;
	if not found then
		return jsonb_build_object('result', 'gone');
	end if;
	if s.host is not null then
		select * into h from public.mm_tickets where id = s.host;
		return jsonb_build_object('result', 'met', 'host', to_jsonb(h));
	end if;
	if s.guest is not null then
		return jsonb_build_object('result', 'given');
	end if;
	-- Its host gone while it joins: it says « taken » if the join fails, else it is in a game; 15 s at most.
	if s.given_at is not null then
		return jsonb_build_object('result', 'wait');
	end if;
	if p_pick is not null then
		select * into h from public.mm_tickets t
		where t.id = p_pick and t.session is not null and public.mm_free(t) and public.mm_fits(s, t, true);
		if not found then
			return jsonb_build_object('result', 'busy');
		end if;
		return jsonb_build_object('result', 'met', 'host', to_jsonb(public.mm_give(h.id, s.id)));
	end if;
	loop
		select * into h from public.mm_tickets t
		where t.id <> s.id and t.session is not null and public.mm_free(t)
			and (s.session is null or (t.entered_at, t.id) < (s.entered_at, s.id))
			and not (t.session = any (s.tried))
			and public.mm_fits(s, t, false)
		order by t.entered_at, t.id
		limit 1;
		exit when not found;
		g := coalesce(public.mm_first_for(h), s.id);
		h := public.mm_give(h.id, g);
		if g = s.id then
			return jsonb_build_object('result', 'met', 'host', to_jsonb(h));
		end if;
		n := n + 1;
		exit when n >= 20;
	end loop;
	if s.session is not null then
		g := public.mm_first_for(s);
		if g is not null then
			perform public.mm_give(s.id, g);
			return jsonb_build_object('result', 'given');
		end if;
	end if;
	return jsonb_build_object('result', 'wait');
end;
$$;

-- A new search: the player's last one goes (its meeting undone), the new one comes in now, counted, then settles.
-- `p_pick`: a line of « Qui cherche » tapped before searching, its game asked for at its terms.
create or replace function public.mm_seek(
	p_player text, p_nick text, p_proto text, p_format smallint, p_points smallint, p_rated boolean, p_account boolean,
	p_tier smallint, p_blocked text[], p_pick uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	t uuid;
begin
	perform public.mm_expire();
	delete from public.mm_tickets where player = p_player;
	insert into public.mm_tickets (player, nick, proto, format, points, rated, account, tier, blocked)
	values (p_player, p_nick, p_proto, p_format, p_points, p_rated and p_account, p_account, p_tier, p_blocked)
	returning id into t;
	insert into public.mm_days (day, searches) values ((now() at time zone 'utc')::date, 1)
	on conflict (day) do update set searches = public.mm_days.searches + 1;
	return public.mm_match(t, p_pick) || jsonb_build_object('ticket', t);
end;
$$;

-- Search `p_ticket` still on: its sign of life every 2 s, and with it what the phone did. `p_session`: its public game
-- just opened (left out while it is given or joining a game, or when another search offers that game). `p_widen`: the
-- preferences dropped, sent with each sign of life once chosen, taken from 25 s after the search began (the phone
-- offers it at 30). `p_pick`: a player of the list asked for by its ticket. Then it settles.
create or replace function public.mm_poll(p_player text, p_ticket uuid, p_session text, p_widen boolean, p_pick uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	s public.mm_tickets;
begin
	perform public.mm_expire();
	update public.mm_tickets set
		seen_at = now(),
		widened = widened or (p_widen and entered_at <= now() - interval '25 seconds')
	where id = p_ticket and player = p_player
	returning * into s;
	if not found then
		return jsonb_build_object('result', 'gone');
	end if;
	if p_session is not null and s.session is distinct from p_session
		and s.host is null and s.guest is null and s.given_at is null
		and not exists (select 1 from public.mm_tickets where session = p_session) then
		update public.mm_tickets set session = p_session where id = s.id;
	end if;
	return public.mm_match(s.id, p_pick) || jsonb_build_object('ticket', s.id);
end;
$$;

-- « Partie déjà prise »: the game of host `p_host`, given to search `p_ticket`, was full or gone when the player came (a
-- player of an older version came in first). The player keeps its place, its first entry, so it is first in line, is
-- never given that game again, and settles at once; the host's ticket stays for its own phone to end (a guest's word
-- never ends another's search). A « taken » for a game it no longer holds (sent twice, or late) changes nothing.
create or replace function public.mm_taken(p_player text, p_ticket uuid, p_host uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	s public.mm_tickets;
	h public.mm_tickets;
begin
	perform public.mm_expire();
	select * into s from public.mm_tickets where id = p_ticket and player = p_player;
	if not found then
		return jsonb_build_object('result', 'gone');
	end if;
	if s.host = p_host then
		select * into h from public.mm_tickets where id = p_host;
		update public.mm_tickets set guest = null where id = p_host and guest = s.id;
		update public.mm_tickets set host = null, given_at = null, tried = public.mm_tried(tried, h.session) where id = s.id;
	elsif s.host is null and s.given_at is not null then
		-- Its host left meanwhile: the game is gone with it.
		update public.mm_tickets set given_at = null where id = s.id;
	end if;
	return public.mm_match(s.id) || jsonb_build_object('ticket', s.id);
end;
$$;

-- Search `p_ticket` ends: cancelled, in a game, the page closed, the app in the background. Only that search: a leave
-- sent late never ends a newer one.
create or replace function public.mm_leave(p_player text, p_ticket uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
	perform public.mm_lock();
	delete from public.mm_tickets where id = p_ticket and player = p_player;
	return jsonb_build_object('ok', true);
end;
$$;

-- « Qui cherche en ce moment », for player `p_player` of protocol `p_proto` who blocked `p_blocked`, searching or not
-- (the page shows it before a search): the others still searching and alive, neither having blocked the other, the
-- longest waiting first, 40 at most, and how many in all. Reads only.
create or replace function public.mm_look(p_player text, p_proto text, p_blocked text[]) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	with seen as (
		select t.* from public.mm_tickets t
		where t.proto = p_proto and t.player <> p_player and public.mm_free(t)
			and not (p_player = any (t.blocked)) and not (t.player = any (p_blocked))
	)
	select jsonb_build_object(
		'searching', (select count(*) from seen),
		'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.entered_at, x.id)
			from (select * from seen order by entered_at, id limit 40) x), '[]'::jsonb));
$$;

-- The same for search `p_ticket`, with the ticket as `me`; null when the search is gone.
create or replace function public.mm_list(p_ticket uuid) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	select public.mm_look(me.player, me.proto, me.blocked) || jsonb_build_object('me', to_jsonb(me))
	from public.mm_tickets me where me.id = p_ticket;
$$;

revoke all on function public.mm_lock() from public, anon, authenticated;
revoke all on function public.mm_fits(public.mm_tickets, public.mm_tickets, boolean) from public, anon, authenticated;
revoke all on function public.mm_free(public.mm_tickets) from public, anon, authenticated;
revoke all on function public.mm_tried(text[], text) from public, anon, authenticated;
revoke all on function public.mm_expire() from public, anon, authenticated;
revoke all on function public.mm_give(uuid, uuid) from public, anon, authenticated;
revoke all on function public.mm_first_for(public.mm_tickets) from public, anon, authenticated;
revoke all on function public.mm_match(uuid, uuid) from public, anon, authenticated;
revoke all on function public.mm_seek(text, text, text, smallint, smallint, boolean, boolean, smallint, text[], uuid) from public, anon, authenticated;
revoke all on function public.mm_poll(text, uuid, text, boolean, uuid) from public, anon, authenticated;
revoke all on function public.mm_taken(text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.mm_leave(text, uuid) from public, anon, authenticated;
revoke all on function public.mm_look(text, text, text[]) from public, anon, authenticated;
revoke all on function public.mm_list(uuid) from public, anon, authenticated;
grant execute on function public.mm_expire() to service_role;
grant execute on function public.mm_seek(text, text, text, smallint, smallint, boolean, boolean, smallint, text[], uuid) to service_role;
grant execute on function public.mm_poll(text, uuid, text, boolean, uuid) to service_role;
grant execute on function public.mm_taken(text, uuid, uuid) to service_role;
grant execute on function public.mm_leave(text, uuid) to service_role;
grant execute on function public.mm_look(text, text, text[]) to service_role;
grant execute on function public.mm_list(uuid) to service_role;

-- pg_cron sweeps every minute where it is offered (Supabase; not a scratch test server). Scheduling under the same name
-- again replaces the job.
do $$
begin
	if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
		if not exists (select 1 from pg_namespace where nspname = 'cron') then
			create extension pg_cron with schema pg_catalog;
		end if;
		perform cron.schedule('mm-expire', '* * * * *', 'select public.mm_expire()');
	end if;
end;
$$;
