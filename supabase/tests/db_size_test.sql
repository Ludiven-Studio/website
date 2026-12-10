-- db_size_bytes on a scratch database (never production):
--   psql -v ON_ERROR_STOP=1 -d <scratch db> -f supabase/tests/db_size_test.sql
-- Stands in for Supabase's roles, applies the migration, checks who may call it, then rolls everything back.

begin;

do $$
begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end;
$$;

\ir ../migrations/20261211120000_db_size.sql
\ir ../migrations/20261211120000_db_size.sql

do $$
begin
	if has_function_privilege('anon', 'public.db_size_bytes()', 'execute') then raise exception 'anon may not read the size'; end if;
	if has_function_privilege('authenticated', 'public.db_size_bytes()', 'execute') then raise exception 'a signed-in user may not read the size'; end if;
	if not has_function_privilege('service_role', 'public.db_size_bytes()', 'execute') then raise exception 'the service role reads it'; end if;
end;
$$;

set local role service_role;
do $$
begin
	if public.db_size_bytes() <= 0 then raise exception 'a size in bytes, above 0'; end if;
end;
$$;
reset role;

select 'db_size_test: ok' as result;

rollback;
