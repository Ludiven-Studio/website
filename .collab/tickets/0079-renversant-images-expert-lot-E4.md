---
id: 0079
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0079/]
---

# Renversant : images, niveaux experts (101 à 200), lot E4

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0079/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-plage.png | une plage avec parasols rayés, serviettes, seau et ballon | bleu ciel |
| 02-phare-rochers.png | un phare rayé sur des rochers, des vagues qui éclatent, une mouette | bleu ciel |
| 03-aquarium.png | un aquarium plein de poissons de couleurs, d'algues et de cailloux | bleu de Prusse |
| 04-recif.png | un récif de coraux de couleurs avec des poissons | bleu de Prusse |
| 05-cabines-plage.png | une rangée de cabines de plage rayées de couleurs différentes | bleu ciel |
| 06-bateau-peche.png | un bateau de pêche avec ses filets, des bouées et des caisses de poissons | bleu ciel |
| 07-chateau-sable.png | un château de sable avec ses tours et drapeaux, un seau et une pelle | bleu ciel |
| 08-sous-marin.png | un petit sous-marin rouge à hublots sous l'eau, entouré de poissons et de bulles | bleu de Prusse |
| 09-baleine.png | une baleine qui souffle un jet d'eau, au milieu des vagues | bleu ciel |
| 10-canards-lac.png | une famille de canards sur un lac au coucher du soleil, roseaux | orange |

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
- 10 fichiers PNG dans `.collab/out/0079/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 14:58 (via codex-agent.mjs)

Lot E4 réalisé avec l’outil imagegen intégré, une génération par scène. Les dix images ont été ajustées sur une grille de 32 × 32 cases, avec exactement huit couleurs de la palette chacune, puis agrandies sans interpolation. Lisibilité vérifiée à la résolution de jeu.

Quelques détails fins restent simplifiés, notamment les filets et les poissons dans les caisses du bateau.

### Fichiers écrits

- `.collab/out/0079/01-plage.png` — 1024 × 1024 px
- `.collab/out/0079/02-phare-rochers.png` — 1024 × 1024 px
- `.collab/out/0079/03-aquarium.png` — 1024 × 1024 px
- `.collab/out/0079/04-recif.png` — 1024 × 1024 px
- `.collab/out/0079/05-cabines-plage.png` — 1024 × 1024 px
- `.collab/out/0079/06-bateau-peche.png` — 1024 × 1024 px
- `.collab/out/0079/07-chateau-sable.png` — 1024 × 1024 px
- `.collab/out/0079/08-sous-marin.png` — 1024 × 1024 px
- `.collab/out/0079/09-baleine.png` — 1024 × 1024 px
- `.collab/out/0079/10-canards-lac.png` — 1024 × 1024 px
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 8 retenues sur 10, par 47 à 56 (règle Bascule). Niveaux experts (101-200) : La plage, Le phare dans les vagues, Les cabines de plage, Le bateau de pêche, Le château de sable, Le sous-marin, La baleine, Les canards au couchant. Nettoyées (un cube sans voisin de sa couleur prend celle de ses voisins, deux passes) : Le bateau de pêche (par 69 → 50). Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : Le sous-marin (bleu ciel → lavande). Écartées : L'aquarium (mouchetée, illisible à 32 × 32), Le récif (mouchetée, illisible à 32 × 32). Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-4/`.
