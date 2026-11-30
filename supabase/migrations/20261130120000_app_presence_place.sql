-- Pétanque Game counts « en ligne » only the players in Multi (Raphaël, 2026-11-30: « ne compter que ceux qui sont
-- dans multi », then « Multi seulement »). From 1.0.22 each beat says where the phone is: « multi » in Multi, an
-- online screen, a search or an online match, « app » anywhere else. A phone that says where it is is told how many
-- phones of its protocol are in Multi; one that says nothing (before 1.0.22) is told the count as before. The phones
-- before 1.0.22 are never in Multi's count: they say nothing of it.
-- The six-argument presence_beat_seek stays for the function deployed before this one: it beats with no place.

alter table public.app_presence add column if not exists place text;

create or replace function public.presence_beat_seek(p_app text, p_session uuid, p_nick text, p_players smallint, p_game text, p_proto text, p_place text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
	n integer;
	s record;
	searching boolean := p_nick is not null and p_game is not null;
begin
	insert into public.app_presence (app, session, seen, beats, seek_nick, seek_players, seek_game, seek_since, proto, place)
	values (p_app, p_session, now(), 1,
		case when searching then p_nick end, case when searching then p_players end,
		case when searching then p_game end, case when searching then now() end, p_proto, p_place)
	on conflict (app, session) do update set
		seen = excluded.seen,
		beats = least(public.app_presence.beats + 1, 2),
		seek_nick = excluded.seek_nick,
		seek_players = excluded.seek_players,
		seek_game = excluded.seek_game,
		seek_since = case
			when excluded.seek_game is null then null
			when public.app_presence.seek_game is distinct from excluded.seek_game then now()
			else public.app_presence.seek_since end,
		proto = excluded.proto,
		place = excluded.place;
	delete from public.app_presence where seen < now() - interval '7 minutes';
	select count(*) into n from public.app_presence
	where app = p_app and (proto is not distinct from p_proto or (proto is null and p_proto = '14') or (p_proto is null and proto = '14'))
		and seen > now() - interval '6 minutes' and (beats >= 2 or session = p_session)
		and (p_place is null or place = 'multi');
	select seek_nick, seek_players, seek_game, seek_since, proto into s from public.app_presence
	where app = p_app and (proto is not distinct from p_proto or (proto is null and p_proto = '14') or (p_proto is null and proto = '14'))
		and session <> p_session and seek_game is not null and beats >= 2 and seen > now() - interval '45 seconds'
	order by proto is distinct from p_proto, seek_since desc limit 1;
	return jsonb_build_object('online', n, 'seeker', case when s.seek_game is null then null else jsonb_build_object(
		'nick', s.seek_nick, 'players', s.seek_players, 'game', s.seek_game, 'proto', s.proto,
		'since', floor(extract(epoch from s.seek_since))::bigint) end);
end;
$$;

revoke all on function public.presence_beat_seek(text, uuid, text, smallint, text, text, text) from public, anon, authenticated;

create or replace function public.presence_beat_seek(p_app text, p_session uuid, p_nick text, p_players smallint, p_game text, p_proto text)
returns jsonb
language sql
security definer
set search_path = public
as $$
	select public.presence_beat_seek(p_app, p_session, p_nick, p_players, p_game, p_proto, null::text);
$$;

revoke all on function public.presence_beat_seek(text, uuid, text, smallint, text, text) from public, anon, authenticated;
