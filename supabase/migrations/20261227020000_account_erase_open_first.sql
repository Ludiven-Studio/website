-- The deletion of a Pétanque Game account finished by the server (rated-match's sweep), three gaps closed (Codex's review of
-- 27/12), as async-game's own « forget » now does it. Safe to run again.
--   1. A friend joining the player's open game at that very moment was left in a match against nobody: the open games go first.
--   2. A game under way was won at the score of the moment (5-3): won at its points, as a game given up is.
--   3. The day's draft of the shooting challenge kept the player: closed that night, it wrote their prize again.
create or replace function public.account_erase_tables(p_player text) returns void
language plpgsql security definer set search_path = public as $$
begin
	if p_player is null or p_player = '' or p_player like 'gone:%' or p_player = 'gone' then
		raise exception 'account_erase_tables: no player';
	end if;
	perform public.rated_forget(p_player);
	delete from public.async_games where host = p_player and status = 'open';
	update public.async_games set status = 'over', winner = 1, reason = 'resign', deadline = null, score1 = points, updated_at = now()
		where host = p_player and status = 'playing';
	update public.async_games set status = 'over', winner = 0, reason = 'resign', deadline = null, score0 = points, updated_at = now()
		where guest = p_player and status = 'playing';
	update public.async_games set host = 'gone', host_kit = '{"Nick": "", "Rating": 0}'::jsonb where host = p_player;
	update public.async_games set guest = 'gone', guest_kit = '{"Nick": "", "Rating": 0}'::jsonb where guest = p_player;
	delete from public.shot_prizes_draft where player_id = p_player;
	delete from public.shot_prizes where player_id = p_player;
end;
$$;
revoke all on function public.account_erase_tables(text) from public, anon, authenticated;
