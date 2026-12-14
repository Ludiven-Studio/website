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
	-- Its public Unity game, once opened, while it is offered.
	session text,
	entered_at timestamptz not null default now(),
	seen_at timestamptz not null default now(),
	-- A waiting game given: the guest's ticket on the host's row (one guest at most), the host's on the guest's, and
	-- when, on the guest's. A host gone (its ticket deleted) leaves the guest's given_at: it is joining, not searching.
	guest uuid unique references public.mm_tickets (id) on delete set null,
	host uuid references public.mm_tickets (id) on delete set null,
	given_at timestamptz
);
create index if not exists mm_tickets_queue on public.mm_tickets (proto, format, entered_at);
create index if not exists mm_tickets_host on public.mm_tickets (host);

-- Searches, meetings and the time waited before a meeting, per UTC day: to tune the 30 s, nothing else.
create table if not exists public.mm_days (
	day date primary key,
	searches integer not null default 0,
	meets integer not null default 0,
	wait_s bigint not null default 0
);

alter table public.mm_tickets enable row level security;
alter table public.mm_days enable row level security;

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

-- Tickets silent for 10 s leave the queue (the app killed, the network cut: its Unity game dies as today). A waiting game
-- given 15 s ago whose guest never came in goes back to the queue, and its guest searches again. One call at a time
-- does it (the others skip it): two at once could lock the same rows in another order.
create or replace function public.mm_expire() returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
	if not pg_try_advisory_xact_lock(hashtext('mm_expire')) then
		return;
	end if;
	delete from public.mm_tickets where seen_at < now() - interval '10 seconds';
	update public.mm_tickets set guest = null
	where guest in (select id from public.mm_tickets where given_at < now() - interval '15 seconds');
	update public.mm_tickets set host = null, given_at = null where given_at < now() - interval '15 seconds';
end;
$$;

-- Tries to give ticket `p_ticket` a waiting game: `p_pick`'s, else the oldest that fits. A player who has its own game
-- waiting only takes an older one, so of two players who opened a game at the same time the younger joins the elder.
-- The host's row is locked and skipped when another search holds it (no wait, so no deadlock), and the unique guest
-- column refuses a second guest even so: a waiting game is never given twice.
-- Returns { result: 'met', host } (its game to join), 'given' (its own game is being joined), 'wait', 'busy' (the
-- player picked is no longer free) or 'gone' (no such ticket).
create or replace function public.mm_match(p_ticket uuid, p_pick uuid default null) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	s public.mm_tickets;
	h public.mm_tickets;
begin
	select * into s from public.mm_tickets where id = p_ticket for update;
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
	-- Its host gone while it joins: it says « taken » if the join fails, else it is in a game.
	if s.given_at is not null then
		return jsonb_build_object('result', 'wait');
	end if;
	if p_pick is not null then
		select * into h from public.mm_tickets t
		where t.id = p_pick and t.session is not null and t.guest is null and t.host is null
			and t.seen_at >= now() - interval '10 seconds' and public.mm_fits(s, t, true)
		for update skip locked;
		if not found then
			return jsonb_build_object('result', 'busy');
		end if;
	else
		select * into h from public.mm_tickets t
		where t.id <> s.id and t.session is not null and t.guest is null and t.host is null
			and t.seen_at >= now() - interval '10 seconds'
			and (s.session is null or (t.entered_at, t.id) < (s.entered_at, s.id))
			and public.mm_fits(s, t, false)
		order by t.entered_at, t.id
		limit 1
		for update skip locked;
		if not found then
			return jsonb_build_object('result', 'wait');
		end if;
	end if;
	begin
		update public.mm_tickets set guest = s.id where id = h.id returning * into h;
	exception when unique_violation then
		return jsonb_build_object('result', 'busy');
	end;
	-- Its own game, if it had one, is no longer offered: the phone leaves it to join the host's.
	update public.mm_tickets set host = h.id, given_at = now(), session = null where id = s.id;
	insert into public.mm_days (day, meets, wait_s)
	values ((now() at time zone 'utc')::date, 1, greatest(0, extract(epoch from now() - least(s.entered_at, h.entered_at)))::bigint)
	on conflict (day) do update set meets = public.mm_days.meets + 1, wait_s = public.mm_days.wait_s + excluded.wait_s;
	return jsonb_build_object('result', 'met', 'host', to_jsonb(h));
end;
$$;

-- A new search: the player's last one goes, the new one comes in now, counted, then tries to meet at once.
create or replace function public.mm_seek(
	p_player text, p_nick text, p_proto text, p_format smallint, p_points smallint, p_rated boolean, p_account boolean,
	p_tier smallint, p_blocked text[]
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	t uuid;
begin
	delete from public.mm_tickets where player = p_player;
	insert into public.mm_tickets (player, nick, proto, format, points, rated, account, tier, blocked)
	values (p_player, p_nick, p_proto, p_format, p_points, p_rated and p_account, p_account, p_tier, p_blocked)
	returning id into t;
	insert into public.mm_days (day, searches) values ((now() at time zone 'utc')::date, 1)
	on conflict (day) do update set searches = public.mm_days.searches + 1;
	return public.mm_match(t) || jsonb_build_object('ticket', t);
end;
$$;

-- A search still on: its sign of life every 2 s, and with it what the phone did: `p_session` its public game just
-- opened (none once it was given another's), `p_widen` the preferences dropped, `p_pick` a player asked for by name.
-- Then the same as mm_match.
create or replace function public.mm_poll(p_player text, p_session text, p_widen boolean, p_pick uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	t uuid;
begin
	update public.mm_tickets set
		seen_at = now(),
		session = case when p_session is not null and host is null then p_session else session end,
		widened = widened or p_widen
	where player = p_player
	returning id into t;
	if t is null then
		return jsonb_build_object('result', 'gone');
	end if;
	return public.mm_match(t, p_pick) || jsonb_build_object('ticket', t);
end;
$$;

-- « Partie déjà prise »: the game given was full or gone when the player came (a player of an older version came in
-- first). That host's ticket goes (its phone is in its match, or gone); the player keeps its place, its first entry,
-- so it is at the head of the queue, and tries again at once.
create or replace function public.mm_taken(p_ticket uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	s public.mm_tickets;
begin
	select * into s from public.mm_tickets where id = p_ticket for update;
	if not found then
		return jsonb_build_object('result', 'gone');
	end if;
	if s.host is not null then
		delete from public.mm_tickets where id = s.host and guest = s.id;
	end if;
	update public.mm_tickets set host = null, given_at = null where id = s.id;
	return public.mm_match(p_ticket);
end;
$$;

revoke all on function public.mm_fits(public.mm_tickets, public.mm_tickets, boolean) from public, anon, authenticated;
revoke all on function public.mm_expire() from public, anon, authenticated;
revoke all on function public.mm_match(uuid, uuid) from public, anon, authenticated;
revoke all on function public.mm_seek(text, text, text, smallint, smallint, boolean, boolean, smallint, text[]) from public, anon, authenticated;
revoke all on function public.mm_taken(uuid) from public, anon, authenticated;
revoke all on function public.mm_poll(text, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.mm_fits(public.mm_tickets, public.mm_tickets, boolean) to service_role;
grant execute on function public.mm_expire() to service_role;
grant execute on function public.mm_match(uuid, uuid) to service_role;
grant execute on function public.mm_seek(text, text, text, smallint, smallint, boolean, boolean, smallint, text[]) to service_role;
grant execute on function public.mm_taken(uuid) to service_role;
grant execute on function public.mm_poll(text, text, boolean, uuid) to service_role;
