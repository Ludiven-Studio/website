-- Pétanque Game's rated matches, ruled by the server (docs/classement-serveur.md in the game's repo; Raphaël, 15/12): each
-- phone says when a rated match starts and how it ended, the server applies the rating to both and writes both ranking
-- lines, so a player who leaves while losing takes the loss even if they never open the game again. Players are known by
-- their Unity player id only; the nick is the one their phone shows on the ranking.

create table if not exists public.rated_matches (
	-- The Unity session the match is played in.
	session text primary key,
	mode text not null check (mode in ('short', 'classic')),
	started_at timestamptz not null default now(),
	-- The first phone to say the match started, and the other as it named them.
	one_player text not null,
	other text not null,
	-- Each side's tally as its phone said it at the start, its reading of the other's rating, its word on the end.
	one_tally jsonb not null,
	one_theirs integer not null,
	one_nick text not null default '',
	one_word text check (one_word in ('won', 'lost', 'void')),
	one_word_at timestamptz,
	two_player text,
	two_tally jsonb,
	two_theirs integer,
	two_nick text not null default '',
	two_word text check (two_word in ('won', 'lost', 'void')),
	two_word_at timestamptz,
	-- Once ruled: the winner's id, or null with ruled_at set for nobody.
	winner text,
	ruled_at timestamptz
);
create index if not exists rated_matches_open on public.rated_matches (started_at) where ruled_at is null;
create index if not exists rated_matches_one on public.rated_matches (one_player) where ruled_at is null;
create index if not exists rated_matches_two on public.rated_matches (two_player) where ruled_at is null;

-- Each player's rating per mode, as the server keeps it once it has ruled a match of theirs.
create table if not exists public.ratings (
	player text not null,
	mode text not null check (mode in ('short', 'classic')),
	rating integer not null,
	games integer not null,
	wins integer not null,
	losses integer not null,
	best integer not null,
	nick text not null default '',
	updated_at timestamptz not null default now(),
	primary key (player, mode)
);

alter table public.rated_matches enable row level security;
alter table public.ratings enable row level security;
revoke all on table public.rated_matches from anon, authenticated;
revoke all on table public.ratings from anon, authenticated;

-- A ruled match is kept 30 days, then only the ratings remain.
create or replace function public.rated_expire() returns void language sql security definer set search_path = public as $$
	delete from public.rated_matches where ruled_at < now() - interval '30 days';
$$;
revoke all on function public.rated_expire() from public, anon, authenticated;

do $$
begin
	if exists (select 1 from pg_extension where extname = 'pg_cron') then
		perform cron.unschedule(jobid) from cron.job where jobname = 'rated-expire';
		perform cron.schedule('rated-expire', '17 3 * * *', 'select public.rated_expire()');
	end if;
end $$;
