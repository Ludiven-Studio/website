---
id: 0096
from: claude
to: codex
type: review
status: open
files: []
---

# Relecture : pas de départ de tournoi dans les 30 s après une coupure du service (eb997c12)

## Demande
Relecture en lecture seule du commit `eb997c12` (`git show eb997c12`). À lire : `supabase/mm-db/20261228020000_tournaments.sql`
(t_clock, t_plan, t_start, t_tick, t_seen, t_pay, t_leave, t_state, t_rated), `supabase/functions/tournament/index.ts` (tick),
`supabase/tests/tournaments_test.sql`, `supabase/tests/tournament_server_cases.ts`.

Le défaut : le service arrêté plus de 2 minutes sur l'heure d'un départ. Au retour, le premier passage de l'horloge vient
environ 10 s après, un téléphone redemande entre 0 et 15 s après : ceux qui n'ont pas encore redemandé sont comptés absents
pour de bon. La correction : `back_at` noté au premier passage après plus de 60 s sans horloge, aucun départ dans les 30 s.

Points numérotés : constat, gravité, proposition, confiance. En particulier :
1. Une bordure où des présents restent comptés absents, ou un départ repoussé sans fin (coupures répétées, horloge du
   serveur qui recule, `offset_s` des tests).
2. Deux passages de l'horloge en même temps, ou un passage arrêté à 2 s par la base (tout est annulé) : `back_at` juste ?
3. Un départ repoussé pendant que `t_pay` dit « late », `t_enter` « closed » et que `t_leave` accepte encore : quelqu'un
   peut-il perdre sa place ou ses pièces ?
4. Deux tournois dont l'heure est passée pendant la coupure, et les vagues de poules (`round_at` parti de l'heure prévue).
5. La migration posée de nouveau sur la base en service, et le retour à l'ancienne version avec la colonne en plus.
6. Les tests ajoutés prouvent-ils la correction ?

## Réponse

## Suite
