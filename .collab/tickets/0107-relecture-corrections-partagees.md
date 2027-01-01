---
id: 0107
from: claude
to: codex
type: review
status: closed
files: []
---

# Relecture : les corrections du ticket 0106 (tous les mini-jeux, en ligne)

## Demande
Lecture seule de `git diff 93b28459 44e4ab58 -- src`. Cherche seulement de vrais défauts créés par ces corrections, avec
l'enchaînement exact :
1. `progression.ts` : la liste des niveaux en attente d'envoi (deux onglets, page fermée pendant un envoi, serveur qui refuse,
   stockage abîmé, trop d'appels au serveur à chaque visite) ;
2. `leaderboard.ts` : `paid` gardé avec la partie du jour, pour un jeu qui réécrit une partie finie ou qui a plusieurs essais par
   jour ; un joueur légitime qui ne serait plus payé ; le meilleur du jour rangé par pseudo ;
3. `streak.ts` : une série gonflée à tort ; 4. `usePlayClock.ts` : un chrono arrêté pour toujours.
Cinq points au plus, classés bloquant, grave, moyen, mineur.

## Réponse

### Codex — 2027-01-02 00:36 (via codex-agent.mjs)

### Grave

1. **`progression.ts` — perte d’un niveau en attente entre deux onglets.** A reçoit la confirmation du niveau 4 et lit la file `{4}` dans `sendWaiting`. B ajoute le niveau 5, écrit `{4, 5}`, puis son envoi échoue. A supprime le niveau 4 de sa copie et écrit `{}`. Le niveau 5 ne sera jamais renvoyé. La comparaison par `JSON.stringify` ne protège pas la lecture-modification-écriture concurrente. Préférer une clé de stockage par niveau ou sérialiser les modifications entre onglets.

### Moyen

2. **`progression.ts` — une entrée corrompue peut évincer une victoire légitime.** Stocker `{"sudoku:4":{"game_id":"sudoku","level":4,"stars":99,"score":1}}`. `readWaiting` accepte cette entrée. Le joueur gagne ensuite trois étoiles au niveau 4. `keepOld` conserve les 99 étoiles, le serveur refuse cette entrée avec un 400, puis `sendWaiting` la supprime. La vraie victoire n’a jamais été envoyée. Valider les champs et leurs bornes avant la comparaison.

3. **`progression.ts` — un refus persistant bloque toute la file.** Le premier niveau en attente reçoit systématiquement un 403, tandis que `get_progress` fonctionne. À chaque visite, `resendWaiting` réessaie ce niveau puis quitte immédiatement. Les niveaux suivants, même ceux d’autres jeux que le serveur accepterait, restent bloqués jusqu’à leur éventuelle éviction. Prévoir une rotation des entrées en échec et un délai avant nouvelle tentative.

### Mineur

4. **`progression.ts` — une file pleine perd une victoire même si le réseau fonctionne de nouveau.** Après 50 niveaux distincts gagnés hors ligne, le joueur retrouve le réseau et gagne un 51ᵉ niveau avant la reprise des envois. `writeWaiting` évince le premier niveau avant même le POST. Le 51ᵉ est accepté puis supprimé, laissant 49 entrées et une victoire définitivement écartée. La limite est explicite, mais l’éviction intervient même lorsque le nouvel envoi réussit.

Aucun autre défaut nouvellement introduit établi dans `leaderboard.ts`, `streak.ts` ou `usePlayClock.ts` à partir du diff demandé. Relecture statique uniquement, sans exécution des tests.

## Suite
Les quatre points retenus : une clé de stockage par niveau en attente (1, 4), une entrée abîmée jetée sans cacher la vraie
victoire (2), un refus passager qui ne retient plus les autres (3). Essais ajoutés dans `progression.storage.test.ts`.
