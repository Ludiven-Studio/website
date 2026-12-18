-- Pétanque Game's games over days: what async_expire keeps and deletes (owner's call, 11/12: a finished game kept 30
-- days, then deleted with its moves and pitches; a game under way never; 15/12: a public search goes after a day). On a scratch database (never production):
--   psql -v ON_ERROR_STOP=1 -d <scratch db> -f supabase/tests/async_expire_test.sql
-- Stands in for Supabase's roles, applies the async migrations, checks, then rolls everything back.

begin;

do $$
begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end;
$$;

\ir ../migrations/20261209200000_async_games.sql
\ir ../migrations/20261209200100_async_games_ground.sql
\ir ../migrations/20261215130000_async_search_day.sql

-- id's last digit: 1 over 29 days ago, 2 over 31 days ago, 3 under way for 60 days, its turn not run out,
-- 4 under way past its turn's end, 5 open 6 days, 6 open 8 days (both a friend's game by its code), 7 a public search
-- of 25 hours, 8 one of 23 hours.
insert into public.async_games (id, mode, points, proto, status, host, guest, host_kit, guest_kit, seed, turn, deadline,
	winner, reason, created_at, updated_at)
values
	('00000000-0000-0000-0000-000000000001', 'daily1', 13, '18', 'over', 'h1', 'g1', '{}', '{}', 1, 0, null,
	 0, 'score', now() - interval '40 days', now() - interval '29 days'),
	('00000000-0000-0000-0000-000000000002', 'daily1', 13, '18', 'over', 'h2', 'g2', '{}', '{}', 2, 0, null,
	 1, 'timeout', now() - interval '45 days', now() - interval '31 days'),
	('00000000-0000-0000-0000-000000000003', 'daily3', 7, '18', 'playing', 'h3', 'g3', '{}', '{}', 3, 1,
	 now() + interval '2 days', null, null, now() - interval '60 days', now() - interval '60 days'),
	('00000000-0000-0000-0000-000000000004', 'daily1', 7, '18', 'playing', 'h4', 'g4', '{}', '{}', 4, 1,
	 now() - interval '1 hour', null, null, now() - interval '50 days', now() - interval '50 days'),
	('00000000-0000-0000-0000-000000000005', 'daily1', 7, '18', 'open', 'h5', null, '{}', null, 5, 0, null,
	 null, null, now() - interval '6 days', now() - interval '6 days'),
	('00000000-0000-0000-0000-000000000006', 'daily1', 7, '18', 'open', 'h6', null, '{}', null, 6, 0, null,
	 null, null, now() - interval '8 days', now() - interval '8 days');
insert into public.async_games (id, mode, points, proto, status, public, host, guest, host_kit, guest_kit, seed, turn,
	deadline, winner, reason, created_at, updated_at)
values
	('00000000-0000-0000-0000-000000000007', 'daily1', 7, '18', 'open', true, 'h7', null, '{}', null, 7, 0, null,
	 null, null, now() - interval '25 hours', now() - interval '25 hours'),
	('00000000-0000-0000-0000-000000000008', 'daily1', 7, '18', 'open', true, 'h8', null, '{}', null, 8, 0, null,
	 null, null, now() - interval '23 hours', now() - interval '23 hours');
insert into public.async_moves (game, n, side, move) values
	('00000000-0000-0000-0000-000000000001', 0, 0, '{}'),
	('00000000-0000-0000-0000-000000000002', 0, 0, '{}'),
	('00000000-0000-0000-0000-000000000003', 0, 0, '{}');
insert into public.async_states (game, k, state) values
	('00000000-0000-0000-0000-000000000001', 1, '{}'),
	('00000000-0000-0000-0000-000000000002', 1, '{}'),
	('00000000-0000-0000-0000-000000000003', 1, '{}');

select public.async_expire();

do $$
declare
	g public.async_games;
begin
	if not exists (select 1 from public.async_games where id = '00000000-0000-0000-0000-000000000001') then
		raise exception 'a game over 29 days ago is kept';
	end if;
	if exists (select 1 from public.async_games where id = '00000000-0000-0000-0000-000000000002') then
		raise exception 'a game over 31 days ago is deleted';
	end if;
	if exists (select 1 from public.async_moves where game = '00000000-0000-0000-0000-000000000002')
		or exists (select 1 from public.async_states where game = '00000000-0000-0000-0000-000000000002') then
		raise exception 'its moves and pitches go with it';
	end if;
	if (select count(*) from public.async_moves where game = '00000000-0000-0000-0000-000000000001') <> 1
		or (select count(*) from public.async_states where game = '00000000-0000-0000-0000-000000000001') <> 1 then
		raise exception 'a game kept keeps its moves and pitches';
	end if;
	select * into strict g from public.async_games where id = '00000000-0000-0000-0000-000000000003';
	if g.status <> 'playing' or (select count(*) from public.async_moves where game = g.id) <> 1 then
		raise exception 'a game under way is never touched, however old';
	end if;
	select * into strict g from public.async_games where id = '00000000-0000-0000-0000-000000000004';
	if g.status <> 'over' or g.reason <> 'timeout' or g.winner <> 0 then
		raise exception 'a turn run out ends the game for the other side, kept: % % %', g.status, g.reason, g.winner;
	end if;
	if g.updated_at < now() - interval '1 minute' then
		raise exception 'its 30 days start when it ends';
	end if;
	if not exists (select 1 from public.async_games where id = '00000000-0000-0000-0000-000000000005') then
		raise exception 'an open game 6 days old is kept';
	end if;
	if exists (select 1 from public.async_games where id = '00000000-0000-0000-0000-000000000006') then
		raise exception 'an open game nobody joined in 8 days is deleted';
	end if;
	if exists (select 1 from public.async_games where id = '00000000-0000-0000-0000-000000000007') then
		raise exception 'a public search nobody joined in a day is deleted, so never matched';
	end if;
	if not exists (select 1 from public.async_games where id = '00000000-0000-0000-0000-000000000008') then
		raise exception 'a public search of 23 hours is kept';
	end if;
end;
$$;

-- Run again: nothing more goes.
select public.async_expire();
do $$
begin
	if (select count(*) from public.async_games) <> 5 then
		raise exception 'a second run deletes nothing more: % games', (select count(*) from public.async_games);
	end if;
end;
$$;

select 'async_expire_test: ok' as result;

rollback;
