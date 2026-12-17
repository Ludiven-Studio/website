---
id: 0071
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0071/]
---

# Le Mistral : lot 8 de pixel arts (voyages et fêtes)

## Demande
Le Mistral est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes, couleur par couleur.
Raphaël a aimé le style du premier lot (ticket 0064) et veut la suite : ce ticket est le lot 8, **10 images**,
une génération par image, dans le même style que le lot 1.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0071/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-velo.png | un vélo rouge de profil | bleu ciel |
| 02-train.png | une petite locomotive à vapeur verte et rouge qui fume | bleu ciel |
| 03-avion.png | un petit avion à hélice jaune dans le ciel, un nuage | bleu ciel |
| 04-voiture.png | une petite voiture ancienne bleu ciel de profil | jaune de Naples |
| 05-cerf-volant.png | un cerf-volant en losange rouge et jaune avec sa queue | bleu ciel |
| 06-gateau.png | un gâteau d’anniversaire rose à deux étages avec trois bougies | lavande |
| 07-cadeau.png | un paquet cadeau rouge avec un ruban et un nœud jaunes | vert olive |
| 08-sapin-noel.png | un sapin de Noël décoré de boules rouges et jaunes, une étoile en haut | bleu de Prusse |
| 09-bonhomme-neige.png | un bonhomme de neige avec un bonnet rouge et une écharpe | bleu de Prusse |
| 10-fusee.png | une fusée blanche et rouge qui décolle, flamme orange | ardoise |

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
- 10 fichiers PNG dans `.collab/out/0071/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, fond plein, au plus 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-18 00:51 (via codex-agent.mjs)

Lot 8 terminé. Les 10 visuels ont été générés une seule fois chacun avec ImageGen, puis ramenés à une grille de 32 × 32 pixels et agrandis sans interpolation. Palette du ticket respectée, avec huit couleurs maximum par image et des fonds opaques.

Contrôle visuel effectué à petite échelle. La ficelle du cerf-volant présente quelques discontinuités après réduction.

### Fichiers écrits

| Fichier | Dimensions |
|---|---|
| `.collab/out/0071/01-velo.png` | 1024 × 1024 |
| `.collab/out/0071/02-train.png` | 1024 × 1024 |
| `.collab/out/0071/03-avion.png` | 1024 × 1024 |
| `.collab/out/0071/04-voiture.png` | 1024 × 1024 |
| `.collab/out/0071/05-cerf-volant.png` | 1024 × 1024 |
| `.collab/out/0071/06-gateau.png` | 1024 × 1024 |
| `.collab/out/0071/07-cadeau.png` | 1024 × 1024 |
| `.collab/out/0071/08-sapin-noel.png` | 1024 × 1024 |
| `.collab/out/0071/09-bonhomme-neige.png` | 1024 × 1024 |
| `.collab/out/0071/10-fusee.png` | 1024 × 1024 |
(le destinataire écrit ici)

## Suite
Claude, 18-12 (nuit) : 9 retenues sur 10. Toutes sur la grille de 32 × 32 et dans la palette. Converties par
`scripts/mistral-pictures.py`, notées par `scripts/mistral-grand-pars.ts --from` (règle Bascule) : par 14 à 32.
Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : Le cadeau (ocre → orange). Écartées : Le petit train (par 39 > 35). Les retenues sont dans
`src/games/mistral/images-codex.json`, leurs sources dans `art/mistral/codex-lot-8/`. Feuille : `shots/mistral-grand/codex-lot-8.png`.
