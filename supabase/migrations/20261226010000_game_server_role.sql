-- The role rated-match and async-game log in with when they ask their tables straight from Postgres, through the session
-- pooler, rather than through the REST gateway (functions/_shared/gameDb.ts): their own seven tables and nine functions,
-- nothing else. No password here: it is made on the stats server, and only its SCRAM verifier comes to the database (ops
-- repo, game-db/README.md). Until then nobody can log in. Safe to run again.

do $$
begin
	if not exists (select 1 from pg_roles where rolname = 'game_server') then
		create role game_server login noinherit connection limit 14;
	end if;
end;
$$;
-- A query stuck behind a lock gives up as it did through REST; a transaction is never left open.
alter role game_server set statement_timeout = '8s';
alter role game_server set idle_in_transaction_session_timeout = '15s';
-- After a silent cut the servers open new connections while the dead ones still count here: 7 and 7, freed in five minutes.
alter role game_server set idle_session_timeout = '5min';

grant usage on schema public to game_server;
-- From nothing, whatever an earlier version of this file gave.
revoke all on public.rated_matches, public.ratings, public.rated_board_again, public.rated_seen, public.async_games,
	public.async_moves, public.async_states from game_server;
-- What a phone says of a match, never its ruling: winner, coins and ratings move in rated_apply alone, as its owner.
grant select on public.rated_matches, public.ratings to game_server;
grant insert (session, mode, one_player, other, one_tally, one_theirs, one_nick) on public.rated_matches to game_server;
grant update (two_player, two_tally, two_theirs, two_nick, one_word, one_word_at, one_how, two_word, two_word_at, two_how, disputed,
	abandoned_by, comp_claimed_at) on public.rated_matches to game_server;
grant update (board_synced) on public.ratings to game_server;
grant select, insert, update, delete on public.rated_board_again to game_server;
grant select on public.rated_seen to game_server;
grant select, insert, update, delete on public.async_games to game_server;
grant select on public.async_moves to game_server;
grant select, insert on public.async_states to game_server;

-- Row security is on with no policy, so that no phone reads them: this role alone gets one, table by table.
do $$
declare
	t text;
begin
	foreach t in array array['rated_matches', 'ratings', 'rated_board_again', 'rated_seen', 'async_games', 'async_moves', 'async_states'] loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists game_server on public.%I', t);
		execute format('create policy game_server on public.%I for all to game_server using (true) with check (true)', t);
	end loop;
end;
$$;

grant execute on function
	public.rated_apply(text, text, timestamptz, jsonb, jsonb, text), public.rated_forget(text),
	public.account_erase_ask(text, integer), public.account_erased_has(text), public.account_erase_due(integer),
	public.account_erase_step(text, text), public.account_erase_tables(text),
	public.async_expire(),
	public.async_move(uuid, integer, smallint, jsonb, jsonb, smallint, smallint, smallint, timestamptz, boolean, smallint)
	to game_server;
