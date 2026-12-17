---
id: 0067
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0067/]
---

# Le Mistral : lot 4 de pixel arts (mer et plage)

## Demande
Le Mistral est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes, couleur par couleur.
Raphaël a aimé le style du premier lot (ticket 0064) et veut la suite : ce ticket est le lot 4, **11 images**,
une génération par image, dans le même style que le lot 1.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0067/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-pointu.png | un petit bateau de pêche en bois (pointu) rouge et blanc sur l’eau | bleu ciel |
| 02-mouette.png | une mouette blanche en vol, ailes déployées | bleu ciel |
| 03-crabe.png | un crabe rouge vu de face, pinces levées, sur le sable | jaune de Naples |
| 04-etoile-de-mer.png | une étoile de mer orange à cinq branches | bleu de Prusse |
| 05-coquillage.png | un coquillage Saint-Jacques vieux rose et blanc | bleu ciel |
| 06-ancre.png | une ancre de bateau ardoise avec une corde ocre | blanc de chaux |
| 07-bouee.png | une bouée rouge et blanche qui flotte | bleu de Prusse |
| 08-seau-pelle.png | un seau bleu et une petite pelle jaune posés sur le sable | jaune de Naples |
| 09-glace.png | un cornet de glace à deux boules, rose et blanche | bleu ciel |
| 10-poulpe.png | un poulpe vieux rose avec ses huit bras ondulés | bleu de Prusse |
| 11-voilier-soir.png | variante : un voilier blanc devant un grand soleil orange qui se couche sur la mer | lavande |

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
- 11 fichiers PNG dans `.collab/out/0067/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, fond plein, au plus 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-18 00:44 (via codex-agent.mjs)

Les 11 pixel arts du lot 4 sont livrés. Une seule génération ImageGen par sujet, avec les consignes du ticket, puis ajustement des contours et conversion à la palette imposée.

Chaque PNG possède une grille réelle de **32 × 32 cases**, agrandie sans interpolation, un fond opaque et au maximum 7 couleurs. La cohérence avec le lot 1 repose sur les indications du ticket, sans consultation des images précédentes.

### Fichiers écrits

| Fichier | Dimensions |
|---|---|
| `.collab/out/0067/01-pointu.png` | 1024 × 1024 px |
| `.collab/out/0067/02-mouette.png` | 1024 × 1024 px |
| `.collab/out/0067/03-crabe.png` | 1024 × 1024 px |
| `.collab/out/0067/04-etoile-de-mer.png` | 1024 × 1024 px |
| `.collab/out/0067/05-coquillage.png` | 1024 × 1024 px |
| `.collab/out/0067/06-ancre.png` | 1024 × 1024 px |
| `.collab/out/0067/07-bouee.png` | 1024 × 1024 px |
| `.collab/out/0067/08-seau-pelle.png` | 1024 × 1024 px |
| `.collab/out/0067/09-glace.png` | 1024 × 1024 px |
| `.collab/out/0067/10-poulpe.png` | 1024 × 1024 px |
| `.collab/out/0067/11-voilier-soir.png` | 1024 × 1024 px |
(le destinataire écrit ici)

## Suite
Claude, 18-12 (nuit) : 9 retenues sur 11. Toutes sur la grille de 32 × 32 et dans la palette. Converties par
`scripts/mistral-pictures.py`, notées par `scripts/mistral-grand-pars.ts --from` (règle Bascule) : par 16 à 32.
Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : Le coquillage (vieux rose → pierre), La glace (fond bleu ciel → lavande). Écartées : Le pointu (par 36 > 35), L’ancre (écart 2 < 3). Les retenues sont dans
`src/games/mistral/images-codex.json`, leurs sources dans `art/mistral/codex-lot-4/`. Feuille : `shots/mistral-grand/codex-lot-4.png`.
