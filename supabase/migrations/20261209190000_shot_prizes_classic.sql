-- The classic shooting challenge's rankings (20 shots, Pétanque Game, owner's call 2026-12-02) are paid as the quick
-- one's: the tables take their names too. The functions and the cron jobs name no ranking.
alter table public.shot_prizes drop constraint if exists shot_prizes_board_check;
alter table public.shot_prizes add constraint shot_prizes_board_check check (board in ('shots_day', 'shots_week', 'shots20_day', 'shots20_week'));
alter table public.shot_prizes_closed drop constraint if exists shot_prizes_closed_board_check;
alter table public.shot_prizes_closed add constraint shot_prizes_closed_board_check check (board in ('shots_day', 'shots_week', 'shots20_day', 'shots20_week'));
alter table public.shot_prizes_draft_head drop constraint if exists shot_prizes_draft_head_board_check;
alter table public.shot_prizes_draft_head add constraint shot_prizes_draft_head_board_check check (board in ('shots_day', 'shots_week', 'shots20_day', 'shots20_week'));
alter table public.shot_prizes_alerts drop constraint if exists shot_prizes_alerts_board_check;
alter table public.shot_prizes_alerts add constraint shot_prizes_alerts_board_check check (board in ('shots_day', 'shots_week', 'shots20_day', 'shots20_week'));
