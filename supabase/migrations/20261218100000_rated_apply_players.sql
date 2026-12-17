-- rated_apply checks the match's first player too, and that its winner and leaver are still in it (Codex's review,
-- 17/12): a void ruled on a match read before rated_forget took one side's place went through, and the ranking lines it
-- queued after brought the forgotten player's id and nick back. One_player is checked only when the caller sends it, so
-- the server deployed before this migration keeps working. The fair-play coins owed to one winner are counted under
-- a lock of that winner, across modes.

-- Rules a match in one transaction. p_words: what the caller ruled on, { one, two, one_player, two_player } as it read the match
-- (one_player may be absent);
-- p_rows: each side's new tally { player, rating, games, wins, losses, best, nick, from_games }, from_games the games of
-- the server's row it was computed from, null when there was none (a player's first rated match); p_abandon: the player
-- who abandoned it, or null. Answers 'ruled', 'done' (ruled before) or 'retry': the match or a rating moved since the
-- caller read them, nothing written. The one left behind after an abandon is owed coins, 3 times a UTC day at most.
create or replace function public.rated_apply(p_session text, p_winner text, p_at timestamptz, p_words jsonb, p_rows jsonb,
	p_abandon text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
	m public.rated_matches;
	r jsonb;
	held integer;
	owed text;
begin
	select * into m from public.rated_matches where session = p_session for update;
	if not found then return 'retry'; end if;
	if m.ruled_at is not null then return 'done'; end if;
	if m.one_word is distinct from p_words->>'one' or m.two_word is distinct from p_words->>'two'
		or m.two_player is distinct from p_words->>'two_player'
		or p_words ? 'one_player' and m.one_player is distinct from p_words->>'one_player' then
		return 'retry';
	end if;
	-- A winner or a leaver no longer in the match (forgotten meanwhile, rated_forget): rule it again as it stands now.
	if p_winner is not null and p_winner is distinct from m.one_player and p_winner is distinct from m.two_player
		or p_abandon is not null and p_abandon is distinct from m.one_player and p_abandon is distinct from m.two_player then
		return 'retry';
	end if;
	-- Locked in the players' order, so two rulings sharing a player never wait on each other in a circle.
	for r in select value from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) order by value->>'player' loop
		-- A player forgotten meanwhile (rated_forget) is out of the match: rule it again on the match as it stands now.
		if r->>'player' is distinct from m.one_player and r->>'player' is distinct from m.two_player then return 'retry'; end if;
		select games into held from public.ratings where player = r->>'player' and mode = m.mode for update;
		if (r->>'from_games') is null then
			if found then return 'retry'; end if;
		elsif not found or held <> (r->>'from_games')::integer then
			return 'retry';
		end if;
	end loop;
	-- Two rulings paying one player are counted one after the other, whatever their modes: the rating locked above is the
	-- mode's only, so a 7 and a 13 points ruled at once each read two coins paid and paid a fourth (Codex's review, 17/12).
	if p_abandon is not null and p_winner is not null and p_winner <> p_abandon then
		perform pg_advisory_xact_lock(hashtext('rated_comp:' || p_winner));
		if (select count(*) from public.rated_matches where comp_to = p_winner
			and ruled_at >= date_trunc('day', p_at at time zone 'UTC') at time zone 'UTC') < 3 then
			owed := p_winner;
		end if;
	end if;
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
		update public.rated_matches set winner = p_winner, ruled_at = p_at, abandoned_by = p_abandon, comp_to = owed
			where session = p_session;
	exception when unique_violation then
		-- Another ruling gave the same new player their first row meanwhile.
		return 'retry';
	end;
	return 'ruled';
end;
$$;
revoke all on function public.rated_apply(text, text, timestamptz, jsonb, jsonb, text) from public, anon, authenticated;
