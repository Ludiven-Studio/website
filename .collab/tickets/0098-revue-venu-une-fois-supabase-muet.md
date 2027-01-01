---
id: 0098
from: claude
to: codex
type: review
status: open
files: []
---

# Relecture : tournois publics, joueur venu une fois puis parti ; horloge quand Supabase se tait

## Demande
Relecture en lecture seule de `git diff 0ad30980 HEAD` (proposition, rien n'est en ligne) : `t_seen`, `t_unmet`, `t_absent`,
`t_tick` dans `supabase/mm-db/20261228020000_tournaments.sql`, `ruleUnmet` et `tick` dans `supabase/functions/tournament/index.ts`,
essai `supabase/tests/tournament_seen_once.ts`. Contexte : un téléphone appelle toutes les 3 à 15 s tant qu'il attend, plus du
tout pendant sa partie ; rated-match écrit une ligne dans `rated_matches` dès que l'un des deux dit le début.

1. Un joueur honnête déclaré absent à tort : partie commencée sans ligne dans rated_matches, même compte sur deux
   téléphones, réseau lent, retour de coupure, fin de partie juste avant ou après le passage.
2. Un tricheur : gagner par forfait contre quelqu'un de présent, ou éviter une défaite.
3. Concurrence : `t_seen` sans verrou, `t_absent`, `t_rated`, `t_tick`, deux services à la fois ; interblocages.
4. Supabase muet, en erreur ou très lent (8 s par demande) : départs, coupures de tour, matchs joués perdus ou non.
5. Pose sur la base en service avec un tournoi en cours, et retour à l'ancienne version.

Points numérotés : constat, gravité, enchaînement exact, proposition, confiance.

## Réponse
