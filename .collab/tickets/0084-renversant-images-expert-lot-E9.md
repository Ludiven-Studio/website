---
id: 0084
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0084/]
---

# Renversant : images, niveaux experts (101 à 200), lot E9

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0084/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-montagne-lac.png | des montagnes enneigées, un lac, des sapins et un chalet | bleu ciel |
| 02-village-neige.png | un village sous la neige, toits blancs, fenêtres éclairées, sapins | bleu de Prusse |
| 03-foret-automne.png | une forêt d'automne, arbres rouges, orange et jaunes, un chemin | bleu ciel |
| 04-coucher-soleil.png | un coucher de soleil sur la mer, bandes de nuages, un voilier | orange |
| 05-orage.png | un orage sur des champs, nuages sombres, un éclair et une ferme | pierre |
| 06-prairie-papillons.png | une prairie fleurie avec des papillons et des collines | bleu ciel |
| 07-desert.png | un désert de rochers rouges en tables avec des cactus | bleu ciel |
| 08-rizieres.png | des rizières en terrasses vertes sur une colline, un petit toit | bleu ciel |
| 09-cascade.png | une cascade dans la jungle, rochers, plantes et fleurs | sauge |
| 10-village-nuit.png | un village la nuit, fenêtres allumées, lune et étoiles | ardoise |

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
- 10 fichiers PNG dans `.collab/out/0084/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 15:03 (via codex-agent.mjs)

Lot E9 terminé. Les 10 scènes originales ont été générées une seule fois chacune, puis ajustées sur une grille de 32 × 32 pixels et contrôlées à cette résolution. Chaque PNG est opaque, agrandi sans interpolation et utilise exactement 8 couleurs de la palette imposée.

### Fichiers écrits

- `.collab/out/0084/01-montagne-lac.png` — 1024 × 1024 px
- `.collab/out/0084/02-village-neige.png` — 1024 × 1024 px
- `.collab/out/0084/03-foret-automne.png` — 1024 × 1024 px
- `.collab/out/0084/04-coucher-soleil.png` — 1024 × 1024 px
- `.collab/out/0084/05-orage.png` — 1024 × 1024 px
- `.collab/out/0084/06-prairie-papillons.png` — 1024 × 1024 px
- `.collab/out/0084/07-desert.png` — 1024 × 1024 px
- `.collab/out/0084/08-rizieres.png` — 1024 × 1024 px
- `.collab/out/0084/09-cascade.png` — 1024 × 1024 px
- `.collab/out/0084/10-village-nuit.png` — 1024 × 1024 px
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 5 retenues sur 10, par 43 à 58 (règle Bascule). Niveaux experts (101-200) : Le lac de montagne, Le coucher de soleil, L'orage, Le désert, Les rizières. Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : Les rizières (terre cuite → rouge garance). Écartées : Le village sous la neige (mouchetée, illisible à 32 × 32), La forêt d'automne (mouchetée, illisible à 32 × 32), La prairie (mouchetée, illisible à 32 × 32), La cascade (mouchetée, illisible à 32 × 32), Le village la nuit (mouchetée, illisible à 32 × 32). Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-9/`.
