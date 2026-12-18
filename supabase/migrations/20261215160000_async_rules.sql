-- Pétanque Game, games over days: the FIPJP's 2027 rules between phones that both play them (Raphaël, 15/12).
-- host_rules: the host's phone said « rules: "2027" » as it opened the game. rules2027: frozen as the game starts, true
-- only when the guest's phone said so too. Every game before, and every game with a 1.0.28 in it, keeps the rules
-- before 2027.
alter table public.async_games add column if not exists host_rules boolean not null default false;
alter table public.async_games add column if not exists rules2027 boolean not null default false;
