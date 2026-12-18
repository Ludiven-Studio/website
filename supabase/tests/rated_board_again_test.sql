-- The lines to write again (20261217200000), on a throwaway database (the rated migrations applied):
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/rated_board_again_test.sql. Each check raises on failure.

create or replace function pg_temp.expect(got text, want text, what text) returns void language plpgsql as $$
begin
	if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;

insert into public.rated_board_again (player, mode, rating, nick, due_at) values ('gA0000', 'short', 1000, 'A', now());
insert into public.rated_board_again (player, mode, rating, nick, due_at, tries) values ('gA0000', 'short', null, 'A', now() + interval '3 minutes', 0)
	on conflict (player, mode) do update set rating = excluded.rating, due_at = excluded.due_at, tries = excluded.tries;
insert into public.rated_board_again (player, mode, rating, nick, due_at) values ('gA0000', 'classic', 990, 'A', now());
select pg_temp.expect((select string_agg(mode || ' ' || coalesce(rating::text, 'kept') || ' ' || (due_at > now())::text, ', ' order by mode)
	from public.rated_board_again where player = 'gA0000'), 'classic 990 false, short kept true',
	'one line a player and mode, as the last ruling set it');

do $$ begin
	insert into public.rated_board_again (player, mode, due_at) values ('gA0000', 'blitz', now());
	raise exception 'a mode of no board was taken';
exception when check_violation then null;
end $$;

delete from public.rated_board_again where player = 'gA0000';
select 'rated_board_again_test ok';
