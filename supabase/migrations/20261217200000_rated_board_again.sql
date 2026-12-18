-- Pétanque Game's rated matches: each player's ranking lines are written again a few minutes after a match is ruled, over
-- the figure their phone wrote at its end (rated-match's againLines, 17/12; docs/classement-fins.md M28). A phone that
-- counted a match the server ruled otherwise kept its own figure on Unity's board until its next visit of Home.

create table if not exists public.rated_board_again (
	player text not null,
	mode text not null check (mode in ('short', 'classic')),
	-- Null: the rating the server keeps, read when written; else the phone's at the start, for a player it keeps none of.
	rating integer,
	nick text not null default '',
	due_at timestamptz not null,
	tries integer not null default 0,
	primary key (player, mode)
);
create index if not exists rated_board_again_due on public.rated_board_again (due_at);

alter table public.rated_board_again enable row level security;
revoke all on table public.rated_board_again from anon, authenticated;
