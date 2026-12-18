-- Pétanque Game's rated matches: a disagreement where a phone said the other was gone or its own line was cut is a
-- connection story, not a lie, and no longer counts against either player (Raphaël, 17/12: both phones of a cut match
-- said « won, the other is gone »). The match still counts for nobody. Disagreements of phones that played it out, or a
-- « void » against a win played out, still count for the fair-play pass.

create or replace view public.rated_disputes with (security_invoker = true) as
select p.player, count(*)::int as disputes, max(m.ruled_at) as last_at, count(*) >= 3 as flagged
from public.rated_matches m
cross join lateral (values (m.one_player), (m.two_player)) as p(player)
where m.ruled_at is not null
	and m.two_player is not null and m.one_word is not null and m.two_word is not null
	and (case m.one_word when 'won' then m.one_player when 'lost' then m.two_player end)
		is distinct from (case m.two_word when 'won' then m.two_player when 'lost' then m.one_player end)
	and coalesce(m.one_how, '') not in ('gone', 'cut') and coalesce(m.two_how, '') not in ('gone', 'cut')
group by p.player;

revoke all on public.rated_disputes from public, anon, authenticated;
