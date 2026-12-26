-- Pétanque Game's servers with ten times the players (Raphaël, 2026-12-26): measured on 474,000 rated matches, three
-- questions read the whole table, 244 MB, at each new player's first ruling (160 ms on a PC, past the 8 s limit on the
-- project's shared disk), and each call of a game over days read every game of the month. No rule changes. Safe to run again.

-- A player's first start in a mode, whether they are in a match kept, and the deletion of an account.
create index if not exists rated_matches_one_all on public.rated_matches (one_player, started_at);
create index if not exists rated_matches_two_all on public.rated_matches (two_player, started_at);
-- Only the third side of a match nobody joined, or a deletion, looks it up by its other.
create index if not exists rated_matches_other on public.rated_matches (other) where two_player is null;

-- What async_expire closes and deletes, at every call.
create index if not exists async_games_over on public.async_games (updated_at) where status = 'over';
create index if not exists async_games_waiting on public.async_games (created_at) where status = 'open';

-- rated_forget as before, its matches found by index: the winner, the one who left and the one paid are one of the two
-- players, and `other` is the second player once they joined (rated-match refuses anyone else), so a player is found by
-- the two sides, or by `other` in a match its second side never joined.
create or replace function public.rated_forget(p_player text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
	s text;
	t text;
	n integer := 0;
	modes jsonb;
begin
	if p_player is null or p_player like 'gone:%' then raise exception 'rated_forget: no player'; end if;
	-- Each match locked as a ruling locks it: a ruling under way finishes first, or waits and then finds the player gone.
	for s in select session from public.rated_matches
		where one_player = p_player or two_player = p_player or (other = p_player and two_player is null) order by session for update loop
		t := 'gone:' || gen_random_uuid();
		update public.rated_matches set
			one_player = case when one_player = p_player then t else one_player end,
			one_nick = case when one_player = p_player then '' else one_nick end,
			two_player = case when two_player = p_player then t else two_player end,
			two_nick = case when two_player = p_player then '' else two_nick end,
			other = case when other = p_player then t else other end,
			winner = case when winner = p_player then t else winner end,
			abandoned_by = case when abandoned_by = p_player then t else abandoned_by end,
			comp_to = case when comp_to = p_player then t else comp_to end
		where session = s;
		n := n + 1;
	end loop;
	select coalesce(jsonb_agg(mode order by mode), '[]'::jsonb) into modes from public.ratings where player = p_player;
	delete from public.ratings where player = p_player;
	delete from public.rated_board_again where player = p_player;
	return jsonb_build_object('modes', modes, 'matches', n);
end;
$$;
revoke all on function public.rated_forget(text) from public, anon, authenticated;
