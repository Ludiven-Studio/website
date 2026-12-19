---
id: 0076
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0076/]
---

# Renversant : images, niveaux experts (101 à 200), lot E1

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0076/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-place-village.png | une place de village : fontaine, platane, façades aux volets colorés | bleu ciel |
| 02-marche-provencal.png | un étal de marché sous un auvent rayé, cagettes de fruits et légumes de couleurs | bleu ciel |
| 03-terrasse-cafe.png | une terrasse : tables rondes, chaises, parasol rayé, façade avec fenêtres | bleu ciel |
| 04-mas-lavande.png | un mas aux volets bleus, des rangs de lavande devant, deux cyprès, le soleil | bleu ciel |
| 05-port-peche.png | un petit port : trois barques de couleurs différentes, maisons colorées sur le quai | bleu ciel |
| 06-partie-petanque.png | deux joueurs de pétanque sous les platanes, des boules et un cochonnet sur le sable | bleu ciel |
| 07-village-perche.png | un village perché sur une colline : maisons serrées, toits de tuiles, un clocher | bleu ciel |
| 08-fenetre-geraniums.png | une fenêtre aux volets bleus ouverts, avec des pots de géraniums rouges sur le rebord, mur de pierres | blanc de chaux |
| 09-boulangerie.png | la vitrine d'une boulangerie vue de face, pleine de pains, croissants et tartes, store rayé | jaune de Naples |
| 10-pique-nique.png | une nappe à carreaux dans l'herbe avec un panier, des fruits, une bouteille et du pain | sauge |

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
- 10 fichiers PNG dans `.collab/out/0076/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 14:51 (via codex-agent.mjs)

Lot E1 terminé. Les 10 scènes originales ont été dessinées sur une grille native de 32 × 32 pixels, puis agrandies sans interpolation. Chaque PNG est opaque et utilise exactement 8 couleurs de la palette imposée. Les 10 miniatures ont été contrôlées visuellement.

### Fichiers écrits

| Fichier | Dimensions |
|---|---|
| `.collab/out/0076/01-place-village.png` | 1024 × 1024 |
| `.collab/out/0076/02-marche-provencal.png` | 1024 × 1024 |
| `.collab/out/0076/03-terrasse-cafe.png` | 1024 × 1024 |
| `.collab/out/0076/04-mas-lavande.png` | 1024 × 1024 |
| `.collab/out/0076/05-port-peche.png` | 1024 × 1024 |
| `.collab/out/0076/06-partie-petanque.png` | 1024 × 1024 |
| `.collab/out/0076/07-village-perche.png` | 1024 × 1024 |
| `.collab/out/0076/08-fenetre-geraniums.png` | 1024 × 1024 |
| `.collab/out/0076/09-boulangerie.png` | 1024 × 1024 |
| `.collab/out/0076/10-pique-nique.png` | 1024 × 1024 |
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 10 retenues sur 10, par 44 à 61 (règle Bascule). Niveaux experts (101-200) : La place du village, Le marché provençal, La terrasse de café, Le mas et la lavande, Le port de pêche, La partie de pétanque, Le village perché, La fenêtre fleurie, La boulangerie, Le pique-nique. Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-1/`.
