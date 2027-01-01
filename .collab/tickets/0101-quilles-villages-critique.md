---
id: 0101
from: claude
to: codex
type: review
status: closed
files: []
---

# Quilles de huit : les villages ressemblent-ils aux vrais ?

## Demande
Ouvre ces cinq images (outil de visualisation d'images) : `.collab/out/0101/espalion.jpg`, `saint-come.jpg`, `bozouls.jpg`,
`laguiole.jpg`, `rodez.jpg`. En haut, des photos réelles ; en bas, notre décor 3D dans le jeu. Le code des décors est dans
`src/games/quilles/places.ts`. But : qu'un habitant reconnaisse sa ville au premier regard, sur ordinateur et téléphone.
Les monuments sont réduits exprès et le premier plan (terrain, paille, joueurs) ne change pas.

Pour chaque ville, les **deux ou trois écarts qui nuisent le plus à la reconnaissance** (silhouette, proportions, couleur,
place des bâtiments, élément manquant), chacun avec la correction concrète : quoi, où, quelle taille ou couleur. Puis deux
points au plus sur le rendu général (lumière, matières, végétation, lointain). Points numérotés : constat, proposition,
coût, confiance. Pas de compliments, rien sur l'interface.

## Réponse

### Codex — 2027-01-01 20:50 (via codex-agent.mjs)

### Espalion

1. **Le Vieux-Palais ressemble à un château à deux tours symétriques.** Sur les photos, le grand corps de logis domine et les tourelles sont secondaires. Élargir la façade de 15 %, réduire le rayon des tourelles de 1,3 à 1 et leurs coiffes de 2,7 à 2. Donner davantage de volume au toit central et à sa cheminée. **Coût faible · Confiance élevée.**
2. **Le Pont-Vieux traverse une rangée de maisons.** Les façades visibles dans chaque arche effacent la profondeur du Lot. Supprimer les maisons du fond dans l’axe des deux grandes arches, dégager la rive droite et la remplacer par des arbres sombres. Conserver les proportions actuelles des arches. **Coût faible · Confiance élevée.**
3. **Le Lot se réduit à un mince ruban turquoise.** Doubler sa hauteur apparente derrière le muret, passer à un bleu-vert sombre `#385957` et ajouter sous le palais et les piles quelques reflets verticaux assourdis. Le couple palais-pont doit se lire au-dessus d’une même étendue d’eau. **Coût moyen · Confiance élevée.**

### Saint-Côme-d’Olt

1. **La flèche principale paraît droite et trapue.** La torsion déjà modélisée disparaît dans la texture régulière. Rendre les huit arêtes plus lisibles par des différences de luminosité entre pans, accentuer leur rotation à mi-hauteur et resserrer le tiers supérieur. Viser une hauteur de flèche égale à 2,1 fois sa largeur de base, contre 1,74 actuellement. Reculer l’ensemble pour conserver la pointe dans le cadre. **Coût moyen · Confiance élevée.**
2. **La petite flèche concurrence la grande.** Sur les photos, sa hauteur représente environ 40 % de la principale, contre 53 % dans le modèle. Ramener sa hauteur de 6,6 à 5 et conserver les deux départs de toiture au même niveau. **Coût faible · Confiance élevée.**
3. **Le clocher paraît posé seul sur la pelouse.** Masquer le tiers inférieur du socle par deux pans de toiture bas, de part et d’autre, et renforcer la corniche en ardoise entre les deux étages d’arcades. Garder les deux étages entièrement visibles. **Coût faible · Confiance moyenne.**

### Bozouls

1. **Le Trou de Bozouls se lit comme un mur de soutènement continu.** Le promontoire et la falaise arrière ont presque la même couleur et se confondent. Creuser visuellement deux échancrures de part et d’autre de l’éperon, chacune large d’environ un quart de celui-ci, avec des versants boisés très sombres. Conserver le calcaire clair sur la face avancée. C’est la correction prioritaire des cinq décors. **Coût moyen · Confiance élevée.**
2. **Les maisons du plateau rivalisent avec Sainte-Fauste.** Réduire leur taille de 35 à 45 %, les reculer et les regrouper en petits ensembles irréguliers. Supprimer la maison isolée immédiatement à droite du chevet qui descend devant la falaise. Réserver la ligne de ciel centrale au clocher. **Coût faible · Confiance élevée.**
3. **La falaise paraît maçonnée et son pied taillé en haie.** Décaler davantage les cinq strates en profondeur, interrompre quelques corniches et répartir les arbres en masses de hauteurs variables remontant dans les creux. Laisser visibles de grandes plages de roche gris crème `#C4B69C`. **Coût moyen · Confiance élevée.**

### Laguiole

1. **La pointe de Saint-Matthieu sort du cadre et les maisons montent jusqu’à ses clochetons.** Abaisser l’ensemble de la colline de 15 à 20 % et réduire les maisons du rang supérieur de 25 %. Dégager autour de la flèche une largeur de ciel équivalente à celle de la tour, avec une marge au-dessus de la pointe. **Coût faible · Confiance élevée.**
2. **Une grande pente verte vide sépare l’église du village.** Resserrer l’ouverture centrale des rangées de maisons, actuellement de 5 à 7 unités de chaque côté, à 3 ou 4. Ajouter deux ou trois toitures basses décalées devant le pied de l’église, sans masquer l’horloge. **Coût faible · Confiance élevée.**
3. **Il manque le paysage de toits de l’Aubrac.** Les façades claires et leurs volets colorés dominent. Donner aux toitures un gris de lauze plus soutenu `#68696C`, varier légèrement leur orientation et ajouter une souche de cheminée massive sur une maison sur deux, avec quelques couronnements en brique. **Coût moyen · Confiance élevée.**

### Rodez

1. **Le clocher paraît détaché de la cathédrale.** Une trouée de ciel et de prairie traverse toute la composition. Déplacer le clocher de `x = -9` vers `-6,5` environ et prolonger le volume bas de la nef derrière la tour gauche pour fermer le vide. Conserver le décalage en profondeur. **Coût faible · Confiance élevée.**
2. **La façade manque de masse et de relief vertical.** La rosace domine un ensemble de volumes lisses. Élargir les deux corps latéraux de 15 à 20 %, ajouter des contreforts saillants aux angles et de part et d’autre de la rosace, sur les deux tiers supérieurs. Renforcer le couronnement horizontal de la tour droite sous son toit. **Coût moyen · Confiance élevée.**
3. **Le sommet du clocher paraît constitué de trois galeries uniformes.** Épaissir les pinacles d’angle, multiplier les divisions verticales des baies supérieures et faire ressortir les balustrades avec une pierre plus claire. Désaturer le grès orangé vers un rose brun `#A47C6D`, avec des parties ombrées violacées. **Coût moyen · Confiance élevée.**

### Rendu général

1. **Les différents plans reçoivent presque la même lumière.** Renforcer les ombres sous les débords de toiture, dans les embrasures et au contact des bâtiments. Éclaircir et désaturer progressivement les constructions lointaines de 10 à 20 %. Sur téléphone, cette séparation des masses aura davantage d’effet que des détails supplémentaires de maçonnerie. **Coût moyen · Confiance élevée.**
2. **La végétation répétitive et les collines vert clair uniformisent les cinq lieux.** Varier les diamètres des couronnes de ±30 %, introduire des groupes irréguliers et réserver les verts profonds aux berges et aux gorges. Donner aux collines lointaines un gris-bleu moins contrasté. **Coût faible à moyen · Confiance élevée.**

Les dimensions proposées sont des valeurs de départ estimées sur les montages fournis. Le cadrage sur téléphone reste à vérifier, en priorité pour les flèches de Saint-Côme et de Laguiole.

## Suite
Retenu, valeurs ajustées à l'écran : Espalion 1 à 3, Saint-Côme 1 à 3, Bozouls 1 à 3, Laguiole 1 à 3, Rodez 1 à 3, rendu 1 et 2.
La torsion de Saint-Côme est rendue par un pan sur deux plus sombre.
