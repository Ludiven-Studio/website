---
id: 0090
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0090/]
---

# Renversant : images, niveaux experts (101 à 200), lot E15

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0090/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-viaduc.png | un train qui passe sur un viaduc de pierre à arches au-dessus d'une vallée verte | bleu ciel |
| 02-pont-suspendu.png | un grand pont suspendu rouge au-dessus de la mer, deux voiliers | bleu ciel |
| 03-aerodrome.png | un petit aérodrome : deux avions de couleurs, une tour de contrôle, une manche à air | bleu ciel |
| 04-arret-bus.png | un autobus vert à un arrêt couvert, des passants avec des parapluies de couleurs | pierre |
| 05-camping.png | une caravane ronde et une tente rayée au camping, une table pliante | bleu ciel |
| 06-cirque.png | un chapiteau de cirque rayé rouge et blanc avec des fanions et une roulotte | bleu ciel |
| 07-port-grues.png | un port : grues, conteneurs de couleurs empilés, un cargo | bleu ciel |
| 08-pas-de-tir.png | une fusée blanche sur son pas de tir, à côté de sa tour de lancement en treillis | bleu ciel |
| 09-tracteur-champ.png | un tracteur dans un champ labouré en bandes, une ferme au loin | bleu ciel |
| 10-marche-couvert.png | des étals de fleurs en seaux sous des parasols de couleurs, devant des façades | bleu ciel |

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
- **7 ou 8 couleurs, fond compris.**
- Ce sont les images des **niveaux experts** : une scène **qui remplit le cadre**, faite de formes nettes et grandes
  (bâtiments, toits, fenêtres, volets, stores rayés, véhicules). La difficulté vient de couleurs qui **se répètent à
  plusieurs endroits** de l'image (les fenêtres, les volets, les rayures), jamais du bruit.
- **Aucun mouchetis** : chaque zone de couleur fait au moins 2 × 2 pixels ; pas de pointillés, pas de feuillage en
  confettis, pas de semis de petites fleurs, pas de motif d'un pixel. Un arbre est une boule pleine, l'eau une ou deux
  bandes de couleur. Le ciel en aplat plein, sans dégradé.
- Pas de transparence, pas de cadre, pas de bord blanc. Malgré la richesse, la scène reste lisible d'un coup d'œil.

## Contexte
Rien à lire dans le dépôt : tout est dans ce ticket.

## Critères d'acceptation
- 10 fichiers PNG dans `.collab/out/0090/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 15:15 (via codex-agent.mjs)

Lot E15 terminé. Les 10 scènes originales ont été dessinées directement sur une grille de 32 × 32 pixels, puis agrandies sans interpolation. Chaque image utilise exactement 8 couleurs de la palette imposée, sans transparence.

Lisibilité vérifiée en miniature. Quelques éléments fins, notamment les câbles et les mâts, utilisent des traits d’un pixel.

### Fichiers écrits

| Fichier | Dimensions |
|---|---|
| `.collab/out/0090/01-viaduc.png` | 1024 × 1024 |
| `.collab/out/0090/02-pont-suspendu.png` | 1024 × 1024 |
| `.collab/out/0090/03-aerodrome.png` | 1024 × 1024 |
| `.collab/out/0090/04-arret-bus.png` | 1024 × 1024 |
| `.collab/out/0090/05-camping.png` | 1024 × 1024 |
| `.collab/out/0090/06-cirque.png` | 1024 × 1024 |
| `.collab/out/0090/07-port-grues.png` | 1024 × 1024 |
| `.collab/out/0090/08-pas-de-tir.png` | 1024 × 1024 |
| `.collab/out/0090/09-tracteur-champ.png` | 1024 × 1024 |
| `.collab/out/0090/10-marche-couvert.png` | 1024 × 1024 |
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 4 retenues sur 10, par 30 à 38 (règle Bascule). Niveaux experts (101-200) : Le viaduc, Le pont suspendu, L'arrêt de bus, Le marché aux fleurs. Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : Le marché aux fleurs (vieux rose → lavande). Écartées : L'aérodrome (par 27 : trop courte pour l'expert), Le camping (par 29 : trop courte pour l'expert), Le cirque (par 29 : trop courte pour l'expert), Le port de commerce (par 20 : trop courte pour l'expert), Le pas de tir (par 20 : trop courte pour l'expert), Le tracteur (par 28 : trop courte pour l'expert). Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-15/`.
