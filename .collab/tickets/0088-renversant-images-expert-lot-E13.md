---
id: 0088
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0088/]
---

# Renversant : images, niveaux experts (101 à 200), lot E13

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0088/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-pont-pierre.png | un pont de pierre à trois arches sur une rivière, des maisons de chaque côté | bleu ciel |
| 02-cabane-arbre.png | une cabane en planches dans un grand arbre, avec une échelle et un toit rouge | bleu ciel |
| 03-chalet.png | un chalet de montagne aux volets rouges et balcons de bois, des sapins, une montagne enneigée | bleu ciel |
| 04-eglise.png | une église de village avec son clocher et des maisons autour | bleu ciel |
| 05-halle.png | une halle de marché aux piliers de pierre et au grand toit de tuiles, étals colorés dessous | bleu ciel |
| 06-chateau-tours.png | un château aux tours rondes coiffées de toits pointus bleus, drapeaux, remparts | bleu ciel |
| 07-rue-commercante.png | une rue de boutiques aux stores rayés de couleurs différentes | bleu ciel |
| 08-peniche.png | une péniche colorée sur un canal, des pots de fleurs sur le pont, des maisons sur la rive | bleu ciel |
| 09-kiosque.png | un kiosque à musique rond au toit rayé dans un parc, deux arbres ronds | bleu ciel |
| 10-station-service.png | une station-service ancienne avec deux pompes, un auvent et une voiture | bleu ciel |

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
- 10 fichiers PNG dans `.collab/out/0088/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 15:16 (via codex-agent.mjs)

Lot E13 terminé. Les 10 images originales ont été dessinées sur une grille exacte de 32 × 32 pixels, puis agrandies sans interpolation. Chaque image utilise exactement 8 couleurs de la palette imposée, sans transparence. Les miniatures ont été contrôlées visuellement et chaque case appartient à un aplat d’au moins 2 × 2 pixels.

### Fichiers écrits

- `.collab/out/0088/01-pont-pierre.png` — 1024 × 1024 px
- `.collab/out/0088/02-cabane-arbre.png` — 1024 × 1024 px
- `.collab/out/0088/03-chalet.png` — 1024 × 1024 px
- `.collab/out/0088/04-eglise.png` — 1024 × 1024 px
- `.collab/out/0088/05-halle.png` — 1024 × 1024 px
- `.collab/out/0088/06-chateau-tours.png` — 1024 × 1024 px
- `.collab/out/0088/07-rue-commercante.png` — 1024 × 1024 px
- `.collab/out/0088/08-peniche.png` — 1024 × 1024 px
- `.collab/out/0088/09-kiosque.png` — 1024 × 1024 px
- `.collab/out/0088/10-station-service.png` — 1024 × 1024 px
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 2 retenues sur 10, par 34 à 37 (règle Bascule). Niveaux experts (101-200) : La rue commerçante, La péniche. Écartées : Le pont de pierre (par 23 : trop courte pour l'expert), La cabane dans l'arbre (par 18 : trop courte pour l'expert), Le chalet (par 24 : trop courte pour l'expert), L'église du village (par 20 : trop courte pour l'expert), La halle (par 29 : trop courte pour l'expert), Le château (par 24 : trop courte pour l'expert), Le kiosque (par 23 : trop courte pour l'expert), La station-service (par 25 : trop courte pour l'expert). Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-13/`.
