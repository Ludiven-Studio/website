---
id: 0091
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0091/]
---

# Renversant : images, niveaux experts (101 à 200), lot E16

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0091/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-facades-port.png | les façades colorées d'un port de pêche, beaucoup de fenêtres à volets, des barques devant | bleu ciel |
| 02-immeuble.png | un immeuble de ville de cinq étages, balcons en fer, volets de couleurs, boutiques au rez-de-chaussée | bleu ciel |
| 03-hameau.png | un hameau de maisons de pierre aux toits de tuiles serrés sur une colline, un clocher | bleu ciel |
| 04-place-marche.png | une place un jour de marché : étals sous des parasols rayés de couleurs, façades à volets derrière | bleu ciel |
| 05-quai-gare.png | un quai de gare avec un train de voyageurs aux nombreuses fenêtres, une horloge et une marquise | bleu ciel |
| 06-immeubles-ville.png | des immeubles de ville de couleurs aux nombreuses fenêtres, un tramway devant | bleu ciel |
| 07-rue-pavee.png | une rue pavée de boutiques aux stores rayés de couleurs, des réverbères | bleu ciel |
| 08-port-plaisance.png | un port de plaisance : voiliers et bateaux de couleurs amarrés au ponton, maisons derrière | bleu ciel |
| 09-funiculaire.png | un funiculaire rouge qui monte une colline couverte de maisons aux toits de couleurs | bleu ciel |
| 10-ville-fortifiee.png | une ville fortifiée : remparts, tours, maisons et clocher derrière | bleu ciel |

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
- **8 couleurs, fond compris.**
- Ce sont les images des **niveaux experts** : une scène **dense qui remplit le cadre**, faite de formes nettes
  (bâtiments, toits, fenêtres, volets, stores rayés, véhicules). **Beaucoup d'éléments répétés** : des dizaines de
  fenêtres, de volets, de rayures ou de véhicules, dans plusieurs couleurs qui alternent d'un bout à l'autre de l'image.
- **Aucun mouchetis** : chaque zone de couleur fait au moins 2 × 2 pixels ; pas de pointillés, pas de feuillage en
  confettis, pas de semis de petites fleurs, pas de motif d'un pixel. Un arbre est une boule pleine, l'eau une ou deux
  bandes de couleur. Le ciel en aplat plein, sans dégradé.
- Pas de transparence, pas de cadre, pas de bord blanc. Malgré la richesse, la scène reste lisible d'un coup d'œil.

## Contexte
Rien à lire dans le dépôt : tout est dans ce ticket.

## Critères d'acceptation
- 10 fichiers PNG dans `.collab/out/0091/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 15:40 (via codex-agent.mjs)

Lot E16 terminé. Les 10 scènes originales ont été dessinées sur une grille de 32 × 32 pixels, avec exactement 8 couleurs de la palette imposée par image, puis agrandies sans interpolation. Les miniatures ont été contrôlées visuellement.

**Fichiers écrits**

- `.collab/out/0091/01-facades-port.png` — 1024 × 1024 px
- `.collab/out/0091/02-immeuble.png` — 1024 × 1024 px
- `.collab/out/0091/03-hameau.png` — 1024 × 1024 px
- `.collab/out/0091/04-place-marche.png` — 1024 × 1024 px
- `.collab/out/0091/05-quai-gare.png` — 1024 × 1024 px
- `.collab/out/0091/06-immeubles-ville.png` — 1024 × 1024 px
- `.collab/out/0091/07-rue-pavee.png` — 1024 × 1024 px
- `.collab/out/0091/08-port-plaisance.png` — 1024 × 1024 px
- `.collab/out/0091/09-funiculaire.png` — 1024 × 1024 px
- `.collab/out/0091/10-ville-fortifiee.png` — 1024 × 1024 px
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 6 retenues sur 10, par 35 à 45 (règle Bascule). Niveaux experts (101-200) : Les façades du port, L'immeuble, Le hameau, Le jour de marché, Les immeubles, Le funiculaire. Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : Les façades du port (vieux rose → lavande), L'immeuble (vieux rose → lavande), Le hameau (vieux rose → lavande), Le jour de marché (bleu ciel → lavande), Les immeubles (vieux rose → lavande), Le funiculaire (vieux rose → lavande). Écartées : Le quai de la gare (par 28 : trop courte pour l'expert), La rue pavée (par 26 : trop courte pour l'expert), Le port de plaisance (par 29 : trop courte pour l'expert), La ville fortifiée (par 25 : trop courte pour l'expert). Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-16/`.
