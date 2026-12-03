-- Pétanque Game's games over days (owner's call, 2026-12-02): two players, a turn of 1 or 3 days each, the moves kept
-- here so each phone replays the other's (supabase/functions/async-game). Players are known by their Unity player id,
-- proved by their Unity token; their name only as they show it in the game. Only the function reads and writes.

create table if not exists public.async_games (
	id uuid primary key default gen_random_uuid(),
	mode text not null check (mode in ('daily1', 'daily3')),
	points smallint not null check (points in (7, 13)),
	-- A friend's game by its code (never rated); a public one is found by « seek » and rated.
	code text unique,
	public boolean not null default false,
	proto text not null,
	status text not null default 'open' check (status in ('open', 'playing', 'over')),
	host text not null,
	guest text,
	host_kit jsonb not null,
	guest_kit jsonb,
	seed bigint not null,
	-- A friend's game's ground as its creator chose it (owner's call, 03/12); null left to chance, drawn from the seed.
	surface smallint check (surface between 0 and 3),
	pitch smallint check (pitch between 1 and 100),
	-- The side to play (0 the host, 1 the guest) and until when.
	turn smallint not null default 0 check (turn in (0, 1)),
	deadline timestamptz,
	moves integer not null default 0,
	score0 smallint not null default 0,
	score1 smallint not null default 0,
	winner smallint check (winner in (0, 1)),
	reason text check (reason in ('score', 'timeout', 'resign')),
	seen0 integer not null default 0,
	seen1 integer not null default 0,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);
create index if not exists async_games_host on public.async_games (host, status);
create index if not exists async_games_guest on public.async_games (guest, status);
create index if not exists async_games_open on public.async_games (status, public, mode, points, proto, created_at);
create index if not exists async_games_deadline on public.async_games (deadline) where status = 'playing';

create table if not exists public.async_moves (
	game uuid not null references public.async_games (id) on delete cascade,
	n integer not null,
	side smallint not null check (side in (0, 1)),
	move jsonb not null,
	ruling jsonb,
	at timestamptz not null default now(),
	primary key (game, n)
);

-- The pitch at rest once k moves are applied (the game's MatchSnapshot): a phone restores the last one it saw, then
-- replays the moves after it.
create table if not exists public.async_states (
	game uuid not null references public.async_games (id) on delete cascade,
	k integer not null,
	state jsonb not null,
	primary key (game, k)
);

alter table public.async_games enable row level security;
alter table public.async_moves enable row level security;
alter table public.async_states enable row level security;

-- A turn not played in time loses the game (as Chess.com's daily games); an open game nobody joined in 7 days goes.
create or replace function public.async_expire() returns void
language sql
security definer
set search_path = public
as $$
	update public.async_games set status = 'over', winner = 1 - turn, reason = 'timeout', updated_at = now()
	where status = 'playing' and deadline < now();
	delete from public.async_games where status = 'open' and created_at < now() - interval '7 days';
	delete from public.async_games where status = 'over' and updated_at < now() - interval '30 days';
$$;
revoke all on function public.async_expire() from public, anon, authenticated;
grant execute on function public.async_expire() to service_role;
