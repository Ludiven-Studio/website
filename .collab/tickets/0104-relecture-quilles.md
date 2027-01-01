---
id: 0104
from: claude
to: codex
type: review
status: closed
files: []
---

# Relecture : le prototype quilles de huit (en ligne sur main)

## Demande
Lecture seule de `src/games/quilles/main.ts`, `physics.ts`, `aim.ts`, `rules.ts`, `coach.ts`, `body.ts` et de la page
`src/pages/prototypes/quilles-de-huit.astro`. Jeu 3D (three.js, Rapier), doigt ou souris ou clavier. Cherche seulement de vrais
défauts, chacun avec l'enchaînement exact :
1. une partie bloquée : pause, changement d'onglet, retour au menu, « recommencer » ou aide pendant chaque phase du lancer ;
2. deux doigts (planche et décor), doigt sorti de l'écran, souris lâchée hors de la fenêtre, touche gardée pendant un clic ;
3. un score faux au regard des règles écrites dans la page : rabat, bonne, dispense, quille joueuse sortie du terrain ;
4. un lancer qui finit trop tôt (quille encore en train de tomber) ou jamais ;
5. mémoire ou temps de calcul qui monte de partie en partie (mondes Rapier, géométries, matières, écouteurs).
Dix points au plus, classés bloquant, grave, moyen, mineur. Pas de remarque de style.

## Réponse

### Codex — 2027-01-01 23:33 (via codex-agent.mjs)

### Grave

1. **Lancer involontaire après un relâchement hors fenêtre** — `main.ts:423-428, 454`. Armer la boule à la souris, sortir de la fenêtre, relâcher sans que la fenêtre reçoive `pointerup` ni `blur`, puis revenir. Le déplacement de la souris continue à régler le lancer sans bouton enfoncé. Le clic suivant, même sur le décor, peut déclencher le lancer. Capturer le pointeur et annuler sur `pointercancel`, perte de capture ou déplacement sans bouton enfoncé.

### Moyen

2. **Fin du lancer imposée même si une quille bascule encore** — `physics.ts:23, 195, 202-219, 246-250`. Si un choc tardif amorce une chute juste avant les 7 secondes, `atRest()` renvoie vrai indépendamment des vitesses. Si la quille n’a pas encore franchi le seuil `DOWN`, `closeThrow()` la remet debout et le point est perdu. Conserver un plafond de sécurité, mais accorder un délai supplémentaire aux quilles debout en cours de basculement.

3. **La sortie du terrain peut être ignorée après un mouvement résiduel** — `physics.ts:139-143, 184-190`. Après la quille joueuse, lancer la boule alors qu’une quille précédemment tombée reprend une vitesse supérieure à 0,3 m/s au réveil des corps. `touched` passe à vrai même sans contact avec la boule. Une sortie latérale ultérieure de celle-ci avant son premier impact ne sera plus détectée. Déterminer le premier contact à partir des collisions du projectile, indépendamment des mouvements des autres corps.

### Mineur

4. **Commandes du lancer précédent visibles après « Recommencer »** — `main.ts:162-196, 249-260, 466`. Pendant la visée, ouvrir la pause puis recommencer. La planche et l’indication de l’ancien lancer restent affichées pendant les 1,5 seconde d’introduction, avec des commandes inactives. Même effet après retour au menu puis nouvelle partie. Appeler `syncControls()` dès le passage en phase `intro`.

5. **Explication du guide perdue au changement d’onglet** — `main.ts:238-246, 431-437, 455`. Attendre l’apparition d’une nouvelle explication, changer d’onglet avant de la valider, revenir puis reprendre. Le menu de pause a remplacé le guide et la leçon est déjà inscrite dans `learnt`. Elle ne sera plus proposée pendant cette partie. Marquer la leçon comme lue à sa validation ou restaurer l’écran précédent à la reprise.

### Limites

Relecture statique uniquement. Les scénarios physiques des points 2 et 3 sont conditionnels et restent à reproduire dans Rapier. Aucun blocage permanent, écart certain du barème écrit ou fuite croissante de mondes Rapier identifié dans les fichiers autorisés. La gestion interne des ressources graphiques du décor reste hors du périmètre.

## Suite
Les cinq points étaient justes et sont corrigés le 2027-01-01, chacun avec un essai qui échoue sur le code d'avant :
souris lâchée hors de la fenêtre, quille encore en chute au bout des 7 s, quille lointaine prise pour un contact, planche
visible pendant « Recommencer », leçon perdue au changement d'onglet.
