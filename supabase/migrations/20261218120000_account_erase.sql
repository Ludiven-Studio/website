-- Pétanque Game's account deletion, finished by the server (the game's docs/classement-serveur.md, « Suppression de
-- compte »; Raphaël, 17/12: « ok suppression serveur »). rated-match's forget, proved by the player's Unity token, files
-- the request here; a sweep then deletes what Unity keeps of the player (every live ranking line, the cloud save, the
-- account) and what these tables keep, should the phone stop before its own steps. The clear id stays 48 h at most.
-- From the request on, a hash of it and the day stay 30 days, so that nothing writes that player again (M38, M41):
-- no name, e-mail or score.

create table if not exists public.account_erasures (
	player text primary key,
	asked_at timestamptz not null default now(),
	next_at timestamptz not null,
	tries integer not null default 0,
	-- The steps done: 'boards', 'saves', 'tables', 'account'.
	done text[] not null default '{}',
	finished_at timestamptz
);

create table if not exists public.account_erased (
	id_hash text primary key,
	erased_at timestamptz not null default now(),
	-- Every step done before the clear id went: false says one was left (Unity down for two days, a role missing).
	finished boolean not null default false
);

alter table public.account_erasures enable row level security;
alter table public.account_erased enable row level security;
revoke all on public.account_erasures, public.account_erased from anon, authenticated;

-- One-way, the same for one player id on every call.
create or replace function public.account_erase_hash(p_player text) returns text
language sql immutable set search_path = public as $$
	select encode(sha256(convert_to('petanque-erase:' || p_player, 'UTF8')), 'hex');
$$;

-- Files a deletion, its first try p_delay_s from now: the phone's own steps come first. Asked again (the phone runs its
-- deletion again after a failure), nothing moves but the hash's day.
create or replace function public.account_erase_ask(p_player text, p_delay_s integer) returns void
language plpgsql security definer set search_path = public as $$
declare
	n integer;
begin
	if p_player is null or p_player = '' or p_player like 'gone:%' then raise exception 'account_erase_ask: no player'; end if;
	insert into public.account_erasures (player, next_at) values (p_player, now() + make_interval(secs => p_delay_s))
		on conflict (player) do nothing;
	get diagnostics n = row_count;
	if n > 0 then
		insert into public.account_erased (id_hash) values (public.account_erase_hash(p_player))
			on conflict (id_hash) do update set erased_at = now(), finished = false;
	else
		insert into public.account_erased (id_hash) values (public.account_erase_hash(p_player))
			on conflict (id_hash) do update set erased_at = now();
	end if;
end;
$$;

-- Whether this player's account was deleted in the last 30 days.
create or replace function public.account_erased_has(p_player text) returns boolean
language sql stable security definer set search_path = public as $$
	select p_player is not null and exists (select 1 from public.account_erased
		where id_hash = public.account_erase_hash(p_player) and erased_at > now() - interval '30 days');
$$;

-- The deletions due, at most p_limit, each taken for this sweep: its next try pushed back first (5 min, doubling, 2 h at
-- most), so two workers never run one at once and a failure waits on its own.
create or replace function public.account_erase_due(p_limit integer) returns table (player text, done text[])
language plpgsql security definer set search_path = public as $$
begin
	return query
	with due as (
		select e.player from public.account_erasures e
		where e.finished_at is null and e.next_at <= now() and e.asked_at > now() - interval '48 hours'
		order by e.next_at limit p_limit for update skip locked
	)
	update public.account_erasures e set tries = e.tries + 1,
		next_at = now() + least(interval '2 hours', interval '5 minutes' * power(2, least(e.tries, 10)))
	from due where e.player = due.player
	returning e.player, e.done;
end;
$$;

-- A step done; all four, the deletion is finished, and its hash says so.
create or replace function public.account_erase_step(p_player text, p_step text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
	d text[];
begin
	if p_step not in ('boards', 'saves', 'tables', 'account') then raise exception 'account_erase_step: no such step %', p_step; end if;
	update public.account_erasures set done = case when p_step = any(done) then done else done || p_step end
		where player = p_player returning done into d;
	if d is null then return false; end if;
	if d @> array['boards', 'saves', 'tables', 'account'] then
		update public.account_erasures set finished_at = coalesce(finished_at, now()) where player = p_player;
		update public.account_erased set finished = true where id_hash = public.account_erase_hash(p_player);
		return true;
	end if;
	return false;
end;
$$;

-- What these tables keep of the player: rated-match's (rated_forget) and async-game's, as their own forget does it, and the
-- shooting challenge's prizes. Safe to run again.
create or replace function public.account_erase_tables(p_player text) returns void
language plpgsql security definer set search_path = public as $$
begin
	if p_player is null or p_player = '' or p_player like 'gone:%' or p_player = 'gone' then
		raise exception 'account_erase_tables: no player';
	end if;
	perform public.rated_forget(p_player);
	update public.async_games set status = 'over', winner = 1, reason = 'resign', deadline = null
		where host = p_player and status = 'playing';
	update public.async_games set status = 'over', winner = 0, reason = 'resign', deadline = null
		where guest = p_player and status = 'playing';
	update public.async_games set host = 'gone', host_kit = '{"Nick": "", "Rating": 0}'::jsonb where host = p_player;
	update public.async_games set guest = 'gone', guest_kit = '{"Nick": "", "Rating": 0}'::jsonb where guest = p_player;
	delete from public.async_games where host = 'gone' and status = 'open';
	delete from public.shot_prizes where player_id = p_player;
end;
$$;

-- The clear id gone 48 h after the request, done or not; the hash 30 days after its day. Returns { dropped, unfinished,
-- hashes }.
create or replace function public.account_erase_purge() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
	dropped integer;
	unfinished integer;
	hashes integer;
begin
	select count(*) filter (where finished_at is null) into unfinished from public.account_erasures
		where asked_at <= now() - interval '48 hours';
	delete from public.account_erasures where asked_at <= now() - interval '48 hours';
	get diagnostics dropped = row_count;
	delete from public.account_erased where erased_at <= now() - interval '30 days';
	get diagnostics hashes = row_count;
	return jsonb_build_object('dropped', dropped, 'unfinished', unfinished, 'hashes', hashes);
end;
$$;

-- M41: a start read before the forget and written after it brings no deleted player back into a match.
create or replace function public.rated_matches_erased() returns trigger
language plpgsql set search_path = public as $$
begin
	if (tg_op = 'INSERT' or new.one_player is distinct from old.one_player) and public.account_erased_has(new.one_player)
		or (tg_op = 'INSERT' or new.two_player is distinct from old.two_player) and public.account_erased_has(new.two_player) then
		raise exception 'rated: a deleted account' using errcode = 'check_violation';
	end if;
	return new;
end;
$$;
drop trigger if exists rated_matches_erased on public.rated_matches;
create trigger rated_matches_erased before insert or update of one_player, two_player on public.rated_matches
	for each row execute function public.rated_matches_erased();

-- M38: no ranking line of a deleted player is written again: the row is left out, the ruling goes on.
create or replace function public.rated_board_again_erased() returns trigger
language plpgsql set search_path = public as $$
begin
	if public.account_erased_has(new.player) then return null; end if;
	return new;
end;
$$;
drop trigger if exists rated_board_again_erased on public.rated_board_again;
create trigger rated_board_again_erased before insert or update of player on public.rated_board_again
	for each row execute function public.rated_board_again_erased();

revoke all on function public.account_erase_hash(text), public.account_erase_ask(text, integer), public.account_erased_has(text),
	public.account_erase_due(integer), public.account_erase_step(text, text), public.account_erase_tables(text),
	public.account_erase_purge() from public, anon, authenticated;
grant execute on function public.account_erase_ask(text, integer), public.account_erased_has(text), public.account_erase_due(integer),
	public.account_erase_step(text, text), public.account_erase_tables(text), public.account_erase_purge() to service_role;

-- The sweep every 10 minutes, rated-match's « sweep » called with its key: the vault's « rated_cron_key », set at deploy
-- time with RATED_CRON_KEY in the function's settings, never in git. Without it the call is refused and the phones' own
-- calls still run a deletion now and then. The purge each hour, in SQL.
create or replace function public.account_erase_call() returns bigint
language plpgsql set search_path = public as $$
begin
	return net.http_post(
		url := 'https://stats.ludiven-studio.fr/fn/rated-match',
		headers := jsonb_build_object(
			'Content-Type', 'application/json',
			'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'rated_cron_key')
		),
		body := jsonb_build_object('action', 'sweep'),
		timeout_milliseconds := 60000
	);
end;
$$;
revoke all on function public.account_erase_call() from public, anon, authenticated;

do $$
begin
	if exists (select 1 from pg_extension where extname = 'pg_cron') then
		perform cron.unschedule(jobid) from cron.job where jobname in ('account-erase-sweep', 'account-erase-purge');
		perform cron.schedule('account-erase-sweep', '*/10 * * * *', 'select public.account_erase_call()');
		perform cron.schedule('account-erase-purge', '41 * * * *', 'select public.account_erase_purge()');
	end if;
end;
$$;
