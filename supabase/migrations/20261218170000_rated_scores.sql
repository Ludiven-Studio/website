-- Pétanque Game's rated matches ruled sooner and on the score (Raphaël, 18/12, docs/classement-failles.md in the game's
-- repo): each phone reports the score after each end (rated-match « score », 1.0.34). The scores live in rated-match's own
-- journal on the stats server, kept 72 hours (_shared/ratedJournal.ts), never here. A guest unsure whether its host's board
-- ended the match says « unsure ». rated-match writes as it rules whether the match was a dispute, so the view below no
-- longer follows the rules in SQL.

alter table public.rated_matches
	-- Null on the matches ruled before, which the view reads by the rules of then.
	add column if not exists disputed boolean;

alter table public.rated_matches
	drop constraint if exists rated_matches_one_how_check,
	drop constraint if exists rated_matches_two_how_check,
	add constraint rated_matches_one_how_check check (one_how in ('played', 'left', 'closed', 'cut', 'gone', 'unsure')),
	add constraint rated_matches_two_how_check check (two_how in ('played', 'left', 'closed', 'cut', 'gone', 'unsure'));

create or replace view public.rated_disputes with (security_invoker = true) as
select p.player, count(*)::int as disputes, max(m.ruled_at) as last_at, count(*) >= 3 as flagged
from public.rated_matches m
cross join lateral (values (m.one_player), (m.two_player)) as p(player)
where m.ruled_at is not null
	and (m.disputed or m.disputed is null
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
	and not coalesce(m.two_word_at - m.one_word_at >= interval '10 minutes' or m.one_word_at - m.two_word_at >= interval '10 minutes', false))
group by p.player;

revoke all on public.rated_disputes from public, anon, authenticated;

-- The sweep every 2 minutes, not 10: a word alone is now ruled 2 or 5 minutes on, a silent match 30 minutes after its score.
do $$
begin
	if exists (select 1 from pg_extension where extname = 'pg_cron') then
		perform cron.unschedule(jobid) from cron.job where jobname = 'account-erase-sweep';
		perform cron.schedule('account-erase-sweep', '*/2 * * * *', 'select public.account_erase_call()');
	end if;
end;
$$;
