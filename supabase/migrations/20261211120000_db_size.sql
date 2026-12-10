-- The database's size, for the admin home (stats-admin's « db » action): Supabase's free plan stops at 500 MB, and the
-- games over days grow with the players (Pétanque Game, 11/12). Read live: no table, no job. Service role only.
create or replace function public.db_size_bytes() returns bigint
language sql
stable
security definer
set search_path = ''
as $$
	select pg_catalog.pg_database_size(pg_catalog.current_database());
$$;
revoke all on function public.db_size_bytes() from public, anon, authenticated;
grant execute on function public.db_size_bytes() to service_role;
