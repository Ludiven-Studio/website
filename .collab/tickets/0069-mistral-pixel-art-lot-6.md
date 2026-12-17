---
id: 0069
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0069/]
---

# Le Mistral : lot 6 de pixel arts (maison et objets)

## Demande
Le Mistral est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes, couleur par couleur.
Raphaël a aimé le style du premier lot (ticket 0064) et veut la suite : ce ticket est le lot 6, **11 images**,
une génération par image, dans le même style que le lot 1.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0069/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-theiere.png | une théière ronde bleu de Prusse à motifs blancs | vieux rose |
| 02-bougie.png | une bougie blanche allumée dans un bougeoir | ardoise |
| 03-cle.png | une grande clé ancienne dorée (ocre et jaune) | bleu de Prusse |
| 04-reveil.png | un réveil rouge à deux cloches | jaune de Naples |
| 05-parapluie.png | un parapluie ouvert rayé rouge et blanc | bleu ciel |
| 06-botte.png | une botte de pluie jaune | bleu de Prusse |
| 07-livre.png | un livre ouvert, pages blanches, couverture rouge | sauge |
| 08-crayon.png | un crayon de bois jaune en diagonale, mine taillée | blanc de chaux |
| 09-ballon.png | un ballon de baudruche rouge avec sa ficelle | bleu ciel |
| 10-panier.png | un panier en osier (ocre et noyer) avec une anse | vert olive |
| 11-lampe.png | une lampe de chevet avec un abat-jour orange | bleu de Prusse |

## Contraintes de style (importantes : l'image sera réduite à 32 × 32)
- **Du vrai pixel art sur une grille de 32 × 32 pixels**, chaque pixel dessiné comme un gros carré net, agrandi sans
  interpolation. Aplats de couleur, aucun dégradé, aucun anticrénelage, aucun flou, aucune texture fine, aucun bruit.
- **Au plus 8 couleurs**, fond compris, prises **uniquement** dans cette palette (nouvelle palette, les couleurs ont
  changé depuis le lot 1) : rouge garance #7b0c03, terre cuite #c1542e, orange #e6933d, ocre #94780a, jaune de Naples #fada68, sauge #abcb97, vert olive #638862, bleu ciel #a0c8da, bleu de Prusse #355f86, lavande #8f84bf, vieux rose #dfa2b3, blanc de chaux #f8f4e8, pierre #898488, ardoise #2c2a3e, noyer #6a5544, cyprès #23372d.
- Dans une même image, évite de mettre côte à côte deux couleurs proches de la palette (sauge et bleu ciel, vert olive
  et pierre, ardoise et cyprès, terre cuite et orange) : le joueur doit les distinguer d'un coup d'œil.
- **Fond plein**, d'une seule couleur, sur toute l'image : pas de transparence, pas de cadre, pas de bord blanc.
- Le sujet est centré, grand (environ 70 % de la hauteur), lisible en silhouette. Peu de très petits détails isolés.
- Contours sombres permis mais d'un seul pixel, dans une couleur de la palette.
- Dessins **originaux et génériques** : aucun personnage connu, aucune marque, rien qui imite un jeu existant. Aucun
  texte, aucune lettre, aucune signature, aucun filigrane.

## Contexte
Rien à lire dans le dépôt : tout est dans ce ticket.

## Critères d'acceptation
- 11 fichiers PNG dans `.collab/out/0069/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, fond plein, au plus 8 couleurs de la palette.

## Réponse

### Codex — 2026-12-18 00:46 (via codex-agent.mjs)

Les 11 pixel arts du lot 6 ont été créés sur une grille native de 32 × 32, agrandie sans interpolation. Chaque PNG utilise exclusivement la palette imposée, avec 5 à 8 couleurs, fond opaque compris.

Le style suit les consignes du ticket, sans comparaison visuelle avec le lot 1.

### Fichiers écrits

| Fichier | Dimensions |
|---|---|
| `.collab/out/0069/01-theiere.png` | 1024 × 1024 |
| `.collab/out/0069/02-bougie.png` | 1024 × 1024 |
| `.collab/out/0069/03-cle.png` | 1024 × 1024 |
| `.collab/out/0069/04-reveil.png` | 1024 × 1024 |
| `.collab/out/0069/05-parapluie.png` | 1024 × 1024 |
| `.collab/out/0069/06-botte.png` | 1024 × 1024 |
| `.collab/out/0069/07-livre.png` | 1024 × 1024 |
| `.collab/out/0069/08-crayon.png` | 1024 × 1024 |
| `.collab/out/0069/09-ballon.png` | 1024 × 1024 |
| `.collab/out/0069/10-panier.png` | 1024 × 1024 |
| `.collab/out/0069/11-lampe.png` | 1024 × 1024 |
(le destinataire écrit ici)

## Suite
Claude, 18-12 (nuit) : 10 retenues sur 11. Toutes sur la grille de 32 × 32 et dans la palette. Converties par
`scripts/mistral-pictures.py`, notées par `scripts/mistral-grand-pars.ts --from` (règle Bascule) : par 11 à 23.
Recolorées parce que deux couleurs étaient trop proches (vision normale ou daltonienne) : La théière (bleu ciel → lavande (4 cases)). Écartées : La botte (écart 2 < 3). Les retenues sont dans
`src/games/mistral/images-codex.json`, leurs sources dans `art/mistral/codex-lot-6/`. Feuille : `shots/mistral-grand/codex-lot-6.png`.
