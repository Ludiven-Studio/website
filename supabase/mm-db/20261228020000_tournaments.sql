-- Pétanque Game's daily tournaments and referral (1.0.41; Raphaël's plan read and approved 27/12, through the Producer).
-- In mm-db only, the matchmaker's own database on the stats server: never pushed to Supabase. Phones poll the tournament
-- service every 15 s; Supabase is read only for the rated matches' rulings and the accounts being erased.
--   Tournaments: 18:30 and 21:00 every day, 14:00 more on Saturday and Sunday (t_settings.slots, Paris time). Free to
--   enter in advance; the phone pays its 100 coins from 30 min before. Present = paid and seen in the 2 minutes before the
--   start; under 6 present, cancelled (the phone pays itself back). Pools of 8 to 16 dealt by Elo, each on its own: four
--   games for all, nobody out; three where winners meet winners, the fourth for the places (1st v 2nd, 3rd v 4th...); an
--   odd player gets a bye, counted a win. The pot of a pool (100 a player) goes to its first places.
--   Referral: a sponsor's code typed by a new player; after 3 rated games against 3 different players (none the sponsor)
--   the sponsor is owed 500 coins, the friend nothing (t_settings), 10 friends at most.
--   Rewards (prizes, referral) are listed by the service and credited once by the phone, as rated-match's owed coins.
-- Kept: tournaments, entries and games 30 days after the day; rewards until claimed, 30 days at most; a referral link 12
-- months after the code was typed. A deleted account's rows go (t_forget). Safe to run again.

create table if not exists public.t_settings (
	id boolean primary key default true check (id),
	-- The slots, Paris time: days are ISO weekdays (1 Monday .. 7 Sunday), absent for every day.
	slots jsonb not null default '[{"at": "18:30"}, {"at": "21:00"}, {"at": "14:00", "days": [6, 7]}]',
	entry_coins integer not null default 100,
	min_present integer not null default 6,
	pool_max integer not null default 16,
	-- A round: 10 minutes, the end under way and one more on a tie, then rated-match's word alone (2 to 5 min).
	round_s integer not null default 960,
	ruling_s integer not null default 360,
	-- A side never seen this long into its round loses it.
	forfeit_s integer not null default 180,
	-- Pools start one after the other, this far apart.
	wave_s integer not null default 60,
	-- Finished matches of any kind the friend's phone reports after the code, on ref_days different days (Paris time),
	-- at least ref_gap_s apart.
	ref_games integer not null default 5 check (ref_games between 1 and 50),
	ref_days integer not null default 2 check (ref_days between 1 and 14),
	ref_gap_s integer not null default 180 check (ref_gap_s between 0 and 3600),
	ref_sponsor_coins integer not null default 500,
	ref_friend_coins integer not null default 0,
	ref_max integer not null default 10,
	-- A new player: a code typed at most ref_new_days after the game's first launch on that phone (its word).
	ref_new_days integer not null default 7 check (ref_new_days between 1 and 60),
	-- Against a code posted in public: friends who may type one code, ever.
	ref_typed_max integer not null default 50,
	-- Prize shares, by place, for a pool of up to prize_small_max players and for a bigger one; scaled to the pot.
	-- The prize pot: this many coins per player present, whatever the entry costs (0 makes the entry free, prizes stay).
	prize_per_head integer not null default 100 check (prize_per_head >= 0),
	-- A trial until this time: a slot every trial_every_min minutes, trial_min_present players enough, a rematch when
	-- nobody new is left, free, no prize; then the slots above, by themselves. Null: no trial.
	trial_until timestamptz,
	-- A divisor of 60: the slots fall on the same minutes of every hour.
	trial_every_min integer not null default 30 check (trial_every_min in (5, 10, 15, 20, 30, 60)),
	trial_min_present integer not null default 2 check (trial_min_present >= 2),
	-- No public slot before this time (null: none held back); `list` tells it.
	open_from timestamptz,
	prize_small_max integer not null default 12,
	prize_small jsonb not null default '[320, 200, 120, 80, 40, 40]',
	prize_large jsonb not null default '[500, 320, 220, 160, 100, 100, 60, 60, 40, 40]',
	-- Rows set by hand for some pool sizes ({"13": [...]}), used in place of the two above; scaled to the pot too.
	prize_rows jsonb not null default '{}',
	-- The formula, copied into each tournament at its start (tournaments.rules): pool rounds, then the finals (4: semis,
	-- final and third; 2: final and third; 0: places from the standings). Points by result; a pool game's score into
	-- the goal average: a bye (and a forfeit's present side) bye_for-bye_against, a forfeit's absent side
	-- absent_for-absent_against, a game won without a score both phones agree on noscore_for-noscore_against.
	pool_rounds integer not null default 3 check (pool_rounds between 1 and 7),
	finals integer not null default 4 check (finals in (0, 2, 4)),
	pts_win integer not null default 3,
	pts_loss integer not null default 1,
	pts_absent integer not null default 0,
	bye_for integer not null default 7,
	bye_against integer not null default 4,
	absent_for integer not null default 0,
	absent_against integer not null default 7,
	noscore_for integer not null default 7,
	noscore_against integer not null default 4,
	-- A match's length and target as the phone plays it (game.limit, game.target); a kept score is capped at the target.
	game_limit_s integer not null default 600,
	target integer not null default 7 check (target in (7, 13)),
	-- The oldest game version a slot needs (`needs` in list); null: any 1.0.41.
	needs text
);
insert into public.t_settings (id) values (true) on conflict (id) do nothing;
alter table public.t_settings add column if not exists prize_small_max integer not null default 12;
alter table public.t_settings add column if not exists prize_per_head integer not null default 100;
alter table public.t_settings add column if not exists trial_until timestamptz;
alter table public.t_settings add column if not exists trial_every_min integer not null default 30;
alter table public.t_settings drop constraint if exists t_settings_trial_every_min_check;
alter table public.t_settings add constraint t_settings_trial_every_min_check check (trial_every_min in (5, 10, 15, 20, 30, 60));
alter table public.t_settings add column if not exists trial_min_present integer not null default 2;
alter table public.t_settings add column if not exists open_from timestamptz;
alter table public.t_settings add column if not exists prize_small jsonb not null default '[320, 200, 120, 80, 40, 40]';
alter table public.t_settings add column if not exists prize_large jsonb not null default '[500, 320, 220, 160, 100, 100, 60, 60, 40, 40]';
alter table public.t_settings add column if not exists prize_rows jsonb not null default '{}';
alter table public.t_settings add column if not exists pool_rounds integer not null default 3 check (pool_rounds between 1 and 7);
alter table public.t_settings add column if not exists finals integer not null default 4 check (finals in (0, 2, 4));
alter table public.t_settings add column if not exists pts_win integer not null default 3;
alter table public.t_settings add column if not exists pts_loss integer not null default 1;
alter table public.t_settings add column if not exists pts_absent integer not null default 0;
alter table public.t_settings add column if not exists bye_for integer not null default 7;
alter table public.t_settings add column if not exists bye_against integer not null default 4;
alter table public.t_settings add column if not exists absent_for integer not null default 0;
alter table public.t_settings add column if not exists absent_against integer not null default 7;
alter table public.t_settings add column if not exists noscore_for integer not null default 7;
alter table public.t_settings add column if not exists noscore_against integer not null default 4;
alter table public.t_settings add column if not exists game_limit_s integer not null default 600;
alter table public.t_settings add column if not exists target integer not null default 7 check (target in (7, 13));
alter table public.t_settings add column if not exists needs text;

create table if not exists public.tournaments (
	id bigserial primary key,
	starts_at timestamptz not null unique,
	status text not null default 'planned' check (status in ('planned', 'running', 'done', 'cancelled')),
	-- Planned in the trial (t_settings.trial_until): free, no prize, its own minimum.
	trial boolean not null default false,
	present integer,
	pools smallint
);
alter table public.tournaments add column if not exists trial boolean not null default false;
-- The formula it runs by (t_settings' pool_rounds .. noscore_against), copied at its start.
alter table public.tournaments add column if not exists rules jsonb;

create table if not exists public.t_entries (
	tournament bigint not null references public.tournaments (id) on delete cascade,
	player text not null,
	nick text not null default '',
	elo smallint not null default 0 check (elo between 0 and 4000),
	entered_at timestamptz not null default now(),
	paid_at timestamptz,
	seen_at timestamptz,
	pool smallint,
	seed smallint,
	wins smallint not null default 0,
	byes smallint not null default 0,
	place smallint,
	-- Entered but not there at the start: not drawn, its coins spent.
	out boolean not null default false,
	-- How the entry was paid, for the refund of a cancelled tournament: coins go back, a video does not.
	paid_by text check (paid_by in ('coins', 'video')),
	primary key (tournament, player)
);
alter table public.t_entries add column if not exists out boolean not null default false;
alter table public.t_entries add column if not exists paid_by text check (paid_by in ('coins', 'video'));
create index if not exists t_entries_player on public.t_entries (player);
-- Pool rounds only: points, the points scored and conceded (goal average), the rank once the pool rounds are over.
alter table public.t_entries add column if not exists pts smallint not null default 0;
alter table public.t_entries add column if not exists scored smallint not null default 0;
alter table public.t_entries add column if not exists conceded smallint not null default 0;
alter table public.t_entries add column if not exists pool_rank smallint;

create table if not exists public.t_pools (
	tournament bigint not null references public.tournaments (id) on delete cascade,
	pool smallint not null,
	size smallint not null,
	round smallint not null default 0,
	round_at timestamptz not null,
	deadline timestamptz,
	done_at timestamptz,
	primary key (tournament, pool)
);
-- When the round opened, never moved: an outage moves round_at on, and a match begun before it is still of this round.
alter table public.t_pools add column if not exists opened_at timestamptz;
update public.t_pools set opened_at = round_at where opened_at is null and round > 0 and done_at is null;

create table if not exists public.t_games (
	id bigserial primary key,
	tournament bigint not null,
	pool smallint not null,
	round smallint not null check (round between 1 and 12),
	a text not null,
	-- Null: a bye for `a`.
	b text,
	-- The side that opens the Unity game; `session`, that game once the host named it.
	host text,
	session text unique,
	-- Names given after the first: a host whose Unity game died opens another (3 at most).
	session_changes smallint not null default 0,
	a_seen_at timestamptz,
	b_seen_at timestamptz,
	-- In a trial only: each side's own word (won/lost), ruled when both agree; rated-match never hears of these games.
	a_word text check (a_word in ('won', 'lost')),
	b_word text check (b_word in ('won', 'lost')),
	winner text,
	how text check (how in ('rated', 'forfeit', 'bye', 'none', 'void', 'words')),
	ruled_at timestamptz,
	foreign key (tournament, pool) references public.t_pools (tournament, pool) on delete cascade
);
alter table public.t_games add column if not exists late_at timestamptz;
-- Each side's last call in the round (a_seen_at, b_seen_at: its first).
alter table public.t_games add column if not exists a_last_at timestamptz;
alter table public.t_games add column if not exists b_last_at timestamptz;
-- Since when each side calls without a gap of 45 s.
alter table public.t_games add column if not exists a_from_at timestamptz;
alter table public.t_games add column if not exists b_from_at timestamptz;
alter table public.t_games add column if not exists session_changes smallint not null default 0;
alter table public.t_games add column if not exists a_word text check (a_word in ('won', 'lost'));
alter table public.t_games add column if not exists b_word text check (b_word in ('won', 'lost'));
alter table public.t_games drop constraint if exists t_games_how_check;
alter table public.t_games add constraint t_games_how_check check (how in ('rated', 'forfeit', 'bye', 'none', 'void', 'words'));
alter table public.t_games drop constraint if exists t_games_round_check;
alter table public.t_games add constraint t_games_round_check check (round between 1 and 12);
-- pool | semi | final | third | place. The score as ruled (null: none); in a trial, each side's own (me, them).
alter table public.t_games add column if not exists kind text not null default 'pool' check (kind in ('pool', 'semi', 'final', 'third', 'place'));
alter table public.t_games add column if not exists a_score smallint;
alter table public.t_games add column if not exists b_score smallint;
alter table public.t_games add column if not exists a_said smallint[];
alter table public.t_games add column if not exists b_said smallint[];
-- In a trial: when the first word came; a word alone rules its game 90 s later (the other phone left for good).
alter table public.t_games add column if not exists word_at timestamptz;
create index if not exists t_games_open on public.t_games (tournament, pool, round) where ruled_at is null;
create index if not exists t_games_a on public.t_games (a);
create index if not exists t_games_b on public.t_games (b);

create table if not exists public.t_rewards (
	id text primary key,
	player text not null,
	coins integer not null check (coins > 0),
	-- The id's first letter tells the phone which: t a prize, r a referral reward (the game relies on it).
	kind text not null check (kind in ('prize', 'referral')),
	place smallint,
	created_at timestamptz not null default now(),
	-- Taken by a phone, and the attempt it wrote down before asking: the same attempt is told yes again (an answer
	-- lost), any other is told it is taken (a second phone, an older save).
	claimed_at timestamptz,
	attempt text
);
alter table public.t_rewards add column if not exists attempt text;
create index if not exists t_rewards_player on public.t_rewards (player) where claimed_at is null;

create table if not exists public.r_codes (
	player text primary key,
	code text not null unique check (code ~ '^[A-Z2-9]{6,8}$'),
	-- Friends who ever typed this code (cap ref_typed_max), and sponsor rewards ever given (cap ref_max). Never go down,
	-- so a friend erased and back counts again.
	uses integer not null default 0,
	rewarded integer not null default 0,
	created_at timestamptz not null default now()
);
create table if not exists public.r_links (
	friend text primary key,
	sponsor text not null,
	entered_at timestamptz not null default now(),
	-- Finished matches counted since the code and the different days they ended on, for the sponsor's screen.
	played smallint not null default 0,
	days smallint not null default 0,
	-- Until qualified only (then emptied): when each counted match ended, and the phone's random id of each, so that a
	-- call sent again counts once.
	ends timestamptz[] not null default '{}',
	matches text[] not null default '{}',
	-- The reward's name: drawn, so that it says nothing of the friend.
	ref_id uuid not null default gen_random_uuid(),
	qualified_at timestamptz
);
create index if not exists r_links_sponsor on public.r_links (sponsor);

-- Totals only, no id: what the pages and the limits need.
create table if not exists public.t_days (
	day date primary key,
	tournaments integer not null default 0,
	cancelled integer not null default 0,
	entries integer not null default 0,
	present integer not null default 0,
	games integer not null default 0,
	forfeits integer not null default 0,
	unruled integer not null default 0,
	codes integer not null default 0,
	qualified integer not null default 0,
	-- Games past the round's cutoff that rated-match ruled later: they count for nobody here (a round of 16 min holds a
	-- 10-min game), counted to know whether it happens.
	late integer not null default 0,
	-- Referral match reports refused for coming too soon after the last one: a sign of a script.
	ref_soon integer not null default 0
);
alter table public.t_days add column if not exists ref_soon integer not null default 0;
alter table public.t_days add column if not exists late integer not null default 0;

-- When the service last ran its clock: a gap longer than a minute moves the open deadlines on by it.
create table if not exists public.t_clock (
	id boolean primary key default true check (id),
	beat_at timestamptz not null default now(),
	-- Local tests only: moves the tournaments' clock on. Always 0 on the server.
	offset_s integer not null default 0
);
insert into public.t_clock (id) values (true) on conflict (id) do nothing;
-- A copy laid before these columns came.
alter table public.t_clock add column if not exists offset_s integer not null default 0;
-- When the clock last came back after such a gap: no tournament starts in the 30 s after it.
alter table public.t_clock add column if not exists back_at timestamptz;
-- When rated-match's rulings last could not be read.
alter table public.t_clock add column if not exists blind_at timestamptz;
alter table public.r_links add column if not exists played smallint not null default 0;
alter table public.r_codes add column if not exists uses integer not null default 0;
alter table public.r_codes drop constraint if exists r_codes_code_check;
alter table public.r_codes add constraint r_codes_code_check check (code ~ '^[A-Z2-9]{6,8}$');
alter table public.r_codes add column if not exists rewarded integer not null default 0;
alter table public.t_settings add column if not exists ref_typed_max integer not null default 50;
alter table public.t_settings add column if not exists ref_new_days integer not null default 7;
alter table public.r_links drop column if exists opponents;
alter table public.r_links add column if not exists days smallint not null default 0;
alter table public.r_links drop column if exists last_day;
alter table public.r_links drop column if exists last_at;
alter table public.r_links add column if not exists ends timestamptz[] not null default '{}';
alter table public.r_links add column if not exists matches text[] not null default '{}';
alter table public.t_settings add column if not exists ref_days integer not null default 2;
alter table public.t_settings add column if not exists ref_gap_s integer not null default 180;
alter table public.t_settings drop column if exists ref_new_games;
alter table public.r_links add column if not exists ref_id uuid not null default gen_random_uuid();

do $$
declare
	t text;
begin
	foreach t in array array['t_settings', 'tournaments', 't_entries', 't_pools', 't_games', 't_rewards', 'r_codes', 'r_links', 't_days', 't_clock'] loop
		execute format('alter table public.%I enable row level security', t);
	end loop;
end;
$$;

create or replace function public.t_now() returns timestamptz
language sql
stable
set search_path = ''
as $$
	select now() + make_interval(secs => coalesce((select offset_s from public.t_clock), 0));
$$;

-- One change of the tournaments at a time (as mm_lock for the queue); results and prizes written with a sure commit.
create or replace function public.t_lock() returns void
language sql
set search_path = ''
as $$
	select pg_advisory_xact_lock(626122820);
$$;

create or replace function public.t_count(p_col text, p_n integer default 1) returns void
language plpgsql
set search_path = ''
as $$
begin
	execute format('insert into public.t_days (day, %1$I) values ((public.t_now() at time zone ''Europe/Paris'')::date, $1)
		on conflict (day) do update set %1$I = public.t_days.%1$I + excluded.%1$I', p_col) using p_n;
end;
$$;

-- The slots of today and the next two days, Paris time, as planned tournaments.
create or replace function public.t_plan() returns void
language plpgsql
set search_path = ''
as $$
declare
	st public.t_settings;
	d date;
	sl jsonb;
	at timestamptz;
	nw timestamptz := public.t_now();
begin
	select * into st from public.t_settings;
	-- The trial: a slot every trial_every_min minutes, on the minute, until trial_until, three hours ahead at most.
	if st.trial_until > nw then
		for at in select generate_series(date_trunc('hour', nw), least(st.trial_until, nw + interval '3 hours'), make_interval(mins => st.trial_every_min)) loop
			if at > nw and at < st.trial_until then
				insert into public.tournaments (starts_at, trial) values (at, true) on conflict (starts_at) do nothing;
			end if;
		end loop;
	end if;
	-- A public slot never before the trial's end nor before open_from; one planned before a change of these, nobody in it, goes.
	delete from public.tournaments t where t.status = 'planned' and not t.trial
		and (t.starts_at < st.trial_until or t.starts_at < st.open_from)
		and not exists (select 1 from public.t_entries e where e.tournament = t.id);
	for d in select generate_series((nw at time zone 'Europe/Paris')::date, (nw at time zone 'Europe/Paris')::date + 2, interval '1 day')::date loop
		for sl in select jsonb_array_elements(st.slots) loop
			if sl ? 'days' and not (extract(isodow from d)::int in (select jsonb_array_elements_text(sl->'days')::int)) then
				continue;
			end if;
			at := (d + (sl->>'at')::time) at time zone 'Europe/Paris';
			if at > nw and (st.trial_until is null or at >= st.trial_until) and (st.open_from is null or at >= st.open_from) then
				insert into public.tournaments (starts_at) values (at) on conflict (starts_at) do nothing;
			end if;
		end loop;
	end loop;
end;
$$;

-- Tournament `p_t`'s formula: the one copied at its start, else today's settings.
create or replace function public.t_rules(p_t bigint) returns jsonb
language sql
stable
set search_path = ''
as $$
	select coalesce((select t.rules from public.tournaments t where t.id = p_t), (select jsonb_build_object(
		'pool_rounds', s.pool_rounds, 'finals', s.finals, 'pts_win', s.pts_win, 'pts_loss', s.pts_loss, 'pts_absent', s.pts_absent,
		'bye_for', s.bye_for, 'bye_against', s.bye_against, 'absent_for', s.absent_for, 'absent_against', s.absent_against,
		'noscore_for', s.noscore_for, 'noscore_against', s.noscore_against, 'game_limit_s', s.game_limit_s, 'target', s.target,
		'round_s', s.round_s, 'forfeit_s', s.forfeit_s, 'ruling_s', s.ruling_s, 'prize_per_head', s.prize_per_head,
		'prize_small_max', s.prize_small_max, 'prize_small', s.prize_small, 'prize_large', s.prize_large, 'prize_rows', s.prize_rows)
		from public.t_settings s));
$$;

-- A formula as the phone reads it.
create or replace function public.t_formula(r jsonb) returns jsonb
language sql
immutable
set search_path = ''
as $$
	select jsonb_build_object('poolRounds', (r->>'pool_rounds')::integer, 'win', (r->>'pts_win')::integer, 'loss', (r->>'pts_loss')::integer,
		'absent', (r->>'pts_absent')::integer, 'finals', (r->>'finals')::integer, 'target', (r->>'target')::integer, 'limit', (r->>'game_limit_s')::integer,
		'byeFor', (r->>'bye_for')::integer, 'byeAgainst', (r->>'bye_against')::integer);
$$;

-- The finals a pool of `p_size` plays: 4 needs four players, 2 two; and the rounds they take.
create or replace function public.t_finals_of(p_finals integer, p_size integer) returns integer
language sql
immutable
set search_path = ''
as $$
	select case when p_finals = 4 and p_size >= 4 then 4 when p_finals >= 2 and p_size >= 2 then 2 else 0 end;
$$;

-- Pool `p_pool`'s rounds in all: the pool rounds, then one round for finals 2, two for finals 4.
create or replace function public.t_rounds(p_t bigint, p_pool smallint) returns integer
language sql
stable
set search_path = ''
as $$
	select (r->>'pool_rounds')::integer + case public.t_finals_of((r->>'finals')::integer, p.size) when 4 then 2 when 2 then 1 else 0 end
	from public.t_rules(p_t) r, public.t_pools p where p.tournament = p_t and p.pool = p_pool;
$$;

-- The order of a pool by its pool rounds: points, goal average, points scored, the opponents' wins, Elo, the seed.
create or replace function public.t_order(p_t bigint, p_pool smallint) returns table (player text, rank integer)
language sql
stable
set search_path = ''
as $$
	select e.player, (row_number() over (order by e.pts desc, e.scored - e.conceded desc, e.scored desc,
		coalesce((select sum(o.wins) from public.t_games g join public.t_entries o on o.tournament = g.tournament and o.player = case when g.a = e.player then g.b else g.a end
			where g.tournament = p_t and g.pool = p_pool and g.kind = 'pool' and (g.a = e.player or g.b = e.player) and g.b is not null), 0) desc,
		e.elo desc, e.seed))::integer
	from public.t_entries e where e.tournament = p_t and e.pool = p_pool;
$$;

-- A new game of pool `p_pool`, its host the side with fewer hosted games, then `a`.
create or replace function public.t_game(p_t bigint, p_pool smallint, p_round smallint, p_kind text, p_a text, p_b text) returns void
language plpgsql
set search_path = ''
as $$
declare
	vh text;
begin
	if p_b is null then
		insert into public.t_games (tournament, pool, round, kind, a, how, winner, ruled_at) values (p_t, p_pool, p_round, p_kind, p_a, 'bye', p_a, public.t_now());
		return;
	end if;
	select case when (select count(*) from public.t_games g where g.tournament = p_t and g.host = p_b)
		< (select count(*) from public.t_games g where g.tournament = p_t and g.host = p_a) then p_b else p_a end into vh;
	insert into public.t_games (tournament, pool, round, kind, a, b, host) values (p_t, p_pool, p_round, p_kind, p_a, p_b, vh);
end;
$$;

-- The round's clock: from now (or its wave), round_s long.
create or replace function public.t_round_on(p_t bigint, p_pool smallint, p_round smallint) returns void
language sql
set search_path = ''
as $$
	update public.t_pools set round = p_round, opened_at = public.t_now(), round_at = greatest(round_at, public.t_now()), deadline = greatest(round_at, public.t_now()) + make_interval(secs => (public.t_rules(p_t)->>'round_s')::integer)
	where tournament = p_t and pool = p_pool;
$$;

-- The games of pool round `p_round`. Round 1: top half against bottom half by seed; then in order, each against the next
-- one it has not met (everyone met: a rematch). An odd pool: the lowest without a bye yet gets one, a win bye_for-bye_against.
create or replace function public.t_pair(p_t bigint, p_pool smallint, p_round smallint) returns void
language plpgsql
set search_path = ''
as $$
declare
	ps text[];
	n integer;
	bye text;
	used text[] := '{}';
	va text;
	vb text;
	i integer;
	j integer;
	r jsonb := public.t_rules(p_t);
begin
	if p_round = 1 then
		select array_agg(e.player order by e.seed) into ps from public.t_entries e where e.tournament = p_t and e.pool = p_pool;
	else
		select array_agg(o.player order by o.rank) into ps from public.t_order(p_t, p_pool) o;
	end if;
	n := coalesce(array_length(ps, 1), 0);
	if n % 2 = 1 then
		select x into bye from unnest(ps) with ordinality as u(x, k)
		where not exists (select 1 from public.t_entries e where e.tournament = p_t and e.player = x and e.byes > 0)
		order by k desc limit 1;
		bye := coalesce(bye, ps[n]);
		ps := array_remove(ps, bye);
		n := n - 1;
		perform public.t_game(p_t, p_pool, p_round, 'pool', bye, null);
		update public.t_entries set byes = byes + 1, wins = wins + 1, pts = pts + (r->>'pts_win')::integer,
			scored = scored + (r->>'bye_for')::integer, conceded = conceded + (r->>'bye_against')::integer
		where tournament = p_t and player = bye;
		update public.t_games set a_score = (r->>'bye_for')::integer where tournament = p_t and pool = p_pool and round = p_round and a = bye and b is null;
	end if;
	for i in 1 .. n loop
		va := ps[i];
		continue when va = any (used);
		vb := null;
		if p_round = 1 then
			vb := ps[i + n / 2];
		else
			for j in i + 1 .. n loop
				continue when ps[j] = any (used);
				if not exists (select 1 from public.t_games g where g.tournament = p_t and g.pool = p_pool
					and ((g.a = va and g.b = ps[j]) or (g.a = ps[j] and g.b = va))) then
					vb := ps[j];
					exit;
				end if;
			end loop;
			if vb is null then
				select x into vb from unnest(ps) with ordinality as u(x, k) where k > i and not (x = any (used)) order by k limit 1;
			end if;
		end if;
		used := used || va || vb;
		perform public.t_game(p_t, p_pool, p_round, 'pool', va, vb);
	end loop;
	perform public.t_round_on(p_t, p_pool, p_round);
end;
$$;

-- The side that goes on from a finals game: its winner, else the better ranked of the pool rounds (`a`).
create or replace function public.t_through(g public.t_games) returns text
language sql
immutable
set search_path = ''
as $$
	select coalesce(g.winner, g.a);
$$;

-- A finals round, by the rank after the pool rounds (pool_rank). Finals 4, first round: semis 1v4 and 2v3, the others
-- for their places (5v6, 7v8..., the last alone if odd); second: the final (the semis' winners) and the third place.
-- Finals 2: the final 1v2, the third place 3v4, then the others for their places.
create or replace function public.t_finals(p_t bigint, p_pool smallint, p_round smallint) returns void
language plpgsql
set search_path = ''
as $$
declare
	r jsonb := public.t_rules(p_t);
	f integer;
	stage integer;
	ps text[];
	n integer;
	k integer;
	first integer;
	s1 public.t_games;
	s2 public.t_games;
begin
	f := public.t_finals_of((r->>'finals')::integer, (select size from public.t_pools where tournament = p_t and pool = p_pool));
	stage := p_round - (r->>'pool_rounds')::integer;
	select array_agg(e.player order by e.pool_rank) into ps from public.t_entries e where e.tournament = p_t and e.pool = p_pool;
	n := coalesce(array_length(ps, 1), 0);
	if f = 4 and stage = 2 then
		select * into s1 from public.t_games where tournament = p_t and pool = p_pool and kind = 'semi' order by id limit 1;
		select * into s2 from public.t_games where tournament = p_t and pool = p_pool and kind = 'semi' order by id offset 1 limit 1;
		-- `a` the better ranked, so that a game nobody won goes to it.
		select array_agg(x order by e.pool_rank) into ps from unnest(array[public.t_through(s1), public.t_through(s2)]) x
			join public.t_entries e on e.tournament = p_t and e.player = x;
		perform public.t_game(p_t, p_pool, p_round, 'final', ps[1], ps[2]);
		select array_agg(x order by e.pool_rank) into ps from unnest(array[case when public.t_through(s1) = s1.a then s1.b else s1.a end,
			case when public.t_through(s2) = s2.a then s2.b else s2.a end]) x join public.t_entries e on e.tournament = p_t and e.player = x;
		perform public.t_game(p_t, p_pool, p_round, 'third', ps[1], ps[2]);
	else
		if f = 4 then
			perform public.t_game(p_t, p_pool, p_round, 'semi', ps[1], ps[4]);
			perform public.t_game(p_t, p_pool, p_round, 'semi', ps[2], ps[3]);
			first := 5;
		else
			perform public.t_game(p_t, p_pool, p_round, 'final', ps[1], ps[2]);
			if n >= 4 then
				perform public.t_game(p_t, p_pool, p_round, 'third', ps[3], ps[4]);
				first := 5;
			else
				first := 3;
			end if;
		end if;
		k := first;
		while k <= n loop
			perform public.t_game(p_t, p_pool, p_round, 'place', ps[k], case when k + 1 <= n then ps[k + 1] end);
			k := k + 2;
		end loop;
	end if;
	perform public.t_round_on(p_t, p_pool, p_round);
	-- A lone player in the places games has its place at once.
	perform public.t_finish(p_t, p_pool, false);
end;
$$;

drop function if exists public.t_prizes(integer, integer);
-- Shares of a pot by pool size (Raphaël's tables of 8 and 16; other sizes the nearest table, rounded to 10, the rest to
-- the first).
-- `p_rules`: a tournament's own copy of the tables (t_rules); null: today's settings.
create or replace function public.t_prizes(p_size integer, p_pot integer, p_rules jsonb default null) returns integer[]
language plpgsql
stable
set search_path = ''
as $$
declare
	r jsonb := coalesce(p_rules, public.t_rules(null));
	shares integer[];
	total integer;
	out integer[] := '{}';
	k integer;
begin
	select array_agg(x::integer order by o) into shares from
		jsonb_array_elements_text(coalesce(r->'prize_rows'->(p_size::text), case when p_size <= (r->>'prize_small_max')::integer then r->'prize_small' else r->'prize_large' end)) with ordinality as e(x, o);
	select sum(x) into total from unnest(shares) x;
	for k in 1 .. least(array_length(shares, 1), p_size) loop
		out := out || (round(p_pot::numeric * shares[k] / total / 10) * 10)::integer;
	end loop;
	out[1] := out[1] + p_pot - (select coalesce(sum(x), 0) from unnest(out) x);
	return out;
end;
$$;

drop function if exists public.t_finish(bigint, smallint);
-- A pool's last round ruled: its places, then its prizes owed. The final 1 and 2, the third place 3 and 4, the games for
-- places in order after the finalists (the side that goes on first); with no finals, or for whoever is left, the pool
-- rounds' rank. `p_last` false, after the semis' round: the places games only, so that their players are done at once.
create or replace function public.t_finish(p_t bigint, p_pool smallint, p_last boolean default true) returns void
language plpgsql
set search_path = ''
as $$
declare
	g public.t_games;
	k integer;
	pr integer[];
	sz integer;
	e record;
begin
	for g in select * from public.t_games where tournament = p_t and pool = p_pool and kind in ('final', 'third') and ruled_at is not null loop
		k := case when g.kind = 'final' then 1 else 3 end;
		update public.t_entries set place = case when player = public.t_through(g) then k else k + 1 end
		where tournament = p_t and player in (g.a, g.b);
	end loop;
	select size into sz from public.t_pools where tournament = p_t and pool = p_pool;
	k := case public.t_finals_of((public.t_rules(p_t)->>'finals')::integer, sz) when 4 then 4 when 2 then least(sz, 4) - case when sz = 3 then 1 else 0 end else 0 end;
	for g in select * from public.t_games where tournament = p_t and pool = p_pool and kind = 'place' order by id loop
		update public.t_entries set place = case when player = public.t_through(g) then k + 1 else k + 2 end
		where tournament = p_t and player in (g.a, g.b) and g.ruled_at is not null;
		k := k + case when g.b is null then 1 else 2 end;
	end loop;
	if p_last then
		k := coalesce((select max(place) from public.t_entries where tournament = p_t and pool = p_pool), 0);
		with o as (select player, row_number() over (order by pool_rank) as i from public.t_entries where tournament = p_t and pool = p_pool and place is null)
		update public.t_entries x set place = k + o.i from o where x.tournament = p_t and x.player = o.player;
	end if;
	pr := case when (select trial from public.tournaments where id = p_t) then '{}'::integer[] else public.t_prizes(sz, sz * (public.t_rules(p_t)->>'prize_per_head')::integer, public.t_rules(p_t)) end;
	-- A place a setting brought to 0 gets no row (the phone waits for none); the phone takes 5,000 at most.
	for e in select player, place from public.t_entries where tournament = p_t and pool = p_pool and place <= array_length(pr, 1) and pr[place] > 0 loop
		insert into public.t_rewards (id, player, coins, kind, place, created_at) values ('t' || p_t || ':' || e.player, e.player, least(pr[e.place], 5000), 'prize', e.place, public.t_now())
		on conflict (id) do nothing;
	end loop;
	if not p_last then
		return;
	end if;
	update public.t_pools set done_at = public.t_now(), deadline = null where tournament = p_t and pool = p_pool;
	if not exists (select 1 from public.t_pools where tournament = p_t and done_at is null) then
		update public.tournaments set status = 'done' where id = p_t;
	end if;
end;
$$;

drop function if exists public.t_rule(bigint, text, text);
-- A game's result, counted once. `p_how` 'rated' | 'words' | 'forfeit' | 'none' | 'void'; p_winner null for nobody.
-- `p_won`-`p_lost`: the score, kept when the winner is ahead, else noscore_for-noscore_against. A pool game brings
-- points and goal average; a finals game only decides who goes on.
create or replace function public.t_rule(p_game bigint, p_winner text, p_how text, p_won integer default null, p_lost integer default null) returns boolean
language plpgsql
set search_path = ''
as $$
declare
	g public.t_games;
	r jsonb;
	w integer;
	l integer;
	loser text;
begin
	select * into g from public.t_games where id = p_game and ruled_at is null and (p_winner is null or p_winner in (a, b));
	if not found then
		return false;
	end if;
	r := public.t_rules(g.tournament);
	if p_winner is not null then
		loser := case when p_winner = g.a then g.b else g.a end;
		if p_how = 'forfeit' then
			w := (r->>'bye_for')::integer; l := (r->>'bye_against')::integer;
		elsif p_won is not null and p_lost is not null and p_won > p_lost and p_lost >= 0 and p_won <= 99 then
			-- The last end may bring more than needed: the winner stops at the target.
			w := least(p_won, coalesce((r->>'target')::integer, 99)); l := least(p_lost, w - 1);
		else
			w := (r->>'noscore_for')::integer; l := (r->>'noscore_against')::integer;
		end if;
	end if;
	update public.t_games set winner = p_winner, how = p_how, ruled_at = public.t_now(),
		a_score = case when p_winner is null then null when p_winner = a then w else l end,
		b_score = case when p_winner is null then null when p_winner = b then w else l end
	where id = p_game;
	if g.kind = 'pool' then
		if p_winner is not null then
			update public.t_entries set wins = wins + 1, pts = pts + (r->>'pts_win')::integer, scored = scored + w, conceded = conceded + l
			where tournament = g.tournament and player = p_winner;
			if p_how = 'forfeit' then
				update public.t_entries set pts = pts + (r->>'pts_absent')::integer,
					scored = scored + (r->>'absent_for')::integer, conceded = conceded + (r->>'absent_against')::integer
				where tournament = g.tournament and player = loser;
			else
				update public.t_entries set pts = pts + (r->>'pts_loss')::integer, scored = scored + l, conceded = conceded + w
				where tournament = g.tournament and player = loser;
			end if;
		else
			update public.t_entries set pts = pts + (r->>'pts_absent')::integer where tournament = g.tournament and player in (g.a, g.b);
		end if;
	end if;
	perform public.t_count('games');
	if p_how = 'forfeit' then perform public.t_count('forfeits'); end if;
	if p_how in ('none', 'void') then perform public.t_count('unruled'); end if;
	return true;
end;
$$;

-- Tournament `p_t` starts: the present (paid, seen in the 2 minutes before) dealt into pools; the others out; under
-- min_present, cancelled.
create or replace function public.t_start(p_t bigint) returns void
language plpgsql
set search_path = ''
as $$
declare
	t public.tournaments;
	s public.t_settings;
	n integer;
	k integer;
begin
	select * into s from public.t_settings;
	update public.tournaments set status = 'running' where id = p_t and status = 'planned' and starts_at <= public.t_now() returning * into t;
	if not found then
		return;
	end if;
	update public.t_entries set out = true where tournament = p_t
		and not coalesce(paid_at is not null and seen_at >= t.starts_at - interval '2 minutes', false);
	select count(*) into n from public.t_entries where tournament = p_t and not out;
	perform public.t_count('tournaments');
	perform public.t_count('present', n);
	if n < (case when t.trial then s.trial_min_present else s.min_present end) then
		update public.tournaments set status = 'cancelled', present = n, pools = 0 where id = p_t;
		perform public.t_count('cancelled');
		return;
	end if;
	k := ceil(n::numeric / s.pool_max)::integer;
	-- Dealt in a snake by Elo: each pool as strong as the others, sizes differing by one at most; the same draw again
	-- from the same entries.
	with o as (select player, row_number() over (order by elo desc, md5(player || p_t)) - 1 as i from public.t_entries where tournament = p_t and not out)
	update public.t_entries e set pool = 1 + case when (o.i / k) % 2 = 0 then o.i % k else k - 1 - o.i % k end
	from o where e.tournament = p_t and e.player = o.player;
	with o as (select player, row_number() over (partition by pool order by elo desc, md5(player || p_t)) as r from public.t_entries where tournament = p_t and not out)
	update public.t_entries e set seed = o.r from o where e.tournament = p_t and e.player = o.player;
	insert into public.t_pools (tournament, pool, size, round_at)
	select p_t, pool, count(*), t.starts_at + make_interval(secs => (pool - 1) * s.wave_s) from public.t_entries where tournament = p_t and not out group by pool;
	update public.tournaments set present = n, pools = k, rules = public.t_rules(p_t) where id = p_t;
end;
$$;

-- The clock, every 10 s from the service (and safe from any number of them): a gap moves the deadlines on, the slots are
-- planned, the due tournaments start, the pools whose wave came get their round, forfeits and late rounds are ruled,
-- a pool whose round is all ruled goes on or finishes. `p_blind`: rated-match's rulings could not be read; then, and for
-- the 5 minutes after, while it catches up too, a public game whose match was named waits up to 15 minutes more before it
-- counts for nobody.
create or replace function public.t_tick_blind(p_blind boolean) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	s public.t_settings;
	gap interval;
	r record;
	gm record;
	moved integer := 0;
	blind boolean;
begin
	set local synchronous_commit = on;
	perform public.t_lock();
	select * into s from public.t_settings;
	select now() - beat_at into gap from public.t_clock;
	if gap > interval '60 seconds' then
		update public.t_pools set deadline = deadline + gap - interval '10 seconds', round_at = round_at + gap - interval '10 seconds'
		where done_at is null and deadline is not null;
		get diagnostics moved = row_count;
	end if;
	update public.t_clock set beat_at = now(), back_at = case when gap > interval '60 seconds' then public.t_now() else back_at end;
	if p_blind then
		update public.t_clock set blind_at = public.t_now();
	end if;
	select coalesce(blind_at between public.t_now() - interval '5 minutes' and public.t_now(), false) into blind from public.t_clock;
	perform public.t_plan();
	-- Not in the 30 s after a gap: nobody could be seen meanwhile, and a phone asks again within 15 s. 29, so that the
	-- third run, 30 s on give or take, starts it; a clock set back starts it at once rather than never.
	for r in select id from public.tournaments where status = 'planned' and starts_at <= public.t_now()
		and not coalesce((select back_at between public.t_now() - interval '29 seconds' and public.t_now() from public.t_clock), false) order by starts_at loop
		perform public.t_start(r.id);
	end loop;
	-- Pools waiting for their wave.
	for r in select p.tournament, p.pool from public.t_pools p join public.tournaments t on t.id = p.tournament
		where t.status = 'running' and p.round = 0 and p.round_at <= public.t_now() loop
		perform public.t_pair(r.tournament, r.pool, 1::smallint);
	end loop;
	-- Forfeits: a side never seen forfeit_s into its round.
	for gm in select g.* from public.t_games g join public.t_pools p on p.tournament = g.tournament and p.pool = g.pool
		where g.ruled_at is null and g.b is not null and g.round = p.round and p.done_at is null
			and public.t_now() >= p.round_at + make_interval(secs => (public.t_rules(g.tournament)->>'forfeit_s')::integer)
			and (g.a_seen_at is null or g.b_seen_at is null)
		-- A presence written while this runs (t_seen takes no lock) is read again before the forfeit.
		for update of g loop
		if gm.a_seen_at is not null then perform public.t_rule(gm.id, gm.a, 'forfeit');
		elsif gm.b_seen_at is not null then perform public.t_rule(gm.id, gm.b, 'forfeit');
		else perform public.t_rule(gm.id, null, 'none');
		end if;
	end loop;
	-- In a trial, one side's word alone 90 s after it: that word rules, no score. A game nobody spoke of is left alone.
	for gm in select g.* from public.t_games g join public.t_pools p on p.tournament = g.tournament and p.pool = g.pool
		join public.tournaments t on t.id = g.tournament
		where t.trial and g.ruled_at is null and g.b is not null and g.round = p.round and p.done_at is null
			and (g.a_word is null) <> (g.b_word is null) and g.word_at <= public.t_now() - interval '90 seconds' loop
		perform public.t_rule(gm.id, case when (gm.a_word is not null) = (coalesce(gm.a_word, gm.b_word) = 'won') then gm.a else gm.b end, 'words');
	end loop;
	-- Past the round and rated-match's time to rule: nobody.
	for gm in select g.id from public.t_games g join public.t_pools p on p.tournament = g.tournament and p.pool = g.pool
		where g.ruled_at is null and g.round = p.round and p.done_at is null
			and public.t_now() >= p.deadline + make_interval(secs => (public.t_rules(g.tournament)->>'ruling_s')::integer
				+ case when blind and g.session is not null and not (select t.trial from public.tournaments t where t.id = g.tournament) then 900 else 0 end) loop
		perform public.t_rule(gm.id, null, 'none');
	end loop;
	-- In the finals, a game ruled gives its players their places and prizes at once (they are done).
	for r in select p.tournament, p.pool from public.t_pools p
		where p.done_at is null and p.round > (public.t_rules(p.tournament)->>'pool_rounds')::integer loop
		perform public.t_finish(r.tournament, r.pool, false);
	end loop;
	-- Rounds all ruled: the next pool round, the pool's rank frozen and the finals, or the end.
	for r in select p.tournament, p.pool, p.round, (public.t_rules(p.tournament)->>'pool_rounds')::integer as pr, public.t_rounds(p.tournament, p.pool) as last
		from public.t_pools p
		where p.done_at is null and p.round >= 1
			and not exists (select 1 from public.t_games g where g.tournament = p.tournament and g.pool = p.pool and g.round = p.round and g.ruled_at is null) loop
		if r.round = r.pr then
			update public.t_entries x set pool_rank = o.rank from public.t_order(r.tournament, r.pool) o
			where x.tournament = r.tournament and x.player = o.player;
		end if;
		if r.round >= r.last then
			perform public.t_finish(r.tournament, r.pool);
		elsif r.round < r.pr then
			perform public.t_pair(r.tournament, r.pool, (r.round + 1)::smallint);
		else
			if r.round > r.pr then
				perform public.t_finish(r.tournament, r.pool, false);
			end if;
			perform public.t_finals(r.tournament, r.pool, (r.round + 1)::smallint);
		end if;
	end loop;
	return jsonb_build_object('moved', moved);
end;
$$;

-- As the service before calls it. Two names, never two functions of one name: gameDb refuses those, and going back to that
-- service would stop its clock.
create or replace function public.t_tick() returns jsonb
language sql
security definer
set search_path = ''
as $$
	select public.t_tick_blind(false);
$$;

-- The games waiting for rated-match's ruling: those whose host named its Unity game.
create or replace function public.t_waiting() returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'session', g.session, 'a', g.a, 'b', g.b)), '[]'::jsonb)
	from public.t_games g join public.t_pools p on p.tournament = g.tournament and p.pool = g.pool
	where g.ruled_at is null and g.session is not null and g.round = p.round and p.done_at is null
		and not (select t.trial from public.tournaments t where t.id = g.tournament);
$$;

-- Public games one side left without playing: both came, past the 3 minutes one has called without a gap for 90 s and the
-- other not at all for 120 s. The phones of a match under way call no more, neither of them; a phone back from one sends
-- what rated-match missed well within the 90 s (Pétanque Game, 1/01). Not in the 2 minutes after the service was down.
-- The service asks rated-match whether the match began: t_absent rules only those that did not.
create or replace function public.t_unmet() returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'session', g.session, 'a', g.a, 'b', g.b, 'here', case when g.a_last_at > g.b_last_at then g.a else g.b end,
		-- In real time, as rated-match says a match's start, a few minutes of clocks' drift allowed.
		'since', coalesce(p.opened_at, p.round_at) - (public.t_now() - now()) - interval '5 minutes')), '[]'::jsonb)
	from public.t_games g join public.t_pools p on p.tournament = g.tournament and p.pool = g.pool join public.tournaments t on t.id = g.tournament
	where not t.trial and g.ruled_at is null and g.round = p.round and p.done_at is null
		and public.t_now() >= p.round_at + make_interval(secs => (public.t_rules(g.tournament)->>'forfeit_s')::integer)
		and g.a_last_at is not null and g.b_last_at is not null and least(g.a_last_at, g.b_last_at) < public.t_now() - interval '120 seconds'
		and greatest(g.a_last_at, g.b_last_at) between public.t_now() - interval '20 seconds' and public.t_now()
		and case when g.a_last_at > g.b_last_at then g.a_from_at else g.b_from_at end <= public.t_now() - interval '90 seconds'
		and not coalesce((select back_at between public.t_now() - interval '120 seconds' and public.t_now() from public.t_clock), false);
$$;

-- Game `p_game`, of which rated-match knows no match: the side still there wins as against one who never came, if that
-- still holds.
create or replace function public.t_absent(p_game bigint) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
	w text;
begin
	set local synchronous_commit = on;
	perform public.t_lock();
	perform 1 from public.t_games where id = p_game for update;
	select u->>'here' into w from jsonb_array_elements(public.t_unmet()) u where (u->>'id')::bigint = p_game;
	return w is not null and public.t_rule(p_game, w, 'forfeit');
end;
$$;

-- Games ruled « nobody » at the cutoff whose host had named the match, three hours back: the service looks whether
-- rated-match ruled them since (t_late counts it once).
create or replace function public.t_unruled_named() returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'session', g.session)), '[]'::jsonb)
	from public.t_games g join public.tournaments t on t.id = g.tournament
	where g.how = 'none' and g.session is not null and g.late_at is null and not t.trial and g.ruled_at > public.t_now() - interval '3 hours';
$$;

create or replace function public.t_late(p_game bigint) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
	update public.t_games set late_at = public.t_now() where id = p_game and how = 'none' and late_at is null;
	if not found then return false; end if;
	perform public.t_count('late');
	return true;
end;
$$;

drop function if exists public.t_rated(bigint, text, text, text);
drop function if exists public.t_rated(bigint, text, text, text, integer, integer);
-- rated-match's ruling of match `p_session`, as the service read it, for game `p_game`: the game's own match still (the
-- host may have named another since), started in this round (never an older match of the same two), its two players the
-- game's, else void; the score both phones agreed on, each side's (null: none agreed).
create or replace function public.t_rated(p_game bigint, p_session text, p_started timestamptz, p_one text, p_two text, p_winner text,
	p_one_score integer default null, p_two_score integer default null) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
	g public.t_games;
begin
	set local synchronous_commit = on;
	perform public.t_lock();
	select * into g from public.t_games where id = p_game;
	if not found or g.ruled_at is not null or g.session is distinct from p_session then
		return false;
	end if;
	-- The round's start in real time (t_now() runs ahead only in local tests), a few minutes of clocks' drift allowed.
	if p_started is null or p_started < (select coalesce(opened_at, round_at) from public.t_pools where tournament = g.tournament and pool = g.pool)
		- (public.t_now() - now()) - interval '5 minutes' then
		return false;
	end if;
	if not ((p_one = g.a and p_two = g.b) or (p_one = g.b and p_two = g.a)) then
		return public.t_rule(p_game, null, 'void');
	end if;
	return public.t_rule(p_game, p_winner, case when p_winner is null then 'void' else 'rated' end,
		case when p_winner = p_one then p_one_score else p_two_score end, case when p_winner = p_one then p_two_score else p_one_score end);
end;
$$;

-- The slots of the next 48 hours for player `p_player` (list, enter, leave), times in ms.
create or replace function public.t_slots(p_player text) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	select jsonb_build_object('now', (extract(epoch from public.t_now()) * 1000)::bigint, 'slots', coalesce(jsonb_agg(jsonb_build_object(
		'id', t.id, 'start', (extract(epoch from t.starts_at) * 1000)::bigint,
		'entrants', (select count(*) from public.t_entries x where x.tournament = t.id and not x.out),
		'phase', case when t.status = 'planned' and public.t_now() < t.starts_at - interval '30 minutes' then 'open'
			when t.status = 'planned' then 'call' when t.status = 'running' then 'running' when t.status = 'done' then 'over' else 'cancelled' end,
		'mine', case when e.player is null then null when e.out then 'out' when e.paid_at is not null then 'paid' else 'entered' end,
		'paidBy', e.paid_by,
		'min', case when t.trial then s.trial_min_present else s.min_present end, 'max', null, 'fee', case when t.trial then 0 else s.entry_coins end,
		'test', t.trial, 'needs', s.needs) order by t.starts_at), '[]'::jsonb),
		'formula', public.t_formula(public.t_rules(null)),
		'opens', (select (extract(epoch from x.open_from) * 1000)::bigint from public.t_settings x where x.open_from > public.t_now()))
	from public.tournaments t cross join public.t_settings s
	left join public.t_entries e on e.tournament = t.id and e.player = p_player
	where t.starts_at between public.t_now() - interval '3 hours' and public.t_now() + interval '48 hours'
		and (t.status in ('planned', 'running') or e.player is not null);
$$;

-- Player `p_player`'s state in slot `p_t` (pay, poll, session), times in ms; `next`: when to ask again, 3 to 15 s on.
create or replace function public.t_state(p_player text, p_t bigint) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	t public.tournaments;
	e public.t_entries;
	p public.t_pools;
	s public.t_settings;
	g public.t_games;
	o public.t_entries;
	r jsonb;
	pr integer;
	f integer := 0;
	game jsonb;
	nxt timestamptz;
	nw timestamptz := public.t_now();
	phase text;
	prize integer;
	kinds jsonb;
	finals jsonb := '[]'::jsonb;
	done boolean := false;
	k integer;
	x record;
begin
	select * into s from public.t_settings;
	select * into t from public.tournaments where id = p_t;
	if not found then
		return null;
	end if;
	r := public.t_rules(p_t);
	pr := (r->>'pool_rounds')::integer;
	select * into e from public.t_entries where tournament = p_t and player = p_player;
	select * into p from public.t_pools where tournament = p_t and pool = e.pool;
	if p.size is not null then f := public.t_finals_of((r->>'finals')::integer, p.size); end if;
	phase := case when t.status = 'planned' and nw < t.starts_at - interval '30 minutes' then 'open' when t.status = 'planned' then 'call'
		when t.status = 'running' and p.done_at is null then 'running' when t.status = 'cancelled' then 'cancelled' else 'over' end;
	if p.round > 0 and p.done_at is null then
		select * into g from public.t_games where tournament = p_t and pool = e.pool and round = p.round and (a = p_player or b = p_player);
		if g.id is not null and g.b is not null then
			select * into o from public.t_entries where tournament = p_t and player = case when g.a = p_player then g.b else g.a end;
			game := jsonb_build_object('id', g.id, 'seed', ('x' || substr(md5('t' || g.id), 1, 7))::bit(28)::integer, 'host', g.host = p_player,
				'nick', o.nick, 'elo', o.elo, 'session', case when g.host = p_player then '' else coalesce(g.session, '') end,
				'kind', g.kind, 'how', case when g.how in ('forfeit', 'bye') then g.how end, 'limit', (r->>'game_limit_s')::integer, 'target', (r->>'target')::integer,
				'opens', (extract(epoch from p.round_at + make_interval(secs => (r->>'forfeit_s')::integer - 60)) * 1000)::bigint,
				'ends', (extract(epoch from p.deadline) * 1000)::bigint,
				'result', case when g.ruled_at is null then null when g.winner = p_player then 'won' when g.winner is null then 'none' else 'lost' end,
				'score', case when g.a_score is null then null when g.a = p_player then jsonb_build_object('me', g.a_score, 'them', g.b_score)
					else jsonb_build_object('me', g.b_score, 'them', g.a_score) end);
		end if;
	end if;
	-- The player's path: the pool rounds, then the finals rounds it has (a semi's next round is the final until known).
	select coalesce(jsonb_agg(y.kind order by y.round), '[]'::jsonb) into kinds from public.t_games y
	where y.tournament = p_t and y.pool = e.pool and y.round > pr and (y.a = p_player or y.b = p_player);
	if f = 4 and jsonb_array_length(kinds) = 1 and kinds->>0 = 'semi' then kinds := kinds || '["final"]'::jsonb; end if;
	kinds := (select coalesce(jsonb_agg('pool'::text), '[]'::jsonb) from generate_series(1, pr)) || kinds;
	if e.pool is not null and p.round > pr then
		done := e.place is not null or p.done_at is not null
			or exists (select 1 from public.t_games y where y.tournament = p_t and y.pool = e.pool and y.kind in ('final', 'third', 'place')
				and y.ruled_at is not null and (y.a = p_player or y.b = p_player))
			or not exists (select 1 from public.t_games y where y.tournament = p_t and y.pool = e.pool and y.round > pr and (y.a = p_player or y.b = p_player));
	elsif e.pool is not null and p.done_at is not null then
		done := true;
	end if;
	-- The pool's bracket: semis, final, third, then the places games; the final and third to come while the semis play.
	if e.pool is not null and p.round > pr then
		k := case f when 4 then 4 when 2 then least(p.size, 4) - case when p.size = 3 then 1 else 0 end else 0 end;
		for x in select y.*, a1.nick as an, b1.nick as bn from public.t_games y
			join public.t_entries a1 on a1.tournament = y.tournament and a1.player = y.a
			left join public.t_entries b1 on b1.tournament = y.tournament and b1.player = y.b
			where y.tournament = p_t and y.pool = e.pool and y.kind <> 'pool'
			order by case y.kind when 'semi' then 1 when 'final' then 2 when 'third' then 3 else 4 end, y.id loop
			finals := finals || jsonb_build_object('kind', x.kind,
				'places', case x.kind when 'semi' then '[1, 4]'::jsonb when 'final' then '[1, 2]'::jsonb when 'third' then '[3, 4]'::jsonb
					else case when x.b is null then jsonb_build_array(k + 1) else jsonb_build_array(k + 1, k + 2) end end,
				'a', x.an, 'b', x.bn, 'sa', x.a_score, 'sb', x.b_score, 'how', case when x.how in ('forfeit', 'bye') then x.how end,
				'w', case when x.ruled_at is null or x.b is null then case when x.b is null then 'a' end
					when coalesce(x.winner, x.a) = x.a then 'a' else 'b' end,
				'me', case when x.a = p_player then 'a' when x.b = p_player then 'b' end);
			if x.kind = 'place' then k := k + case when x.b is null then 1 else 2 end; end if;
		end loop;
		if f = 4 and not exists (select 1 from public.t_games y where y.tournament = p_t and y.pool = e.pool and y.kind = 'final') then
			finals := (select jsonb_agg(v) from (select v from jsonb_array_elements(finals) with ordinality q(v, i) where v->>'kind' = 'semi' order by i) z)
				|| jsonb_build_array(jsonb_build_object('kind', 'final', 'places', '[1, 2]'::jsonb, 'a', null, 'b', null, 'sa', null, 'sb', null, 'w', null, 'me', null),
					jsonb_build_object('kind', 'third', 'places', '[3, 4]'::jsonb, 'a', null, 'b', null, 'sa', null, 'sb', null, 'w', null, 'me', null))
				|| coalesce((select jsonb_agg(v) from (select v from jsonb_array_elements(finals) with ordinality q(v, i) where v->>'kind' <> 'semi' order by i) z), '[]'::jsonb);
		end if;
	end if;
	select coins into prize from public.t_rewards where id = 't' || p_t || ':' || p_player;
	nxt := case
		when phase in ('open', 'call') then least(t.starts_at, nw + interval '15 seconds')
		when phase = 'running' and e.pool is null then null
		when phase = 'running' and g.id is null and not done then least(p.round_at, nw + interval '15 seconds')
		when phase = 'running' then nw + interval '15 seconds'
		else null end;
	if nxt is not null then nxt := greatest(nxt, nw + interval '3 seconds'); end if;
	return jsonb_build_object('now', (extract(epoch from nw) * 1000)::bigint, 'state', jsonb_build_object(
		'slot', p_t, 'phase', phase, 'round', coalesce(p.round, 0), 'rounds', jsonb_array_length(kinds), 'kinds', kinds,
		'formula', public.t_formula(r),
		'next', case when nxt is null then null else (extract(epoch from nxt) * 1000)::bigint end,
		'game', game, 'bye', coalesce(g.id is not null and g.b is null, false),
		'done', done,
		'waiting', phase = 'running' and e.pool is not null and not done and (g.id is null or g.ruled_at is not null),
		'table', case when e.pool is null then '[]'::jsonb else (select jsonb_agg(jsonb_build_object('nick', x2.nick, 'pts', x2.pts, 'wins', x2.wins,
			'scored', x2.scored, 'conceded', x2.conceded, 'ga', x2.scored - x2.conceded,
			'me', x2.player = p_player, 'rank', coalesce(x2.pool_rank, o2.rank), 'place', x2.place) order by coalesce(x2.place, 99), coalesce(x2.pool_rank, o2.rank))
			from public.t_entries x2 join public.t_order(p_t, e.pool) o2 on o2.player = x2.player where x2.tournament = p_t and x2.pool = e.pool) end,
		'finals', finals,
		'place', e.place, 'of', p.size, 'prize', prize,
		'refund', t.status = 'cancelled' and e.paid_by = 'coins' and not e.out and s.entry_coins > 0 and not t.trial,
		'paidBy', e.paid_by,
		'mine', case when e.player is null then null when e.out then 'out' when e.paid_at is not null then 'paid' else 'entered' end,
		'test', t.trial));
end;
$$;

-- Entering a coming tournament (free), leaving it before its start; paying, from 30 minutes before.
create or replace function public.t_enter(p_player text, p_t bigint, p_nick text, p_elo smallint) returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
	perform public.t_lock();
	if not exists (select 1 from public.tournaments where id = p_t and status = 'planned' and starts_at > public.t_now()) then
		return 'closed';
	end if;
	insert into public.t_entries (tournament, player, nick, elo) values (p_t, p_player, p_nick, p_elo)
	on conflict (tournament, player) do update set nick = excluded.nick, elo = excluded.elo;
	perform public.t_count('entries');
	return 'ok';
end;
$$;

create or replace function public.t_leave(p_player text, p_t bigint) returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
	perform public.t_lock();
	delete from public.t_entries e using public.tournaments t
	where e.tournament = p_t and e.player = p_player and t.id = e.tournament and t.status = 'planned';
	return case when found then 'ok' else 'closed' end;
end;
$$;

drop function if exists public.t_pay(text, bigint);
create or replace function public.t_pay(p_player text, p_t bigint, p_by text default 'coins') returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
	t public.tournaments;
begin
	perform public.t_lock();
	select * into t from public.tournaments where id = p_t;
	if not found or not exists (select 1 from public.t_entries where tournament = p_t and player = p_player) then return 'unknown'; end if;
	if t.status <> 'planned' or public.t_now() >= t.starts_at then return 'late'; end if;
	if public.t_now() < t.starts_at - interval '30 minutes' then return 'early'; end if;
	if p_by not in ('coins', 'video') then return 'unknown'; end if;
	-- One tournament at a time: not while another paid one has not started, or still runs with this player in it.
	if exists (select 1 from public.t_entries x join public.tournaments y on y.id = x.tournament
		where x.player = p_player and x.tournament <> p_t and x.paid_at is not null and not x.out and x.place is null
			and y.status in ('planned', 'running')) then return 'busy'; end if;
	update public.t_entries set paid_by = coalesce(paid_by, p_by), paid_at = coalesce(paid_at, public.t_now()), seen_at = public.t_now() where tournament = p_t and player = p_player;
	return 'ok';
end;
$$;

-- A poll: the player is here (present before the start, present at their game during it).
create or replace function public.t_seen(p_player text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
	update public.t_entries e set seen_at = public.t_now() from public.tournaments t
	where e.player = p_player and t.id = e.tournament and t.status = 'planned' and e.paid_at is not null and not e.out
		and public.t_now() >= t.starts_at - interval '30 minutes';
	update public.t_games g set a_seen_at = coalesce(a_seen_at, case when g.a = p_player then public.t_now() end),
		b_seen_at = coalesce(b_seen_at, case when g.b = p_player then public.t_now() end),
		a_from_at = case when g.a <> p_player or a_last_at between public.t_now() - interval '45 seconds' and public.t_now() then a_from_at else public.t_now() end,
		b_from_at = case when g.b <> p_player or b_last_at between public.t_now() - interval '45 seconds' and public.t_now() then b_from_at else public.t_now() end,
		a_last_at = case when g.a = p_player then public.t_now() else a_last_at end, b_last_at = case when g.b = p_player then public.t_now() else b_last_at end
	from public.t_pools p
	where p.tournament = g.tournament and p.pool = g.pool and g.round = p.round and g.ruled_at is null and (g.a = p_player or g.b = p_player);
end;
$$;

-- The host names the Unity game of its current game; again, up to 3 times, when that game died before the match was
-- ruled (the last name is the one rated-match is asked about). Never a name another game holds.
create or replace function public.t_session(p_player text, p_game bigint, p_session text) returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
	perform public.t_lock();
	if exists (select 1 from public.t_games where id = p_game and session = p_session and host = p_player) then
		return 'ok';
	end if;
	update public.t_games g set session = p_session, session_changes = session_changes + case when g.session is null then 0 else 1 end
	from public.t_pools p
	where g.id = p_game and g.host = p_player and g.ruled_at is null and p.tournament = g.tournament and p.pool = g.pool and g.round = p.round
		and (g.session is null or g.session_changes < 3)
		and not exists (select 1 from public.t_games x where x.session = p_session);
	return case when found then 'ok' else 'refused' end;
end;
$$;

-- A trial game's result as one phone tells it (test builds never tell rated-match): both words agreeing rule it, two that
-- disagree void it; one alone rules it 90 s later (t_tick). 'refused' outside a trial or another's game.
drop function if exists public.t_word(bigint, text, text);
drop function if exists public.t_word(text, bigint, text);
-- `p_me`-`p_them`: the score this phone saw at the end; kept when both phones' agree, mirrored.
create or replace function public.t_word(p_player text, p_game bigint, p_word text, p_me integer default null, p_them integer default null) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
	g public.t_games;
	said smallint[];
	agreed boolean;
begin
	set local synchronous_commit = on;
	perform public.t_lock();
	select x.* into g from public.t_games x join public.tournaments t on t.id = x.tournament join public.t_pools p on p.tournament = x.tournament and p.pool = x.pool
	where x.id = p_game and t.trial and x.b is not null and x.round = p.round and p.done_at is null and (x.a = p_player or x.b = p_player);
	if not found or p_word is null or p_word not in ('won', 'lost') then
		return 'refused';
	end if;
	if g.ruled_at is not null then
		return 'ok';
	end if;
	said := case when p_me between 0 and 99 and p_them between 0 and 99 then array[p_me, p_them]::smallint[] end;
	if g.a = p_player then
		update public.t_games set a_word = coalesce(a_word, p_word), a_said = case when a_word is null then said else a_said end,
			word_at = coalesce(word_at, public.t_now()) where id = p_game returning * into g;
	else
		update public.t_games set b_word = coalesce(b_word, p_word), b_said = case when b_word is null then said else b_said end,
			word_at = coalesce(word_at, public.t_now()) where id = p_game returning * into g;
	end if;
	if g.a_word is not null and g.b_word is not null then
		if g.a_word <> g.b_word then
			agreed := g.a_said is not null and g.b_said is not null and g.a_said[1] = g.b_said[2] and g.a_said[2] = g.b_said[1];
			perform public.t_rule(p_game, case when g.a_word = 'won' then g.a else g.b end, 'words',
				case when not agreed then null when g.a_word = 'won' then g.a_said[1] else g.b_said[1] end,
				case when not agreed then null when g.a_word = 'won' then g.a_said[2] else g.b_said[2] end);
		else
			perform public.t_rule(p_game, null, 'void');
		end if;
	end if;
	return 'ok';
end;
$$;

-- Referral: the player's own code (made on first ask), a code typed by a new player, a friend qualified.
create or replace function public.r_code(p_player text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
	c text;
	k integer;
begin
	select code into c from public.r_codes where player = p_player;
	if found then
		return c;
	end if;
	for k in 1 .. 20 loop
		c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 6));
		begin
			insert into public.r_codes (player, code) values (p_player, c);
			return c;
		exception when unique_violation then
			select code into c from public.r_codes where player = p_player;
			if found then return c; end if;
		end;
	end loop;
	raise exception 'no free code';
end;
$$;

-- `p_since`: when the friend's phone first launched the game (its word), not kept; more than ref_new_days ago,
-- « played ». Null: the phone checked it itself.
drop function if exists public.r_enter(text, text, integer, timestamptz);
drop function if exists public.r_enter(text, text, integer);
create or replace function public.r_enter(p_friend text, p_code text, p_since timestamptz) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
	sp text;
begin
	set local synchronous_commit = on;
	perform public.t_lock();
	select player into sp from public.r_codes where code = upper(p_code);
	if not found then return 'unknown'; end if;
	if sp = p_friend then return 'self'; end if;
	if exists (select 1 from public.r_links where friend = p_friend) then return 'used'; end if;
	if p_since < public.t_now() - make_interval(days => (select ref_new_days from public.t_settings)) then return 'played'; end if;
	if exists (select 1 from public.r_codes c, public.t_settings s where c.player = sp and (c.uses >= s.ref_typed_max or c.rewarded >= s.ref_max)) then return 'full'; end if;
	insert into public.r_links (friend, sponsor) values (p_friend, sp);
	update public.r_codes set uses = uses + 1 where player = sp;
	perform public.t_count('codes');
	return 'ok';
end;
$$;

-- A finished match of any kind, as the friend's phone reports it, maybe long after (played offline): `p_match` its own
-- random id, `p_at` when it ended (its word; null = now). Counted once, ref_gap_s away from every match counted; at
-- ref_games ended on ref_days different days (Paris time), the sponsor is rewarded.
-- A time over 2 minutes ahead is taken as now. 'ok' | 'soon' | 'old' (ended before the code, not counted) | 'done'
-- (qualified already) | 'none' (no code typed).
drop function if exists public.r_game(text, text);
create or replace function public.r_game(p_friend text, p_match text, p_at timestamptz default null) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
	l public.r_links;
	s public.t_settings;
	at timestamptz := coalesce(p_at, public.t_now());
begin
	set local synchronous_commit = on;
	perform public.t_lock();
	select * into s from public.t_settings;
	select * into l from public.r_links where friend = p_friend;
	if not found then return 'none'; end if;
	if l.qualified_at is not null then return 'done'; end if;
	if p_match = any (l.matches) then return 'ok'; end if;
	if p_at > public.t_now() + interval '2 minutes' then at := public.t_now(); end if;
	if at < l.entered_at then return 'old'; end if;
	if exists (select 1 from unnest(l.ends) e where abs(extract(epoch from e - at)) < s.ref_gap_s) then
		perform public.t_count('ref_soon');
		return 'soon';
	end if;
	-- The last 10 only: enough to see two days, and a friend playing all day keeps no more.
	update public.r_links set ends = (ends || at)[greatest(1, cardinality(ends) - 8):], matches = (matches || p_match)[greatest(1, cardinality(matches) - 8):]
	where friend = p_friend returning * into l;
	update public.r_links set played = least(played + 1, s.ref_games),
		days = (select count(distinct (e at time zone 'Europe/Paris')::date) from unnest(l.ends) e)
	where friend = p_friend returning * into l;
	if l.played >= s.ref_games and l.days >= s.ref_days then
		perform public.r_qualify(p_friend);
	end if;
	return 'ok';
end;
$$;

-- The friend qualified: the sponsor's reward while under its cap, the friend's if any; once.
drop function if exists public.r_qualify(text, integer);
create or replace function public.r_qualify(p_friend text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
	l public.r_links;
	s public.t_settings;
begin
	set local synchronous_commit = on;
	perform public.t_lock();
	select * into s from public.t_settings;
	update public.r_links set qualified_at = public.t_now(), matches = '{}', ends = '{}' where friend = p_friend and qualified_at is null returning * into l;
	if not found then return false; end if;
	-- The sponsor's reward while under its cap: a friend typed in before the cap was reached qualifies without one.
	update public.r_codes set rewarded = rewarded + 1 where player = l.sponsor and rewarded < s.ref_max and s.ref_sponsor_coins > 0;
	if found then
		insert into public.t_rewards (id, player, coins, kind, created_at) values ('r' || l.ref_id || ':s', l.sponsor, s.ref_sponsor_coins, 'referral', public.t_now()) on conflict (id) do nothing;
	end if;
	if s.ref_friend_coins > 0 then
		insert into public.t_rewards (id, player, coins, kind, created_at) values ('r' || l.ref_id || ':f', l.friend, s.ref_friend_coins, 'referral', public.t_now()) on conflict (id) do nothing;
	end if;
	perform public.t_count('qualified');
	return true;
end;
$$;

create or replace function public.r_view(p_player text) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	select jsonb_build_object(
		'code', (select code from public.r_codes where player = p_player),
		'friends', (select coalesce(jsonb_agg(jsonb_build_object('played', l.played, 'days', l.days) order by l.entered_at), '[]'::jsonb) from public.r_links l where l.sponsor = p_player),
		'games', (select ref_games from public.t_settings),
		'days', (select ref_days from public.t_settings),
		'rewarded', coalesce((select rewarded from public.r_codes where player = p_player), 0),
		'max', (select ref_max from public.t_settings),
		'reward', (select ref_sponsor_coins from public.t_settings));
$$;

-- Rewards still kept, credited once by id on the phone: prizes (`p_kind` 'prize', 30 days) or referral (12 months).
create or replace function public.t_rewards_of(p_player text, p_kind text) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	select jsonb_build_object('now', (extract(epoch from public.t_now()) * 1000)::bigint, 'list', coalesce(jsonb_agg(jsonb_build_object(
		'id', w.id, 'coins', w.coins, 'place', w.place, 'taken', w.claimed_at is not null,
		'slot', e.tournament, 'start', (extract(epoch from t.starts_at) * 1000)::bigint, 'of', p.size) order by w.created_at), '[]'::jsonb))
	from public.t_rewards w
	left join public.t_entries e on w.kind = 'prize' and w.id = 't' || e.tournament || ':' || e.player
	left join public.tournaments t on t.id = e.tournament
	left join public.t_pools p on p.tournament = e.tournament and p.pool = e.pool
	where w.player = p_player and w.kind = p_kind
		and w.created_at > public.t_now() - case when w.kind = 'referral' then interval '12 months' else interval '30 days' end;
$$;

-- A phone takes a prize or a referral reward: 'yes' the first time and again for the same attempt, 'taken' for any other
-- attempt, 'unknown' if it is not this player's or past its time.
create or replace function public.t_take(p_player text, p_id text, p_attempt text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
	w public.t_rewards;
begin
	set local synchronous_commit = on;
	select * into w from public.t_rewards where id = p_id and player = p_player
		and created_at > public.t_now() - case when kind = 'referral' then interval '12 months' else interval '30 days' end
		for update;
	if not found then return 'unknown'; end if;
	if w.claimed_at is null then
		update public.t_rewards set claimed_at = public.t_now(), attempt = p_attempt where id = p_id;
		return 'yes';
	end if;
	return case when w.attempt = p_attempt then 'yes' else 'taken' end;
end;
$$;

-- Accounts being erased (read in Supabase by the service): their rows go; a tournament under way keeps a nameless line.
create or replace function public.t_forget(p_players text[]) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
	n integer;
begin
	perform public.t_lock();
	delete from public.r_codes where player = any (p_players);
	delete from public.r_links where friend = any (p_players) or sponsor = any (p_players);
	delete from public.t_rewards where player = any (p_players);
	delete from public.t_entries e using public.tournaments t where t.id = e.tournament and t.status = 'planned' and e.player = any (p_players);
	update public.t_games set a = 'gone:' || md5(a) where a = any (p_players);
	update public.t_games set b = 'gone:' || md5(b), winner = case when winner = b then 'gone:' || md5(b) else winner end where b = any (p_players);
	update public.t_games set winner = 'gone:' || md5(winner) where winner = any (p_players);
	update public.t_games set host = 'gone:' || md5(host) where host = any (p_players);
	update public.t_entries set player = 'gone:' || md5(player), nick = '' where player = any (p_players);
	get diagnostics n = row_count;
	return n;
end;
$$;

-- The same from the hashes rated-match keeps 30 days (account_erased), for accounts erased while the service was off.
create or replace function public.t_forget_hashes(p_hashes text[]) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
	ps text[];
begin
	select coalesce(array_agg(distinct x), '{}') into ps from (
		select player as x from public.t_entries union select player from public.r_codes union select friend from public.r_links
		union select sponsor from public.r_links union select player from public.t_rewards
	) u where encode(sha256(convert_to('petanque-erase:' || x, 'UTF8')), 'hex') = any (p_hashes);
	if cardinality(ps) = 0 then
		return 0;
	end if;
	return public.t_forget(ps);
end;
$$;

-- 30 days after the day for tournaments and rewards, 12 months for referral links; codes never used, 12 months.
create or replace function public.t_purge() returns void
language sql
security definer
set search_path = ''
as $$
	delete from public.tournaments where starts_at < public.t_now() - interval '30 days';
	-- A prize goes with its tournament; a referral reward waits 12 months for a sponsor who does not open the game.
	delete from public.t_rewards where created_at < public.t_now() - case when kind = 'referral' then interval '12 months' else interval '30 days' end;
	delete from public.r_links where entered_at < public.t_now() - interval '12 months';
	delete from public.r_codes c where c.created_at < public.t_now() - interval '12 months' and not exists (select 1 from public.r_links l where l.sponsor = c.player);
	delete from public.t_days where day < (public.t_now() at time zone 'Europe/Paris')::date - 400;
$$;

do $$
declare
	f record;
begin
	for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
		where n.nspname = 'public' and (p.proname like 't\_%' or p.proname like 'r\_%') loop
		execute format('revoke all on function %s from public', f.sig);
		if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon, authenticated', f.sig); end if;
	end loop;
end;
$$;
