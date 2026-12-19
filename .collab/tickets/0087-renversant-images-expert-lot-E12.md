---
id: 0087
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0087/]
---

# Renversant : images, niveaux experts (101 à 200), lot E12

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0087/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-epicerie.png | les rayons d'une épicerie avec boîtes, bocaux et fruits | blanc de chaux |
| 02-fleuriste.png | la devanture d'un fleuriste avec des seaux de fleurs de toutes les couleurs | bleu ciel |
| 03-vitraux-eglise.png | une petite chapelle de pierre avec un vitrail de couleurs et un clocher | bleu ciel |
| 04-roulotte.png | une roulotte de bois peinte de motifs, roues rouges | sauge |
| 05-cerfs-volants.png | plusieurs cerfs-volants de formes et couleurs différentes dans le ciel | bleu ciel |
| 06-voiliers-regate.png | une régate : plusieurs voiliers aux voiles de couleurs sur la mer | bleu ciel |
| 07-jardin-japonais.png | un jardin avec un petit pont rouge, un bassin, des carpes et des érables | sauge |
| 08-ville-nuit.png | des immeubles la nuit aux fenêtres allumées de couleurs | ardoise |
| 09-carrousel-chevaux.png | trois chevaux de bois décorés de selles et rubans | vieux rose |
| 10-serre-papillons.png | plusieurs papillons aux ailes à motifs différents parmi des fleurs | blanc de chaux |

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
- 10 fichiers PNG dans `.collab/out/0087/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 15:05 (via codex-agent.mjs)

Lot E12 terminé. Les 10 images ont été générées et vérifiées en 32 × 32, puis agrandies sans interpolation. Chacune utilise exactement 8 couleurs de la palette imposée, sans transparence. Les détails des chevaux restent plus stylisés à cette résolution.

### Fichiers écrits

- `.collab/out/0087/01-epicerie.png` — 1024 × 1024 px
- `.collab/out/0087/02-fleuriste.png` — 1024 × 1024 px
- `.collab/out/0087/03-vitraux-eglise.png` — 1024 × 1024 px
- `.collab/out/0087/04-roulotte.png` — 1024 × 1024 px
- `.collab/out/0087/05-cerfs-volants.png` — 1024 × 1024 px
- `.collab/out/0087/06-voiliers-regate.png` — 1024 × 1024 px
- `.collab/out/0087/07-jardin-japonais.png` — 1024 × 1024 px
- `.collab/out/0087/08-ville-nuit.png` — 1024 × 1024 px
- `.collab/out/0087/09-carrousel-chevaux.png` — 1024 × 1024 px
- `.collab/out/0087/10-serre-papillons.png` — 1024 × 1024 px
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 6 retenues sur 10, par 47 à 56 (règle Bascule). Niveaux experts (101-200) : L'épicerie, Le fleuriste, La chapelle, La roulotte, Les cerfs-volants, La régate. Nettoyées (un cube sans voisin de sa couleur prend celle de ses voisins, deux passes) : Le fleuriste (par 63 → 50), La chapelle (par 62 → 51), La roulotte (par 62 → 53). Écartées : Le jardin zen (mouchetée, illisible à 32 × 32), La ville la nuit (mouchetée, illisible à 32 × 32), Les chevaux de bois (mouchetée, illisible à 32 × 32), Les papillons (mouchetée, illisible à 32 × 32). Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-12/`.
