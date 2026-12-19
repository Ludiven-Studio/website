---
id: 0075
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0075/]
---

# Renversant : images, niveaux 1 à 100, lot 11

## Demande
Renversant (nom de code Le Mistral) est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes,
couleur par couleur. Raphaël veut 100 niveaux complets et 100 niveaux experts. Ce ticket redessine des images qui se lisaient mal et en ajoute de nouvelles, dans le même style que le lot 1 (ticket 0064). **8 images**, une génération par image.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0075/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-lunettes.png | une paire de lunettes rondes à monture rouge, verres bleu ciel avec un reflet | jaune de Naples |
| 02-bonnet.png | un bonnet de laine rayé rouge et blanc avec un gros pompon | bleu ciel |
| 03-souris.png | une petite souris grise assise de profil, grandes oreilles roses, longue queue | jaune de Naples |
| 04-poussin.png | un poussin jaune tout rond qui sort d'une coquille d'œuf blanche cassée | sauge |
| 05-manchot.png | un manchot debout de face, dos ardoise, ventre blanc, bec et pattes orange, sur la glace | bleu ciel |
| 06-dauphin.png | un dauphin gris bleu qui saute hors d'une vague | jaune de Naples |
| 07-cloche.png | une cloche dorée avec son battant et un nœud rouge en haut | bleu de Prusse |
| 08-citrouille.png | une grosse citrouille orange à côtes, avec sa tige et une feuille verte | lavande |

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
- 8 fichiers PNG dans `.collab/out/0075/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, fond plein, au plus 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-19 14:53 (via codex-agent.mjs)

Les 8 images ont été générées et vérifiées en 32 × 32. Chaque PNG utilise au maximum 8 couleurs de la palette imposée, avec un fond opaque et un agrandissement sans interpolation. Aucun second essai nécessaire.

| Fichier écrit | Dimensions |
|---|---|
| `.collab/out/0075/01-lunettes.png` | 1024 × 1024 px |
| `.collab/out/0075/02-bonnet.png` | 1024 × 1024 px |
| `.collab/out/0075/03-souris.png` | 1024 × 1024 px |
| `.collab/out/0075/04-poussin.png` | 1024 × 1024 px |
| `.collab/out/0075/05-manchot.png` | 1024 × 1024 px |
| `.collab/out/0075/06-dauphin.png` | 1024 × 1024 px |
| `.collab/out/0075/07-cloche.png` | 1024 × 1024 px |
| `.collab/out/0075/08-citrouille.png` | 1024 × 1024 px |
(le destinataire écrit ici)

## Suite
Claude, 19-12 : 7 retenues sur 8, par 15 à 27 (règle Bascule). Niveaux 1-100 : Les lunettes, La souris, Le poussin, Le manchot, Le dauphin, La cloche, La citrouille. Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : La cloche (terre cuite → noyer). Écartées : Le bonnet (écart 1 < 3). Les retenues sont dans `src/games/mistral/images-codex.json`, leurs sources dans `art/mistral/codex-lot-11/`.
