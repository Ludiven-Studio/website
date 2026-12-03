-- The purchase ledger of the studio apps (Dragon's Gems first): one row per store order or per reward an account gets
-- once, so two phones can neither lose nor double it when their saves merge. Only app-save (service_role) reads or
-- writes it, through app_grant(); the amounts come from the function's own tables, never from the phone.
-- Additive only: a new table, a new function, a new column with a default.

create table if not exists public.app_grants (
	user_id uuid not null references auth.users(id) on delete cascade,
	app text not null check (app ~ '^[a-z0-9-]{1,32}$'),
	grant_id text not null check (grant_id ~
		'^(iap:(google|apple):[A-Za-z0-9._:-]{1,150}|(gift|goal):\d{4}-\d{2}-\d{2}|chest:\d{1,4}|mystery:\d{1,5}-[1-3])$'),
	kind text not null check (kind in ('purchase', 'reward')),
	product text check (product is null or product ~ '^[a-z0-9._]{1,100}$'),
	coins integer not null check (coins between 0 and 1000000),
	hearts boolean not null default false,
	device text check (device is null or device ~ '^[A-Za-z0-9-]{8,64}$'),
	created_at timestamptz not null default now(),
	primary key (user_id, app, grant_id)
);

-- A store order is credited to one account only.
create unique index if not exists app_grants_purchase on public.app_grants (app, grant_id) where kind = 'purchase';

alter table public.app_grants enable row level security;
revoke all on public.app_grants from anon, authenticated;

-- Each phone's last write the server took, { "<device>": { "seq": n, "at": epoch ms } }, the 10 most recent.
alter table public.app_saves add column if not exists writes jsonb not null default '{}'::jsonb;

-- Inserts the rows app-save built (already checked and priced), skipping the ones held, and answers in one go:
-- added (new to this account), known (already this account's), refused (an order another account holds), and the
-- account's totals. p_rows = '[]' only reads the totals.
create or replace function public.app_grant(p_user uuid, p_app text, p_device text, p_rows jsonb)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
	v_added text[];
	v_known text[];
	v_refused text[];
	v_coins bigint;
	v_hearts boolean;
begin
	with wanted as (
		select distinct on (r->>'grant_id') r
		from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) as r
	), ins as (
		insert into app_grants (user_id, app, grant_id, kind, product, coins, hearts, device)
		select p_user, p_app, r->>'grant_id', r->>'kind', r->>'product', (r->>'coins')::int,
			coalesce((r->>'hearts')::boolean, false), p_device
		from wanted
		-- No target: covers both the primary key and the one-account-per-order index.
		on conflict do nothing
		returning grant_id
	)
	select coalesce(array_agg(grant_id), '{}') into v_added from ins;

	select coalesce(array_agg(w.id) filter (where g.grant_id is not null), '{}'),
		coalesce(array_agg(w.id) filter (where g.grant_id is null), '{}')
	into v_known, v_refused
	from (
		select distinct r->>'grant_id' as id from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) as r
	) w
	left join app_grants g on g.user_id = p_user and g.app = p_app and g.grant_id = w.id
	where not (w.id = any (v_added));

	select coalesce(sum(coins), 0), coalesce(bool_or(hearts), false) into v_coins, v_hearts
	from app_grants where user_id = p_user and app = p_app;

	return jsonb_build_object('added', to_jsonb(v_added), 'known', to_jsonb(v_known), 'refused', to_jsonb(v_refused),
		'coins', v_coins, 'hearts', v_hearts);
end;
$$;

revoke all on function public.app_grant(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.app_grant(uuid, text, text, jsonb) to service_role;
