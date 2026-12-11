-- Pétanque Game's games over days: async_move writes a move and counts it in one transaction. On a scratch database
-- (never production):
--   psql -v ON_ERROR_STOP=1 -d <scratch db> -f supabase/tests/async_move_test.sql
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
\ir ../migrations/20261211180000_async_move.sql
-- Applied twice: a second db push of the same file must not fail.
\ir ../migrations/20261211180000_async_move.sql

-- id's last digit: 1 a game under way, host's turn; 2 under way, its turn run out; 3 under way with a row of n = 0 left
-- by the code before the function (host's side, never counted); 4 the same, but the row is the guest's.
insert into public.async_games (id, mode, points, proto, status, host, guest, host_kit, guest_kit, seed, turn, deadline)
values
	('00000000-0000-0000-0000-000000000001', 'daily1', 13, '18', 'playing', 'h1', 'g1', '{}', '{}', 1, 0, now() + interval '1 day'),
	('00000000-0000-0000-0000-000000000002', 'daily1', 13, '18', 'playing', 'h2', 'g2', '{}', '{}', 2, 0, now() - interval '1 minute'),
	('00000000-0000-0000-0000-000000000003', 'daily3', 7, '18', 'playing', 'h3', 'g3', '{}', '{}', 3, 0, now() + interval '2 days'),
	('00000000-0000-0000-0000-000000000004', 'daily3', 7, '18', 'playing', 'h4', 'g4', '{}', '{}', 4, 0, now() + interval '2 days');
insert into public.async_moves (game, n, side, move, at) values
	('00000000-0000-0000-0000-000000000003', 0, 0, '{"a": 1}', now() - interval '10 minutes'),
	('00000000-0000-0000-0000-000000000004', 0, 1, '{"a": 1}', now() - interval '10 minutes');

do $$
declare
	r jsonb;
	g public.async_games;
	m public.async_moves;
	d timestamptz := now() + interval '1 day';
begin
	-- A move: the row written, the game counted with the values given.
	r := public.async_move('00000000-0000-0000-0000-000000000001', 0, 0::smallint, '{"x": 1, "y": 2}', '{"r": 0}',
		1::smallint, 2::smallint, 0::smallint, d, false, null);
	if r->>'result' <> 'ok' then raise exception 'a move is taken: %', r; end if;
	select * into g from public.async_games where id = '00000000-0000-0000-0000-000000000001';
	if g.moves <> 1 or g.turn <> 1 or g.score0 <> 2 or g.score1 <> 0 or g.deadline <> d or g.status <> 'playing' or g.seen0 <> 1 or g.seen1 <> 0 then
		raise exception 'the game takes the values given: %', to_jsonb(g);
	end if;
	if (r->'game'->>'moves')::int <> 1 then raise exception 'the game after the move is returned: %', r; end if;
	select * into m from public.async_moves where game = g.id and n = 0;
	if m.side <> 0 or m.move <> '{"x": 1, "y": 2}' or m.ruling <> '{"r": 0}' then raise exception 'its row is written: %', to_jsonb(m); end if;

	-- The same move again, its keys in another order: a replay, nothing changes.
	r := public.async_move(g.id, 0, 0::smallint, '{"y": 2, "x": 1}', '{"r": 0}', 1::smallint, 2::smallint, 0::smallint, d, false, null);
	if r->>'result' <> 'replay' or (r->'game'->>'moves')::int <> 1 then raise exception 'the same move again is a replay: %', r; end if;

	-- Another move for a number already counted, or a number ahead: out of order, nothing written.
	r := public.async_move(g.id, 0, 0::smallint, '{"x": 9}', null, 1::smallint, 2::smallint, 0::smallint, d, false, null);
	if r->>'result' <> 'out of order' then raise exception 'another move for a counted number refuses: %', r; end if;
	r := public.async_move(g.id, 0, 1::smallint, '{"x": 1, "y": 2}', null, 1::smallint, 2::smallint, 0::smallint, d, false, null);
	if r->>'result' <> 'out of order' then raise exception 'the same move from the other side is no replay: %', r; end if;
	r := public.async_move(g.id, 5, 1::smallint, '{"x": 1}', null, 0::smallint, 2::smallint, 0::smallint, d, false, null);
	if r->>'result' <> 'out of order' then raise exception 'a number ahead refuses: %', r; end if;
	if exists (select 1 from public.async_moves where game = g.id and n = 5) then raise exception 'and writes nothing'; end if;

	-- The guest's move ends the game.
	r := public.async_move(g.id, 1, 1::smallint, '{"x": 3}', null, 0::smallint, 2::smallint, 13::smallint, d, true, 1::smallint);
	select * into g from public.async_games where id = g.id;
	if r->>'result' <> 'ok' or g.status <> 'over' or g.deadline is not null or g.winner <> 1 or g.reason <> 'score' or g.seen1 <> 2 then
		raise exception 'a last move ends the game: %', to_jsonb(g);
	end if;
	r := public.async_move(g.id, 2, 0::smallint, '{"x": 4}', null, 1::smallint, 2::smallint, 13::smallint, d, false, null);
	if r->>'result' <> 'out of order' then raise exception 'a game over takes no move: %', r; end if;

	-- A turn run out: refused, nothing written.
	r := public.async_move('00000000-0000-0000-0000-000000000002', 0, 0::smallint, '{"x": 1}', null, 1::smallint, 0::smallint, 0::smallint, d, false, null);
	if r->>'result' <> 'out of order' then raise exception 'a turn run out refuses: %', r; end if;
	if exists (select 1 from public.async_moves where game = '00000000-0000-0000-0000-000000000002') then raise exception 'and writes no row'; end if;

	-- A row the game never counted, from the same side: replaced by the new move, which is counted.
	r := public.async_move('00000000-0000-0000-0000-000000000003', 0, 0::smallint, '{"b": 2}', null, 1::smallint, 0::smallint, 0::smallint, d, false, null);
	select * into m from public.async_moves where game = '00000000-0000-0000-0000-000000000003' and n = 0;
	if r->>'result' <> 'ok' or m.move <> '{"b": 2}' or (r->'game'->>'moves')::int <> 1 then
		raise exception 'an uncounted row of the same side is replaced: % %', r, to_jsonb(m);
	end if;

	-- One from the other side: refused, the row kept.
	r := public.async_move('00000000-0000-0000-0000-000000000004', 0, 0::smallint, '{"b": 2}', null, 1::smallint, 0::smallint, 0::smallint, d, false, null);
	select * into m from public.async_moves where game = '00000000-0000-0000-0000-000000000004' and n = 0;
	if r->>'result' <> 'out of order' or m.move <> '{"a": 1}' or m.side <> 1 then
		raise exception 'an uncounted row of the other side refuses: % %', r, to_jsonb(m);
	end if;

	-- A game that does not exist.
	r := public.async_move('00000000-0000-0000-0000-000000000009', 0, 0::smallint, '{}', null, 1::smallint, 0::smallint, 0::smallint, d, false, null);
	if r->>'result' <> 'gone' then raise exception 'no game: %', r; end if;
end;
$$;

-- Only the service role may call it.
do $$
declare
	sig text := 'public.async_move(uuid, integer, smallint, jsonb, jsonb, smallint, smallint, smallint, timestamptz, boolean, smallint)';
begin
	if has_function_privilege('anon', sig, 'execute') or has_function_privilege('authenticated', sig, 'execute') then
		raise exception 'anon and authenticated cannot call async_move';
	end if;
	if not has_function_privilege('service_role', sig, 'execute') then raise exception 'service_role can call async_move'; end if;
end;
$$;

\echo 'async_move_test: ok'

rollback;
