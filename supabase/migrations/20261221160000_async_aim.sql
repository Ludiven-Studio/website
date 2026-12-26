-- Pétanque Game, games over days: the aim level the site names (Raphaël, 21/12: « réglable »). host_aim: the level the
-- host's phone said as it opened the game (« aim: "regional" », a 1.0.36). aim: frozen as the game starts, the host's
-- when the guest's phone named one too; null, which every phone plays as Club's, for a game with an older phone in it.
alter table public.async_games add column if not exists host_aim text;
alter table public.async_games add column if not exists aim text;
