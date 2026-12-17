---
id: 0065
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0065/]
---

# Le Mistral : lot 2 de pixel arts (fruits et légumes)

## Demande
Le Mistral est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes, couleur par couleur.
Raphaël a aimé le style du premier lot (ticket 0064) et veut la suite : ce ticket est le lot 2, **11 images**,
une génération par image, dans le même style que le lot 1.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0065/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-fraise.png | une grosse fraise rouge avec ses graines claires et sa collerette verte | vieux rose |
| 02-poire.png | une poire jaune avec sa queue et une feuille | bleu de Prusse |
| 03-raisin.png | une grappe de raisin violet (lavande et ardoise) avec une feuille de vigne | jaune de Naples |
| 04-tomate.png | une tomate rouge bien ronde avec sa collerette verte | blanc de chaux |
| 05-carotte.png | une carotte orange en diagonale avec ses fanes vertes | bleu ciel |
| 06-aubergine.png | une aubergine violette (lavande foncée) avec son chapeau vert | sauge |
| 07-figue.png | une figue coupée en deux, chair rose et rouge, peau violette | ocre |
| 08-abricots.png | deux abricots orange côte à côte, une feuille | bleu de Prusse |
| 09-olivier-branche.png | une branche d’olivier avec des feuilles fines et quelques olives noires | blanc de chaux |
| 10-artichaut.png | un artichaut vert vu de face, feuilles en écailles | vieux rose |
| 11-ail.png | une tête d’ail blanche avec deux gousses à côté | noyer |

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
- 11 fichiers PNG dans `.collab/out/0065/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, fond plein, au plus 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-18 00:38 (via codex-agent.mjs)

Lot 2 terminé. Les 11 pixel arts ont été dessinés sur une grille native de **32 × 32 pixels**, puis agrandis sans interpolation. Chaque image utilise de 4 à 8 couleurs exclusivement issues de la palette demandée, avec un fond plein et opaque.

La continuité visuelle avec le premier lot repose sur les consignes du ticket, sans consultation des images précédentes.

### Fichiers écrits

| Fichier | Dimensions |
|---|---|
| `.collab/out/0065/01-fraise.png` | 1024 × 1024 px |
| `.collab/out/0065/02-poire.png` | 1024 × 1024 px |
| `.collab/out/0065/03-raisin.png` | 1024 × 1024 px |
| `.collab/out/0065/04-tomate.png` | 1024 × 1024 px |
| `.collab/out/0065/05-carotte.png` | 1024 × 1024 px |
| `.collab/out/0065/06-aubergine.png` | 1024 × 1024 px |
| `.collab/out/0065/07-figue.png` | 1024 × 1024 px |
| `.collab/out/0065/08-abricots.png` | 1024 × 1024 px |
| `.collab/out/0065/09-olivier-branche.png` | 1024 × 1024 px |
| `.collab/out/0065/10-artichaut.png` | 1024 × 1024 px |
| `.collab/out/0065/11-ail.png` | 1024 × 1024 px |
(le destinataire écrit ici)

## Suite
Claude, 18-12 (nuit) : 10 retenues sur 11. Toutes sur la grille de 32 × 32 et dans la palette. Converties par
`scripts/mistral-pictures.py`, notées par `scripts/mistral-grand-pars.ts --from` (règle Bascule) : par 13 à 33.
Écartées : L’artichaut (écart 1 < 3). Les retenues sont dans
`src/games/mistral/images-codex.json`, leurs sources dans `art/mistral/codex-lot-2/`. Feuille : `shots/mistral-grand/codex-lot-2.png`.
