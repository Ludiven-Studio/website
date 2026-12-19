---
id: 0081
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0081/]
---

# Renversant : images, niveaux experts (101 à 200), lot E6

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0081/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-rue-maisons.png | une rue de maisons colorées alignées, fenêtres et portes | bleu ciel |
| 02-tramway.png | un tramway jaune dans une rue avec des maisons | bleu ciel |
| 03-gare.png | une gare avec une horloge, un quai et un train à l'arrêt | bleu ciel |
| 04-montgolfieres.png | plusieurs montgolfières de couleurs au-dessus de champs en damier | bleu ciel |
| 05-camion-pompiers.png | un camion de pompiers rouge avec son échelle et ses gyrophares | bleu ciel |
| 06-car-jaune.png | un car jaune à fenêtres avec des passagers, sur une route | bleu ciel |
| 07-bateau-aubes.png | un bateau à aubes sur une rivière, cheminées et roue | bleu ciel |
| 08-manege.png | un manège de chevaux de bois avec son toit rayé | bleu de Prusse |
| 09-grande-roue.png | une grande roue de fête foraine avec ses nacelles de couleurs | bleu ciel |
| 10-fete-foraine.png | un stand de fête foraine avec des ballons, des lampions et des peluches | bleu de Prusse |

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
- 10 fichiers PNG dans `.collab/out/0081/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 14:57 (via codex-agent.mjs)

Lot E6 terminé. Les 10 images ont été générées et vérifiées en 32 × 32. Chaque PNG utilise exactement 8 couleurs de la palette imposée, sans transparence ni interpolation.

Les détails les plus fins, notamment les passagers et les peluches, restent stylisés à cette résolution.

### Fichiers écrits

| Fichier | Dimensions |
|---|---|
| `.collab/out/0081/01-rue-maisons.png` | 1024 × 1024 px |
| `.collab/out/0081/02-tramway.png` | 1024 × 1024 px |
| `.collab/out/0081/03-gare.png` | 1024 × 1024 px |
| `.collab/out/0081/04-montgolfieres.png` | 1024 × 1024 px |
| `.collab/out/0081/05-camion-pompiers.png` | 1024 × 1024 px |
| `.collab/out/0081/06-car-jaune.png` | 1024 × 1024 px |
| `.collab/out/0081/07-bateau-aubes.png` | 1024 × 1024 px |
| `.collab/out/0081/08-manege.png` | 1024 × 1024 px |
| `.collab/out/0081/09-grande-roue.png` | 1024 × 1024 px |
| `.collab/out/0081/10-fete-foraine.png` | 1024 × 1024 px |
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 10 retenues sur 10, par 41 à 59 (règle Bascule). Niveaux experts (101-200) : La rue colorée, Le tramway, La gare, Les montgolfières, Le camion de pompiers, Le car, Le bateau à aubes, Le manège, La grande roue, La fête foraine. Nettoyées (un cube sans voisin de sa couleur prend celle de ses voisins, deux passes) : La grande roue (par 67 → 59). Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : La rue colorée (vieux rose → lavande), Le manège (bleu ciel → lavande), La grande roue (vieux rose → lavande), La fête foraine (bleu ciel → lavande). Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-6/`.
