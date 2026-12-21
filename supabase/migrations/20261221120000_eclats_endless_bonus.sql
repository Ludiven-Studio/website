-- Dragon Gems Swipe: the app's endless mode with bonuses, on its own all-time board apart from 'eclats-inf' (the
-- website's free play and the app's endless runs before bonuses). Same rules as 'eclats-inf': points, one row per
-- player, the best.

insert into public.games (id, name, metric, max_score, min_duration_seconds, free_play_best) values
	('eclats-inf-bonus', 'Dragon Gems Swipe', 'score', 10000000, 5, true)
on conflict (id) do nothing;

-- The index predicate cannot read `games`: it names each free_play_best board (20261110120000).
drop index if exists public.game_scores_free_best_uniq;
create unique index game_scores_free_best_uniq
	on public.game_scores (game_id, player_id)
	where challenge_date is null and game_id in ('eclats-inf', 'eclats-sommet', 'eclats-inf-bonus');
