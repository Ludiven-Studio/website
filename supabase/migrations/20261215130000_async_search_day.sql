-- Pétanque Game's games over days: a public search nobody joined in a day goes (Raphaël, 15/12: players were matched
-- with a search left days before, its owner never knew it was their turn and lost on time). A friend's game by its code
-- keeps its 7 days. async-game runs async_expire first on every call, so a search past its day is never matched.
create or replace function public.async_expire() returns void
language sql
security definer
set search_path = public
as $$
	update public.async_games set status = 'over', winner = 1 - turn, reason = 'timeout', updated_at = now()
	where status = 'playing' and deadline < now();
	delete from public.async_games where status = 'open' and created_at < now() - interval '7 days';
	delete from public.async_games where status = 'open' and public and created_at < now() - interval '1 day';
	delete from public.async_games where status = 'over' and updated_at < now() - interval '30 days';
$$;
revoke all on function public.async_expire() from public, anon, authenticated;
grant execute on function public.async_expire() to service_role;
