-- The studio's apps in the stores' charts and searches, one row per Paris day, app, store, list, country and
-- genre or word, written by stats-admin's « ranks » action (the curves of /admin/classements/). rank null: not in
-- the list read (Apple's top 100, or the first answers of a search). Kept 400 days.
-- RLS on with NO policies: only the stats-admin Edge Function reads and writes it (service_role).

create table if not exists public.store_ranks (
	day date not null,
	app text not null check (app ~ '^[a-z0-9-]{1,40}$'),
	store text not null check (store in ('appstore', 'play')),
	list text not null check (list in ('free', 'grossing', 'search')),
	country text not null check (country ~ '^[a-z]{2}$'),
	scope text not null check (length(scope) between 1 and 60),
	rank smallint check (rank between 1 and 500),
	primary key (day, app, store, list, country, scope)
);

alter table public.store_ranks enable row level security;
revoke all on public.store_ranks from anon, authenticated;
