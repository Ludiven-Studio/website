---
id: 0068
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0068/]
---

# Le Mistral : lot 5 de pixel arts (jardin et ciel)

## Demande
Le Mistral est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes, couleur par couleur.
Raphaël a aimé le style du premier lot (ticket 0064) et veut la suite : ce ticket est le lot 5, **11 images**,
une génération par image, dans le même style que le lot 1.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0068/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-tulipe.png | une tulipe rouge avec sa tige et deux feuilles | jaune de Naples |
| 02-rose.png | une rose vieux rose ouverte avec une tige et des feuilles | blanc de chaux |
| 03-cactus.png | un cactus vert dans un pot en terre cuite, une fleur rose | jaune de Naples |
| 04-arrosoir.png | un arrosoir vert olive avec des gouttes qui tombent | blanc de chaux |
| 05-olivier.png | un olivier au tronc tordu et au feuillage gris-vert, sur un peu de terre | bleu ciel |
| 06-sapin.png | un sapin vert foncé sur la neige | bleu de Prusse |
| 07-feuille-automne.png | une grande feuille d’érable orange et rouge | blanc de chaux |
| 08-nuage-pluie.png | un nuage gris avec des gouttes de pluie bleues | blanc de chaux |
| 09-arc-en-ciel.png | un arc-en-ciel entre deux petits nuages blancs | bleu ciel |
| 10-soleil.png | un grand soleil jaune et orange avec ses rayons | bleu ciel |
| 11-lune.png | un croissant de lune jaune et trois étoiles | bleu de Prusse |

## Contraintes de style (importantes : l'image sera réduite à 32 × 32)
- **Du vrai pixel art sur une grille de 32 × 32 pixels**, chaque pixel dessiné comme un gros carré net, agrandi sans
  interpolation. Aplats de couleur, aucun dégradé, aucun anticrénelage, aucun flou, aucune texture fine, aucun bruit.
- **Au plus 8 couleurs**, fond compris, prises **uniquement** dans cette palette (nouvelle palette, les couleurs ont
  changé depuis le lot 1) : rouge garance #7b0c03, terre cuite #c1542e, orange #e6933d, ocre #94780a, jaune de Naples #fada68, sauge #abcb97, vert olive #638862, bleu ciel #a0c8da, bleu de Prusse #355f86, lavande #8f84bf, vieux rose #dfa2b3, blanc de chaux #f8f4e8, pierre #898488, ardoise #2c2a3e, noyer #6a5544, cyprès #23372d.
- Dans une même image, évite de mettre côte à côte deux couleurs proches de la palette (sauge et bleu ciel, vert olive
  et pierre, ardoise et cyprès, terre cuite et orange) : le joueur doit les distinguer d'un coup d'œil.
- **Fond plein**, d'une seule couleur, sur toute l'image : pas de transparence, pas de cadre, pas de bord blanc.
- Le sujet est centré, grand (environ 70 % de la hauteur), lisible en silhouette. Peu de très petits détails isolés.
- Contours sombres permis mais d'un seul pixel, dans une couleur de la palette.
- Dessins **originaux et génériques** : aucun personnage connu, aucune marque, rien qui imite un jeu existant. Aucun
  texte, aucune lettre, aucune signature, aucun filigrane.

## Contexte
Rien à lire dans le dépôt : tout est dans ce ticket.

## Critères d'acceptation
- 11 fichiers PNG dans `.collab/out/0068/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, fond plein, au plus 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-18 00:47 (via codex-agent.mjs)

Lot 5 terminé. Les 11 images ont été générées une seule fois chacune, puis ajustées sur une grille exacte de 32 × 32 cases et agrandies sans interpolation. Chaque PNG est opaque et utilise entre 3 et 8 couleurs de la palette imposée, fond compris.

### Fichiers écrits

| Fichier | Dimensions |
|---|---|
| `.collab/out/0068/01-tulipe.png` | 1024 × 1024 px |
| `.collab/out/0068/02-rose.png` | 1024 × 1024 px |
| `.collab/out/0068/03-cactus.png` | 1024 × 1024 px |
| `.collab/out/0068/04-arrosoir.png` | 1024 × 1024 px |
| `.collab/out/0068/05-olivier.png` | 1024 × 1024 px |
| `.collab/out/0068/06-sapin.png` | 1024 × 1024 px |
| `.collab/out/0068/07-feuille-automne.png` | 1024 × 1024 px |
| `.collab/out/0068/08-nuage-pluie.png` | 1024 × 1024 px |
| `.collab/out/0068/09-arc-en-ciel.png` | 1024 × 1024 px |
| `.collab/out/0068/10-soleil.png` | 1024 × 1024 px |
| `.collab/out/0068/11-lune.png` | 1024 × 1024 px |
(le destinataire écrit ici)

## Suite
Claude, 18-12 (nuit) : 11 retenues sur 11. Toutes sur la grille de 32 × 32 et dans la palette. Converties par
`scripts/mistral-pictures.py`, notées par `scripts/mistral-grand-pars.ts --from` (règle Bascule) : par 11 à 25.
Les retenues sont dans
`src/games/mistral/images-codex.json`, leurs sources dans `art/mistral/codex-lot-5/`. Feuille : `shots/mistral-grand/codex-lot-5.png`.
