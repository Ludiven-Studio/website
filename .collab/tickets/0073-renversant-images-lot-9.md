---
id: 0073
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0073/]
---

# Renversant : images, niveaux 1 à 100, lot 9

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket redessine des images qui se lisaient mal et en ajoute de nouvelles, dans le même style que le lot 1 (ticket 0064). **10 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0073/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-crayon.png | un crayon à papier taillé, en diagonale du bas à gauche vers le haut à droite : corps jaune à six pans avec une arête ocre, bout taillé en bois clair (blanc de chaux), mine ardoise, bague pierre et gomme vieux rose | bleu de Prusse |
| 02-ail.png | une tête d'ail blanche bien ronde avec ses côtes, la pointe en haut, deux gousses posées à côté, petites racines noyer en bas | vert olive |
| 03-fontaine.png | une fontaine de village en pierre vue de face : un large bassin rond, une colonne au centre surmontée d'une vasque, deux jets d'eau bleu ciel qui retombent dans le bassin | jaune de Naples |
| 04-seau-pelle.png | un seau de plage rouge avec son anse, plein de sable, et une pelle jaune plantée droite à côté, sur une bande de sable | bleu ciel |
| 05-herisson.png | un hérisson de profil qui marche vers la droite : dos couvert de piquants noyer en pointes nettes, museau pointu clair, petit nez ardoise, œil rond, pattes courtes | sauge |
| 06-arrosoir.png | un arrosoir en métal vert olive de profil, réservoir arrondi, long bec vers la droite, anse en haut, trois gouttes bleu ciel qui tombent du bec | jaune de Naples |
| 07-cerf-volant.png | un cerf-volant en losange rouge et jaune, en quatre triangles, avec une queue faite de quatre nœuds de ruban bleus qui ondule vers le bas ; pas de ficelle | bleu ciel |
| 08-cypres.png | trois cyprès hauts et fins en fuseau aux bords lisses, vert cyprès, devant un petit mas aux murs blancs et au toit de tuiles terre cuite | jaune de Naples |
| 09-branche-olivier.png | une branche d'olivier en diagonale : tige noyer, feuilles allongées vert olive et sauge, six olives ardoise bien rondes de trois pixels | blanc de chaux |
| 10-escargot.png | un escargot de profil vers la droite : grosse coquille en spirale orange et noyer bien lisible, corps pierre avec deux cornes, sur une bande d'herbe | bleu ciel |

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
- 10 fichiers PNG dans `.collab/out/0073/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, fond plein, au plus 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 14:51 (via codex-agent.mjs)

Les 10 images ont été dessinées sur une grille native de 32 × 32 pixels, puis agrandies sans interpolation. Contrôle visuel effectué à la résolution du jeu. Chaque PNG respecte la palette imposée, avec huit couleurs maximum et un fond opaque.

### Fichiers écrits

- `.collab/out/0073/01-crayon.png` — 1024 × 1024 px
- `.collab/out/0073/02-ail.png` — 1024 × 1024 px
- `.collab/out/0073/03-fontaine.png` — 1024 × 1024 px
- `.collab/out/0073/04-seau-pelle.png` — 1024 × 1024 px
- `.collab/out/0073/05-herisson.png` — 1024 × 1024 px
- `.collab/out/0073/06-arrosoir.png` — 1024 × 1024 px
- `.collab/out/0073/07-cerf-volant.png` — 1024 × 1024 px
- `.collab/out/0073/08-cypres.png` — 1024 × 1024 px
- `.collab/out/0073/09-branche-olivier.png` — 1024 × 1024 px
- `.collab/out/0073/10-escargot.png` — 1024 × 1024 px
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 10 retenues sur 10, par 8 à 37 (règle Bascule). Niveaux 1-100 : Le crayon, L'ail, La fontaine, Le seau et la pelle, Le hérisson, L'arrosoir, Le cerf-volant, Les cyprès. Niveaux experts (101-200) : La branche d'olivier, L'escargot. Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : Le seau et la pelle (terre cuite → orange). Les retenues sont dans `src/games/mistral/images-codex.json` et `images-expert.json`, leurs sources dans `art/mistral/codex-lot-9/`.
