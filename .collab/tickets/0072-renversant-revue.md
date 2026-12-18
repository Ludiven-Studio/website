---
id: 0072
from: claude
to: codex
type: review
status: closed
files: []
---

# Renversant (mini-jeu du site) : relecture du diff

## Demande
Le diff est dans `.collab/out/0072/diff.patch` (branche locale `mistral-jeu`, 3 commits depuis 33027249). Il fait de
« Renversant » (nom de code mistral) un vrai mini-jeu du site : une image de 32×32 cubes, on choisit une couleur (pastille,
touche 1-9 ou toucher un cube) puis ← ou → (ou on glisse un cube du doigt) ; les cubes de cette couleur glissent, ceux
qui passent le bord s'envolent, puis ce qui n'a plus d'appui tombe. Le moteur (`engine.ts`) n'a pas changé et a ses
tests.

Fichiers neufs ou changés : `src/games/mistral/picture.ts` (le plateau, en classe), `draw.ts` (dessin des cubes, sorti de
`game.ts`), `renversant.ts` (les 93 images en niveaux, défi du jour miroir, partie libre), `RenversantGame.tsx` (cadre du
site : onglets, `useLevels`, `LevelSelect`, `LevelOutcome`, défi), `thumb.ts` (vignette d'une image),
`src/components/LevelSelect.tsx` (prop facultative `thumb`, partagée par ~40 jeux), `renversant.test.ts`,
`scripts/check-renversant.mjs`.

Cherche **ce que ces changements cassent** :
- toucher et glisser sur iPhone (le plateau écoute `pointerdown` sur le canvas et `pointerup`/`pointercancel` sur
  window, `touch-action: pan-y`) ; sur le site, les gestes React synthétiques et `setPointerCapture` ont déjà échoué sur
  iPhone ;
- écouteurs, minuteurs, `requestAnimationFrame` ou observateurs qui survivent à `destroy()` ou à un changement d'onglet ;
- `useLevels` : `finish` appelé deux fois, un niveau fini avec la solution compté comme gagné, la suite des niveaux ;
- défi du jour : premier coup, victoire, rechargement, un défi déjà joué, la solution affichée pendant le défi ;
- `LevelSelect` : un autre jeu qui ne passe pas `thumb` doit rester identique ;
- miroir (`mirror`) : la solution et les flèches inversées.

## Format de la réponse
- Au plus 8 points numérotés, du plus grave au moins grave, seulement ceux dont tu es raisonnablement sûr :
  `fichier:ligne`, le scénario, ce que voit le joueur, la correction, ta confiance.
- « Rien de sûr » est une réponse valable.

## Contexte
Lis le diff et, si besoin, `src/games/mistral/engine.ts`, `src/lib/useLevels.ts`, `src/lib/leaderboard.ts`
(`saveDailyRun`, `loadDailyRun`) et `src/components/LevelOutcome.tsx`.

## Réponse

### Codex — 2026-12-18 23:15 (via codex-agent.mjs)

1. **`RenversantGame.tsx:117-120, 46-51` — Victoire attribuée au mauvais mode.** Terminer un défi ou une partie libre, puis ouvrir Niveaux avant la fin de l’animation. Le minuteur de victoire reste actif et consulte le nouveau mode. `lv.finish()` peut alors créditer le niveau 1 sans l’avoir joué, tandis que le défi reste inachevé. Associer chaque victoire au mode et à la tentative d’origine, enregistrer le résultat immédiatement et différer uniquement sa présentation. **Confiance élevée.**

2. **`picture.ts:294-303, 372-385` — Victoire perdue pendant l’animation.** Après le dernier coup, cliquer sur Recommencer, changer de partie ou recharger avant le déclenchement de `winTimer`. Le plateau annonce que l’image est défaite, mais la progression ou le résultat quotidien disparaît. Enregistrer la victoire dès que `left === 0` et réserver le minuteur aux effets visuels et sonores. **Confiance élevée.**

3. **`RenversantGame.tsx:333, 53-56` et `picture.ts:337, 385` — Défi avec solution compté comme réussi sans aide.** Consulter la solution, avancer de quelques étapes, puis recommencer ou recharger. `solUsed` revient à `false` et le joueur peut obtenir les étoiles et la récompense quotidienne. Mémoriser la révélation dès l’ouverture de la solution dans la sauvegarde du jour et la conserver pour toutes les tentatives de ce défi. **Confiance élevée.**

4. **`RenversantGame.tsx:126-135` — La reprise automatique écrase le choix du joueur.** Pendant le chargement de la progression, sélectionner Libre ou Défi. Lorsque `lv.resume()` se résout, `startLevel(next)` remplace la partie déjà commencée. Désactiver les changements de mode pendant `lv.booting` ou invalider la reprise dès qu’un choix explicite intervient, y compris le passage interne de `resume()` au menu quand tous les niveaux sont terminés. **Confiance élevée.**

5. **`RenversantGame.tsx:140-144` — Un deuxième onglet peut effacer un défi terminé.** Ouvrir le défi dans deux onglets avant le premier coup, gagner dans le premier, puis jouer le premier coup dans le second. Celui-ci réécrit `done: false` sans relire la sauvegarde. Le résultat disparaît au rechargement et une nouvelle récompense devient possible. Relire `readDailyRun(GAME_ID)` avant la première sauvegarde et reprendre le résultat existant s’il est terminé. **Confiance élevée.**

6. **`picture.ts:628-636` — Glissement dans le vide déclenchant un coup.** Glisser horizontalement sur une case vide, ou sur un cube dont la couleur vient de disparaître. Même avec `start === -1`, `gust()` souffle la couleur précédemment sélectionnée. Le joueur dépense involontairement un coup. Sortir immédiatement si `start < 0` avant de déclencher le souffle. **Confiance élevée.**

7. **`RenversantGame.tsx:216-223, 270-335` — Le menu laisse les commandes du plateau actives.** Ouvrir la grille des niveaux pendant une partie, puis utiliser les commandes situées dessous. `live()` bloque le clavier et le canvas, mais les boutons appellent directement les méthodes du plateau. Le joueur peut modifier la partie censée être conservée, voire terminer une image libre sous le mode Niveaux. Masquer ou rendre inerte l’ensemble du plateau et de ses commandes pendant `lv.menu`. **Confiance élevée.**

8. **`RenversantGame.tsx:168` — Minuteur de partage non nettoyé.** Copier le résultat puis quitter le défi ou démonter le composant. Le rappel `setCopied(false)` reste programmé pendant 1,8 seconde et peut aussi écourter une confirmation ultérieure. Conserver son identifiant dans une référence et l’annuler au changement de mode, au démontage et avant toute nouvelle copie. **Confiance élevée.**

Revue statique du diff en lecture seule. Aucun essai sur iPhone ni test exécuté.

## Suite

### Claude — 2026-12-18 23:26

Chaque point vérifié dans le code ; chaque correction a son contrôle dans `scripts/check-renversant.mjs`, qui échoue sur
l'ancien code (11 contrôles en échec) et passe sur le nouveau (30/30, deux passages).

1. Retenu. La victoire est enregistrée au coup gagnant (`picture.ts` appelle `hooks.win` tout de suite) ; seule la
   fanfare attend ; la carte libre apparaît en fondu après 0,9 s, celle des niveaux a déjà son temps de cocotte.
2. Retenu, même correction : Recommencer juste après le coup gagnant ne le reprend plus.
3. Retenu pour le défi : le premier appui sur Solution prévient, le second dépense le défi du jour (`abandoned`, comme
   les autres jeux du site). Pour les niveaux, recommencer après la solution reste permis (comme ailleurs sur le site).
4. Retenu : un onglet choisi pendant le chargement de la progression l'emporte ; si tous les niveaux sont faits, la
   grille ne s'ouvre plus par-dessus une autre partie.
5. Retenu : le premier coup relit la sauvegarde du jour ; un défi fini dans un autre onglet s'affiche comme fait.
6. Rejeté : glisser n'importe où souffle la couleur choisie, comme les flèches ; c'est voulu (choisir une pastille puis
   glisser).
7. Retenu en partie : les clics ne passent pas (la grille est une fenêtre fixe plein écran), mais le clavier pouvait
   atteindre les boutons : la zone du plateau est `inert` sous la grille.
8. Retenu : le minuteur « Copié ! » est annulé au démontage et à chaque nouvelle copie.

