-- Pétanque Game's matchmaker: games nobody can join are no longer handed out (Codex's review of 27/12; before it, about 29 %
-- of the meetings ended in a « taken »). No phone changes: every version names its own game at each sign of life.
--   1. The match starts and the guest's « leave » comes first: its game, full, went to the next search until the host's came.
--   2. A phone whose own game died kept it on offer until it opened another.
--   3. A game two players could not join went on to a third: set aside for a minute.
--   4. « Élargir » did nothing for the player waiting longest: only the younger of two open games ever joined the other.
-- Safe to run again.

alter table public.mm_tickets
	-- When the guest it was given to ended its own search: in the match, most often. Not offered until its phone, polling
	-- a second later or more, says it still searches.
	add column if not exists left_at timestamptz,
	-- The players who could not join the game on offer; the game set aside for it, and when.
	add column if not exists failed smallint not null default 0,
	add column if not exists spoiled text,
	add column if not exists spoiled_at timestamptz;
-- The meetings whose game could not be joined: said taken, or not joined in 15 s.
alter table public.mm_days add column if not exists failed integer not null default 0;

create or replace function public.mm_free(t public.mm_tickets) returns boolean
language sql
stable
set search_path = ''
as $$
	select t.guest is null and t.host is null and t.given_at is null and t.left_at is null and t.seen_at >= now() - interval '10 seconds';
$$;

-- One more player could not join host `p_host`'s game: at the second, that game is set aside for a minute. Null once
-- the host left: only counted.
create or replace function public.mm_failed(p_host uuid) returns void
language sql
set search_path = ''
as $$
	insert into public.mm_days (day, failed) values ((now() at time zone 'utc')::date, 1)
	on conflict (day) do update set failed = public.mm_days.failed + 1;
	update public.mm_tickets set failed = failed + 1, spoiled = case when failed >= 1 then session else spoiled end,
		spoiled_at = case when failed >= 1 then now() else spoiled_at end, session = case when failed >= 1 then null else session end
	where id = p_host and session is not null;
$$;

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
	perform public.mm_failed(g.host) from public.mm_tickets g where g.host is not null and g.given_at < now() - interval '15 seconds';
	update public.mm_tickets set guest = null
	where guest in (select id from public.mm_tickets where given_at < now() - interval '15 seconds');
	update public.mm_tickets set host = null, given_at = null where given_at < now() - interval '15 seconds';
end;
$$;

-- The search waiting longest that may be given waiting game `h`: of two players with a game open, the younger joins the
-- elder; the elder joins the younger only when the younger may not (the elder widened, or has the account it takes).
create or replace function public.mm_first_for(h public.mm_tickets) returns uuid
language sql
stable
set search_path = ''
as $$
	select t.id from public.mm_tickets t
	where t.id <> h.id and public.mm_free(t)
		and (t.session is null or (h.entered_at, h.id) < (t.entered_at, t.id) or not public.mm_fits(h, t, false))
		and not (h.session = any (t.tried))
		and public.mm_fits(t, h, false)
	order by t.entered_at, t.id
	limit 1;
$$;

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
	-- Its host gone while it joins: it says « taken » if the join fails, else it is in a game; 15 s at most. Or its guest
	-- just left: in the match with it, most often.
	if s.given_at is not null or s.left_at is not null then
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
			and (s.session is null or (t.entered_at, t.id) < (s.entered_at, s.id) or not public.mm_fits(t, s, false))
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

-- As before, but `p_session` is this phone's game at each call, null once it has none: a game no longer named is no longer
-- offered, unless it is being joined.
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
		widened = widened or (p_widen and entered_at <= now() - interval '25 seconds'),
		left_at = case when left_at > now() - interval '1 second' then left_at end
	where id = p_ticket and player = p_player
	returning * into s;
	if not found then
		return jsonb_build_object('result', 'gone');
	end if;
	if s.session is distinct from p_session and s.host is null and s.guest is null and s.given_at is null then
		if p_session is null then
			update public.mm_tickets set session = null, failed = 0 where id = s.id;
		elsif (p_session is distinct from s.spoiled or s.spoiled_at < now() - interval '60 seconds') and not exists (select 1 from public.mm_tickets where session = p_session) then
			update public.mm_tickets set session = p_session, failed = 0 where id = s.id;
		end if;
	end if;
	return public.mm_match(s.id, p_pick) || jsonb_build_object('ticket', s.id);
end;
$$;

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
		perform public.mm_failed(p_host);
	elsif s.host is null and s.given_at is not null then
		-- Its host left meanwhile: the game is gone with it.
		update public.mm_tickets set given_at = null where id = s.id;
		perform public.mm_failed(null);
	end if;
	return public.mm_match(s.id) || jsonb_build_object('ticket', s.id);
end;
$$;

create or replace function public.mm_leave(p_player text, p_ticket uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
	perform public.mm_lock();
	update public.mm_tickets set left_at = now() where guest = p_ticket and exists (select 1 from public.mm_tickets where id = p_ticket and player = p_player);
	delete from public.mm_tickets where id = p_ticket and player = p_player;
	return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.mm_failed(uuid) from public, anon, authenticated;
