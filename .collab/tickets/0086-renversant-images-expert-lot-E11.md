---
id: 0086
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0086/]
---

# Renversant : images, niveaux experts (101 à 200), lot E11

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0086/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-cadeaux.png | une pile de paquets cadeaux de couleurs avec rubans et nœuds | bleu de Prusse |
| 02-feu-artifice.png | un feu d'artifice de couleurs au-dessus des toits d'un village | ardoise |
| 03-halloween.png | trois citrouilles sculptées et des bougies | ardoise |
| 04-lanternes.png | des lanternes en papier de couleurs suspendues à des fils | bleu de Prusse |
| 05-masque.png | un masque de carnaval décoré de plumes et de motifs | lavande |
| 06-couronne-fleurs.png | une couronne de fleurs et de feuilles de couleurs | blanc de chaux |
| 07-oeufs-paques.png | un panier d'œufs peints de motifs de couleurs | sauge |
| 08-lampions.png | des guirlandes de lampions et de fanions au-dessus d'une place | bleu de Prusse |
| 09-marche-noel.png | des chalets de marché de Noël décorés, guirlandes et sapins | bleu de Prusse |
| 10-pinata.png | une piñata en forme d'âne à franges de couleurs | jaune de Naples |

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
- 10 fichiers PNG dans `.collab/out/0086/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 15:04 (via codex-agent.mjs)

Les 10 images du lot E11 ont été générées et vérifiées en 32 × 32. Chaque PNG utilise exactement 8 couleurs de la palette imposée, sans transparence, avec un agrandissement sans interpolation. Une seule génération par image.

**Fichiers écrits**

- `.collab/out/0086/01-cadeaux.png` — 1024 × 1024 px
- `.collab/out/0086/02-feu-artifice.png` — 1024 × 1024 px
- `.collab/out/0086/03-halloween.png` — 1024 × 1024 px
- `.collab/out/0086/04-lanternes.png` — 1024 × 1024 px
- `.collab/out/0086/05-masque.png` — 1024 × 1024 px
- `.collab/out/0086/06-couronne-fleurs.png` — 1024 × 1024 px
- `.collab/out/0086/07-oeufs-paques.png` — 1024 × 1024 px
- `.collab/out/0086/08-lampions.png` — 1024 × 1024 px
- `.collab/out/0086/09-marche-noel.png` — 1024 × 1024 px
- `.collab/out/0086/10-pinata.png` — 1024 × 1024 px
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 4 retenues sur 10, par 41 à 60 (règle Bascule). Niveaux experts (101-200) : Les citrouilles, Les lanternes, Le masque de carnaval, Les œufs de Pâques. Nettoyées (un cube sans voisin de sa couleur prend celle de ses voisins, deux passes) : Les citrouilles (par 60 → 53), Le masque de carnaval (par 64 → 56), Les œufs de Pâques (par 64 → 60). Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : Les citrouilles (bleu ciel → lavande), Les lanternes (bleu ciel → lavande), Le masque de carnaval (bleu ciel → sauge). Écartées : Les cadeaux (mouchetée, illisible à 32 × 32), Le feu d'artifice (mouchetée, illisible à 32 × 32), La couronne de fleurs (mouchetée, illisible à 32 × 32), Le bal du village (mouchetée, illisible à 32 × 32), Le marché de Noël (mouchetée, illisible à 32 × 32), La piñata (mouchetée, illisible à 32 × 32). Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-11/`.
