---
id: 0078
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0078/]
---

# Renversant : images, niveaux experts (101 à 200), lot E3

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0078/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-potager.png | un potager : rangs de salades, carottes et tomates, un épouvantail | bleu ciel |
| 02-bouquet.png | un bouquet de fleurs variées (rouges, jaunes, roses, bleues) dans un vase | blanc de chaux |
| 03-etang.png | un étang avec des nénuphars, une grenouille, une libellule et des roseaux | sauge |
| 04-pommier.png | un pommier chargé de pommes rouges, une échelle en bois et un panier | bleu ciel |
| 05-jardinage.png | une brouette, des pots de fleurs, un arrosoir et des outils de jardin | sauge |
| 06-ruche.png | une ruche en paille, des abeilles et des fleurs autour | bleu ciel |
| 07-sous-bois.png | un sous-bois avec des champignons, des fougères, des feuilles et un hérisson | vert olive |
| 08-serre.png | une serre vitrée pleine de plantes en pots | bleu ciel |
| 09-cerisier.png | un cerisier en fleurs roses au-dessus d'un banc | bleu ciel |
| 10-massif-fleurs.png | un massif de fleurs de toutes les couleurs devant une palissade | bleu ciel |

## Contraintes de style (importantes : l'image sera réduite à 32 × 32)
- **Du vrai pixel art sur une grille de 32 × 32 pixels**, chaque pixel dessiné comme un gros carré net, agrandi sans
  interpolation. Aplats de couleur, aucun dégradé, aucun anticrénelage, aucun flou, aucune texture fine, aucun bruit.
- Couleurs prises **uniquement** dans cette palette : rouge garance #7b0c03, terre cuite #c1542e, orange #e6933d, ocre #94780a, jaune de Naples #fada68, sauge #abcb97, vert olive #638862, bleu ciel #a0c8da, bleu de Prusse #355f86, lavande #8f84bf, vieux rose #dfa2b3, blanc de chaux #f8f4e8, pierre #898488, ardoise #2c2a3e, noyer #6a5544, cyprès #23372d.
- Dans une même image, évite de mettre côte à côte deux couleurs proches de la palette (sauge et bleu ciel, vert olive
  et pierre, ardoise et cyprès, terre cuite et orange) : le joueur doit les distinguer d'un coup d'œil.
- Contours sombres permis mais d'un seul pixel, dans une couleur de la palette.
- Dessins **originaux et génériques** : aucun personnage connu, aucune marque, rien qui imite un jeu ou une œuvre
  existante. Aucun texte, aucune lettre, aucun chiffre, aucune signature, aucun filigrane.
- **Vérifie chaque image réduite à 32 × 32** avant de la rendre : le sujet doit se reconnaître d'un coup d'œil. Une
  image qui ne se lit pas bien à cette taille se refait (une seconde génération au plus).
- **8 couleurs, fond compris** (pas moins de 7).
- Ce sont les images des **niveaux experts** : une scène ou une composition **riche qui remplit tout le cadre**,
  plusieurs objets, des motifs (rayures, carreaux, tuiles, fenêtres, pois), beaucoup de petites zones de 2 à 5 pixels
  de couleurs différentes qui s'imbriquent et se répètent à plusieurs endroits de l'image. Peu de grands aplats : la
  couleur de fond indiquée (ciel, mur) n'en occupe qu'une partie, en aplat plein, sans dégradé.
- Pas de transparence, pas de cadre, pas de bord blanc. Malgré la richesse, la scène reste lisible d'un coup d'œil.

## Contexte
Rien à lire dans le dépôt : tout est dans ce ticket.

## Critères d'acceptation
- 10 fichiers PNG dans `.collab/out/0078/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 14:56 (via codex-agent.mjs)

Lot E3 terminé. Les 10 images ont été générées, réduites et contrôlées visuellement sur une grille de 32 × 32 pixels, puis agrandies sans interpolation. Chacune utilise exactement 8 couleurs de la palette imposée, sans transparence. Quelques détails ont été corrigés pixel par pixel pour préserver leur lisibilité.

### Fichiers écrits

- `.collab/out/0078/01-potager.png` — 1024 × 1024 px
- `.collab/out/0078/02-bouquet.png` — 1024 × 1024 px
- `.collab/out/0078/03-etang.png` — 1024 × 1024 px
- `.collab/out/0078/04-pommier.png` — 1024 × 1024 px
- `.collab/out/0078/05-jardinage.png` — 1024 × 1024 px
- `.collab/out/0078/06-ruche.png` — 1024 × 1024 px
- `.collab/out/0078/07-sous-bois.png` — 1024 × 1024 px
- `.collab/out/0078/08-serre.png` — 1024 × 1024 px
- `.collab/out/0078/09-cerisier.png` — 1024 × 1024 px
- `.collab/out/0078/10-massif-fleurs.png` — 1024 × 1024 px
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 3 retenues sur 10, par 42 à 56 (règle Bascule). Niveaux experts (101-200) : Le pommier, Le jardinage, Le cerisier en fleurs. Nettoyées (un cube sans voisin de sa couleur prend celle de ses voisins, deux passes) : Le pommier (par 75 → 56), Le cerisier en fleurs (par 67 → 42). Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : Le cerisier en fleurs (vieux rose → lavande). Écartées : Le potager (mouchetée, illisible à 32 × 32), Le bouquet (mouchetée, illisible à 32 × 32), L'étang (mouchetée, illisible à 32 × 32), La ruche (mouchetée, illisible à 32 × 32), Le sous-bois (mouchetée, illisible à 32 × 32), La serre (mouchetée, illisible à 32 × 32), Le massif de fleurs (mouchetée, illisible à 32 × 32). Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-3/`.
