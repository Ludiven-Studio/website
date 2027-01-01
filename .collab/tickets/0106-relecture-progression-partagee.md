---
id: 0106
from: claude
to: codex
type: review
status: closed
files: []
---

# Relecture : ce que tous les mini-jeux partagent (progression, série, cocoins, scores)

## Demande
Lecture seule de `src/lib/progression.ts`, `savedState.ts`, `stored.ts`, `streak.ts`, `wallet.ts`, `scores.ts`, `leaderboard.ts`,
`useLevels.ts`, `usePlayClock.ts`, `useWallet.ts`, `day.ts`, et de leurs essais. Ces fichiers servent à une cinquantaine de jeux en ligne.
Cherche seulement de vrais défauts qui touchent un joueur, chacun avec l'enchaînement exact :
1. une progression, des étoiles, des cocoins ou une série perdus, ou gagnés deux fois : deux onglets, page fermée au mauvais
   moment, stockage plein, refusé ou abîmé, navigation privée, retour en arrière du navigateur ;
2. le passage de minuit à Paris pendant une partie du jour, le changement d'heure, un téléphone dans un autre fuseau ou mal réglé ;
3. un score ou un niveau jamais envoyé, envoyé deux fois, ou envoyé sous le mauvais jour ou le mauvais pseudo ; un envoi sans
   réseau ;
4. un chrono faux : onglet caché, téléphone en veille, page rechargée, horloge qui recule.
Dix points au plus, classés bloquant, grave, moyen, mineur. Pas de remarque de style, pas de triche (le serveur la traite).

## Réponse

### Codex — 2027-01-02 00:03 (via codex-agent.mjs)

### Grave

1. **Un défi quotidien peut rapporter plusieurs fois ses 10 cocoins.** `leaderboard.ts:184-203`. Ouvrir le même défi dans deux onglets. A termine et reçoit 10 cocoins. B, toujours en cours, sauvegarde un coup avec `done: false`, écrasant la partie terminée. B termine ensuite et reçoit 10 cocoins supplémentaires. Aucun chevauchement simultané des écritures n’est nécessaire. Refuser toute régression d’une partie terminée et rendre le gain unique par jeu et par date.

2. **Les mêmes étoiles peuvent être rémunérées deux fois.** `useLevels.ts:116-131`, `progression.ts:207-242`. Deux onglets chargent un niveau à zéro étoile. A obtient trois étoiles et gagne 9 cocoins. B obtient ensuite trois étoiles et gagne également 9 cocoins, car le calcul utilise sa progression React périmée. `submitLevel` relit bien le stockage, mais après le paiement. Le même défaut apparaît en rejouant avant la réponse réseau. Calculer le gain sur la progression persistée et enregistrer les étoiles rémunérées de façon atomique.

3. **Une victoire hors ligne n’est jamais resynchronisée automatiquement.** `progression.ts:145-170,207-242`. Gagner un niveau sans réseau, puis retrouver la connexion et rouvrir le jeu. Les étoiles restent locales. L’échec de l’envoi est absorbé, les erreurs HTTP sont ignorées et `getProgression` ne fait que télécharger et fusionner. Si le stockage local disparaît ensuite, la victoire disparaît aussi. Conserver les résultats en attente jusqu’à confirmation du serveur.

4. **Un portefeuille plein ou inaccessible annonce des gains qui disparaissent.** `wallet.ts:124-141,162-183`, `leaderboard.ts:187-201`. La sauvegarde du défi terminé réussit, puis l’écriture du portefeuille échoue faute de place. Le joueur voit néanmoins les 10 cocoins crédités. Au rechargement, ou dès la prochaine opération appelant `fresh()`, le gain disparaît. Le défi étant déjà terminé, il ne sera plus payé. Faire remonter l’échec d’écriture et conserver une récompense récupérable.

5. **Le stockage refusé change l’identité du joueur à chaque requête.** `scores.ts:14-25`, `progression.ts:154-163,222-236`. Bloquer le stockage, gagner un niveau avec une connexion fonctionnelle, puis rouvrir la grille. `submitLevel` utilise un UUID et `getProgression` un autre. La progression distante devient inaccessible, même sans recharger la page. Les scores sécurisés sont également envoyés sous des identités distinctes. Conserver au minimum un UUID de secours en mémoire pour la durée de la page.

### Moyen

6. **Deux gains simultanés peuvent s’écraser entre onglets.** `wallet.ts:124-141,162-183`. Avec 100 cocoins, A et B lisent tous deux 100 avant que l’autre ait écrit. A crédite 10 et écrit 110, B crédite 9 et écrit 109. Le solde final vaut 109 au lieu de 119. La relecture par `fresh()` protège les opérations successives, pas les opérations concurrentes. Sérialiser les modifications du portefeuille entre onglets.

7. **La série peut perdre un jour lorsque les deux premiers défis sont terminés dans l’ordre inverse.** `streak.ts:50-59`. Nouveau joueur sans série. Il commence un défi lundi à 23 h 55, termine un autre défi mardi à 00 h 05, puis celui du lundi à 00 h 10. Le mardi crée une série de 1 sans `before`. Le lundi est alors ignoré par `s.lastDate >= today`. La série globale reste à 1 au lieu de 2. Accepter le jour précédent lorsque la série vaut 1, même sans historique antérieur.

8. **Le classement historique peut bloquer le score d’un nouveau pseudo.** `leaderboard.ts:258-302`. Alice envoie 100 points. Sur le même navigateur, Bob choisit son pseudo et réalise 90 points au même jeu le même jour. `submitDaily` retrouve le record local de 100 et retourne `false` avant tout envoi. La clé du record ne contient pas le pseudo, alors que la requête distingue les joueurs par leur nom. Inclure le pseudo normalisé dans cette clé.

9. **Une partie commencée en arrière-plan peut facturer toute l’absence.** `usePlayClock.ts:41-61`. Ouvrir le jeu dans un onglet masqué ou le masquer pendant son chargement. Si `running` devient vrai alors que le document est déjà caché, le hook installe ses écouteurs sans appeler `pause`. Au retour cinq minutes plus tard, `resume` ne corrige rien puisque `hiddenAt` est nul. Initialiser la pause selon `document.hidden` dès l’installation du hook.

10. **Un recul de l’horloge peut effacer du temps déjà joué.** `usePlayClock.ts:19-27`, `leaderboard.ts:176-177,188,212-219`. Jouer deux minutes, puis laisser le téléphone corriger son horloge de cinq minutes en arrière. Masquer la page et la recharger. Le temps calculé devient négatif, le checkpoint le ramène à zéro et la reprise redémarre le chrono à zéro. Mesurer les intervalles actifs avec une horloge monotone et conserver le cumul acquis.

### Limites de la relecture

Analyse statique en lecture seule, sans modification ni exécution des essais. Les essais directement disponibles de `streak`, `wallet`, `day`, `savedState` et `stored` ont été consultés. Aucun défaut propre au changement d’heure ou au fuseau local n’a été identifié dans `day.ts`. Les appels propres à chaque jeu et le comportement serveur restent hors périmètre.

## Suite
Retenus et corrigés, chacun avec son essai : 1 (défi payé deux fois), 2 (étoiles payées deux fois), 3 (victoire hors ligne jamais
renvoyée), 5 (stockage refusé), 7 (série à l'envers après minuit), 8 (deux pseudos sur un appareil), 9 (onglet déjà caché).
Écartés, trop rares pour le risque d'y toucher : 4 (stockage plein juste après la partie), 6 (deux écritures dans la même
microseconde), 10 (horloge qui recule pendant une partie).
