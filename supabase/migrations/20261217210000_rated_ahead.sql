-- Pétanque Game's rated matches: a win said 60 s or more before the other word, when that word does not stand on its own,
-- counts for that side (ratedMatch.ts AHEAD_MS, 17/12): a phone that dropped says its word only once back, so the side that
-- stayed said its own first. Such a match is no dispute either, as disputed() reads it.

create or replace view public.rated_disputes with (security_invoker = true) as
select p.player, count(*)::int as disputes, max(m.ruled_at) as last_at, count(*) >= 3 as flagged
from public.rated_matches m
cross join lateral (values (m.one_player), (m.two_player)) as p(player)
where m.ruled_at is not null
	and m.two_player is not null and m.one_word is not null and m.two_word is not null
	and (case m.one_word when 'won' then m.one_player when 'lost' then m.two_player end)
		is distinct from (case m.two_word when 'won' then m.two_player when 'lost' then m.one_player end)
	and coalesce(m.one_how, '') not in ('gone', 'cut') and coalesce(m.two_how, '') not in ('gone', 'cut')
	and not (m.one_word = 'void' and (m.two_word = 'lost' or m.two_word = 'won' and coalesce(m.two_how, '') = 'played'))
	and not (m.two_word = 'void' and (m.one_word = 'lost' or m.one_word = 'won' and coalesce(m.one_how, '') = 'played'))
	and not coalesce(m.one_word = 'won' and not (m.two_word = 'lost' or m.two_word = 'won' and coalesce(m.two_how, '') = 'played')
		and m.two_word_at - m.one_word_at >= interval '60 seconds', false)
	and not coalesce(m.two_word = 'won' and not (m.one_word = 'lost' or m.one_word = 'won' and coalesce(m.one_how, '') = 'played')
		and m.one_word_at - m.two_word_at >= interval '60 seconds', false)
group by p.player;

revoke all on public.rated_disputes from public, anon, authenticated;
