# Pétanque Game : régler la visée depuis le site

Depuis la version 1.0.41, le jeu lit sa visée dans le bloc `aim` de `public/jeux/petanque/version.json`.
Les versions 1.0.40 et plus anciennes ne le voient pas et gardent leur visée.

**Aujourd'hui, le bloc contient les valeurs du jeu : il ne change rien.** Le changer est un choix de jeu : chaque
changement attend le mot de Raphaël.

```json
"aim": { "from": "2026-12-28", "ratio": 1, "min_beginner": 0, "min_normal": 0, "boule": 1.1, "jack": 1.2, "breath": 1 },
```

| Champ | Ce qu'il règle | Bornes | Valeur du jeu |
|---|---|---|---|
| `from` | le jour où les téléphones changent, à minuit UTC (1 h à Paris l'hiver, 2 h l'été) | une vraie date | obligatoire ici |
| `ratio` | longueur du cercle sur sa largeur : 1 un cercle, 2 deux fois plus long | 1 à 2.5 | 1 |
| `min_beginner` | largeur minimale au premier niveau, en cm | 0 à 12 | 0 |
| `min_normal` | largeur minimale à partir de Club et en ligne, en cm, même pour pointer | 0 à 20 | 0 |
| `boule` | taille au plus serré sur une boule, par rapport à pointer | 1 à 3 | 1.1 |
| `jack` | la même chose sur le bouchon | 1 à 4 | 1.2 |
| `breath` | durée d'une respiration sur une boule ou le bouchon | 0.6 à 1.5 | 1 |

Ce que chaque valeur change au tir est mesuré dans `docs/visee-ovale.md` du dépôt de Pétanque Game.

## Changer une valeur

1. Changer le nombre dans le bloc : un point pour les décimales, sans guillemets.
2. Mettre dans `from` **au moins le lendemain de la mise en ligne**. Sinon, des téléphones changent au milieu de la
   journée, et le défi de tir du jour n'est plus le même pour tous.
3. `npx vitest run src/lib/versionJson.test.ts` : le test refuse une valeur hors bornes, un nom mal écrit, une date
   impossible ou absente. Sans lui, une faute passerait inaperçue : le téléphone prend la valeur du jeu sans rien dire.
4. Un commit avec ce seul fichier, puis la mise en ligne.

Si un changement en remplace un autre déjà commencé, mettre `from` un ou deux jours après la mise en ligne, pas plus :
d'ici là, un téléphone qui n'avait jamais lu le premier bloc joue la visée du jeu, les autres le premier bloc.

## Revenir à la visée du jeu

Un seul commit : remplacer toute la ligne par une date seule, le lendemain de la mise en ligne ou plus tard.

```json
"aim": { "from": "2027-02-01" },
```

Ne pas remettre l'ancienne ligne telle quelle : sa date est passée, les téléphones changeraient au milieu de la journée.
**En urgence seulement**, retirer la ligne : la visée du jeu revient dès la partie suivante.

## Combien de temps avant que les téléphones changent

- Le site met environ 4 minutes à se mettre à jour, puis jusqu'à 10 minutes de cache.
- Un téléphone lit le fichier **au lancement du jeu** et **à chaque ouverture de Multi**. Un jeu resté ouvert sans passer
  par Multi garde l'ancien réglage jusqu'à son prochain lancement.
- Le réglage lu commence le jour de `from`, à la partie suivante. Une partie en cours ne change pas.
- Sans internet, le téléphone garde le dernier réglage lu, et le suivant s'il l'a déjà lu.
- En ligne, chaque joueur joue avec la visée de son propre téléphone : deux joueurs peuvent donc différer un moment.

## Ce qui a été vérifié (26 décembre 2026)

- Le code de lecture de chaque version sortie, de la 1.0.7 à la 1.0.40, Android et iPhone, a été compilé tel qu'il était
  et lancé sur l'ancien et le nouveau fichier : mêmes réponses partout.
- La fenêtre de mise à jour lit le même fichier avec un outil d'Unity (`JsonUtility`). La session de Pétanque Game l'a
  lancée dans Unity 6000.3.28f1, celui de toutes les versions depuis la 1.0.8 : même résultat avec les deux fichiers.
- Le bloc ci-dessus, lu par le code de la 1.0.41, donne exactement les valeurs du jeu.
- Pas essayé sur un vrai téléphone.
