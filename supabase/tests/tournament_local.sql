-- Local tests of the tournament service only (TOURNAMENT_TEST=1), never on the server: a clock to move on, a slot full of
-- bots that are always there and play each other. Laid after the migration on a scratch mm-db.

-- Moves the tournaments' clock on by `p_seconds` (0 puts it back); the time it now says.
create or replace function public.t_test_clock(p_seconds integer) returns jsonb
language sql
set search_path = ''
as $$
	update public.t_clock set offset_s = case when p_seconds = 0 then 0 else offset_s + p_seconds end;
	select jsonb_build_object('now', (extract(epoch from public.t_now()) * 1000)::bigint);
$$;

-- A slot starting in `p_in_minutes`, with `p_players` bots entered, paid and present.
create or replace function public.t_test_slot(p_in_minutes integer, p_players integer) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
	t bigint;
begin
	insert into public.tournaments (starts_at) values (date_trunc('minute', public.t_now()) + make_interval(mins => p_in_minutes)) returning id into t;
	insert into public.t_entries (tournament, player, nick, elo, paid_at, seen_at)
	select t, 'bot-' || t || '-' || i, 'Robot ' || i, 900 + 37 * i % 600, public.t_now(), public.t_now() from generate_series(1, p_players) i;
	return jsonb_build_object('slot', t);
end;
$$;

-- The bots: present until the start, at their games, and a bot's game against a bot won by the higher Elo.
create or replace function public.t_test_bots() returns void
language plpgsql
set search_path = ''
as $$
declare
	g record;
begin
	update public.t_entries e set seen_at = public.t_now() from public.tournaments t
	where e.player like 'bot-%' and t.id = e.tournament and t.status = 'planned';
	update public.t_games set a_seen_at = coalesce(a_seen_at, public.t_now()) where a like 'bot-%' and ruled_at is null;
	update public.t_games set b_seen_at = coalesce(b_seen_at, public.t_now()) where b like 'bot-%' and ruled_at is null;
	for g in select x.id, x.a, x.b from public.t_games x join public.t_pools p on p.tournament = x.tournament and p.pool = x.pool
		where x.ruled_at is null and x.round = p.round and x.a like 'bot-%' and x.b like 'bot-%' loop
		perform public.t_rule(g.id, (select e.player from public.t_entries e where e.player in (g.a, g.b) order by e.elo desc limit 1), 'rated');
	end loop;
end;
$$;
