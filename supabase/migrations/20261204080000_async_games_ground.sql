-- A friend's game's ground (owner's call, 03/12) on a base that took 20261202130000 before its two columns were added
-- to it (Codex's review, 04/12): a no-op where they already are.
alter table public.async_games add column if not exists surface smallint check (surface between 0 and 3);
alter table public.async_games add column if not exists pitch smallint check (pitch between 1 and 100);
