-- Pétanque Game's rated matches: a player's first rating on the server is no longer capped at 1300 (Raphaël, 17/12: the cap
-- cut a player's rating by 202, the phone's level card and the ranking disagreeing). The ratings it cut are given back once:
-- what the phone said above 1300 at the player's first applied match in a mode is added to the rating the server keeps. The
-- sweep writes the ranking lines again (board_synced false) and the phones take the rating at their next visit of Home.

create table if not exists public.rating_fixes (
	player text not null,
	mode text not null check (mode in ('short', 'classic')),
	said integer not null,
	added integer not null,
	fixed_at timestamptz not null default now(),
	primary key (player, mode)
);
alter table public.rating_fixes enable row level security;
revoke all on table public.rating_fixes from public, anon, authenticated;

-- Once per player and mode: a row already in rating_fixes is never added again.
with sides as (
	select mode, ruled_at, one_player as player, one_tally as tally from public.rated_matches
	where ruled_at is not null and winner is not null and two_player is not null
	union all
	select mode, ruled_at, two_player, two_tally from public.rated_matches
	where ruled_at is not null and winner is not null and two_player is not null
), seeds as (
	select distinct on (player, mode) player, mode, (tally->>'rating')::integer as said, (tally->>'best')::integer as said_best
	from sides order by player, mode, ruled_at
), fixed as (
	insert into public.rating_fixes (player, mode, said, added)
	select player, mode, said, said - 1300 from seeds where said > 1300
	on conflict do nothing
	returning player, mode, added
)
update public.ratings r set
	rating = least(5000, r.rating + f.added),
	best = greatest(r.best, least(5000, r.rating + f.added), least(5000, coalesce(s.said_best, 0))),
	board_synced = false,
	updated_at = now()
from fixed f
join seeds s on s.player = f.player and s.mode = f.mode
where r.player = f.player and r.mode = f.mode;
