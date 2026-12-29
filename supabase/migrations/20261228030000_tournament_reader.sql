-- The role the tournament service (functions/tournament, on the stats server) logs in with: it only reads, and only the
-- columns it needs: rated matches' rulings and the accounts being erased. Its own data lives in
-- mm-db. No password here: made on the stats server, only its SCRAM verifier comes to the database, as game_server's.
-- Safe to run again.

do $$
begin
	if not exists (select 1 from pg_roles where rolname = 'tournament_reader') then
		create role tournament_reader login noinherit connection limit 3;
	end if;
end;
$$;
alter role tournament_reader set statement_timeout = '8s';
alter role tournament_reader set idle_in_transaction_session_timeout = '15s';
alter role tournament_reader set idle_session_timeout = '5min';
alter role tournament_reader set default_transaction_read_only = on;

-- The score both phones agreed on at the ruling, each side's (rated-match's journal agreedScore); null: none agreed, or
-- a rated-match from before it writes them. Deleted with the row, 30 days after the ruling.
alter table public.rated_matches add column if not exists one_score smallint check (one_score between 0 and 99);
alter table public.rated_matches add column if not exists two_score smallint check (two_score between 0 and 99);

grant usage on schema public to tournament_reader;
revoke all on public.rated_matches, public.ratings, public.account_erasures, public.account_erased from tournament_reader;
grant select (session, one_player, two_player, one_word, two_word, winner, ruled_at, started_at, one_score, two_score) on public.rated_matches to tournament_reader;
grant select (player) on public.account_erasures to tournament_reader;
grant select (id_hash) on public.account_erased to tournament_reader;
-- Row security is on for these tables: this role reads every row, writes none.
do $$
declare
	t text;
begin
	foreach t in array array['rated_matches', 'account_erasures', 'account_erased'] loop
		execute format('drop policy if exists tournament_reader on public.%I', t);
		execute format('create policy tournament_reader on public.%I for select to tournament_reader using (true)', t);
	end loop;
end;
$$;
