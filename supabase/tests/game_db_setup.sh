#!/usr/bin/env bash
# A throwaway database holding Pétanque Game's servers' tables, for game_db.sh. On a scratch
# server only (never production):
#   PSQL="psql -h localhost -p 55461 -U t" bash supabase/tests/game_db_setup.sh <database>
# Stands in for Supabase's roles, extensions and vault, applies the real migrations in order, then the role's.
set -euo pipefail
DB=$1
HERE=$(cd "$(dirname "$0")/../migrations" && pwd)
q() { $PSQL -d "$DB" -v ON_ERROR_STOP=1 -qtA "$@"; }
$PSQL -d postgres -qc "drop database if exists $DB" -c "create database $DB" -c "alter database $DB set timezone = 'UTC'"
q <<'SQL'
do $$
begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role login bypassrls; end if;
end;
$$;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists net;
create schema if not exists vault;
-- A slow query, for the line at the connections (game_db_cuts.ts).
create function public.test_sleep(s double precision) returns void language sql as 'select pg_sleep(s)';
create view vault.decrypted_secrets as select ''::text as name, ''::text as decrypted_secret where false;
create table net.calls (id bigserial primary key, url text, headers jsonb, body jsonb);
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer) returns bigint language sql as
	'insert into net.calls (url, headers, body) values (url, headers, body) returning id';
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on functions to service_role;
grant usage on schema public to service_role;
-- PostgREST switches to it, which an owner that is no superuser must be allowed.
grant service_role to current_user;
SQL
# The shooting challenge's migrations need pg_cron and pg_net: their tables alone, which a deletion clears.
q -c "$(tr -d '\r' < "$HERE/20261118120000_shot_prizes.sql" | sed -n '/^create table if not exists public.shot_prizes /,/^);/p')"
q -c "$(tr -d '\r' < "$HERE/20261119100000_shot_prizes_settle.sql" | sed -n '/^create table if not exists public.shot_prizes_draft/,/^);/p')"
for m in 20261209200000_async_games 20261209200100_async_games_ground 20261211180000_async_move \
	20261214200000_mm_tickets 20261215130000_async_search_day 20261215160000_async_rules 20261216090000_rated_matches \
	20261216170000_rated_harden 20261216180000_rated_disputes 20261216190000_rated_fairplay 20261217160000_rated_uncap \
	20261217170000_rated_disputes_cuts 20261217180000_rated_void_yields 20261217200000_rated_board_again 20261217210000_rated_ahead \
	20261218090000_rated_forget 20261218100000_rated_apply_players 20261218120000_account_erase 20261218130000_rated_alone_first \
	20261218170000_rated_scores 20261221160000_async_aim 20261221170000_rated_conceded 20261226010000_game_server_role 20261226020000_game_servers_scale \
	20261227010000_mm_full_games 20261227020000_account_erase_open_first; do
	said=$(q -f "$HERE/$m.sql" 2>&1 >/dev/null) || { echo "$m: $said"; exit 1; }
done
echo "$DB: ready"
