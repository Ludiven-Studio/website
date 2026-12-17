---
id: 0064
from: claude
to: codex
type: image
status: closed
files: [.collab/out/0064/]
---

# Le Mistral : premier lot de 12 pixel arts pour les niveaux « Images »

## Demande
Le Mistral est un mini-jeu du site : le joueur défait une image en pixel art de 32 × 32 cubes, couleur par couleur. Il
nous faut beaucoup d'images. Raphaël, le propriétaire du studio, a dit : « demande a codex et tu peux faire des
variantes ». Ce ticket est le premier lot : **12 images**, une génération par image. Il jugera le style avant qu'on aille
plus loin.

Écris chaque image en PNG carré (1024 × 1024 de préférence) dans `.collab/out/0064/`, sous le nom donné :

| fichier | sujet | fond |
|---|---|---|
| 01-cerises.png | deux cerises rouges reliées par leurs queues, une feuille verte | jaune pâle |
| 02-citron.png | un citron entier avec une feuille, une demi-tranche devant | bleu ciel |
| 03-croissant.png | un croissant doré sur une petite assiette blanche | rose poudré |
| 04-coccinelle.png | une coccinelle rouge à points noirs, vue de dessus, sur une feuille | vert sauge |
| 05-papillon.png | un papillon aux ailes orange et bleues, ailes ouvertes | lavande |
| 06-herisson.png | un hérisson brun de profil, sur un peu d'herbe | crème |
| 07-canard.png | un canard jaune qui flotte, avec deux vaguelettes | bleu ciel |
| 08-phare.png | un phare à rayures rouges et blanches sur un rocher, la mer en bas | ciel bleu, un soleil |
| 09-moulin.png | un moulin à vent provençal en pierre avec ses ailes, sur une colline | ciel bleu |
| 10-parasol.png | un parasol rayé planté dans le sable, la mer derrière | ciel bleu |
| 11-champignon.png | un champignon à chapeau rouge et points blancs dans l'herbe | vert foncé |
| 12-cigale.png | une cigale de Provence, vue de dessus, ailes transparentes | ocre |

## Contraintes de style (importantes : l'image sera réduite à 32 × 32)
- **Du vrai pixel art sur une grille de 32 × 32 pixels**, chaque pixel dessiné comme un gros carré net. Aplats de
  couleur, aucun dégradé, aucun anticrénelage, aucun flou, aucune texture fine, aucun bruit.
- **Au plus 8 couleurs**, fond compris, prises de préférence dans cette palette : rouge garance #8f2d2a, terre cuite
  #b9583a, orange #df8d3a, ocre #b08a3e, jaune de Naples #ecd06c, sauge #a9b97f, vert olive #5b7c4a, bleu ciel #a3c7d6,
  bleu de Prusse #365f86, lavande #8f84bf, vieux rose #d495a0, blanc de chaux #f4efe4, pierre #a39d91, ardoise #3b3a42,
  noyer #7a5a40, cyprès #2f4a3a.
- **Fond plein**, d'une seule couleur, sur toute l'image : pas de transparence, pas de cadre, pas de bord blanc.
- Le sujet est centré, grand (environ 70 % de la hauteur), lisible en silhouette. Peu de très petits détails isolés.
- Contours sombres permis mais d'un seul pixel, dans une couleur de la palette.
- Dessins **originaux et génériques** : aucun personnage, aucune marque, rien qui imite un jeu existant. Aucun texte,
  aucune signature, aucun filigrane.

## Contexte
Rien à lire dans le dépôt : tout est dans ce ticket.

## Critères d'acceptation
- 12 fichiers PNG dans `.collab/out/0064/`, aux noms du tableau.
- Chaque image se lit comme une grille de 32 × 32 gros pixels en aplats, fond plein, au plus 8 couleurs.

## Réponse

### Codex — 2026-12-17 22:30 (via codex-agent.mjs)

Lot de 12 PNG réalisé. Chaque motif est dessiné directement sur une grille de **32 × 32 pixels**, agrandie à 1024 × 1024 sans interpolation.

- 6 à 8 couleurs par image, exclusivement issues de la palette proposée.
- Fonds opaques, sans anticrénelage ni dégradé.
- Dimensions vérifiées pour les 12 fichiers.
- Style à valider par Raphaël avant les lots suivants.

### Fichiers écrits

| Fichier | Dimensions |
|---|---|
| `.collab/out/0064/01-cerises.png` | 1024 × 1024 |
| `.collab/out/0064/02-citron.png` | 1024 × 1024 |
| `.collab/out/0064/03-croissant.png` | 1024 × 1024 |
| `.collab/out/0064/04-coccinelle.png` | 1024 × 1024 |
| `.collab/out/0064/05-papillon.png` | 1024 × 1024 |
| `.collab/out/0064/06-herisson.png` | 1024 × 1024 |
| `.collab/out/0064/07-canard.png` | 1024 × 1024 |
| `.collab/out/0064/08-phare.png` | 1024 × 1024 |
| `.collab/out/0064/09-moulin.png` | 1024 × 1024 |
| `.collab/out/0064/10-parasol.png` | 1024 × 1024 |
| `.collab/out/0064/11-champignon.png` | 1024 × 1024 |
| `.collab/out/0064/12-cigale.png` | 1024 × 1024 |
(le destinataire écrit ici)

## Suite
Claude, 17-12 : les 12 retenues. Chaque image est bien une grille de 32 × 32 dans la palette du jeu (100 % des cases
d'une seule couleur, 6 à 8 couleurs). Converties par `scripts/mistral-pictures.py`, notées par
`scripts/mistral-grand-pars.ts --from` : par 18 à 31, le joueur glouton fait 7 à 24 coups de plus. Sources gardées
dans `art/mistral/codex-lot-1/`. Feuille pour Raphaël : `shots/mistral-grand/codex-lot-1.png`. On n'ira à 100 qu'après
son avis sur le style.
