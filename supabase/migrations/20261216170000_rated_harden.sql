-- rated-match hardened (Codex's review, 16/12): a match is ruled in one transaction that moves both ratings from the
-- tallies the server read, or writes nothing; a ranking line Unity did not take is written again; a session ruled and
-- purged is never counted twice.

-- False while the ranking lines may not show this rating yet: the function writes them again until Unity takes them.
alter table public.ratings add column if not exists board_synced boolean not null default true;
create index if not exists ratings_unsynced on public.ratings (updated_at) where not board_synced;
create index if not exists rated_matches_ruled on public.rated_matches (ruled_at) where ruled_at is not null;

-- The sessions ruled then purged, kept a year: a start or an end sent again after the purge is not a new match.
create table if not exists public.rated_seen (
	session text primary key,
	ruled_at timestamptz not null
);
alter table public.rated_seen enable row level security;
revoke all on table public.rated_seen from anon, authenticated;

create or replace function public.rated_expire() returns void language sql security definer set search_path = public as $$
	insert into public.rated_seen (session, ruled_at)
		select session, ruled_at from public.rated_matches where ruled_at < now() - interval '30 days'
		on conflict (session) do nothing;
	delete from public.rated_matches where ruled_at < now() - interval '30 days';
	delete from public.rated_seen where ruled_at < now() - interval '365 days';
$$;
revoke all on function public.rated_expire() from public, anon, authenticated;

-- Rules a match in one transaction. p_words: what the caller ruled on, { one, two, two_player } as it read the match;
-- p_rows: each side's new tally { player, rating, games, wins, losses, best, nick, from_games }, from_games the games of
-- the server's row it was computed from, null when there was none (a player's first rated match). Answers 'ruled',
-- 'done' (ruled before) or 'retry': the match or a rating moved since the caller read them, nothing written.
create or replace function public.rated_apply(p_session text, p_winner text, p_at timestamptz, p_words jsonb, p_rows jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
	m public.rated_matches;
	r jsonb;
	held integer;
begin
	select * into m from public.rated_matches where session = p_session for update;
	if not found then return 'retry'; end if;
	if m.ruled_at is not null then return 'done'; end if;
	if m.one_word is distinct from p_words->>'one' or m.two_word is distinct from p_words->>'two'
		or m.two_player is distinct from p_words->>'two_player' then
		return 'retry';
	end if;
	-- Locked in the players' order, so two rulings sharing a player never wait on each other in a circle.
	for r in select value from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) order by value->>'player' loop
		select games into held from public.ratings where player = r->>'player' and mode = m.mode for update;
		if (r->>'from_games') is null then
			if found then return 'retry'; end if;
		elsif not found or held <> (r->>'from_games')::integer then
			return 'retry';
		end if;
	end loop;
	begin
		for r in select value from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
			if (r->>'from_games') is null then
				insert into public.ratings (player, mode, rating, games, wins, losses, best, nick, updated_at, board_synced)
				values (r->>'player', m.mode, (r->>'rating')::integer, (r->>'games')::integer, (r->>'wins')::integer,
					(r->>'losses')::integer, (r->>'best')::integer, coalesce(r->>'nick', ''), p_at, false);
			else
				update public.ratings set rating = (r->>'rating')::integer, games = (r->>'games')::integer,
					wins = (r->>'wins')::integer, losses = (r->>'losses')::integer, best = (r->>'best')::integer,
					nick = coalesce(r->>'nick', ''), updated_at = p_at, board_synced = false
				where player = r->>'player' and mode = m.mode;
			end if;
		end loop;
		update public.rated_matches set winner = p_winner, ruled_at = p_at where session = p_session;
	exception when unique_violation then
		-- Another ruling gave the same new player their first row meanwhile.
		return 'retry';
	end;
	return 'ruled';
end;
$$;
revoke all on function public.rated_apply(text, text, timestamptz, jsonb, jsonb) from public, anon, authenticated;
