---
id: 0089
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0089/]
---

# Renversant : images, niveaux experts (101 à 200), lot E14

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket donne des images des niveaux experts : des scènes plus riches et plus dures à défaire. **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0089/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-camion-glaces.png | un camion de glaces aux couleurs pastel avec un auvent rayé | bleu ciel |
| 02-tour-horloge.png | une tour d'horloge au cadran sans chiffres au-dessus des toits d'une ville | bleu ciel |
| 03-ecole.png | une petite école de village avec sa cour, son préau et un drapeau | bleu ciel |
| 04-cour-ferme.png | une cour de ferme : un tracteur rouge, une grange, des meules de foin | bleu ciel |
| 05-telepherique.png | deux cabines de téléphérique rouges au-dessus d'une vallée et de chalets | bleu ciel |
| 06-moulin-eau.png | un moulin à eau en pierre avec sa grande roue et le ruisseau | bleu ciel |
| 07-pilotis.png | des cabanes de pêcheurs colorées sur pilotis au-dessus de l'eau | bleu ciel |
| 08-ruelle.png | une ruelle en escaliers entre des maisons colorées aux volets ouverts | bleu ciel |
| 09-lavoir.png | un lavoir de village couvert d'un toit de tuiles, du linge de couleurs qui sèche sur un fil | bleu ciel |
| 10-colombages.png | des maisons à colombages serrées, poutres sombres, fenêtres aux volets de couleurs | bleu ciel |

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
- 10 fichiers PNG dans `.collab/out/0089/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 15:20 (via codex-agent.mjs)

Lot E14 terminé. Les 10 images ont été générées une fois chacune, ajustées à la palette imposée et contrôlées sur une grille de 32 × 32 pixels. Chaque PNG contient exactement 8 couleurs, sans transparence, avec un agrandissement sans interpolation.

Certains détails structurels restent fins, notamment le fil à linge et les colombages.

### Fichiers écrits

- `.collab/out/0089/01-camion-glaces.png` — 1024 × 1024 px
- `.collab/out/0089/02-tour-horloge.png` — 1024 × 1024 px
- `.collab/out/0089/03-ecole.png` — 1024 × 1024 px
- `.collab/out/0089/04-cour-ferme.png` — 1024 × 1024 px
- `.collab/out/0089/05-telepherique.png` — 1024 × 1024 px
- `.collab/out/0089/06-moulin-eau.png` — 1024 × 1024 px
- `.collab/out/0089/07-pilotis.png` — 1024 × 1024 px
- `.collab/out/0089/08-ruelle.png` — 1024 × 1024 px
- `.collab/out/0089/09-lavoir.png` — 1024 × 1024 px
- `.collab/out/0089/10-colombages.png` — 1024 × 1024 px
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 6 retenues sur 10, par 30 à 44 (règle Bascule). Niveaux experts (101-200) : La tour de l'horloge, L'école, Le téléphérique, Les cabanes sur pilotis, La ruelle, Les colombages. Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : La tour de l'horloge (vieux rose → lavande), L'école (vieux rose → lavande), La ruelle (vieux rose → lavande). Écartées : Le camion de glaces (par 25 : trop courte pour l'expert), La cour de ferme (par 27 : trop courte pour l'expert), Le moulin à eau (par 28 : trop courte pour l'expert), Le lavoir (par 25 : trop courte pour l'expert). Les retenues sont dans `src/games/mistral/images-expert.json`, leurs sources dans `art/mistral/codex-expert-lot-14/`.
