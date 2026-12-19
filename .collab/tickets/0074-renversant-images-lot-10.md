---
id: 0074
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0074/]
---

# Renversant : images, niveaux 1 à 100, lot 10

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket redessine des images qui se lisaient mal et en ajoute de nouvelles, dans le même style que le lot 1 (ticket 0064). **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0074/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-chat.png | un chat roux assis de face, queue enroulée autour des pattes, poitrail blanc, yeux verts, oreilles pointues | lavande |
| 02-cafe.png | une tasse de café blanche sur sa soucoupe, vue de trois quarts, café noyer, trois volutes de vapeur blanches | vieux rose |
| 03-poisson.png | un poisson tropical de profil, rayé orange et blanc, nageoires arrondies, au milieu d'algues vertes et de quelques bulles | bleu de Prusse |
| 04-boule-cochonnet.png | une grosse boule de pétanque en métal pierre avec deux stries courbes et un reflet, et un petit cochonnet rouge à côté, sur un sol de sable ocre | bleu ciel |
| 05-ananas.png | un ananas entier, écailles jaunes et orange en losanges, couronne de feuilles vertes en pointe | lavande |
| 06-bananes.png | trois bananes jaunes en grappe, bouts noyer | bleu de Prusse |
| 07-gland.png | un gros gland de chêne avec sa cupule écaillée noyer et une feuille de chêne verte | jaune de Naples |
| 08-pomme-de-pin.png | une pomme de pin dressée, écailles noyer et ocre en rangées | sauge |
| 09-trefle.png | un trèfle à quatre feuilles vert avec sa tige | blanc de chaux |
| 10-couronne.png | une couronne de roi dorée à cinq pointes, pierres rouges et bleues | bleu de Prusse |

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
- **Au plus 8 couleurs**, fond compris.
- **Fond plein**, d'une seule couleur, sur toute l'image : pas de transparence, pas de cadre, pas de bord blanc.
- Le sujet est centré, grand (environ 70 % de la hauteur), lisible en silhouette. Peu de très petits détails isolés.
- Formes simples et nettes : une silhouette claire vaut mieux que beaucoup de détails.

## Contexte
Rien à lire dans le dépôt : tout est dans ce ticket.

## Critères d'acceptation
- 10 fichiers PNG dans `.collab/out/0074/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, fond plein, au plus 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 14:51 (via codex-agent.mjs)

Les 10 images ont été créées et vérifiées à 32 × 32 pixels. Chaque PNG est opaque, agrandi sans interpolation et utilise entre 4 et 8 couleurs de la palette imposée, fond compris.

### Fichiers écrits

- `.collab/out/0074/01-chat.png` — 1024 × 1024 px
- `.collab/out/0074/02-cafe.png` — 1024 × 1024 px
- `.collab/out/0074/03-poisson.png` — 1024 × 1024 px
- `.collab/out/0074/04-boule-cochonnet.png` — 1024 × 1024 px
- `.collab/out/0074/05-ananas.png` — 1024 × 1024 px
- `.collab/out/0074/06-bananes.png` — 1024 × 1024 px
- `.collab/out/0074/07-gland.png` — 1024 × 1024 px
- `.collab/out/0074/08-pomme-de-pin.png` — 1024 × 1024 px
- `.collab/out/0074/09-trefle.png` — 1024 × 1024 px
- `.collab/out/0074/10-couronne.png` — 1024 × 1024 px
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 10 retenues sur 10, par 18 à 39 (règle Bascule). Niveaux 1-100 : Le chat, Le café, La boule et le cochonnet, L'ananas, Les bananes, Le gland, La pomme de pin, Le trèfle. Niveaux experts (101-200) : Le poisson, La couronne. Les retenues sont dans `src/games/mistral/images-codex.json` et `images-expert.json`, leurs sources dans `art/mistral/codex-lot-10/`.
