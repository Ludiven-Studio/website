-- Pétanque Game's rated matches: « conceded », one side gave the match up with « Abandonner la partie » (1.0.36). Both
-- phones say it, the winner's too, so a match given up counts for its winner even when the other's word never comes,
-- whatever the score (docs/classement-fins.md M47 in the game's repo; Raphaël, 21/12). It is no abandon.

alter table public.rated_matches
	drop constraint if exists rated_matches_one_how_check,
	drop constraint if exists rated_matches_two_how_check,
	add constraint rated_matches_one_how_check check (one_how in ('played', 'left', 'closed', 'cut', 'gone', 'unsure', 'conceded')),
	add constraint rated_matches_two_how_check check (two_how in ('played', 'left', 'closed', 'cut', 'gone', 'unsure', 'conceded'));
