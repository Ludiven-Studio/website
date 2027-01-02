---
id: 0108
from: claude
to: codex
type: review
status: closed
files: [.collab/out/0108/references.jpg, .collab/out/0108/jeu-rabat.png, .collab/out/0108/jeu-5m.png, .collab/out/0108/jeu-cote.png, src/games/quilles/scene.ts]
---

# Quilles de huit : notre jeu face aux vraies parties

## Demande
Ouvre les quatre images. `references.jpg` réunit des recadrages de vraies parties en Aveyron (matériel et sol) ; les trois `jeu-*.png`
viennent de notre prototype 3D (three.js, téléphone et ordinateur, tout est construit dans `scene.ts`).

Ce que j'ai déjà vu, et que je corrige : quilles droites à bout arrondi et cercles peints (les nôtres sont tournées), gravier
gris-beige (le nôtre est orange), mur de traverses et filet au fond (nous avons de la paille), planches basses entre les terrains,
fer plat sombre pour le gabarit, boule de noyer à fente et trou de pouce, joueurs en short et baskets.

Donne ce que j'ai manqué. Dix points au plus, numérotés, chacun : constat, proposition précise (couleur, taille, matière,
emplacement), coût, confiance. Classe-les par ce qui fera dire à un habitué « c'est bien chez nous ». Pense aussi à la lumière, aux
contrastes, aux traces au sol, à ce qui traîne au bord du terrain. Rien sur les règles ni sur l'interface.

## Réponse

### Codex — 2027-01-02 09:42 (via codex-agent.mjs)

1. **Des terrains voisins en activité.** Sur les photos, les jeux se succèdent côte à côte. Dans le prototype, les bandes latérales sont désertes. Installer de chaque côté un autre jeu, avec quelques quilles debout, deux ou trois couchées et un joueur occupé à les relever. Réutiliser les modèles existants, sans physique. **Coût moyen · Confiance élevée.**

2. **Les têtes de quilles peintes.** Au-delà des anneaux, les photos montrent des calottes entièrement vertes ou rouges. Prévoir un jeu à tête vert bouteille sur 5 à 7 cm, avec un anneau jaune dessous, quelques marques rouges supplémentaires et un pied rouge sur une quille. Conserver une palette cohérente par terrain. **Coût faible · Confiance élevée.**

3. **La terre travaillée par les impacts.** Le sol du prototype est uniforme jusque sous les quilles. Ajouter des plages irrégulières de poussière claire de 20 à 40 cm autour des emplacements, des éraflures courtes et quelques creux brun-gris dans la zone de chute. Concentrer les traces devant le jeu et autour des pieds. **Coût moyen · Confiance élevée.**

4. **Le matériel posé à terre.** On distingue un sac bleu, un sac clair contre le fond et des quilles abandonnées entre deux gestes. Poser un petit sac de sport marine affaissé de 45 × 25 cm près d'une séparation, une boule et deux quilles joueuses croisées au bord du terrain voisin. **Coût faible à moyen · Confiance élevée.**

5. **La craie sur le gravier.** Les lignes actuelles sont parfaitement continues, avec un liseré vert et des distances très nettes. Employer un blanc cassé poussiéreux, sur 3 à 5 cm de large, avec des bords granuleux et des interruptions aux passages des chaussures. Supprimer le filet vert et atténuer fortement les chiffres au sol, absents des recadrages. **Coût faible · Confiance élevée pour les lignes, moyenne pour les chiffres.**

6. **L'ombre des arbres sur le jeu.** Une référence montre presque tout le terrain sous le feuillage, ponctué de petites trouées lumineuses. Dans le prototype, l'ombre des arbres s'arrête aux spectateurs. Faire déborder une couronne sur un côté du terrain et projeter des taches irrégulières de 15 à 80 cm, avec une ombre gris bleuté. **Coût moyen · Confiance élevée.**

7. **Du bois qui a servi.** Les boules photographiées sont mates, marbrées et blanchies par la poussière. Celle du prototype est brillante, avec des bandes régulières. Viser un brun noyer grisé, une rugosité de 0,75 à 0,9, des fibres irrégulières et des arêtes polies autour des prises. Griser aussi les 5 derniers centimètres des quilles côté sol. **Coût moyen · Confiance élevée.**

8. **Les fixations des séparations.** Les photos montrent des planches brutes maintenues par de petites pattes métalliques verticales bien visibles. Ajouter des plats galvanisés gris mat de 3 à 4 cm de large, deux têtes de boulon et quelques nœuds sombres dans le bois. Varier légèrement la teinte d'une planche à l'autre. **Coût faible · Confiance élevée.**

9. **Un soleil moins jaune, des contacts plus francs.** Le prototype baigne dans une lumière miel qui rapproche la couleur du bois de celle du terrain. Dans `scene.ts`, essayer le soleil à `0xfffaf2` au lieu de `0xfff0d2`, ramener l'hémisphérique de `1.35` à `1.0` et renforcer les petites ombres au contact des boules, chaussures et quilles. **Coût faible · Confiance moyenne** sur les valeurs, à juger après changement du sol.

10. **Une ambiance de rencontre sportive.** Le béret noir, les guirlandes omniprésentes et les spectateurs régulièrement espacés donnent une impression de fête de village. Garder quelques fanions sur le pourtour, découvrir la tête du lanceur et regrouper les personnes par deux ou trois, certaines penchées sur le matériel ou tournées vers le jeu voisin. **Coût faible à moyen · Confiance moyenne**, les références cadrant surtout le terrain.

## Suite
1 à 5 et 7 à 10 retenus (chiffres au sol gardés mais pâlis : ils aident un débutant). 6 retenu en vrai : un platane au bord du terrain, dont l'ombre tombe sur le jeu. Les valeurs de lumière sont ajustées à l'écran.
