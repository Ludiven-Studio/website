-- game-data: small public files the studio's games read without a function call (each call to a function counts
-- against Supabase's invocations). Pétanque Game's shot prizes first (petanquegame/shot-prizes.json, written by the
-- shot-prizes function). Public read through the storage URL; no policy, so only the service role writes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('game-data', 'game-data', true, 1048576, array['application/json'])
on conflict (id) do nothing;
