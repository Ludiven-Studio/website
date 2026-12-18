-- Pétanque Game's games over days: a move written and counted in one transaction, the game's row locked (website-42's
-- review, 11/12). async-game checks the move and computes the game after it; this function only writes it, so a run cut
-- between the move's row and the game's counter, or two requests at once, can no longer leave a row the game never
-- counted, or a game scored from one move with another in its row.
--
-- Under the lock:
-- - the game has counted n already: the same move of the same side is a replay (the game as it is), else 'out of order';
-- - the game is not waiting on n (another number, not playing, its turn run out): 'out of order';
-- - a row of n from the same side, left by the code before this function, is replaced (it was never counted, and no run
--   can count it any more); one from the other side refuses;
-- - else the row is written and the game takes the values given.
-- Returns { result: 'ok' | 'replay' | 'out of order' | 'gone', game? }.

create or replace function public.async_move(
	p_game uuid, p_n integer, p_side smallint, p_move jsonb, p_ruling jsonb,
	p_turn smallint, p_score0 smallint, p_score1 smallint, p_deadline timestamptz, p_over boolean, p_winner smallint
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	g public.async_games;
	k public.async_moves;
begin
	select * into g from public.async_games where id = p_game for update;
	if not found then
		return jsonb_build_object('result', 'gone');
	end if;
	select * into k from public.async_moves where game = p_game and n = p_n;
	if g.moves > p_n then
		if k.game is not null and k.side = p_side and k.move = p_move then
			return jsonb_build_object('result', 'replay', 'game', to_jsonb(g));
		end if;
		return jsonb_build_object('result', 'out of order');
	end if;
	if g.moves <> p_n or g.status <> 'playing' or g.deadline is null or g.deadline <= now() then
		return jsonb_build_object('result', 'out of order');
	end if;
	if k.game is not null then
		if k.side <> p_side then
			return jsonb_build_object('result', 'out of order');
		end if;
		delete from public.async_moves where game = p_game and n = p_n;
	end if;
	insert into public.async_moves (game, n, side, move, ruling) values (p_game, p_n, p_side, p_move, p_ruling);
	update public.async_games set
		moves = p_n + 1, turn = p_turn, score0 = p_score0, score1 = p_score1,
		deadline = case when p_over then null else p_deadline end,
		status = case when p_over then 'over' else 'playing' end,
		winner = p_winner, reason = case when p_over then 'score' else null end,
		seen0 = case when p_side = 0 then p_n + 1 else seen0 end,
		seen1 = case when p_side = 1 then p_n + 1 else seen1 end,
		updated_at = now()
	where id = p_game
	returning * into g;
	return jsonb_build_object('result', 'ok', 'game', to_jsonb(g));
end;
$$;

revoke all on function public.async_move(uuid, integer, smallint, jsonb, jsonb, smallint, smallint, smallint, timestamptz, boolean, smallint)
	from public, anon, authenticated;
grant execute on function public.async_move(uuid, integer, smallint, jsonb, jsonb, smallint, smallint, smallint, timestamptz, boolean, smallint)
	to service_role;
