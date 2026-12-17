---
id: 0070
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0070/]
---

# Le Mistral : lot 7 de pixel arts (Provence et marché)

## Demande
Le Mistral est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes, couleur par couleur.
Raphaël a aimé le style du premier lot (ticket 0064) et veut la suite : ce ticket est le lot 7, **11 images**,
une génération par image, dans le même style que le lot 1.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0070/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-baguette.png | une baguette de pain dorée en diagonale | vieux rose |
| 02-fromage.png | une meule de fromage jaune entamée, avec ses trous | bleu de Prusse |
| 03-miel.png | un pot de miel en verre plein de miel orange, une cuillère en bois | bleu ciel |
| 04-huile-olive.png | une bouteille d’huile d’olive verte avec quelques olives, sans étiquette écrite | blanc de chaux |
| 05-chapeau-paille.png | un chapeau de paille jaune avec un ruban rouge | bleu ciel |
| 06-fontaine.png | une fontaine de village en pierre avec un filet d’eau | bleu ciel |
| 07-cypres.png | deux cyprès sombres et une petite maison claire | jaune de Naples |
| 08-mas.png | variante de la maison : un mas provençal aux murs ocre et volets bleus, toit de tuiles | bleu ciel |
| 09-tournesols-vase.png | variante : trois tournesols dans un vase bleu | blanc de chaux |
| 10-trois-boules.png | variante : trois boules de pétanque grises et un petit cochonnet rouge sur le sable | jaune de Naples |
| 11-panier-marche.png | un panier de marché avec des poireaux, des tomates et une carotte | blanc de chaux |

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
- 11 fichiers PNG dans `.collab/out/0070/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, fond plein, au plus 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-18 00:52 (via codex-agent.mjs)

Lot 7 terminé. Les **11 PNG** ont été générés en une seule passe par sujet, puis ramenés à une grille exacte de 32 × 32 pixels et agrandis sans interpolation. Chaque image utilise entre 5 et 8 couleurs de la palette imposée, avec un fond opaque.

Le style suit les consignes du ticket, sans comparaison directe avec le lot 1.

### Fichiers écrits

| Fichier | Dimensions |
|---|---|
| `.collab/out/0070/01-baguette.png` | 1024 × 1024 px |
| `.collab/out/0070/02-fromage.png` | 1024 × 1024 px |
| `.collab/out/0070/03-miel.png` | 1024 × 1024 px |
| `.collab/out/0070/04-huile-olive.png` | 1024 × 1024 px |
| `.collab/out/0070/05-chapeau-paille.png` | 1024 × 1024 px |
| `.collab/out/0070/06-fontaine.png` | 1024 × 1024 px |
| `.collab/out/0070/07-cypres.png` | 1024 × 1024 px |
| `.collab/out/0070/08-mas.png` | 1024 × 1024 px |
| `.collab/out/0070/09-tournesols-vase.png` | 1024 × 1024 px |
| `.collab/out/0070/10-trois-boules.png` | 1024 × 1024 px |
| `.collab/out/0070/11-panier-marche.png` | 1024 × 1024 px |
(le destinataire écrit ici)

## Suite
Claude, 18-12 (nuit) : 10 retenues sur 11. Toutes sur la grille de 32 × 32 et dans la palette. Converties par
`scripts/mistral-pictures.py`, notées par `scripts/mistral-grand-pars.ts --from` (règle Bascule) : par 11 à 35.
Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : Le chapeau de paille (terre cuite → orange (4 cases)), Le mas (ocre → orange), Les trois boules (ocre → orange (2 cases)). Écartées : Le mas (par 48 > 35). Les retenues sont dans
`src/games/mistral/images-codex.json`, leurs sources dans `art/mistral/codex-lot-7/`. Feuille : `shots/mistral-grand/codex-lot-7.png`.
