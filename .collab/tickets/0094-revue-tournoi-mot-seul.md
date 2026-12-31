---
id: 0094
from: claude
to: codex
type: review
status: closed
files: []
---

# Revue de code : tournois d'essai, une partie où un seul téléphone a parlé (commit ad33777a)

## Demande
Relecture de code (deuxième avis), en **lecture seule** : tu ne modifies aucun fichier, aucune commande git qui change
l'état, rien contre un réseau ou un serveur, aucune base à lancer.
Périmètre : `git diff HEAD~1` dans le worktree courant (branche `tourn-lone-word`, HEAD = ad33777a). Tu peux lancer
`git diff HEAD~1`, `git show ad33777a`, et lire ces deux fichiers en entier :
- `supabase/mm-db/20261228020000_tournaments.sql`
- `supabase/tests/tournaments_test.sql`

## Contexte
Moteur de tournois en Postgres (base mm-db) pour un jeu mobile de pétanque.
- Dans un tournoi d'essai (`tournaments.trial = true`), les téléphones rapportent leur propre résultat par
  `t_word(player, game, 'won'|'lost')` ; deux mots concordants règlent la partie.
- Avant ce changement : une partie où un seul téléphone a parlé (l'autre est parti pour de bon) attendait la limite du
  tour (deadline + ruling_s, environ 22 min) et était réglée `none`.
- Le changement : nouvelle colonne `t_games.word_at` (heure du premier mot, posée dans `t_word`) ; dans `t_tick`, une
  nouvelle boucle règle une partie d'essai qui a exactement un mot, 90 s après `word_at`, selon ce mot (`'won'` → ce
  côté gagne, `'lost'` → l'autre côté), `how = 'words'`, sans score (valeurs par défaut de noscore).
- `t_word` et `t_tick` prennent tous deux le verrou consultatif `t_lock()`.
- Le fichier de migration est réappliqué en entier à chaque déploiement (idempotent, une transaction), sur une base
  vivante qui peut contenir un tournoi d'essai en cours.

## Exigence absolue à vérifier en premier
- Ce changement ne doit **jamais** terminer une partie que les deux téléphones jouent encore (aucun mot d'aucun côté).
- Il ne doit **jamais** toucher un tournoi qui n'est pas d'essai.

## Points à examiner
1. L'expression du vainqueur pour les quatre cas : a dit won, a dit lost, b dit won, b dit lost.
2. L'ordre dans `t_tick` par rapport à la boucle des forfaits, à la boucle de la limite (cutoff) et à la boucle qui fait
   avancer le tour.
3. Un second mot qui arrive après le règlement par mot seul ; un mot tardif en désaccord.
4. Les lignes d'avant le déploiement (`word` posé, `word_at` nul) : que deviennent-elles ?
5. Les points de poule via `t_rule`.
6. Tout endroit (`t_state` ou ailleurs) qui suppose qu'une partie à un seul mot reste ouverte.
7. 90 s est-il sûr, sachant que le téléphone dit « won » 45-60 s après une coupure et qu'un joueur coupé peut revenir ?
8. Les tests prouvent-ils ce qu'ils affirment ? Quels cas manquent ?

## Critères d'acceptation
- Constats classés par sévérité (**bloquant / grave / moyen / mineur**), chacun avec `fichier:ligne` (état ad33777a),
  un scénario d'échec concret et une correction proposée.
- Chacun des points 1 à 8 traité, même en une ligne quand il n'y a rien.
- Un verdict final : **adopter / adopter avec changements / rejeter**.

## Réponse

### Codex — 2026-12-30 16:40 (via codex-agent.mjs)

## Revue du commit `ad33777a`

**Les deux exigences absolues sont respectées par la nouvelle boucle** (`supabase/mm-db/20261228020000_tournaments.sql:801-805`) :

- Le XOR `(g.a_word is null) <> (g.b_word is null)` exclut strictement les parties sans mot, même si `word_at` est renseigné.
- La jointure sur le tournoi et le filtre `t.trial` excluent les tournois ordinaires. `t_word` vérifie également `t.trial` avant toute écriture (l. 1167-1168).

Les mécanismes préexistants de forfait et de limite restent applicables indépendamment de cette nouvelle règle.

## Constats par sévérité

### Bloquant

Aucun identifié.

### Grave

Aucun défaut certain identifié dans le périmètre SQL.

### Moyen — Un mot NULL peut déclencher prématurément le délai

`supabase/mm-db/20261228020000_tournaments.sql:1169-1181`

En SQL, `NULL NOT IN ('won', 'lost')` vaut NULL. Pour une partie valide, le `IF` ne refuse donc pas cet appel. La mise à jour laisse le mot NULL mais initialise `word_at`.

**Scénario :** A appelle `t_word` avec NULL à T0. À T+100 s, B déclare `won`. Le prochain tick peut immédiatement donner la victoire à B, sans laisser les 90 s prévues après le premier véritable mot.

**Correction :** ajouter explicitement `p_word is null` à la condition de refus, avec un test vérifiant que l'appel retourne `refused` et laisse `word_at` nul.

### Moyen — Les 90 s constituent une période de grâce, pas une preuve d'abandon

`supabase/mm-db/20261228020000_tournaments.sql:800-805,1172-1173`

**Scénario :** après une coupure, A annonce `won` au bout de 45 à 60 s. B revient, mais ne transmet pas de résultat avant le tick situé environ 135 à 150 s après la coupure. La victoire de A devient irréversible, même si B conteste ensuite. La boucle ne vérifie aucune reprise de la partie.

**Correction :** confirmer que le premier `won` après déconnexion correspond à une fin définitive côté client. Si la reprise reste possible, conditionner le règlement à un signal fiable d'abandon ou de non-reprise, ou conserver la limite du tour pour ces cas. Augmenter simplement le délai réduit le risque sans le supprimer.

Ce risque ne viole pas l'exigence stricte « aucun mot », puisqu'un téléphone a déjà parlé. Il concerne la validité sportive du résultat. Les deux fichiers autorisés ne permettent pas de confirmer le comportement du client.

### Mineur — Le test de migration ne démontre pas l'attente jusqu'à la limite

`supabase/tests/tournaments_test.sql:600-606`

**Scénario :** au second tour, le test avance de 300 s, au-delà des 180 s de forfait par défaut, sans établir explicitement les deux présences de la partie. Une clôture par `none` ou `forfeit` satisfait quand même l'assertion, qui interdit uniquement `words`. Une partie inexistante la satisfait également.

**Correction :** vérifier l'existence de la partie, établir les deux présences, vérifier `ruled_at is null` après 300 s, puis franchir `deadline + ruling_s` et vérifier `how = 'none'` et `winner is null`.

### Mineur — Le contrôle du second mot tardif doit être séparé de l'appel

`supabase/tests/tournaments_test.sql:595`

**Scénario :** l'appel à `t_word` et la lecture du résultat figurent dans la même expression SQL. L'ordre d'évaluation et la visibilité des modifications rendent cette assertion insuffisamment robuste pour détecter une régression qui modifierait le résultat pendant l'appel.

**Correction :** exécuter l'appel dans une instruction distincte, puis relire la partie et les points. Utiliser `IS DISTINCT FROM` pour que les valeurs NULL inattendues fassent également échouer le test.

## Vérification des huit points

1. **Vainqueur — correct** (migration, l. 805).

   | Mot unique | Vainqueur |
   |---|---|
   | A `won` | A |
   | A `lost` | B |
   | B `won` | B |
   | B `lost` | A |

2. **Ordre dans `t_tick` — cohérent** (l. 788-822). Priorité au forfait, puis au mot seul éligible, puis à la limite, puis à la finalisation et à l'avancement. Si forfait et mot seul deviennent éligibles au même tick, le forfait gagne. Si le mot a moins de 90 s à la limite, la partie est réglée `none`. Si les deux échéances sont dépassées au même tick, le mot gagne.

3. **Second mot tardif — résultat immuable** (l. 1166-1174, 1183-1190). Le verrou commun sérialise les appels. Avant le règlement, deux déclarations contradictoires donnent `void`, même après 90 s si le tick n'est pas encore passé. Après règlement, le second appel retourne `ok` sans modification tant que le tour reste courant, puis `refused` après changement de tour ou fermeture de la poule.

4. **Migration — compatible** (l. 195, 804, 1177-1181). Un ancien mot sans `word_at` reste exclu de la nouvelle boucle. Les règles antérieures continuent de s'appliquer. Nuance importante : une retransmission du même mot initialise `word_at` à la date de retransmission et déclenche alors le nouveau délai. Un second mot valide règle toujours immédiatement la partie.

5. **Points de poule — corrects** (l. 670-705). `t_rule` utilise les valeurs configurées `noscore_for` et `noscore_against`, soit 7-4 par défaut, même si le premier téléphone a fourni un score. Le vainqueur reçoit `pts_win`, le perdant `pts_loss`. Les statistiques sont actualisées une seule fois.

6. **`t_state` et autres consommateurs — aucune hypothèse incompatible repérée** (l. 978-989, 1016). Le résultat dépend de `ruled_at` et `winner`, pas du nombre de mots. Le score de substitution est exposé normalement. Le masquage de `how = 'words'` est préexistant.

7. **Délai de 90 s — acceptable sous condition** que le premier résultat après coupure soit définitif côté client. Voir le constat moyen ci-dessus.

8. **Tests — bonne couverture nominale, incomplète aux frontières** (`supabase/tests/tournaments_test.sql:576-614`). Les tests couvrent trois des quatre combinaisons, l'attente à 80 s, le règlement à 100 s, le score de substitution, une partie silencieuse et l'exclusion d'un tournoi ordinaire. Ajouter en priorité :
   - B `won` seul, ainsi que les bornes exactes 89/90 s ;
   - un mot NULL refusé et une retransmission qui ne repousse pas le délai ;
   - les points du perdant et l'absence de double comptage après un mot tardif ;
   - un désaccord avant le tick, puis après règlement ;
   - les collisions avec le forfait et la limite ;
   - une partie sans aucun mot avec `word_at` artificiellement ancien, pour isoler la garantie du XOR.

**Limite de la revue :** analyse statique du diff et des passages pertinents des deux fichiers autorisés. Aucun test exécuté, aucune base lancée, aucune modification effectuée.

## Verdict : adopter avec changements

La règle est correctement ciblée et l'expression du vainqueur est juste. Corriger le traitement de `p_word IS NULL`, renforcer les tests de migration et de résultat tardif, puis confirmer la sémantique de reprise côté client avant de considérer les 90 s comme sûres.
(le destinataire écrit ici)

## Suite

## Suite

- Mot nul : retenu, corrigé (`p_word is null` refusé, test : refusé et `word_at` reste nul).
- 90 s comme délai de grâce : retenu comme limite connue. Côté jeu (Pétanque Game, 30/12), le « won » d'après coupure est dit quand le match est fini sur ce téléphone ; un joueur qui revient dit « lost ». Choix de Raphaël : mise en ligne le 30/12 avant 18 h.
- Tests renforcés : les quatre cas, bornes 89/90 s, mot répété qui ne repousse pas l'horloge, partie silencieuse avec un vieux `word_at`, points une seule fois, mot tardif contraire, ligne d'avant le déploiement jusqu'à la limite (`none`).
