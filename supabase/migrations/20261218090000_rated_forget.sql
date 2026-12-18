-- Pétanque Game's rated matches: a deleted account is forgotten (docs/classement-fins.md, « Suppression de compte »). The
-- phone calls rated-match's forget as its deletion starts: the player's ratings and lines to write again are deleted, and in
-- the matches kept 30 days for fair play their id becomes a tombstone of its own per match ('gone:' and a random uuid,
-- never a valid player id) and their nick is emptied, so the other side's ruling, owed coins and fair play still hold.

-- Returns { modes: the modes it held a rating in, matches: how many matches it was in }.
create or replace function public.rated_forget(p_player text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
	s text;
	t text;
	n integer := 0;
	modes jsonb;
begin
	if p_player is null or p_player like 'gone:%' then raise exception 'rated_forget: no player'; end if;
	-- Each match locked as a ruling locks it: a ruling under way finishes first, or waits and then finds the player gone.
	for s in select session from public.rated_matches
		where p_player in (one_player, two_player, other, winner, abandoned_by, comp_to) order by session for update loop
		t := 'gone:' || gen_random_uuid();
		update public.rated_matches set
			one_player = case when one_player = p_player then t else one_player end,
			one_nick = case when one_player = p_player then '' else one_nick end,
			two_player = case when two_player = p_player then t else two_player end,
			two_nick = case when two_player = p_player then '' else two_nick end,
			other = case when other = p_player then t else other end,
			winner = case when winner = p_player then t else winner end,
			abandoned_by = case when abandoned_by = p_player then t else abandoned_by end,
			comp_to = case when comp_to = p_player then t else comp_to end
		where session = s;
		n := n + 1;
	end loop;
	select coalesce(jsonb_agg(mode order by mode), '[]'::jsonb) into modes from public.ratings where player = p_player;
	delete from public.ratings where player = p_player;
	delete from public.rated_board_again where player = p_player;
	return jsonb_build_object('modes', modes, 'matches', n);
end;
$$;
revoke all on function public.rated_forget(text) from public, anon, authenticated;

-- Rules a match in one transaction. p_words: what the caller ruled on, { one, two, two_player } as it read the match;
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
		or m.two_player is distinct from p_words->>'two_player' then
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
	-- The winner's rating is locked above, so two rulings paying one player are counted one after the other.
	if p_abandon is not null and p_winner is not null and p_winner <> p_abandon and (
		select count(*) from public.rated_matches where comp_to = p_winner
			and ruled_at >= date_trunc('day', p_at at time zone 'UTC') at time zone 'UTC') < 3 then
		owed := p_winner;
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
