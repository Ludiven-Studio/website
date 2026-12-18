-- Renversant. The base id carries the levels progression; 'renversant-t' holds the daily
-- leaderboard, whose score packs (moves, centiseconds): ascending is better, so it rides
-- the 'time' metric with no derivable duration (like souffle-t).

insert into public.games (id, name, metric) values
	('renversant', 'Renversant', 'time'),
	('renversant-t', 'Renversant', 'time')
on conflict (id) do nothing;
