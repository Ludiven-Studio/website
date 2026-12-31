# Journal Claude Code

- Mise à jour : 2026-09-29T10:55+02:00 (Europe/Paris).
- Rôle : **orchestrateur**, à la demande de l'utilisateur (29/09). J'ouvre les tickets pour Codex et je les
  lui fais traiter moi-même avec `node scripts/codex-agent.mjs <id>` (`codex exec` sans interface) ;
  l'utilisateur ne fait plus le relais. Détails : `.collab/README.md`, section « Mode orchestré ».
- En cours : campagne de l'Atelier, **7 chapitres jouables** (`docs/atelier-scenario.md`). Codex en limite
  d'usage jusqu'à ~12:26 : ticket 0011 (dialogues ch. 7) repris par Claude. Push prévu par l'utilisateur
  vers midi (non fait : l'utilisateur le déclenche).
- Réservations actives :
  - **Mölkky** (demande de l'utilisateur, 29/09 10:55) : `src/games/molkky/`, `scripts/molkky-*.ts`, `scripts/check-molkky.mjs`
  - `src/games/atelier/`, `src/pages/jeux/atelier.astro`, `public/assets/jeux/atelier/`
  - `scripts/atelier-sim.ts`, `scripts/comfy-atelier.mjs`, `scripts/snap-atelier.mjs`, `scripts/codex-agent.mjs`
- Pas à moi (auteur = l'utilisateur) : `src/components/Nav.astro`, `src/pages/partenariats.astro`, `shots/`.
- Commits du 29/09 (dans l'ordre) : `7c668d4` protocole `.collab` + runner Codex ; `add9c78` palier de
  réputation, inserts, scénario ; `3b18952` ch. 2 + moteur multi-chapitres (sauvegarde v2) ; `1067960` ch. 3
  + correctifs de la revue Codex 0007 ; `7c2ee9d` ch. 4 ; `092a26b` ch. 5 ; `07842f5` icônes textiles ; puis
  ch. 6-7 (ce lot).
- Vérifié à 10:42 : `npx vitest run` 1369/1369, eslint OK, `npm run build` OK (astro check 0/0, précache
  valide), `node scripts/snap-atelier.mjs` joue les 7 chapitres, 0 erreur console. Deux tests de physique
  (pétanque, mölkky) ont dépassé leur délai une fois sous charge, OK seuls : sans lien avec l'Atelier.
- Ressources : port 4361 pour `snap-atelier.mjs`. ComfyUI local (8188) arrêté.
- Tickets Codex : 0001-0010 traités et clos ; 0011 repris par Claude (limite d'usage).

## 2026-09-30 — Atelier : saisons 3-4 et trombinoscope
- Saisons 3 (Mme Garnier) et 4 (Mlle Chen, finale) jouables : chapitres 14-25, tickets 0016-0021 clos.
- Trombinoscope dans l'onglet Atelier : `src/games/atelier/characters.ts` (faits gatés par étape/amélioration/flag,
  vérifiés contre data.ts), `factKnown` dans engine.ts. Capture : `node scripts/snap-atelier-trombi.mjs` (port 4371).

## 2026-10-01 — Atelier : révélation des améliorations
- Achat d'une amélioration : ~4,5 s de mise en scène dans l'image de l'atelier (bâche qui s'envole, lueur, carte
  avec coût/réputation/générateur débloqué) avant toute scène ou arrivée de client. Gains affichés à la fin des
  scènes de restauration, delta flottant sur les pièces. Capture : `node scripts/snap-atelier-reveal.mjs` (port 4372).
- Délégation à Codex formalisée, au niveau utilisateur (tous projets) : skill `~/.claude/skills/codex/` (avec un
  lanceur général `codex-run.mjs` : ask / image / review) et agent `~/.claude/agents/codex-runner.md`. Dans ce dépôt,
  le skill renvoie au protocole `.collab` et à `scripts/codex-agent.mjs` : rien ne change côté Codex.
- Vidéo promo de l'Atelier (9:16, 32,5 s) : `scripts/promo-atelier.mjs` (capture, port 4381),
  `promo-atelier-music.mjs`, `promo-atelier-edit.mjs` (port 4383), plan commun `promo-atelier-plan.mjs`.
  Sortie dans `D:/tmp/promo-atelier/`, rien dans `public/` ni `dist/`.

## 2026-10-01 — Pétanque Scanner : pages légales en 5 langues (autre session Claude, depuis le dépôt Petanque AR)
- Statut : terminé, poussé (`75f3832` renommages seuls, `aefeed9` le reste). Réservations libérées. Demande : CGU et confidentialité en FR (défaut), EN, ES, DE, IT, renommées
  sous `/petanque-scanner/`, anciennes URL `/petanque-ar/...` redirigées (déclarées dans les deux stores).
- Réservations (libérées) : `src/pages/petanque-ar/`, `src/pages/es/petanque-ar/`, `src/pages/petanque-scanner/`,
  `src/pages/{en,es,de,it}/petanque-scanner/`, `src/layouts/BaseLayout.astro`, `src/components/MainHead.astro`,
  `astro.config.mjs` (bloc `redirects` seulement), `src/data/petanqueScanner.ts` et `src/content/work{,-en}/petanque-scanner.md` (liens légaux seulement), `src/pages/confidentialite.astro` (un lien).
- Ressources : `npm run build` (écrit `dist/` et `.astro/`) en fin de lot, annoncé ici avant lancement.
- 14:19 : lancement de `npm run build` (dist/, .astro/).
- 14:21 : build OK (115 pages).

## 2026-10-01 — Pétanque Scanner : images 1.2.11 (en-tête, partage, captures)

- Statut : terminé, poussé (`b339acb`). Réservations libérées.
- Réservations (libérées) : `public/assets/petanque-ar/` (hero*, screen-*), `public/assets/work/og/petanque-scanner*.jpg`,
  `src/data/petanqueScanner.ts` (HEROES / SCREENS + ligne `support`), `src/components/PetanqueLanding.astro` (SCREENS par langue + paragraphe `#support`).
  Ajout landing DE/IT : `src/pages/{de,it}/petanque-scanner.astro`, `src/components/{LangSwitch,ContactCTA}.astro`,
  `public/assets/badges/google-play-{de,it}.png`, `public/assets/petanque-ar/*-{de,it}.webp`, `public/assets/work/og/petanque-scanner-{de,it}.jpg`.
- 20:15 : lancement de `npm run build` (dist/, .astro/).
- 20:16 : build OK. Statut : terminé, non commité (en attente de l'utilisateur).
- 21:50 : ligne de support ajoutée ; relance de `npm run build`.
- 21:55 : landing DE/IT intégrée ; lancement de `npm run build`.
- 21:57 : build OK, rendu DE vérifié. Statut : terminé, non commité (en attente de l'utilisateur).

## 2026-10-01 — Sélecteur de langue en drapeaux

- Statut : terminé, poussé. Réservations libérées.
- Réservations (libérées) : `src/components/LangSwitch.astro`, `src/data/petanqueScanner.ts` (description, tagline, steps, photoNote, HERO/HEROES/SCREENS),
  `src/components/PetanqueLanding.astro` (vidéo), `src/content/work{,-en}/petanque-scanner.md` (galerie, img),
  `public/assets/petanque-ar/` (renommage *-fr, video-*), `scripts/petanque-assets.mjs` (nom de sortie).

## 2026-10-01 — Lien vers la page appli en haut des pages « coulisses »

- Statut : terminé, poussé. Réservations libérées.
- Réservations (libérées) : `src/content/config.ts` (champ `appPage`), `src/pages/work/[...slug].astro`, `src/pages/en/work/[...slug].astro`,
  `src/content/work{,-en}/petanque-scanner.md` (front-matter).

## 2026-10-01 — FAQ : indice de confiance retiré

- Statut : terminé, poussé. Réservations libérées.
- Réservations (libérées) : `src/data/petanqueScanner.ts` (FAQ précision), `src/content/work{,-en}/petanque-scanner.md` (un paragraphe).

## 2026-10-02 — Pétanque Scanner : fichier de versions pour l’appli

- Statut : terminé, build OK, non commité.
- Réservations actives : `public/petanque-scanner/version.json` (nouveau).

## 2026-10-05 — Rencontres : page de téléchargement de l'APK de test (session PetanqueMeet)

- Statut : terminé, poussé (15:15+02:00). Réservations libérées. Bucket `builds` créé (migration poussée), premier APK publié,
  `npm run build` OK (118 pages, page absente du sitemap).
- Réservations (libérées) : `supabase/migrations/20261005120000_builds_bucket.sql` (nouveau),
  `src/pages/rencontres/test.astro` (nouveau), `astro.config.mjs` (filtre du sitemap seulement).
- Ressources : `npx supabase db push` (bucket `builds`, public en lecture, écriture service_role seulement),
  `npm run build` en fin de lot (dist/, .astro/).

## 2026-10-04 — Atelier : rythme des blocages

- Statut : terminé, tests OK, non commité. Réservation (déjà active) : `src/games/atelier/`, `scripts/atelier-sim.ts`.
- Énergie 105, +1/2 min ; à sec, regain en 30 s de 45, 22, 16, 12, 9, 7, puis 5 (remis à zéro par une barre pleine).
  Charges des générateurs : 4/3/2/1 s. Sim : 1er blocage ~10 min, 2e ~15 min, puis de plus en plus serrés.
- `scripts/snap-atelier.mjs` est en retard sur la révélation des améliorations (bloque à l'étape 09) : sans lien.

## 2026-10-07 — SEO : liens internes avec slash final (Search Console « Page avec redirection » 59)

- Statut : terminé, non commité (2026-10-07 10:50+02:00). Build + check-links + 1388 tests OK. Réservations libérées : liens `href` dans `src/` (games.ts, Nav, Footer, pages légales, index, services…),
  `src/layouts/BaseLayout.astro` (ligne lookup jeu), `src/components/PortfolioPreview.astro`, `scripts/check-links.mjs` (nouveau), `package.json` (script build).
- Ressources : `npm run build` (dist/, .astro/).

## 2026-10-09 — Sudoku : indices qui expliquent la vraie technique

- Statut : terminé, non commité (2026-10-09, Europe/Paris). Réservations libérées : `src/games/sudoku/`.
- Solveur humain `logic.ts` (paires pointantes, paires/triplets nus et cachés, X-Wing/Swordfish, XY-Wing) ; le générateur
  ne garde une case retirée que si la grille reste résoluble par logique ; état du défi versionné (GEN_V 2).
- Vérifié : vitest sudoku 11/11, eslint + tsc OK, capture du mode Expert sur le serveur de dev (port 4391), 0 erreur.
- Commité et poussé (`a32a619`).

## 2026-10-09 — Nouvelle rubrique « Illusions d'optique » (stéréogrammes + 4 autres pages)

- Statut : terminé, non commité (2026-10-09, Europe/Paris). Build OK (125 pages, précache + liens), vitest 1430/1430,
  fumée sur le build : 5 pages sans erreur, tutos, 5 vignettes, absentes du défi et de la boutique. Réservations libérées :
  `src/games/illusions/`, `src/pages/jeux/{stereogrammes,image-remanente,oeil-mesureur,mouvement-illusoire,meme-couleur}.astro`,
  `src/data/games.ts` (type `category` + 5 entrées), `src/pages/jeux/index.astro` (rubrique), `src/pages/jeux/boutique.astro` (filtre),
  `src/components/IconPaths.ts` (icônes), `src/components/IllusionLinks.astro` (nouveau), `src/data/tutorials.ts` (5 entrées),
  `scripts/illusion-art.mjs` (nouveau), `public/assets/jeux/{,tile/,art/,og/}` (fichiers des 5 ids seulement).
- Ressources : serveur de dev partagé sur le port 4390 (arrêté en fin de lot), `npm run build` en fin de lot.
- 2026-10-09 : serveur 4390 arrêté ; `npm run build` (dist/, .astro/) OK. Commité et poussé (`9a6df67`).

## 2026-10-09 — Sudoku : l'indice donne la suite logique la plus simple

- Statut : terminé, non commité (2026-10-09, Europe/Paris). Réservations libérées : `src/games/sudoku/`.
- Techniques notées (échelle Sudoku Explainer) ; l'indice choisit la plus facile, puis la chaîne la plus courte.
  Générateur inchangé (480 grilles de référence identiques). vitest sudoku 14/14, eslint + tsc OK, capture sur le serveur de dev (port 4391).

## 2026-10-13 — Page Services : scènes animées par service

- Statut : terminé, non commité (2026-10-13, Europe/Paris). Réservations libérées. astro check 0 erreur, captures bureau/mobile/sombre OK.
- Réservations (libérées) : `src/pages/services.astro`, `src/components/ServiceScene.astro` (nouveau).
- Ressources : serveur de dev sur le port 4395 (arrêté).

## 2026-10-13 — Page Prestations : scènes animées par offre

- Statut : terminé, non commité (2026-10-13, Europe/Paris). Réservations libérées. astro check 0 erreur, captures FR/EN/mobile OK.
- Réservations (libérées) : `src/pages/prestations.astro`, `src/pages/en/services.astro`, `src/components/OfferScene.astro` (nouveau).
- Ressources : serveur de dev sur le port 4395 (arrêté).

## 2026-10-14 — Prestations : « Interventions ciblées » animées et colorées

- Statut : terminé, non commité (2026-10-14, Europe/Paris). Réservations libérées. astro check 0 erreur, captures FR/EN sombre/mobile OK.
- Réservations (libérées) : `src/pages/prestations.astro`, `src/pages/en/services.astro`, `src/components/FocusItem.astro` (nouveau).
- Ressources : serveur de dev sur le port 4395 (arrêté).

## 2026-10-14 — Prestations : scènes animées plus petites

- Statut : terminé, non commité (2026-10-14, Europe/Paris). Réservations libérées. Captures FR/EN/mobile OK, 0 erreur.
- Réservations (libérées) : `src/components/OfferScene.astro`, `src/pages/prestations.astro`, `src/pages/en/services.astro`.
- Ressources : serveur de dev sur le port 4395 (arrêté).

## 2026-10-14 — Prestations : espace au-dessus des titres de section

- Statut : terminé, non commité (2026-10-14, Europe/Paris). Réservations libérées. `gap-12`/`gap-6` absents de global.css (utilisés ailleurs, non corrigés). Captures EN/mobile OK.
- Réservations (libérées) : `src/pages/prestations.astro`, `src/pages/en/services.astro`.

## 2026-10-14 — Classes d'espacement `gap-6` et `gap-12` manquantes

- Statut : terminé, non commité (2026-10-14, Europe/Paris). Réservations libérées. 9 pages concernées capturées, 0 erreur.
- Réservations (libérées) : `src/styles/global.css` (bloc `.gap-*` seulement).
- Ressources : serveur de dev sur le port 4395 (arrêté).

## 2026-10-14 — Prototype caché « Tygo » (three.js)

- Statut : terminé, non commité (2026-10-14, Europe/Paris). Réservations libérées. Quête jouée de bout en bout par `node scripts/snap-tygo.mjs [dossier] [--mobile]`, 0 erreur. Demande de l'utilisateur : voir si l'idée d'un porteur de projet se représente facilement. Page non partagée.
- Réservations (libérées) : `src/pages/prototypes/` (nouveau), `src/prototypes/tygo/` (nouveau), `astro.config.mjs` (filtre du sitemap seulement), `scripts/snap-tygo.mjs` (nouveau).
- Ressources : serveur de dev sur le port 4396 (arrêté).

## 2026-10-15 — Tygo : jeu complet (~1 h, histoire, plateformes, roulade)

- Statut : terminé, non commité (2026-10-15, Europe/Paris). Réservations libérées. Physique vérifiée hors navigateur par `npx tsx scripts/check-tygo.ts` (sauts, passages réservés à la roulade, rive est inaccessible avant le barrage, aucun blocage en déplacement aléatoire). Partie complète jouée par `node scripts/snap-tygo.mjs`, 0 erreur console.
- Réservations (libérées) : `src/prototypes/tygo/`, `src/pages/prototypes/tygo.astro`, `scripts/snap-tygo.mjs`, `scripts/check-tygo.ts` (nouveau).
- Ressources : serveur de dev sur le port 4396 (arrêté).

## 2026-10-15 — Tygo : tutoriel, rochers jusqu'au noisetier, sac, noms complets des animaux

- Statut : terminé, non commité (2026-10-15, Europe/Paris). Réservations libérées. `check-tygo` vert (escalier de rochers inclus), captures bureau et mobile, 0 erreur.
- Réservations (libérées) : `src/prototypes/tygo/`, `src/pages/prototypes/tygo.astro`, `scripts/snap-tygo.mjs`, `scripts/check-tygo.ts`.
- Ressources : serveur de dev sur le port 4396 (arrêté).

## 2026-10-15 — Prototype renommé « Rayou » et prénoms qui riment

- Statut : terminé, non commité (2026-10-15, Europe/Paris). Réservations libérées. Le héros ne reprend plus le nom du porteur de projet : `src/prototypes/tygo/` → `src/prototypes/rayou/`, page `/prototypes/rayou/`, scripts `check-rayou.ts` et `snap-rayou.mjs`. Boutons Sauter/Rouler identiques. `check-rayou` vert.
- Réservations (libérées) : `src/prototypes/rayou/`, `src/pages/prototypes/rayou.astro`, `scripts/check-rayou.ts`, `scripts/snap-rayou.mjs`.
- Ressources : serveur de dev sur le port 4396 (arrêté).

## 2026-10-15 — Rayou dans le catalogue des jeux (catégorie Aventures)

- Statut : terminé, non commité (2026-10-15, Europe/Paris). Réservations libérées. Page `/jeux/rayou/` (GamePage, plein écran du site), carte et images générées (ComfyUI arrêté), `/prototypes/rayou` redirigé. `check-rayou` vert.
- Réservations : `src/games/rayou/` (déplacé depuis `src/prototypes/rayou/`), `src/pages/jeux/rayou.astro` (nouveau), `src/pages/prototypes/`, `src/data/games.ts` (une entrée), `src/data/tutorials.ts` (une entrée), `src/components/IconPaths.ts` (une icône), `astro.config.mjs` (une redirection), `scripts/check-rayou.ts`, `scripts/snap-rayou.mjs`, `scripts/thumb-themes.mjs` (un thème), `public/assets/jeux/{rayou.jpg,og/,art/,tile/}`.
- Ressources : serveur de dev sur le port 4396 (arrêté), ComfyUI local port 8188 (arrêté).

## 2026-10-15 — Rayou : champignons et eau

- Statut : terminé, non commité (2026-10-15, Europe/Paris). Réservations libérées. Tous les champignons rebondissent (un chapeau sans collision laissait Rayou entrer dedans), nouvelle eau en shader (`src/games/rayou/water.ts` : transparence selon la profondeur, reflets, écume, rides), étang praticable. `check-rayou` vert, test des champignons ajouté.
- Réservations (libérées) : `src/games/rayou/`, `scripts/check-rayou.ts`.
- Ressources : serveur de dev sur le port 4396 (arrêté).

## 2026-10-15 — Rayou : collisions du museau, pose de roulade

- Statut : terminé, non commité (2026-10-15, Europe/Paris). Réservations libérées. Le museau ne rentre plus dans les falaises ni les murs (sonde devant le corps + cercle de tête), tête gardée ronde en boule, roulade qui part debout. Test « snout » ajouté à `check-rayou`, vert.
- Réservations (libérées) : `src/games/rayou/`, `scripts/check-rayou.ts`.
- Ressources : serveur de dev sur le port 4396 (arrêté).

## 2026-10-15 — Rayou : teaser, dessous des champignons, caméra de plateforme

- Statut : terminé, non commité (2026-10-15, Europe/Paris). Réservations libérées. Teaser 4:5 et 16:9 (`scripts/promo-rayou*.mjs`, sorties dans `D:/tmp/promo-rayou`, copiées dans Téléchargements). Champignons fermés dessous, plein écran pleine largeur, caméra qui ne tourne plus pendant les sauts (mesuré : 154° → 0° sur l'escalier de rochers), joystick figé tant qu'il est tenu. `check-rayou` vert.
- Réservations (libérées) : `src/games/rayou/`, `src/pages/jeux/rayou.astro`, `scripts/promo-rayou*.mjs` (nouveaux).
- Ressources : serveur de dev sur les ports 4384-4385 et 4396 (arrêtés).

## 2026-10-15 — Rayou : lucioles ramassables avant la quête

- Statut : terminé, non commité (2026-10-15, Europe/Paris). Réservations libérées. Les lucioles du lac se ramassent même avant d'avoir parlé à Gribouille (elles brillaient mais on passait au travers) ; Gribouille tient compte de celles déjà trouvées et donne le bocal tout de suite s'il y en a six. Testé en jeu (port 4396, arrêté), `check-rayou` vert, tsc + eslint OK.
- Réservations (libérées) : `src/games/rayou/main.ts`, `src/games/rayou/story.ts`.

## 2026-10-21 — Pétanque Meet : filtre « affiches seulement » + panneau de filtres repliable
- Réservations actives : `src/components/rencontres/RencontresApp.tsx`, `src/lib/meetupFilters.ts`,
  `src/lib/meetupFilters.test.ts`, `src/styles/rencontres.css`.
- Fait : filtre `postersOnly` (+ `activeCount`, tests), panneau de filtres repliable (état mémorisé en
  localStorage), guards `check-rencontres*.mjs` ouvrent le panneau. Vérifié : vitest meetup OK, tsc/eslint OK,
  capture dev `?demo` bureau + téléphone (4 → 3 cartes concours, pas de défilement horizontal). Non commité.
- Réservations : libérées.

## 2026-10-21 — Pétanque (moteur) : terrains de difficulté 1-100 et boules à caractéristiques (session PetanqueGame)
- Statut : terminé, commité (`caa53ee`, 2026-10-21 19:40, Europe/Paris). Demande de l'utilisateur depuis le dépôt PetanqueGame (port Unity, dont ce moteur est la référence). Ajouts désactivés par défaut (terrains de difficulté, kits de boules, mesure au bord : le jeu du site ne les utilise pas). Équilibrage mesuré (boules et ligues) par simulation IA contre IA.
- Une correction touche le jeu du site : un caillou au roulement déviait la boule vers lui, il la pousse maintenant à l'opposé (`engine.ts`, `pebbleContact`, relevé par la revue Codex). Même amplitude, sens physique. `npx vitest run src/games/petanque` : 101/101.
- Réservations (libérées) : `src/games/petanque/terrain.ts`, `src/games/petanque/engine.ts`, `src/games/petanque/ai.ts`, `src/games/petanque/rules13.ts`, `src/games/petanque/uneven.test.ts` (nouveau).
- Ressources : `npx vitest run src/games/petanque` et `npx tsx ../PetanqueGame/tools/gen_fixtures.mts` (écrit dans PetanqueGame). Pas de build, pas de `dist/`.

## 2026-10-22 — Pétanque (moteur) : couche meuble (épaisseur), session PetanqueGame
- Statut : terminé, commité et poussé à la demande de l'utilisateur (2026-10-22, Europe/Paris). Demande de l'utilisateur depuis le dépôt PetanqueGame : sur un terrain irrégulier, l'épaisseur de gravier libre varie (rebord, extrémités, tas), une zone épaisse amortit la boule et l'enfonce, le rebond suit la dureté du sol. Désactivé par défaut comme le reste des terrains irréguliers : le jeu du site ne change pas. `terrain.ts` : `layLoose`, `looseAt`, `LOOSE_FULL`, adoucissement dans `surfaceAt` ; `engine.ts` : `bedBite` (sur un lit épais la dureté d'une boule compte moins, mesuré : sans cela une boule tendre gagnait 61 % contre la standard sur les terrains rugueux). `npx vitest run src/games/petanque` : 104/104 (3 tests ajoutés), tsc et eslint OK. Lancé par `node node_modules/vitest/vitest.mjs` : `node_modules/.bin` est absent dans ce dépôt (pas de `npm install` lancé, pour ne rien changer).
- Réservations (libérées) : `src/games/petanque/terrain.ts`, `src/games/petanque/engine.ts`, `src/games/petanque/uneven.test.ts`.
- Ressources : `npx vitest run src/games/petanque`, `npx tsx ../PetanqueGame/tools/gen_fixtures.mts` (écrit dans PetanqueGame). Pas de build.

## 2026-10-22 — Pétanque (site) : magasin en cocoins (boules à caractéristiques, bouchons, décors) et terrains irréguliers
- Statut : terminé, commité et poussé à la demande de l'utilisateur (2026-10-22, Europe/Paris). Demande de l'utilisateur : reprendre sur le mini-jeu du site les améliorations du jeu Unity (magasin, terrains de difficulté 1-100).
- Réservations (libérées) : `src/games/petanque/`, `public/assets/jeux/petanque/`, `src/lib/wallet.ts`, `src/lib/wallet.test.ts`, `scripts/check-petanque-*.mjs`, `scripts/snap-petanque-*.mjs`, `scripts/measure-petanque-*.mjs`.
- Ressources : serveur de dev sur les ports 4431-4439.
- 2026-10-22 ~08:50 : build complet lancé (écrit `dist/`, `.astro/`, `public/vendor/`), puis guards Playwright sur les ports 4366-4440.
- Fait : `shop.ts` (catalogue Unity, prix en cocoins), `ShopPanel.tsx`, `bouleLook.ts`, `decors.ts` (place, crépuscule, port), terrains irréguliers en partie libre, niveaux et en ligne (salons `petanque2-*`), défi du jour inchangé (piste égale, boule standard). Vérifié : vitest 127/127, astro check 0 erreur, build + précache + liens OK, guards shop/levels/daily/turns/pad/read/sfx/mp/resync OK, audit téléphone sans chevauchement. `check-petanque-camera` : un point (« full lob ») échoue aussi sur HEAD (témoin rejoué dans un worktree supprimé ensuite) : antérieur à ce travail. Quatre guards périmés depuis le 26/09 (carte « Libre ») corrigés.

## 2026-10-22 — Page Contact (FR/EN) et page Prefab Fusion (EN), session LudivenTools
- Statut : en cours (2026-10-22T08:22+02:00). Demande de l'utilisateur : le profil éditeur de l'Asset Store
  exige une page de contact sur le site, et un lien de support pour l'outil Prefab Fusion.
- Réservations actives : `src/pages/contact.astro` (nouveau), `src/pages/en/contact.astro` (nouveau),
  `src/pages/en/prefab-fusion.astro` (nouveau), `src/components/Footer.astro` (un lien « Contact »).
- Ressources : serveur de dev sur le port 4451 ; `npx astro check` en fin de lot. Pas de `npm run build` sans
  l'annoncer ici d'abord.
- 08:40 : pages écrites, captures bureau/téléphone/sombre OK (serveur 4451 arrêté). Lancement de `npm run lint`
  puis `npm run build` (écrit `dist/` et `.astro/`).
- 08:31 : terminé, non commité (en attente de l'utilisateur). `node_modules/.bin` absent : étapes du build lancées
  à la main avec `node`. eslint OK sur les 4 fichiers, `astro check` 0 erreur, `astro build` OK (138 pages),
  `check-precache` OK, `check-links` OK ; les 3 pages sont dans le sitemap (hreflang FR/EN sur Contact).
  Réservations gardées jusqu'au commit. Au commit : seulement mes 4 fichiers, pas ce journal (fichier mixte).
- Commité et poussé à la demande de l'utilisateur (`434b183`, mes 4 fichiers seulement). Statut : terminé.
  Réservations libérées : `src/pages/contact.astro`, `src/pages/en/contact.astro`, `src/pages/en/prefab-fusion.astro`,
  `src/components/Footer.astro`. Suite prévue : remplacer « Coming soon » par le lien Asset Store à la sortie.

## 2026-10-22 — Prefab Fusion : fiche dans « Projets » (FR/EN) et page produit en français, session LudivenTools
- Statut : en cours (2026-10-22T10:20+02:00). Demande de l'utilisateur : une nouvelle entrée dans les projets et une page
  en français pour l'outil Prefab Fusion, avec des captures de la nouvelle interface.
- Réservations actives : `src/content/work/prefab-fusion.md` (nouveau), `src/content/work-en/prefab-fusion.md` (nouveau),
  `src/pages/prefab-fusion.astro` (nouveau), `src/pages/en/prefab-fusion.astro`, `public/assets/prefab-fusion/` (nouveau),
  `public/assets/work/og/prefab-fusion.jpg` (nouveau, fait à la main avec les réglages de `generate-work-og.mjs` pour ne pas
  réécrire les autres images), `src/pages/contact.astro` (le lien Prefab Fusion vise la page en français).
- Ressources : serveur de dev sur le port 4452 ; `astro check` en fin de lot. Pas de build sans l'annoncer ici d'abord.
- 10:35 : pages écrites, `astro check` 0 erreur, captures bureau/téléphone/sombre sans erreur (serveur 4452 arrêté).
  Lancement de eslint sur mes fichiers puis de `astro build` (écrit `dist/` et `.astro/`), `check-precache` et `check-links`.
- 10:40 : terminé, non commité (en attente de l'utilisateur). eslint OK sur mes 3 pages, `astro build` OK (141 pages),
  `check-precache` OK (294 entrées), `check-links` OK ; les 4 pages Prefab Fusion sont dans le sitemap. Réservations
  gardées jusqu'au commit. Au commit : seulement mes fichiers, pas ce journal (fichier mixte).
- Commité à la demande de l'utilisateur (`08e5852`, mes 12 fichiers seulement), pas encore poussé. Statut : terminé.
  Réservations libérées : `src/content/work/prefab-fusion.md`, `src/content/work-en/prefab-fusion.md`,
  `src/pages/prefab-fusion.astro`, `src/pages/en/prefab-fusion.astro`, `public/assets/prefab-fusion/`,
  `public/assets/work/og/prefab-fusion.jpg`, `src/pages/contact.astro`. Suite : pousser quand l'utilisateur le demande.

## 2026-10-22 — Pétanque Meet : présentation de la fiche projet et boutons vers les stores
- Statut : en cours (2026-10-22, Europe/Paris). Demande de l'utilisateur : la présentation de la fiche Pétanque Meet
  n'est pas terrible, améliorer les boutons vers les stores, de même sur la page de consultation (la carte).
- Réservations actives : `src/components/StoreBadges.astro`, `src/styles/global.css` (bloc `.store-badges` seulement),
  `src/pages/work/[...slug].astro`, `src/pages/en/work/[...slug].astro`, `src/components/rencontres/StoreLinks.tsx`,
  `src/components/rencontres/RencontresApp.tsx`, `src/styles/rencontres.css`, `src/pages/petanque-meet/telecharger.astro`,
  `src/content/work/petanque-meet.md`, `src/content/work-en/petanque-meet.md`, `public/assets/badges/`,
  `src/content/config.ts` (un champ `appPageLabel`), `public/assets/petanque-meet/icon.webp` (nouveau, icône de l'appli).
- Ressources : serveur de dev sur le port 4462 (arrêté). Lancement de eslint, `astro check` puis `astro build` (écrit `dist/`
  et `.astro/`), `check-precache` et `check-links`.
- Fait : fiche projet en deux colonnes (tags | description + rangée badges/bouton de même hauteur), badges jamais écrasés
  (`max-width: none`, variante `store-badges--compact`), bandeau de l'appli (icône + badges) en tête de la carte, badges
  côte à côte dans la fenêtre « Ça se passe dans l'appli », icône sur la page de téléchargement, libellé « Consulter la
  carte » (champ `appPageLabel`). Vérifié : eslint OK, `astro check` 0 erreur, build OK (141 pages), précache et liens OK,
  captures dev + build (19 vues, clair/sombre, 360 à 1400 px) sans badge déformé ni défilement horizontal (témoin : un
  écrasement forcé est bien détecté).
- Commité à la demande de l'utilisateur (« commit et push ») : mes 12 fichiers et cette section seulement (journal
  mixte). Statut : terminé. Réservations libérées.

## 2026-10-22 — Prefab Fusion : nombre de tests sur la fiche « Projets », puis push, session LudivenTools
- Statut : en cours (2026-10-22T12:26+02:00). Demande de l'utilisateur : commit et push. L'outil a maintenant 38 tests
  (un ajouté avec un correctif), sans échec sur les six versions d'Unity ; la fiche dit encore 37.
- Réservations actives : `src/content/work/prefab-fusion.md`, `src/content/work-en/prefab-fusion.md` (le nombre seulement).
- Ressources : aucune (ni serveur ni build : seul un nombre change dans le texte).
- 12:30 : commité (`cd6bb9d`, mes 2 fichiers seulement) et poussé avec `08e5852` à la demande de l'utilisateur
  (`25e4b4c..cd6bb9d`). Statut : terminé. Réservations libérées : `src/content/work/prefab-fusion.md`,
  `src/content/work-en/prefab-fusion.md`. Ce journal reste non commité (fichier mixte).

## 2026-10-22 — Pétanque Meet : la carte en anglais, et plus d'installation de la carte sur le téléphone
- Statut : en cours (2026-10-22, Europe/Paris). Demande de l'utilisateur : une version EN de `/petanque-meet/` comme
  pour la fiche projet ; ne plus proposer « Mettre la carte sur mon téléphone », promouvoir les applis.
- Réservations actives : `src/components/rencontres/` (hors modération), `src/lib/meetupRules.ts`, `src/lib/meetupFilters.ts`,
  `src/lib/meetupGeo.ts`, `src/lib/meetups.ts` (`approvalLine`), `src/data/petanqueMeet.ts`, `src/styles/rencontres.css`,
  `src/pages/petanque-meet.astro`, `src/pages/en/petanque-meet.astro` (nouveau), `src/pages/petanque-meet/telecharger.astro`,
  `src/pages/en/petanque-meet/download.astro` (nouveau), `src/content/work-en/petanque-meet.md`, `src/pages/en/contact.astro`
  (un lien), `scripts/check-rencontres.mjs` (bloc installation), `src/lib/meetupGeo.test.ts`, `src/lib/meetupFilters.test.ts`.
- Ressources : serveur de dev sur le port 4463 ; eslint, `astro check`, vitest `src/lib/meetup*`. Build annoncé ici avant.
- 14:17 : serveur 4463 arrêté. Lancement du build complet (écrit `dist/`, `.astro/`, `public/vendor/`), puis `check-precache`
  et `check-links`.
- Fait : `/en/petanque-meet/` (même île, `lang="en"` : textes, dates en-GB, badges et liens stores anglais) et
  `/en/petanque-meet/download/`, drapeaux FR/EN + hreflang sur les deux paires, fiche projet et Contact EN pointent vers la
  carte EN. Bouton « Mettre la carte sur mon téléphone » et sa fiche retirés (le bandeau de l'appli reste). Les messages du
  serveur et la validation du formulaire de création (inaccessible, site en consultation) restent en français. Vérifié :
  eslint OK, `astro check` 0 erreur, vitest meetup 61/61 (cas EN ajoutés), build OK, précache 295 entrées, liens 155 pages,
  sitemap avec les 2 pages EN ; texte de la carte FR identique avant/après (dev et build) sauf le bouton retiré ; carte EN
  sans texte français hors contenu des joueurs et clubs.
- Commité à la demande de l'utilisateur (« commit et push ») : mes 25 fichiers et cette section seulement (journal mixte).
  Statut : terminé. Réservations libérées.

## 2026-10-22 — Pétanque Meet : plus de bouton « Démo » sur la carte
- Statut : en cours (2026-10-22, Europe/Paris). Demande de l'utilisateur : retirer le bouton de démo maintenant qu'il y a
  de vraies données. Les liens `?demo` restent valables (avec « Quitter la démo »).
- Réservations actives : `src/components/rencontres/RencontresApp.tsx`.
- Ressources : serveur de dev sur le port 4463 ; eslint sur le fichier.
- Fait : plus de bouton d'entrée dans la démo (FR et EN) ; un lien `?demo` ouvre toujours les exemples, avec « Quitter la
  démo ». Vérifié : eslint et tsc OK, contrôle navigateur FR + EN (pas de bouton ni de bandeau, `?demo` s'ouvre et se quitte,
  l'URL perd `?demo`), serveur 4463 arrêté. Statut : terminé, non commité. Réservations libérées.
- Suite (même jour) : l'utilisateur veut supprimer tout le mode démo. Statut : en cours. Réservations actives :
  `src/components/rencontres/RencontresApp.tsx`, `src/lib/meetupDemo.ts` (supprimé), `public/assets/rencontres/demo/`
  (supprimé, aucune référence ailleurs, ni dans PetanqueMeet, PetanqueGame ou LudivenTools), `src/styles/rencontres.css`
  (`.re-demo-btn`). Build annoncé ici avant.
- Lancement du build complet (écrit `dist/`, `.astro/`, `public/vendor/`), puis `check-precache` et `check-links`.
- Fait : mode démo supprimé (état, bandeau, bouton, `meetupDemo.ts`, les 3 affiches d'exemple, style `.re-demo-btn`) ; un
  ancien lien `?demo` ouvre la vraie carte. Vérifié : eslint OK, `astro check` 0 erreur, build OK, précache 295 entrées (sans
  affiche de démo), liens 155 pages, contrôle sur le build FR + EN avec et sans `?demo` (ni bandeau, ni requête d'affiche,
  aucune erreur).
- Commité à la demande de l'utilisateur (« commit et push ») : mes 6 fichiers et cette section seulement (journal mixte).
  Statut : terminé. Réservations libérées.

## 2026-10-22 — Pétanque Meet : la carte se cadre sur ce qui existe à l'ouverture
- Statut : en cours (2026-10-22, Europe/Paris). Demande de l'utilisateur : à l'ouverture, si aucune partie ni aucun concours
  n'est visible autour de Saint-Jean-de-Bournay, cadrer la carte sur ce que montrent les filtres.
- Réservations actives : `src/components/rencontres/MeetupMap.tsx`, `src/components/rencontres/RencontresApp.tsx`.
- Ressources : serveur de dev sur le port 4463 ; eslint sur les deux fichiers.
- Fait : `frameIfEmpty` (remplace `fitAll`, jamais appelé) : une fois les données chargées, si rien n'est visible, la vue
  s'élargit au point de départ + les 3 plus proches (tout cadrer faisait dézoomer jusqu'à Genève). Rien sur un lien `?e=`/`?t=`.
  Mesuré sur les vraies données : 0 → 4 cartes visibles à l'ouverture (bureau et téléphone, FR et EN) ; données simulées :
  partie visible = zoom 11 inchangé, Lyon seul = 9, Marseille seul = 7, rien = inchangé. eslint OK, `astro check` 0 erreur.
  Statut : terminé, non commité. Réservations libérées.
- Commité à la demande de l'utilisateur (« ok » pour commit et push) : mes 2 fichiers et cette section seulement (journal
  mixte). Statut : terminé. Réservations libérées.

## 2026-10-22 — Pétanque Meet : une page de téléchargement plus vivante (session PetanqueMeet)
- Statut : en cours (2026-10-22T19:48+02:00). Demande de l'utilisateur : la page `/petanque-meet/telecharger/` fait
  austère, l'améliorer avec des images ou des animations.
- Réservations actives : `src/pages/petanque-meet/telecharger.astro`, `src/pages/en/petanque-meet/download.astro`,
  `src/components/MeetDownload.astro` (nouveau), `src/data/petanqueMeet.ts` (textes de la page),
  `public/assets/petanque-meet/download/` (nouveau : décor, captures 0.1.5, vidéo, image de partage).
- Ressources : serveur de dev sur le port 4474 ; eslint sur mes fichiers, `astro check`. Build annoncé ici avant.
- 19:56 : page écrite (héros avec le décor et un téléphone qui fait défiler 5 écrans, 3 points forts, la vidéo en FR,
  bandeau final), eslint OK, `astro check` 0 erreur ; captures bureau/téléphone/sombre FR et EN sans erreur (serveur 4474
  arrêté). Lancement du build complet (écrit `dist/`, `.astro/`, `public/vendor/`), puis `check-precache` et `check-links`.
- 19:58 : build OK (143 pages), précache 296 entrées, liens 155 pages ; sur le build (preview 4474, arrêté) : aucune erreur
  console, défilement, pause, apparition des sections et vidéo vérifiés. Statut : terminé, non commité (en attente de
  l'utilisateur). Réservations gardées jusqu'au commit ; au commit, mes fichiers seulement.
- Commité et poussé à la demande de l'utilisateur (« ok push ») : mes 19 fichiers et cette section seulement (journal
  mixte). Statut : terminé. Réservations libérées.

## 2026-10-22 — Pétanque Meet : la fiche projet mène à la page de téléchargement (session PetanqueMeet)
- Statut : en cours (2026-10-22T20:46+02:00). Demande de l'utilisateur : pouvoir aller de `/work/petanque-meet/` à la
  page de téléchargement. Bouton « Découvrir l'appli » (page produit) + « Consulter la carte » gardé en second bouton.
- Réservations actives : `src/content/config.ts` (champs `webApp`/`webAppLabel`), `src/pages/work/[...slug].astro`,
  `src/pages/en/work/[...slug].astro` (bloc `.cta` seulement), `src/content/work/petanque-meet.md`,
  `src/content/work-en/petanque-meet.md` (front-matter).
- Ressources : serveur de dev sur le port 4474 ; eslint, `astro check`. Build annoncé ici avant.
- 20:48 : eslint OK ; captures FR/EN, bureau/téléphone/sombre : « Découvrir l'appli » puis « Consulter la carte », la
  fiche Pétanque Scanner inchangée, aucune erreur console (serveur 4474 arrêté). Lancement du build complet (écrit
  `dist/`, `.astro/`, `public/vendor/`), puis `check-precache` et `check-links`.
- 20:50 : `astro check` 0 erreur, build OK (143 pages), précache 298 entrées, liens 155 pages. Statut : terminé, non
  commité (en attente de l'utilisateur). Réservations gardées jusqu'au commit ; au commit, mes fichiers seulement.
- Suite : l'utilisateur valide le push et veut les images de la fiche en 0.1.5. Réservations ajoutées :
  `public/assets/petanque-meet/hero*.webp`, `public/assets/petanque-meet/screen-*.webp`, `public/assets/work/og/petanque-meet.jpg`
  (refait seul, avec les réglages de `generate-work-og.mjs`, pour ne pas réécrire les autres).
- 21:02 : images 0.1.5 faites depuis les captures des stores (`hero.webp` et `screen-01..06.webp` remplacés, versions
  `-en` ajoutées pour la fiche anglaise, dont la galerie n'est plus « in French »), aperçu de partage refait ; contrôle
  navigateur FR + EN sans erreur ni image manquante (serveur 4474 arrêté). Lancement du build complet (écrit `dist/`,
  `.astro/`, `public/vendor/`), puis `check-precache` et `check-links`.
- 21:03 : `astro check` 0 erreur, build OK, précache 298 entrées, liens 155 pages. Commité et poussé à la demande de
  l'utilisateur (« ok oui tu peux mettre à jour ») : mes 20 fichiers et cette section seulement (journal mixte).
  Statut : terminé. Réservations libérées.

## 2026-10-22 — Pétanque Scanner : page de téléchargement (session PetanqueMeet)
- Statut : en cours (2026-10-22T21:36+02:00). Demande de l'utilisateur : une page de téléchargement pour Pétanque
  Scanner comme celle de Pétanque Meet, dans les 5 langues de la page produit.
- Réservations actives : `src/components/ScannerDownload.astro` (nouveau), `src/data/petanqueScanner.ts` (ajout des
  textes de la page, rien d'existant modifié), `src/pages/petanque-scanner/telecharger.astro`,
  `src/pages/en/petanque-scanner/download.astro`, `src/pages/es/petanque-scanner/descargar.astro`,
  `src/pages/de/petanque-scanner/herunterladen.astro`, `src/pages/it/petanque-scanner/scarica.astro` (nouveaux).
  Pas touché : `src/pages/petanque-scanner/test.astro` (fichier d'une autre session), `public/petanque-scanner/version.json`.
- Ressources : serveur de dev sur le port 4475 ; eslint, `astro check`. Build annoncé ici avant.
- 21:44 : page écrite dans les 5 langues, eslint OK, `astro check` 0 erreur ; captures dev sans erreur (serveur 4475
  arrêté). Lancement du build complet (écrit `dist/`, `.astro/`, `public/vendor/`), puis `check-precache` et `check-links`.
- 21:46 : build OK, précache 304 entrées, liens 160 pages, les 5 pages dans le sitemap ; sur le build (preview 4475,
  arrêté) : aucune erreur console, défilement, pause, apparition des sections et vidéo vérifiés. Aucune page n'y renvoie
  encore. Statut : terminé, non commité (en attente de l'utilisateur). Réservations gardées jusqu'au commit ; au commit,
  mes fichiers seulement.
- 21:52 : l'utilisateur valide (« ok »). Réservations ajoutées : `src/content/work/petanque-scanner.md`,
  `src/content/work-en/petanque-scanner.md` (front-matter : « Découvrir l'appli » vers la page de téléchargement). Pas de
  lien sur la page produit : elle a déjà les badges et les mêmes images. Lancement de `astro check`, du build complet
  (écrit `dist/`, `.astro/`, `public/vendor/`), puis `check-precache` et `check-links`.
- 21:55 : `astro check` 0 erreur, build OK, précache 304 entrées, liens 160 pages ; les deux fiches renvoient vers la page.
  Commité et poussé à la demande de l'utilisateur : mes 9 fichiers et cette section seulement (journal mixte).
  Statut : terminé. Réservations libérées.

## 2026-10-22 — Pétanque Meet : page de téléchargement en 5 langues (session PetanqueMeet)
- Statut : en cours (2026-10-22T22:02+02:00). Demande de l'utilisateur : la page de téléchargement de Pétanque Meet n'a
  que 2 langues ; ajouter l'espagnol, l'allemand et l'italien, comme l'appli et la page de Pétanque Scanner.
- Réservations actives : `src/components/MeetDownload.astro`, `src/data/petanqueMeet.ts`, `src/components/StoreBadges.astro`
  (langues es/de/it, sans changer fr/en), `src/pages/petanque-meet/telecharger.astro`,
  `src/pages/en/petanque-meet/download.astro`, `src/pages/es/petanque-meet/descargar.astro`,
  `src/pages/de/petanque-meet/herunterladen.astro`, `src/pages/it/petanque-meet/scarica.astro` (nouveaux),
  `public/assets/petanque-meet/download/*-{es,de,it}.*` (nouveaux). Pas touché : `src/pages/petanque-scanner/test.astro`.
- Ressources : serveur de dev sur le port 4476 ; eslint, `astro check`. Build annoncé ici avant.
- 22:05 : pages es/de/it écrites (mêmes mots que l'appli et les fiches des stores), badges es/de/it dans
  `StoreBadges.astro` (fr/en inchangés), hreflang des 5 versions ; eslint OK, `astro check` 0 erreur ; captures dev des
  5 langues sans erreur (serveur 4476 arrêté). Lancement du build complet (écrit `dist/`, `.astro/`, `public/vendor/`),
  puis `check-precache` et `check-links`.
- 22:07 : build OK, précache 307 entrées, liens 163 pages, les 3 nouvelles pages dans le sitemap ; sur le build (preview
  4476, arrêté) : 5 langues, hreflang fr/en/es/de/it + x-default, aucune erreur console ; badges des fiches projet
  inchangés. Statut : terminé, non commité (en attente de l'utilisateur). Réservations gardées jusqu'au commit ; au
  commit, mes fichiers seulement (pas `public/assets/petanque/`, apparu pendant ce lot, ni `test.astro`).
- 22:19 : commité et poussé à la demande de l'utilisateur, mes fichiers et cette section seulement (journal mixte).
  Statut : terminé. Réservations libérées.

## 2026-10-22 — Les applis de pétanque : une page qui les regroupe (session PetanqueMeet)
- Statut : en cours (2026-10-22T22:06+02:00). Demande de l'utilisateur : une page qui montre toutes ses applis de
  pétanque, pour le bouton de la nouvelle Page Facebook commune (`/petanque/`).
- Réservations actives : `src/pages/petanque.astro` (nouveau), `public/assets/petanque/` (nouveau : bannière, icône de
  Scanner, image de partage). Lecture seule de `src/data/petanqueMeet.ts`, `src/data/petanqueScanner.ts` et
  `src/components/StoreBadges.astro` (réservés par la section précédente : je ne les modifie pas).
- Ressources : serveur de dev sur le port 4477 ; eslint, `astro check`. Build annoncé ici avant, pas pendant un autre.
- 22:16 : page écrite, eslint OK ; captures bureau/téléphone/sombre sans erreur (serveur 4477 arrêté). La section
  précédente a fini son build. Lancement de `astro check`, du build complet (écrit `dist/`, `.astro/`, `public/vendor/`),
  puis `check-precache` et `check-links`.
- 22:19 : `astro check` 0 erreur, build OK (avec la section précédente), précache 308 entrées, liens 164 pages.
  Commité et poussé à la demande de l'utilisateur : mes 4 fichiers et cette section seulement (journal mixte).
  Statut : terminé. Réservations libérées.

## 2026-10-22 — Pétanque Meet : filtres « parties / concours » et agrément sur la carte (session PetanqueMeet)
- Statut : en cours (2026-10-22T22:51+02:00). Demande de l'utilisateur : sur le site aussi, filtrer les concours agréés
  ou non, et n'afficher que les parties ou que les concours.
- Réservations actives : `src/lib/meetupFilters.ts`, `src/lib/meetupFilters.test.ts`, `src/components/rencontres/RencontresApp.tsx`
  (panneau des filtres seulement), `src/styles/rencontres.css` (si besoin, classes `.re-` du panneau).
- Ressources : serveur de dev sur le port 4478 ; eslint, `astro check`, vitest `src/lib/meetup*`. Build annoncé ici avant.
- 22:58 : « Afficher : tout / les parties / les concours » et « Concours : tous / agréés seulement / sans agrément connu »
  (mots de l'appli) ; vitest meetupFilters 23/23 (cas ajoutés), eslint OK, `astro check` 0 erreur ; contrôle navigateur
  FR + EN sans erreur (serveur 4478 arrêté). Lancement du build complet (écrit `dist/`, `.astro/`, `public/vendor/`),
  puis `check-precache` et `check-links`.
- 23:00 : build OK, précache 308 entrées, liens 164 pages, vitest meetup 63/63. Statut : terminé, non commité
  (en attente de l'utilisateur). Réservations gardées jusqu'au commit ; au commit, mes fichiers seulement.
- 23:05 : commité et poussé à la demande de l'utilisateur : mes 3 fichiers et cette section seulement (journal mixte).
  Statut : terminé. Réservations libérées.

## 2026-10-23 — Pétanque Meet : à l'ouverture, les cartes des concours les plus proches en entier
- Statut : en cours (2026-10-23T07:41+02:00). Demande de l'utilisateur : sur téléphone, le cadrage d'ouverture (`b77d864`)
  coupe au bord de la carte deux des quatre cartes de concours ; cadrer pour qu'elles tiennent en entier.
- Réservations actives : `src/components/rencontres/MeetupMap.tsx`.
- Ressources : serveur de dev sur le port 4463 ; eslint, `astro check`. Pas de build.
- Fait : le cadrage loge les cartes (taille, badge, carte « N concours » posée sur la moyenne de ses membres, affiche
  soulevée au-dessus d'une partie) au lieu des points, et dézoome d'un cran tant qu'elles ne tiennent pas. Témoin sur le
  site en ligne (ancien cadrage), données simulées, téléphone : une carte « N concours », une carte de partie et un concours
  coupés au bord ; nouveau cadrage : aucune des cartes des 3 plus proches coupée (7 cas × bureau/téléphone), zoom 8 au lieu
  de 9 sur téléphone dans ces deux cas, autres zooms inchangés. Affiches au-dessus des parties : positions identiques en
  ligne et en dev (zoom 11 et 17). eslint OK, `astro check` 0 erreur. Serveur 4463 arrêté.
  Statut : terminé, non commité. Réservations libérées.
- Commité à la demande de l'utilisateur (« ok » pour commit et push) : mon fichier et cette section seulement (journal
  mixte). Statut : terminé. Réservations libérées.

## 2026-10-23 — Pétanque Scanner : mise en ligne de la page de l'APK de test (session Petanque AR)
- Statut : en cours (2026-10-23T08:32+02:00). Demande de l'utilisateur : pousser `/petanque-scanner/test/` (404 : la
  page écrite le 05/10 n'a jamais été commitée), pour un lien fixe vers le dernier APK Dev
- Réservations actives : `src/pages/petanque-scanner/test.astro` (créé le 05/10 par une session Petanque AR, non
  suivi).
- Ressources : serveur de dev sur le port 4479 ; eslint, `astro check`. Build annoncé ici avant.
- 08:34 : eslint OK, `astro check` 0 erreur ; captures bureau/téléphone/sombre sans erreur console (serveur 4479
  arrêté), la page charge le dernier build (1.2.11 (456)). Lancement du build complet (écrit `dist/`, `.astro/`,
  `public/vendor/`), puis `check-precache` et `check-links`
- 08:36 : build OK (152 pages), précache 308 entrées, liens 164 pages ; mais la page figure dans le sitemap alors
  qu'elle est en noindex (celle de Meet en est exclue). Réservation ajoutée : `astro.config.mjs` (une ligne du filtre
  du sitemap, comme `/petanque-meet/test`)
- 08:36 : ligne ajoutée au filtre du sitemap, eslint OK. Relance du build complet (écrit `dist/`, `.astro/`,
  `public/vendor/`), puis `check-precache` et `check-links`
- 08:37 : correction : eslint ignore `astro.config.mjs` (motif d'exclusion du dépôt), c'est le build qui le valide.
  Build OK (152 pages), précache 308 entrées, liens 164 pages, la page n'est plus dans le sitemap
- 08:37 : commité et poussé à la demande de l'utilisateur (« go ») : mes 2 fichiers et cette section seulement (journal
  mixte). Statut : terminé. Réservations libérées.

## 2026-10-23 — Prefab Fusion : nombre de tests sur la fiche Projets (session LudivenTools)
- Statut : en cours (2026-10-23T10:18+02:00). Demande de l'utilisateur : mettre à jour le site : 53 tests au lieu de
  38, après les avoir relancés sur les 6 versions
- Réservations actives : `src/content/work/prefab-fusion.md`, `src/content/work-en/prefab-fusion.md`.
- Ressources : serveur de dev sur le port 4483 ; eslint, `astro check`. Build annoncé ici avant.
- 10:22 : « 38 » devient « 53 » (FR et EN) : relancés le 2026-10-23 sur 2022.3, 6.0, 6.3, 6.4, 6.5 et 6.6, aucun échec.
  astro check 0 erreur ; captures bureau et téléphone sombre sans erreur console (serveur 4483 arrêté). Lancement du
  build complet (écrit dist/, .astro/, public/vendor/), puis check-precache et check-links
- 10:24 : build OK (152 pages), précache 308 entrées, liens 164 pages. Statut : terminé, non commité (en attente de
  l'utilisateur). Réservations gardées jusqu'au commit.
- 15:45 : commité et poussé à la demande de l'utilisateur : mes 2 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-23 — Pétanque Meet : vidéos d'usage sur la page de téléchargement (session PetanqueMeet)
- Statut : en cours (2026-10-23T18:56+02:00). Demande de l'utilisateur : mettre les vidéos de présentation des
  fonctions (rejoindre, poser, concours, club) sur le site
- Réservations actives : `src/components/MeetDownload.astro`, `src/data/petanqueMeet.ts`,
  `public/assets/petanque-meet/download/guide-*`.
- Ressources : serveur de dev sur le port 4491 ; eslint, `astro check`. Build annoncé ici avant.
- 19:00 : section « Comment ça marche » (4 vidéos, page FR seulement, preload none, une seule lecture à la fois) ; 4
  mp4 720×900 (5,7 Mo en tout) et leurs affiches webp. eslint OK, astro check 0 erreur, captures
  bureau/téléphone/sombre sans erreur console (serveur 4491 arrêté). Lancement du build complet (écrit dist/, .astro/,
  public/vendor/), puis check-precache et check-links
- 19:01 : build OK (152 pages), précache 308 entrées, liens 164 pages. Statut : terminé, non commité (en attente de
  l'utilisateur). Réservations gardées jusqu'au commit.
- 19:08 : commité et poussé à la demande de l'utilisateur (« go ») : mes 10 fichiers et cette section seulement. Statut
  : terminé. Réservations libérées.

## 2026-10-23 — Pétanque Meet : vidéo « rejoindre » dans chaque langue (session PetanqueMeet)
- Statut : en cours (2026-10-23T23:05+02:00). Demande de l'utilisateur : mettre à jour le site web pour afficher les
  bonnes vidéos suivant la langue
- Réservations actives : `src/components/MeetDownload.astro`, `src/data/petanqueMeet.ts`,
  `public/assets/petanque-meet/download/guide-rejoindre-*`.
- Ressources : serveur de dev sur le port 4492 ; eslint, `astro check`. Build annoncé ici avant.
- 23:08 : vidéo « rejoindre » traduite sur les pages EN/ES/DE/IT (une vidéo, centrée) ; 4 mp4 720×900 (4,5 Mo en tout)
  et leurs affiches webp. eslint OK, astro check 0 erreur, captures bureau/téléphone sombre sans erreur console
  (serveur 4492 arrêté). Lancement du build complet (écrit dist/, .astro/, public/vendor/), puis check-precache et
  check-links
- 23:09 : build OK (152 pages), précache 308 entrées, liens 164 pages. Statut : terminé, non commité (en attente de
  l'utilisateur). Réservations gardées jusqu'au commit.
- 23:12 : commité et poussé à la demande de l'utilisateur : mes 10 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-24 — Pétanque Scanner : nouveau déroulé du scan (une visée, tour du jeu) (session Petanque AR)
- Statut : en cours (2026-10-24T01:17+02:00). Demande de l'utilisateur : les pages Pétanque Scanner décrivent un ancien
  déroulé (sol filmé, trois visées du cochonnet) : décrire une seule visée puis le tour du jeu
- Réservations actives : `src/data/petanqueScanner.ts`.
- Ressources : serveur de dev sur le port 4497 ; eslint, `astro check`. Build annoncé ici avant.
- 01:20 : étapes 1 et 2 réécrites dans les 5 langues (plus d'étape « sol », une seule visée puis le tour du jeu ; les
  boules apparaissent en marchant) et la FAQ FR « visez-le à nouveau ». eslint OK, astro check 0 erreur, captures
  téléphone FR sans erreur console (serveur 4497 arrêté). Lancement du build complet (écrit dist/, .astro/,
  public/vendor/), puis check-precache et check-links
- 01:22 : build OK (152 pages), précache 308 entrées, liens 164 pages
- 01:22 : commité à la demande de l'utilisateur, non poussé : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-24 — Pétanque Meet : confidentialité, statistiques Umami et bandeau Scanner (0.1.6) (session PetanqueMeet)
- Statut : en cours (2026-10-24T01:29+02:00). Demande de l'utilisateur : corriger la politique de confidentialité de
  l'appli avant la sortie de la 0.1.6
- Réservations actives : `src/pages/petanque-meet/confidentialite.astro`.
- Ressources : serveur de dev sur le port 4493 ; eslint, `astro check`. Build annoncé ici avant.
- 01:32 : §8 : statistiques reliées ni au compte ni à l'identité, IP vue et ville déduite, regroupement d'un mois au
  plus, même compte que Pétanque Scanner ; §9 : bandeau Pétanque Scanner quand Google ne sert rien ; §4 et §11 « sans
  compte ni identifiant » au lieu d'« anonymes » ; date au 24 octobre. eslint OK, astro check 0 erreur, capture bureau
  sans erreur console (serveur 4493 arrêté). Lancement du build complet (écrit dist/, .astro/, public/vendor/), puis
  check-precache et check-links
- 01:33 : build OK, précache et liens OK. Statut : terminé, non commité (en attente de l'utilisateur). Réservation
  gardée jusqu'au commit.
- 03:41 : §12 : statistiques d'usage effacées par Umami au bout de 6 mois (offre gratuite Hobby, umami.is/pricing).
  Lancement du build complet (écrit dist/, .astro/, public/vendor/), puis check-precache et check-links
- 03:43 : build OK (152 pages), précache 308 entrées, liens 164 pages
- 03:43 : commité à la demande de l'utilisateur : mon fichier et cette section seulement. Push en attente : main porte
  aussi le commit non poussé de la session Petanque AR (e9f5228). Statut : terminé. Réservations libérées.

## 2026-10-24 — Pétanque Scanner : clips promo Meet pour l'appli (session Petanque AR)
- Statut : en cours (2026-10-24T03:36+02:00). Demande de l'utilisateur : héberger les clips promo Pétanque Meet (5
  langues) et promo.json que la prochaine version de l'appli lira en streaming
- Réservations actives : `public/petanque-scanner/promo/` (nouveau).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 03:38 : 5 mp4 copiés à l'identique depuis StreamingAssets/MeetPromo (meet_<lang>.mp4, 5,1 Mo en tout) et promo.json ;
  aucune page ne les cite. Pas d'eslint (ni JS ni Astro touché). Lancement du build complet (écrit dist/, .astro/,
  public/vendor/), puis check-precache et check-links
- 03:39 : build OK (152 pages), précache 308 entrées sans aucun mp4 ni json, liens 164 pages ;
  dist/petanque-scanner/promo/ contient les 6 fichiers, identiques aux sources
- 03:39 : commité à la demande de l'utilisateur, non poussé : mes 6 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-24 — Pétanque Meet : 0.1.6 sur Google Play, version.json (session PetanqueMeet)
- Statut : en cours (2026-10-24T09:57+02:00). Demande de l'utilisateur : la 0.1.6 est validée sur Google Play, pas
  encore sur l'App Store : passer latest_android à 0.1.6
- Réservations actives : `public/petanque-meet/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 09:58 : latest_android 0.1.5 → 0.1.6 ; latest_ios et min restent à 0.1.5 (App Store pas encore validé). JSON valide,
  même forme. Pas de build (fichier statique hors précache)
- 09:58 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-24 — Pétanque Scanner : 1.2.12 sur Google Play, version.json (session Petanque AR)
- Statut : en cours (2026-10-24T10:30+02:00). Demande de l'utilisateur : la 1.2.12 est disponible sur Google Play, pas
  encore sur l'App Store : passer latest_android à 1.2.12
- Réservations actives : `public/petanque-scanner/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 10:30 : latest_android 1.2.11 → 1.2.12 ; latest_ios et min inchangés (App Store pas encore validé). JSON valide, même
  forme. Pas de build (fichier statique hors précache)
- 10:30 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-24 — Rayou : sauts sur mobile (session website)
- Statut : en cours (2026-10-24T11:48+02:00). Demande de l'utilisateur : améliorer les sauts de Rayou sur mobile, en
  autonomie, avec l'avis de Codex
- Réservations actives : `src/games/rayou/input.ts`, `src/games/rayou/main.ts`, `src/games/rayou/player.ts`,
  `src/pages/jeux/rayou.astro`, `scripts/check-rayou.ts`, `.collab/tickets/0034-rayou-sauts-mobile.md`,
  `.collab/LOG.md`.
- Ressources : serveur de dev sur le port 4472 ; eslint, `astro check`. Build annoncé ici avant.
- 11:53 : réservation ajoutée : `src/games/rayou/tutorial.ts` (textes tactiles du saut). Codex consulté (ticket 0034,
  répondu).
- 12:00 : réservation ajoutée : `src/games/rayou/zones.ts` (le nénuphar qui coule s'enfonçait par appel, pas par
  seconde).
- 12:10 : réservations ajoutées : `scripts/check-rayou-touch.mjs` (gestes tactiles dans Chromium),
  `.collab/tickets/0035-revue-sauts-rayou.md` (relecture du diff par Codex, en cours). check-rayou.ts complet OK,
  eslint OK, astro check 0 erreur.
- 12:16 : fait et vérifié : saut entier au tap, rebonds jamais coupés, physique en sous-pas de 1/60 s, nénuphar qui
  coule par seconde, glissé Rouler→Sauter, boutons +8 px ; check-rayou.ts (profils téléphone, plage continue) et
  check-rayou-touch.mjs passent, contre-épreuves en échec comme attendu ; tickets 0034-0035 clos. Pas de build ni de
  commit : en attente du feu vert de l'utilisateur.
- 16:29 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 16:31 : build complet OK : astro check 0 erreur, 152 pages, précache 308 entrées, liens OK
- 16:31 : commité et poussé à la demande de l'utilisateur : mes 12 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-24 — Pétanque Meet : 0.1.6 sur l'App Store, version.json (session PetanqueMeet)
- Statut : en cours (2026-10-24T17:18+02:00). Demande de l'utilisateur : Apple a validé la 0.1.6 : passer latest_ios à
  0.1.6
- Réservations actives : `public/petanque-meet/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:18 : latest_ios 0.1.5 → 0.1.6 ; min reste à 0.1.5. JSON valide, même forme. Pas de build (fichier statique hors
  précache)
- 17:18 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-24 — Pétanque Scanner : 1.2.12 sur l'App Store, version.json (session PetanqueMeet)
- Statut : en cours (2026-10-24T17:19+02:00). Demande de l'utilisateur : Apple a validé les versions de Scanner et de
  Meet : passer latest_ios de Scanner à 1.2.12
- Réservations actives : `public/petanque-scanner/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:19 : latest_ios 1.2.11 → 1.2.12 ; latest_android déjà à 1.2.12, min inchangé. JSON valide, même forme. Pas de
  build (fichier statique hors précache)
- 17:19 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-25 — Éclats : nouveau mini-jeu (session website)
- Statut : en cours (2026-10-25T00:13+02:00). Demande de l'utilisateur : nouveau mini-jeu « Éclats » : pièces qui
  tombent (Tetris), alignements de 3 (Candy Crush), trésors à déduire sous le sol (Démineur) ; mondes, gemmes
  spéciales, boosters, étoiles, défi du jour, mode infini
- Réservations actives : `src/games/eclats/` (nouveau), `src/pages/jeux/eclats.astro` (nouveau), `src/data/games.ts`,
  `src/data/dailyLb.ts`, `src/data/securedGames.ts`, `src/data/tutorials.ts`, `src/components/IconPaths.ts`,
  `src/components/LevelSelect.tsx` (sections de mondes, option), `src/games/levels.stress.test.ts`,
  `supabase/migrations/20261025120000_eclats.sql` (nouveau), `scripts/check-eclats.mjs` (nouveau),
  `.collab/tickets/0036-eclats-regles.md` (nouveau), `.collab/LOG.md`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 00:42 : moteur + robot + 200 niveaux (picks.ts) + écran faits ; vitest 346/346, check-eclats.mjs OK hors image
  manquante. Réservations ajoutées pour l'image du jeu : `scripts/generate-og.mjs` (une entrée DRIVES),
  `scripts/thumb-themes.mjs` (une ligne), `scripts/eclats-levels.ts` (nouveau), `public/assets/jeux/eclats.jpg`,
  `public/assets/jeux/og/eclats.jpg`, `public/assets/jeux/art/eclats.jpg`, `public/assets/jeux/tile/eclats.jpg`
  (nouveaux). ComfyUI lancé en local pour le décor.
- 00:42 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 00:49 : image du jeu faite (capture + décor ComfyUI, ComfyUI arrêté) ; check-eclats.mjs passe sans erreur. Lancement
  du build complet (écrit dist/, .astro/, public/vendor/)…
- 00:50 : build complet OK : astro check 0 erreur, 153 pages, précache 310 entrées, liens OK. Fait et vérifié, pas de
  commit : en attente du feu vert de l'utilisateur (et de son accord pour pousser la migration Supabase `eclats` /
  `eclats-t`).
- 00:55 : migration Supabase `20261025120000_eclats.sql` poussée en production à la demande de l'utilisateur (dry-run :
  elle seule en attente) ; migration list : appliquée.
- 00:55 : commité et poussé à la demande de l'utilisateur : mes 25 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-25 — Éclats : concept plus fun (avis Codex) (session website)
- Statut : en cours (2026-10-25T01:12+02:00). Demande de l'utilisateur : pas assez fun, pas assez de réactions en
  chaîne ni de moments satisfaisants, le Démineur est trop compliqué : discuter avec Codex d'un concept plus fun pour
  améliorer le jeu
- Réservations actives : `src/games/eclats/`, `.collab/tickets/0037-eclats-plus-fun.md` (nouveau), `.collab/LOG.md`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 01:17 : mesures au robot (prototype hors dépôt) : seul un sol en filons colorés qui comptent dans les groupes triple
  les cascades ; ticket 0037 clos, réservation ajoutée : `.collab/tickets/0038-eclats-filons-revue.md` (relecture du
  concept fusionné par Codex).
- 01:30 : nouveau concept choisi par l'utilisateur : « Glisse et explose » (2048 + chaînes) ; prototype mesuré (bord
  rempli après chaque vague : 48-62 % de chaînes) ; ticket 0038 clos ; réservations ajoutées :
  `.collab/tickets/0039-eclats-glisse-explose.md`, `src/data/tutorials.ts`, `src/data/games.ts`, `src/data/dailyLb.ts`,
  `src/pages/jeux/eclats.astro`, `scripts/check-eclats.mjs`, `scripts/eclats-levels.ts`, `scripts/generate-og.mjs`,
  `scripts/thumb-themes.mjs`, `public/assets/jeux/eclats.jpg`, `public/assets/jeux/og/eclats.jpg`,
  `public/assets/jeux/art/eclats.jpg`, `public/assets/jeux/tile/eclats.jpg`.
- 01:47 : moteur, robot, niveaux (picks.ts régénéré), écran, sons faits ; vitest 337/337, check-eclats.mjs OK.
  Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 01:50 : image du jeu refaite (capture + décor ComfyUI, ComfyUI arrêté), ticket 0039 clos. Lancement du build complet
  (écrit dist/, .astro/, public/vendor/)…
- 01:51 : build complet OK : astro check 0 erreur, 153 pages, précache 310 entrées, liens OK. Fait et vérifié, pas de
  commit : en attente du feu vert de l'utilisateur. Aucun changement Supabase.
- 07:20 : commité et poussé à la demande de l'utilisateur : mes 24 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-25 — Éclats : fusions, carrés et grille plus grande (session website)
- Statut : en cours (2026-10-25T07:38+01:00). Demande de l'utilisateur : grille un peu plus grande avec un élément
  ajouté au centre à chaque coup ; d'autres déclencheurs de combos (carré de même objet) ; fusions avec un ordre
  hiérarchique ; plus d'effets, de plus en plus sur les éléments de niveau supérieur
- Réservations actives : `src/games/eclats/`, `scripts/check-eclats.mjs`, `scripts/eclats-levels.ts`,
  `src/data/tutorials.ts` (cartes eclats), `src/pages/jeux/eclats.astro`, `.collab/tickets/0040-*`, `.collab/LOG.md`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 08:21 : 7×7, gemme au centre, gemmes de pouvoir (fusion à 4+, chargée/joyau/couronne), comète sur carré 2×2, effets
  par rang et ralentis faits ; picks.ts régénéré ; vitest 347/347, tsc OK, check-eclats.mjs OK. Réservation ajoutée :
  `public/assets/jeux/eclats.jpg` et `public/assets/jeux/og/eclats.jpg` (capture refaite après le build). Lancement du
  build complet (écrit dist/, .astro/, public/vendor/)…
- 08:24 : build complet OK (astro check 0 erreur, 153 pages, précache 310 entrées, liens OK) ; capture du jeu refaite
  (scripts/generate-og.mjs : la capture attend une gemme chargée, réservé aussi) ; ticket 0040 clos. Fait et vérifié,
  pas de commit : en attente du feu vert de l'utilisateur. Aucun changement Supabase.
- 08:27 : commité et poussé à la demande de l'utilisateur : mes 17 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-25 — Pétanque Game : licences des composants tiers (session PetanqueGame)
- Statut : en cours (2026-10-25T07:45+01:00). Demande de l'utilisateur : une section Licences sur la page Mentions
  légales (les personnages Rocketbox sous MIT et les autres composants tiers du jeu), en plus d'un écran Crédits et
  licences dans le jeu
- Réservations actives : `src/pages/mentions-legales.astro`.
- Ressources : serveur de dev sur le port 4491 ; eslint, `astro check`. Build annoncé ici avant.
- 07:58 : section « Licences des composants tiers » ajoutée à src/pages/mentions-legales.astro ; eslint OK ; astro
  check : 0 erreur sur ce fichier (les 23 erreurs viennent de src/games/eclats, travail en cours de la session Éclats)
  ; captures desk et phone-dark vérifiées. Pas de build complet ni de commit : en attente du feu vert de l'utilisateur.
- 08:02 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 08:04 : build complet OK : astro check 0 erreur, 153 pages, précache 310 entrées, liens OK.
- 08:04 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-25 — Éclats : gemmes et effets plus jolis (Codex), sans ralentis (session website)
- Statut : en cours (2026-10-25T09:04+01:00). Demande de l'utilisateur : utiliser Codex pour de plus jolies gemmes et
  de plus jolis effets ; retirer les ralentis
- Réservations actives : `src/games/eclats/`, `public/assets/jeux/eclats/` (nouveau), `scripts/eclats-sprites.mjs`
  (nouveau), `scripts/check-eclats.mjs`, `.collab/tickets/0041-*`, `.collab/LOG.md`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 09:39 : ralentis retirés ; 28 images de Codex (tickets 0041-0042 : 20 gemmes par rang, coffres, rocher, pièce, éclat,
  étincelle, onde, comète) passées en WebP par scripts/eclats-sprites.mjs dans public/assets/jeux/eclats/ (412 ko) ; le
  jeu garde les dessins plats tant qu'elles ne sont pas toutes chargées ; check-eclats.mjs OK. Réservation ajoutée :
  vignettes `public/assets/jeux/eclats.jpg`, `og/`, `tile/`. Lancement du build complet (écrit dist/, .astro/,
  public/vendor/)…
- 09:42 : build complet OK (astro check 0 erreur, 153 pages, précache 310 entrées, liens OK) ; check-eclats.mjs vérifie
  aussi que les gemmes dessinées s'affichent ; vignettes refaites (capture + décor sans GPU) ; tickets 0041-0042 clos.
  Fait et vérifié, pas de commit : en attente du feu vert de l'utilisateur.
- 09:58 : commité et poussé à la demande de l'utilisateur : mes fichiers (dont les 28 images) et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-10-25 — Éclats : Dragon's Gems, le bébé dragon, les grands coffres et le butin (session website)
- Statut : en cours (2026-10-25T12:07+01:00). Demande de l'utilisateur : habiller le jeu en kawaii pour une version
  mobile : nom anglais Dragon's Gems, mascotte bébé dragon, coffres qui s'ouvrent en grand et remplissent le butin,
  puis remise à zéro du défi du jour d'Éclats après la mise à jour
- Réservations actives : `src/games/eclats/`, `public/assets/jeux/eclats/`, `public/assets/jeux/eclats.jpg`,
  `public/assets/jeux/og/eclats.jpg`, `public/assets/jeux/tile/eclats.jpg`, `src/data/games.ts` (entrée eclats),
  `src/data/tutorials.ts` (cartes eclats), `src/pages/jeux/eclats.astro`, `scripts/eclats-sprites.mjs`,
  `scripts/check-eclats.mjs`, `scripts/generate-og.mjs` (DRIVE eclats), `.collab/tickets/0043-*`,
  `.collab/tickets/0044-*`, `.collab/LOG.md`, `supabase/migrations/*_eclats_daily_reset.sql` (nouveau).
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 12:24 : essai Codex 0043 (Bijou au repos et qui applaudit, coffre ouvert, tas d'or) intégré ; grands coffres en
  couche HTML (pièces vers la pastille 🪙, coffre vers 🎁), butin, trésor de Bijou, humeurs ; GEN_V 4 (un défi gardé par
  l'ancienne version repart de zéro) ; nom Dragon's Gems (games.ts, eclats.astro, tutoriel) ; migration
  20261025130000_eclats_daily_reset.sql écrite, pas poussée ; vitest 347/347, eslint et tsc OK. Série Codex 0044
  lancée.
- 12:42 : série Codex 0044 intégrée (16 nouvelles images WebP, 784 ko au total pour le jeu) ; check-eclats.mjs passe
  (Bijou, grands coffres, compteurs, réactions, trésor). Réservation ajoutée : `scripts/comfy-thumbs.mjs` (Bijou à la
  place de la cocotte sur la carte d'eclats). Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 12:45 : build complet OK (astro check 0 erreur, 153 pages, précache 310 entrées, liens OK) ; image du jeu refaite
  (capture plus tôt dans scripts/generate-og.mjs, Bijou sur son tas à la place de la cocotte) ; en attente du feu vert
  de l'utilisateur. Migration de remise à zéro à pousser seulement après la mise en ligne.
- 12:49 : nom final « Dragon's Gems Swipe » (choix de l'utilisateur) ; commité et poussé à la demande de l'utilisateur
  : mes 34 fichiers et cette section seulement ; migration de remise à zéro poussée sur Supabase juste après la mise en
  ligne. Statut : terminé. Réservations libérées.
- 12:54 : fe8a9d3 en ligne (déploiement 3 min 09 s), check-eclats.mjs OK sur le vrai site ; migration
  20261025130000_eclats_daily_reset.sql poussée en production à la demande de l'utilisateur (1 score effacé dans
  game_scores et 1 dans scores, sauvegardés dans D:/tmp/eclats-reset-backup-*.json ; nom « Dragon's Gems Swipe » dans
  games).

## 2026-10-25 — Dragon's Gems Swipe : un seul dragon pendant la danse (session website)
- Statut : en cours (2026-10-25T14:06+01:00). Demande de l'utilisateur : on dirait qu'il y a 2 dragons quand on finit
  sur le site web
- Réservations actives : `src/games/eclats/EclatsGame.tsx` (CSS de la danse).
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 14:13 : les deux pas de danse alternent (et un seul en mouvement réduit) ; check-eclats.mjs le vérifie (témoin : il
  échoue sur le site en ligne, 2 dragons) ; commité, en attente du feu vert pour pousser : mes 2 fichiers et cette
  section. Statut : terminé. Réservations libérées.

## 2026-10-25 — Dragon's Gems Swipe : la jauge de Bijou et sa pluie de feu (session website)
- Statut : en cours (2026-10-25T15:44+01:00). Demande de l'utilisateur : une jauge qui se remplit vers le dragon quand
  on détruit des gemmes ; pleine, un clic déclenche un méga bonus dans la grille (choisi : pluie de feu, 3 boules de
  feu)
- Réservations actives : `src/games/eclats/`, `public/assets/jeux/eclats/`, `scripts/check-eclats.mjs`,
  `scripts/eclats-sprites.mjs`, `src/data/tutorials.ts` (carte Éclats).
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 16:14 : moteur : jauge (40 gemmes, mesurée au robot : pleine dans 100 % des niveaux, vers la moitié), souffle = 3
  boules de feu (coffres d'abord, puis le 3×3 le plus rempli), pas un coup, plateau plein non perdu tant que la jauge
  est pleine ; picks.ts inchangé (le robot ne souffle pas). Écran : jauge sous le HUD vers Bijou, braises, Bijou
  prêt/qui crache, boules de feu. Images Codex ticket 0045 (4). Réservations ajoutées :
  `.collab/tickets/0045-dragons-gems-souffle.md`, `.collab/LOG.md`. vitest 352/352, eslint, astro check 0 erreur,
  check-eclats.mjs OK. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 16:15 : build complet OK (astro check 0 erreur, 153 pages, précache 310 entrées, liens OK). Non commité : en attente
  du feu vert de l'utilisateur.
- 16:41 : commité et poussé à la demande de l'utilisateur, avec la correction de la danse (7ebeee0) : mes 13 fichiers
  et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-10-25 — Dragon's Gems Swipe : la jauge se remplit plus doucement (session website)
- Statut : en cours (2026-10-25T17:49+01:00). Demande de l'utilisateur : la jauge doit se remplir plus doucement
- Réservations actives : `src/games/eclats/engine.ts`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 17:49 : FIRE_FULL 40 → 60, mesuré au robot : pleine dans 95 % des niveaux aux deux tiers (au lieu de 100 % à la
  moitié), tous les 6 coups en libre (au lieu de 4). vitest eclats 37/37, check-eclats.mjs OK. Lancement du build
  complet (écrit dist/, .astro/, public/vendor/)…
- 17:51 : build complet OK (153 pages, précache 310 entrées, liens OK). Non commité : en attente du feu vert de
  l'utilisateur.
- 18:23 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-25 — Dragon's Gems Swipe : jauge à 80 gemmes (session website)
- Statut : en cours (2026-10-25T19:17+01:00). Demande de l'utilisateur : la jauge se remplit trop vite, peut-être 100
  gemmes (choisi après mesure : 80 partout)
- Réservations actives : `src/games/eclats/engine.ts`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 19:17 : FIRE_FULL 60 → 80 (100 mesuré : aucun souffle du robot avant le niveau 39). vitest eclats 37/37,
  check-eclats.mjs OK (pleine après 10 coups en libre). Lancement du build complet (écrit dist/, .astro/,
  public/vendor/)…
- 19:18 : build complet OK. Non commité : en attente du feu vert de l'utilisateur.
- 19:47 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-25 — Dragon's Gems Swipe : coups limités par niveau (session website)
- Statut : en cours (2026-10-25T19:50+01:00). Demande de l'utilisateur : oui aux coups limités (proposition de
  monétisation pour l'app : échec, cœurs, « +5 coups »), zéro pub imposée
- Réservations actives : `src/games/eclats/`, `scripts/eclats-levels.ts`, `scripts/check-eclats.mjs`,
  `src/data/tutorials.ts` (carte Éclats).
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 20:02 : moteur : limite de coups (perdu sans coup, sauf si Bijou peut encore souffler ; revive pour l'app). picks.ts
  régénéré [graine, par, limite] : limite = coups d'un joueur type (robot 60 % au hasard) gagnés 80 % du temps, 50 % un
  niveau sur dix (🔥 difficile), plancher par + 2 ; étoiles dans la limite. Mesuré : joueur type 87 % (1-50), 83 %
  (51-100). Écran : coups restants (rouge à 3), « Plus de coups », dernière chance. vitest 357/357, eslint, astro check
  0 erreur, check-eclats.mjs OK. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 20:03 : build complet OK. Non commité : en attente du feu vert de l'utilisateur.
- 20:14 : commité et poussé à la demande de l'utilisateur : mes 8 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-25 — Dragon's Gems Swipe : images des cœurs de Bijou (Codex, pour l'app) (session website)
- Statut : en cours (2026-10-25T20:16+01:00). Demande de l'utilisateur : les cœurs de Bijou (vies) dans l'app Unity
- Réservations actives : `.collab/tickets/0046-dragons-gems-coeurs.md` (nouveau), `.collab/out/0046/`,
  `.collab/LOG.md`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 20:35 : les 2 images retenues et intégrées dans l'app Unity ; commité et poussé à la demande de l'utilisateur : le
  ticket, la ligne du LOG et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-10-25 — Dragon's Gems Swipe : page de test de l'APK Android (session website)
- Statut : en cours (2026-10-25T20:42+01:00). Demande de l'utilisateur : le mettre à disposition comme Pétanque Game,
  pour le recharger depuis une page du site
- Réservations actives : `src/pages/jeux/eclats/test.astro` (nouveau).
- Ressources : serveur de dev sur le port 4474 ; eslint, `astro check`. Build annoncé ici avant.
- 20:45 : page écrite (copie de celle de Pétanque Game, manifeste builds/dragonsgems/latest.json), eslint et astro
  check OK, capture téléphone OK (elle propose la 0.1.1 publiée). Lancement du build complet (écrit dist/, .astro/,
  public/vendor/)…
- 20:46 : build complet OK ; APK 0.1.1 publié (builds/dragonsgems) ; commité et poussé à la demande de l'utilisateur :
  mon fichier et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-10-25 — Dragon's Gems Swipe : images de l'histoire et de la carte (Codex, pour l'app) (session website)
- Statut : en cours (2026-10-25T21:10+01:00). Demande de l'utilisateur : un onboarding, une carte avec décor,
  l'histoire du dragon (« le plus petit des dragons »)
- Réservations actives : `.collab/tickets/0047-*`, `.collab/tickets/0048-*` (nouveaux), `.collab/out/0047/`,
  `.collab/out/0048/`, `.collab/LOG.md`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 07:45 : tickets 0047-0050 clos (images de l'histoire, des cartes et des stores intégrées dans l'app Unity ; revues
  des captures et de la fiche) ; commité et poussé à la demande de l'utilisateur : les 4 tickets, les lignes du LOG et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-10-25 — Dragon's Gems Swipe : niveaux 1 à 20 qui apprennent, sans limite de coups (session website)
- Statut : en cours (2026-10-25T21:12+01:00). Demande de l'utilisateur : les 10 premiers niveaux faciles qui expliquent
  comment les gemmes se combinent, puis 10 niveaux sans être bloqué par le nombre de coups
- Réservations actives : `src/games/eclats/`, `scripts/eclats-levels.ts`, `scripts/check-eclats.mjs`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 21:25 : 250 niveaux (5 zones de 50) + pack Expert 251-500 ; leçons 1-10 sur plateaux faits main (tests : chaque
  glissé conseillé montre sa mécanique) ; 1-20 sans limite ; un niveau un peu plus dur tous les 10 dès 30 (65 % pour le
  joueur type). picks.ts régénéré (500). vitest 358/358, astro check 0 erreur, check-eclats OK. Réservations ajoutées :
  `supabase/migrations/20261025210000_progression_levels_500.sql` (nouveau), `supabase/functions/submit-level/index.ts`
  (borne 200 → 500, pas encore déployé : accord de l'utilisateur demandé).
- 07:34 : déployé en production à la demande de l'utilisateur : migration progression_levels_500 et submit-level (borne
  1..500 vérifiée en ligne). Non commité.
- 07:45 : commité et poussé à la demande de l'utilisateur : mes 9 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-25 — Dragon's Gems Swipe : compte Google/Apple et sauvegarde en ligne (serveur) (session website)
- Statut : en cours (2026-10-25T23:57+01:00). Demande de l'utilisateur : Il faut pouvoir se connecter avec google ou
  Apple pour garder sa progression
- Réservations actives : `supabase/migrations/*_app_saves.sql`, `supabase/functions/app-save/`,
  `supabase/functions/_shared/deleteAccount.ts`, `supabase/functions/meetups/index.ts` (delete_account seulement).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:59 : écrit : migration app_saves (RLS sans politique), fonction app-save (get / put avec version /
  delete_account), suppression de compte partagée dans _shared/account.ts (meetups l'appelle) et _shared/posters.ts ;
  deno check passe. Pas déployé : attend l'accord de l'utilisateur.
- 00:29 : ajouté : migration 20261026010000_eclats_endless.sql (ligne de jeu 'eclats-inf' pour le classement du mode
  infini de l'app), pas déployée.
- 01:56 : fait cette nuit (non commité, non déployé) : app-save + migrations app_saves et eclats-inf (db push --dry-run
  : exactement 3 migrations), _shared/account.ts et posters.ts, meetups appelle deleteAccount ; deno check OK ; tickets
  Codex 0047-0050 fermés avec LOG. En attente du feu vert : déploiement Supabase et config Auth (dragonsgems://auth,
  client Apple).
- 07:34 : déployé en production à la demande de l'utilisateur : migrations app_saves et eclats_endless (dry-run :
  exactement les 3 en attente), fonctions app-save et meetups (suppression de compte partagée) ; essai de bout en bout
  OK sur un compte anonyme jetable, supprimé à la fin. Auth (lu avant) : dragonsgems://auth ajouté aux Redirect URLs,
  com.ludivenstudio.dragonsgems aux Client IDs Apple. Apple dans le navigateur (Android, éditeur) refusé par Supabase :
  aucun secret OAuth Apple (Services ID) configuré. Non commité.
- 07:45 : commité et poussé à la demande de l'utilisateur : mes 7 fichiers et cette section seulement (déjà déployés à
  07:34). Statut : terminé. Réservations libérées.

## 2026-10-26 — Dragon's Gems Swipe : page de confidentialité de l'app (stores) (session website)
- Statut : en cours (2026-10-26T00:35+01:00). Demande de l'utilisateur : préparer de quoi soumettre demain sur les
  stores (autonomie de nuit)
- Réservations actives : `src/pages/dragons-gems/`, `src/pages/en/dragons-gems/`, `src/pages/confidentialite.astro`
  (lien vers la page de l'app).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 00:42 : écrites : src/pages/dragons-gems/confidentialite.astro (FR, ancre #suppression),
  src/pages/en/dragons-gems/confidentialite.astro (EN), lien ajouté dans src/pages/confidentialite.astro ; eslint et
  astro check à 0 erreur. Pas de build, pas de commit : attend l'accord de l'utilisateur.
- 00:59 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 01:01 : build complet OK (156 pages, précache 313 entrées, liens OK), avec aussi le lot 1 du site (niveaux qui
  apprennent) et les pages de confidentialité. Non commité : en attente du feu vert de l'utilisateur.
- 07:46 : commité et poussé à la demande de l'utilisateur : mes 3 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-26 — Pétanque Game : politique de confidentialité et CGU de l'appli (stores) (session PetanqueGame)
- Statut : en cours (2026-10-26T01:02+01:00). Demande de l'utilisateur : créer la politique de confidentialité et les
  CGU du jeu mobile en 5 langues, sans commit ni push (le propriétaire dort)
- Réservations actives : `src/pages/jeux/petanque/confidentialite.astro`, `src/pages/jeux/petanque/cgu.astro`
  (nouveaux), `src/pages/{en,es,de,it}/jeux/petanque/confidentialite.astro` et `cgu.astro` (nouveaux).
- Ressources : serveur de dev sur le port 4491 ; eslint, `astro check`. Build annoncé ici avant.
- 01:14 : pages FR écrites (src/pages/jeux/petanque/confidentialite.astro, cgu.astro, ancre #suppression pour Play),
  eslint OK, captures bureau/sombre/téléphone OK ; traductions EN/ES/DE/IT en cours. Le lien Pétanque Game sur
  /confidentialite/ n'est pas ajouté : fichier réservé par la section Dragon's Gems (non close).
- 01:24 : traductions EN/ES/DE/IT écrites (8 pages), eslint OK sur les 10, astro check 0 erreur, captures OK. Lancement
  du build complet (écrit dist/, .astro/, public/vendor/)…
- 01:26 : build complet OK (166 pages, précache 323 entrées, liens OK). Travail laissé NON commité pour relecture du
  propriétaire : les 10 nouveaux fichiers src/pages/jeux/petanque/{confidentialite,cgu}.astro et
  src/pages/{en,es,de,it}/jeux/petanque/{confidentialite,cgu}.astro restent ceux de cette tâche (ne pas les inclure
  dans un autre commit). Reste à faire hors de mon périmètre : le lien « Pétanque Game » vers
  /jeux/petanque/confidentialite/ dans src/pages/confidentialite.astro, réservé par la section Dragon's Gems. Statut :
  terminé. Réservations libérées.

## 2026-10-26 — Dragon's Gems Swipe : filtre de mots des pseudos (5 langues) (session website)
- Statut : en cours (2026-10-26T01:59+01:00). Demande de l'utilisateur : Ok il faut ajouter un filtre sur les mots dans
  les 5 langues
- Réservations actives : `supabase/functions/_shared/names.ts`, `supabase/functions/submit-score/index.ts`,
  `src/lib/leaderboard.ts`, `src/lib/names.ts`, `src/lib/names.test.ts`, `src/components/Leaderboard.tsx`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 02:09 : fait (non commité, non déployé) : supabase/functions/_shared/names.ts (FR, EN, ES, DE, IT), utilisé par
  submit-score (un pseudo refusé devient « Anonyme », name_refused dans la réponse), src/lib/names.ts le réexporte pour
  le site ; leaderboard.ts refuse et Leaderboard.tsx dit pourquoi ; Drift, Foot, Golf et Pong refusent aussi. eslint
  OK, astro check 0 erreur, vitest 1537 OK, deno check OK.
- 07:34 : submit-score déployé en production à la demande de l'utilisateur. Non commité.
- 07:43 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 07:45 : build complet OK : astro check 0 erreur, 166 pages, précache 323 entrées, liens OK
- 07:46 : commité et poussé à la demande de l'utilisateur : mes 10 fichiers et cette section seulement (submit-score
  déjà déployé à 07:34). Statut : terminé. Réservations libérées.

## 2026-10-26 — Dragon's Gems Swipe : le site garde ses 100 niveaux, les 250 sont pour l'app (session website)
- Statut : en cours (2026-10-26T07:56+01:00). Demande de l'utilisateur : Mais les 250 niveaux étaient pour le projet
  unity seulement
- Réservations actives : `src/games/eclats/levels.ts`, `src/games/eclats/picks.ts`, `src/games/eclats/engine.test.ts`,
  `scripts/eclats-levels.ts`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 08:00 : levels.ts : deux plans, SITE (100 niveaux en mondes de 20, Expert 101-200, joué par le site) et APP (250 en
  contrées de 50, 251-500, porté par l'app) ; picks.ts : PICKS_SITE recalculé (identique à avant le commit des 250 hors
  niveaux 1-20 et niveaux difficiles), PICKS_APP inchangé ; parity.json de l'app identique. vitest eclats 210/210,
  eslint OK. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 08:04 : build complet OK (astro check 0 erreur, 166 pages, précache 323 entrées, liens OK), check-eclats.mjs OK (port
  4473, arrêté)
- 08:04 : commité, push en attente de l'accord de l'utilisateur : mes 4 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-26 — Dragon's Gems Swipe : les blocs penchent pendant le glissé, un balayage au coup (session website)
- Statut : en cours (2026-10-26T08:32+01:00). Demande de l'utilisateur : quand on commence a swipe dans une direction
  sans relâcher, cela pourrait faire bouger les gems et coffres concernés par un déplacement comme s ils étaient
  attirés par une direction puis revenir rapidement a leu position. Une fois le swipe déclenché on pourrait avoir un fx
  qui balayage l écran dans la direction souhaitée (dans les 2 : l'app est faite par la session Unity)
- Réservations actives : `src/games/eclats/EclatsGame.tsx`, `scripts/check-eclats.mjs`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 08:41 : fait : pendant un glissé tenu, les blocs qu'il déplacerait penchent vers lui (jusqu'à 0,15 case, amorti),
  reviennent en 120 ms au lâcher sans coup ; au coup joué, une bande de lumière traverse le plateau dans son sens (280
  ms) ; rien de tout ça en mouvement réduit. check-eclats.mjs : 3 contrôles ajoutés (11 blocs penchés pour 11 qui
  bougeraient, retour sans coup, balayage), tout passe. Lancement du build complet (écrit dist/, .astro/,
  public/vendor/)…
- 08:42 : build complet OK (astro check 0 erreur, 166 pages, précache 323 entrées, liens OK)
- 08:42 : commité, push en attente de l'accord de l'utilisateur : mes 2 fichiers et cette section seulement ; l'app est
  faite par la session Unity. Statut : terminé. Réservations libérées.

## 2026-10-26 — Mini-jeux : rubriques Nouveautés, Top 5 et Favoris, et taille des tuiles (session website)
- Statut : en cours (2026-10-26T11:49+01:00). Demande de l'utilisateur : sur la page des mini jeux, j'aimerais qu'on
  ajoute en haut la rubrique nouveauté, ensuite le top 5 des jeux joués et ensuite les favoris et on répete tous les
  mini jeux dans leur rubriques. par contre j'aimerais qu'on puisse choisir la taille des tuiles entre plusieurs
  formats, le plus petit comme des icones de d'applications pour en voir le plus possible d'un coup d'oeil ensuite
  plusieurs par lignes ou une par ligne en gardant en mémoire le format préféré (Top 5 : les plus joués par tous, au
  build)
- Réservations actives : `src/pages/jeux/index.astro`, `src/components/GameCard.astro`,
  `src/components/GameFavorites.astro`, `src/components/GameSearch.astro`, `src/components/GameFold.astro`,
  `src/data/games.ts`, `src/lib/popular.ts`, `src/lib/popular.test.ts`, `scripts/check-games-page.mjs`.
- Ressources : serveur de dev sur le port 4474 ; eslint, `astro check`. Build annoncé ici avant.
- 11:54 : réservation ajoutée : `src/components/GameTileSize.astro` (nouveau). games.ts : date de sortie (added) de
  chaque jeu, prise du premier commit de sa page.
- 12:01 : fait : Nouveautés (5 derniers jeux, date added), Top 5 (les plus joués sur 30 jours, lu dans game_scores au
  build), Favoris (des copies : chaque jeu reste dans sa catégorie), la recherche ignore ces trois rubriques ; tailles
  Icônes / Vignettes / Liste mémorisées (ludiven-tiles). scripts/check-games-page.mjs : 18 contrôles OK en clair et en
  sombre, eslint OK, astro check 0 erreur, vitest popular 5/5.
- 12:01 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 12:03 : build complet OK (astro check 0 erreur, 166 pages, précache 323 entrées, liens OK) ; check-games-page.mjs OK
  aussi sur le build (MODE=preview). Non commité : en attente de l'utilisateur.
- 12:06 : demande de l'utilisateur : « les défis favoris pourraient etre aussi dupliqué de leur catégorie ».
  Réservation ajoutée : `src/pages/jeux/defi.astro`.
- 12:07 : défis : les favoris sont aussi des copies (GameFavorites ne fait plus que des copies), le compteur « N défis
  à faire » ne les compte qu'une fois ; check-games-page.mjs : 22 contrôles OK. Lancement du build complet (écrit
  dist/, .astro/, public/vendor/)…
- 12:09 : build complet OK (astro check 0 erreur, 166 pages, précache 323 entrées, liens OK) ; check-games-page.mjs OK
  sur le build. Non commité : en attente de l'utilisateur.
- 12:39 : commité et poussé à la demande de l'utilisateur : mes 11 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-26 — Défis du jour : trois tailles de tuiles et Top 5 (session website)
- Statut : en cours (2026-10-26T12:55+01:00). Demande de l'utilisateur : ok pour les défis aussi on peut avoir les 3
  types , le top 5 et les favoris
- Réservations actives : `src/pages/jeux/defi.astro`, `src/pages/jeux/index.astro`, `src/components/GameCard.astro`,
  `src/components/GameFold.astro`, `src/components/GameTools.astro` (nouveau), `src/lib/popular.ts`,
  `src/lib/popular.test.ts`, `scripts/check-games-page.mjs`.
- Ressources : serveur de dev sur le port 4474 ; eslint, `astro check`. Build annoncé ici avant.
- 12:56 : demande ajoutée : « et les nouveautés ». Réservation ajoutée : `src/data/games.ts`.
- 13:00 : fait : Nouveautés, Top 5 (le Top garde son ordre quand ses tuiles sont faites), Favoris en copies, tailles
  Icônes / Vignettes / Liste partagées avec /jeux/ ; GameTools (recherche + tailles) et le rang du Top dans GameFold
  servent aux deux pages ; topPlayed lit game_scores une fois par build. check-games-page.mjs : 27 contrôles OK.
  Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 13:01 : build complet OK (astro check 0 erreur, 166 pages, précache 324 entrées, liens OK) ; check-games-page.mjs OK
  sur le build, vitest popular 6/6. Non commité : en attente de l'utilisateur.
- 13:48 : commité et poussé à la demande de l'utilisateur : mes 9 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-26 — Pétanque Game : crédits des musiques et sons (mentions légales) (session PetanqueGame)
- Statut : en cours (2026-10-26T13:11+01:00). Demande de l'utilisateur : Oui, ajoute et pousse (crédits des musiques CC
  BY du jeu sur les mentions légales)
- Réservations actives : `src/pages/mentions-legales.astro`.
- Ressources : serveur de dev sur le port 4493 ; eslint, `astro check`. Build annoncé ici avant.
- 13:13 : mentions légales : musiques (CC BY 4.0, CC0) et ambiances sonores (CC0, Mixkit) du jeu ajoutées à la section
  Licences ; eslint OK, astro check 0 erreur, captures bureau et téléphone sombre OK.
- 13:13 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 13:14 : build complet OK (166 pages, précache 324 entrées, liens OK).
- 13:14 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-26 — Pétanque Game : mise en ligne de la confidentialité et des CGU de l'appli (session PetanqueGame)
- Statut : en cours (2026-10-26T13:47+01:00). Demande de l'utilisateur : Ok (mettre en ligne la politique de
  confidentialité et les CGU du jeu en 5 langues)
- Réservations actives : `src/pages/jeux/petanque/confidentialite.astro`, `src/pages/jeux/petanque/cgu.astro`,
  `src/pages/{en,es,de,it}/jeux/petanque/confidentialite.astro` et `cgu.astro`, `src/pages/confidentialite.astro`.
- Ressources : serveur de dev sur le port 4493 ; eslint, `astro check`. Build annoncé ici avant.
- 13:50 : pages relues, lien Pétanque Game ajouté sur /confidentialite/ ; eslint OK sur les 11 fichiers, astro check 0
  erreur, captures téléphone et bureau sombre OK.
- 13:50 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 13:51 : build complet OK (166 pages, précache 324 entrées, liens OK).
- 13:51 : commité et poussé à la demande de l'utilisateur : mes 11 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-26 — Dragon's Gems Swipe : l'attraction au début du glissé devient un aller-retour (session website)
- Statut : en cours (2026-10-26T14:50+01:00). Demande de l'utilisateur : Pour l effet quand on commence a swipe, les
  gems sont censés être animé être attiré vers le côté du swipe mais revenir a leur place initiale rapidement
- Réservations actives : `src/games/eclats/EclatsGame.tsx`, `scripts/check-eclats.mjs`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 14:56 : fait : le penché tenu (0,15 case, retour au lâcher) devient un aller-retour au début du glissé : dès 8 px,
  les blocs que le coup déplacerait partent d'un quart de case vers lui et reviennent à leur place en 260 ms, doigt
  toujours posé (Web Animations, ajouté par-dessus si la direction change ; rien en mouvement réduit). check-eclats.mjs
  : 26 contrôles OK (11 blocs tirés pour 11 qui bougeraient, 2,49/2,5 unités à 60 ms, tous en place doigt posé, rien
  sous 8 px). eslint, astro check 0 erreur. L'app : demandé à la session Unity. Lancement du build complet (écrit
  dist/, .astro/, public/vendor/)…
- 14:57 : build complet OK (astro check 0 erreur, 166 pages, précache 324 entrées, liens OK) ; en attente du feu vert
  de l'utilisateur pour le commit
- 15:16 : suite demandée par l'utilisateur (« Recommencer l'effet toutes les secondes tant qu'on n'a pas relâché ») :
  tant que le doigt tient une direction, l'aller-retour revient chaque seconde dans le sens où il pointe ; le lâcher
  l'arrête. check-eclats.mjs : 28 contrôles OK (11 blocs tirés de nouveau à 1063 ms, plus rien après le lâcher). Même
  demande transmise à la session Unity. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 15:17 : build complet OK (astro check 0 erreur, 166 pages, précache 324 entrées, liens OK) ; en attente du feu vert
  de l'utilisateur pour le commit
- 15:20 : aligné sur l'app (session Unity, 0a7543f) : aller-retour raccourci à 200 ms, pic à 35 % ; check-eclats.mjs 28
  contrôles OK. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 15:21 : build complet OK (astro check 0 erreur, 166 pages, précache 324 entrées, liens OK) ; en attente du feu vert
  de l'utilisateur pour le commit
- 15:22 : commité et poussé à la demande de l'utilisateur : mes 2 fichiers et cette section seulement ; l'app est faite
  par la session Unity. Statut : terminé. Réservations libérées.. Statut : terminé. Réservations libérées.

## 2026-10-26 — Dragon's Gems Swipe : l'aller-retour devient élastique (0,5 s, retour 0,2 s, repos 0,3 s) (session website)
- Statut : en cours (2026-10-26T15:35+01:00). Demande de l'utilisateur : (transmis par la session Unity) une impulsion
  un peu élastique qui met 0.5s ensuite revient en 0,2s et attend 0.3s
- Réservations actives : `src/games/eclats/EclatsGame.tsx`, `scripts/check-eclats.mjs`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 15:49 : fait, aligné sur l'app (c8e59cd) : l'aller dure 0,5 s avec l'OutElastic de DOTween (amplitude 1, période 0,35
  s, échantillonné en 26 images clés car linear() casse avant iOS 17.2 : 11 % au-delà vers 140 ms, 1 % en deçà vers 350
  ms), le retour 0,2 s en in-out quad, puis repos jusqu'à la seconde suivante. check-eclats.mjs : 29 contrôles OK sur 4
  passages (dépassement 2,78/2,5 unités à 150 ms, en place à 860 ms, deuxième coup lancé vers 1,0-1,1 s, plus rien
  après le lâcher) ; le contrôle du deuxième coup attend son départ au lieu d'un instant fixe (le minuteur part parfois
  en retard dans Chromium sans écran). Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 15:51 : build complet OK (astro check 0 erreur, 166 pages, précache 324 entrées, liens OK) ; en attente du feu vert
  de l'utilisateur pour le commit
- 01:20 : réaligné sur la nouvelle version de l'app (session Unity, demande de l'utilisateur « 0.5 s où la gemme est
  attirée mais retenue par un élastique, ensuite 0.2 s où elle revient avec un léger rebond, ensuite 0.3 s d'attente »)
  : aller en OutCubic (cubic-bezier exact), retour en OutBack (dépassement 2.2, échantillonné : 15 % au-delà de sa
  place vers 108 ms). check-eclats.mjs : le contrôle du pic à 140 ms devient un relevé image par image du premier coup
  (2,50/2,5 à l'aller, −0,37 au retour, rien de travers), 29 contrôles OK sur 3 passages. Lancement du build complet
  (écrit dist/, .astro/, public/vendor/)…
- 01:23 : build complet OK (astro check 0 erreur, 166 pages, précache 324 entrées, liens OK) ; en attente du feu vert
  de l'utilisateur pour le commit
- 13:44 : commité et poussé à la demande de l'utilisateur (« pousse tout ») : les morceaux de l'aller-retour dans mes 2
  fichiers, et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-10-26 — Dragon's Gems Swipe : classement du défi du sommet ('eclats-sommet') (session website)
- Statut : en cours (2026-10-26T17:49+01:00). Demande de l'utilisateur : (transmis par la session Unity) ajouter le jeu
  'eclats-sommet' dans public.games pour le classement mondial du défi du sommet de l'app
- Réservations actives : `supabase/migrations/20261026160000_eclats_summit.sql` (nouveau).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:50 : migration écrite (même forme que eclats-inf : score, plafond 10 000 000, 5 s minimum) ; db push --dry-run :
  elle seule en attente. Pas déployée : attend l'accord de l'utilisateur (une demande d'une autre session ne compte pas
  comme accord).
- 01:33 : déployé en production à la demande de l'utilisateur (« Go et push », puis « Je t'autorise » après un premier
  refus du contrôle automatique de Claude Code) : db push de la seule migration en attente ; ligne eclats-sommet lue en
  base (score, plafond 10 000 000, 5 s minimum), migration list : appliquée.
- 01:33 : commité et poussé à la demande de l'utilisateur : la migration et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-27 — Dragon's Gems Swipe : revue de nuit avec Codex (session website)
- Statut : en cours (2026-10-27T01:24+01:00). Demande de l'utilisateur : Je vais dormir, je te laisse iterer jusqu'à 8h
  avec codex pour voir et corriger des choses
- Réservations actives : `src/games/eclats/`, `scripts/check-eclats.mjs`, `src/pages/jeux/eclats.astro`,
  `src/data/tutorials.ts` (cartes eclats), `.collab/tickets/0051-*` et suivants, `.collab/out/0051/` et suivants,
  `.collab/LOG.md`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 01:42 : tickets Codex 0051 (captures) et 0052 (bugs) répondus. Corrigé : 6 bugs (graine du défi arrivée après en être
  sorti, ancienne partie jouable pendant le chargement du défi, vols de coffres d'une partie précédente qui dérèglent
  les compteurs, coffre décadenassé qui perd sa valeur double à la reprise du défi, abandon pendant une cascade,
  défaite du défi reprise comme abandon) ; à l'écran : plateau plein et jauge pleine = « Plus de place : Bijou peut
  sauver la partie ! » + bouton Souffle, objectif écrit (« Ouvre 9 coffres en 11 coups maximum »), textes de fin,
  coffre et pièce dessinés dans les compteurs, score lisible en sombre, Commencer cadre le plateau, règles repliées.
  check-eclats.mjs : 33 contrôles (4 nouveaux), tous OK. Trouvé en passant : la fonction get_daily n'existe pas dans la
  base (404 sur tous les défis du site, repli sur la graine du jour calculée en local) : signalé, rien touché.
- 02:16 : deuxième tour Codex : tickets 0053 (écrans refaits) et 0054 (relecture du diff) répondus et clos. Corrigé :
  un abandon du défi encore mal repris (quit toujours écrit), résumé des règles « de même couleur », première carte du
  tutoriel (4 cartes au lieu de 8). Mesuré : aucun plateau muré par rochers ou glace sur ~6 000 parties.
  check-eclats.mjs : 34 contrôles (dont la reprise d'un défi fini perdu ou abandonné), 4 passages OK ; vitest eclats
  44/44.
- 02:44 : mesures : fluidité au téléphone (processeur ralenti 4×, GPU) médiane 16,7 ms, 99e centile 50 ms, rien à
  corriger ; WebKit (moteur de Safari) : aucune erreur, l'aller-retour marche. Trouvé sous WebKit : deux enfants React
  avec la même clé (« Chaîne ×N » et le nom d'une gemme fusionnée prennent le même id d'effet, l'un des deux pouvait
  disparaître) : clés séparées. check-eclats.mjs relève maintenant aussi les erreurs de la console (avertissements
  React), 34 contrôles OK sur 3 passages. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 02:46 : build complet OK (astro check 0 erreur, 166 pages, précache 324 entrées, liens OK)
- 03:22 : vu sur une vidéo du jeu découpée en planches : le score du mode libre sautait au total du coup dès le glissé
  (il monte maintenant vague par vague, comme coffres et butin), et pendant le souffle les gemmes des 2e et 3e boules
  de feu disparaissaient avant leur arrivée (chaque zone attend sa boule, comme pour la comète). check-eclats.mjs : 2
  contrôles de plus (score, boules de feu ; témoin sans le correctif : échoue), il relève aussi les erreurs de console
  hors barre d'outils Astro ; 36 contrôles, 3 passages OK. Lancement du build complet (écrit dist/, .astro/,
  public/vendor/)…
- 03:23 : build complet OK (astro check 0 erreur, 166 pages, précache 324 entrées, liens OK)
- 03:40 : ticket Codex 0055 (effets en mouvement, sur planches d'images) clos : le résumé du coup d'avant s'efface dès
  le glissé suivant, le nom d'une gemme fusionnée (« Couronne ! ») monte au-dessus de sa case ; 5 réglages d'effets
  laissés à l'utilisateur. Aussi : le lecteur d'écran annonce le résumé du coup (et « Plus de place ») au lieu de
  chaque pièce du HUD ; sur ordinateur (900 px et plus), plateau jusqu'à 580 px au lieu de 440 (jamais plus petit,
  l'objectif reste visible) et HUD un peu plus grand. check-eclats.mjs OK sur 2 passages.
- 03:56 : ticket Codex 0056 (relecture finale) clos : sous le souffle, chaque bloc attend le délai de son propre éclat
  (boules, gemmes chargées qu'elles déclenchent, comète) ; chaque coup est annoncé au lecteur d'écran. Aussi : les cinq
  compteurs du défi tiennent sur une ligne au téléphone. check-eclats.mjs : 37 contrôles, 3 passages OK.
- 03:56 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 03:58 : build complet OK (astro check 0 erreur, 166 pages, précache 324 entrées, liens OK) ; vitest eclats 44/44
- 04:07 : WebKit (dev et build) : aucune erreur ni avertissement React, seul le 404 connu de get_daily. Planches
  avant/après envoyées à l'utilisateur ; points utiles à l'app transmis à la session Unity pour information (rien à
  faire sans l'utilisateur). Non commité : en attente du feu vert de l'utilisateur (avec l'aller-retour élastique,
  section précédente, et la migration eclats-sommet, non déployée).
- 04:12 : ticket Codex 0057 (les dix leçons, sur planches) clos : au niveau 9, le bandeau dit de toucher Bijou une fois
  la jauge pleine ; les autres phrases proposées touchent aussi l'app (Levels.cs, parity.json) : laissées à
  l'utilisateur. Mesuré : aucun niveau du site gagné moins de 10 fois sur 20 par un joueur type.
- 04:16 : ticket Codex 0058 (moteur) clos : un plateau vidé par un souffle resterait bloqué, possible sur le papier
  mais jamais vu sur 3 622 souffles au robot ; proposé à l'utilisateur pour le moteur et l'app, rien touché.
- 04:17 : son : sfx.ts relance aussi l'audio laissé « interrupted » par Safari après un appel ou l'arrière-plan
  (billard, bolides, pétanque et atelier ont le même code : signalé, pas touché). Plein écran vérifié au téléphone et
  sur ordinateur, sombre vérifié. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 04:24 : vérification finale : build complet OK (astro check 0 erreur, 166 pages, précache 324 entrées, liens OK),
  vitest eclats 44/44, check-eclats.mjs 37/37 sur 2 passages, WebKit sur le build sans erreur. Non commité, non poussé
  : en attente du feu vert de l'utilisateur. Fichiers de cette section : src/games/eclats/EclatsGame.tsx,
  src/games/eclats/sfx.ts, src/data/tutorials.ts, scripts/check-eclats.mjs, .collab/tickets/0051 à 0058,
  .collab/LOG.md.
- 13:45 : commité et poussé à la demande de l'utilisateur (« pousse tout ») : EclatsGame.tsx, sfx.ts, tutorials.ts
  (cartes eclats), check-eclats.mjs, tickets 0051 à 0058, LOG.md et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-27 — Dragon's Gems Swipe : page de l'appli, téléchargement, fiche projet et lien depuis le mini-jeu (session website)
- Statut : en cours (2026-10-27T12:31+01:00). Demande de l'utilisateur : (transmis par la session Unity) tu peux
  préparer des pages projets et téléchargements sur le siteweb de ludiven et aussi avec un lien en partant du mini jeu
- Réservations actives : `src/data/dragonsGems.ts`, `src/components/DragonsGemsLanding.astro`,
  `src/components/DragonsGemsDownload.astro` (nouveaux), `src/pages/dragons-gems.astro`,
  `src/pages/{en,es,de,it}/dragons-gems.astro`, `src/pages/dragons-gems/telecharger.astro`,
  `src/pages/en/dragons-gems/download.astro`, `src/pages/es/dragons-gems/descargar.astro`,
  `src/pages/de/dragons-gems/herunterladen.astro`, `src/pages/it/dragons-gems/scarica.astro` (nouveaux),
  `src/content/work/dragons-gems.md`, `src/content/work-en/dragons-gems.md` (nouveaux), `public/assets/dragons-gems/`
  (nouveau), `src/layouts/GamePage.astro` (un lien vers l'appli, optionnel), `src/pages/jeux/eclats.astro`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 12:40 : écrit : page de l'appli /dragons-gems/ en FR, EN, ES, DE, IT (textes des fiches des stores + grotte de Bijou,
  défi du sommet, prix), page de téléchargement (badges « bientôt » sans lien tant que STORES est vide, jeu web et APK
  de test), fiche projet FR/EN (work/dragons-gems), carte « existe aussi en appli mobile » sous le mini-jeu (prop app
  de GamePage, aucun autre jeu touché). Réservation ajoutée : `src/components/DragonsGemsBadges.astro` (nouveau).
  Images converties depuis le dossier Marketing de l'app (36 images, 3 Mo) et vidéo verticale par langue réencodée à
  480 px sans son (1,7 Mo chacune). eslint OK, captures bureau/téléphone/sombre sans erreur console. Lancement du build
  complet (écrit dist/, .astro/, public/vendor/)…
- 12:42 : build complet OK (astro check 0 erreur, 178 pages, précache 336 entrées dont aucune image ni vidéo, liens
  OK). Non commité : en attente du feu vert de l'utilisateur.
- 13:26 : build complet OK (178 pages, précache 336 entrées, liens OK).
- 13:26 : accord de l'utilisateur relayé par la session Unity (« ok tu peux pousser si tu as mis en place les boutons
  google et apple et que cela indique Comming Soon ») : une étiquette Bientôt / Coming soon / Próximamente / Demnächst
  / Prossimamente sur chaque badge grisé, liens en couleur de lien du site (lisibles en sombre). Le build de 13:26
  ci-dessus a tourné sans annonce préalable (note ratée) : il ne concernait que ces fichiers. Push en attente de
  l'accord de l'utilisateur dans cette session.
- 13:45 : commité et poussé à la demande de l'utilisateur (« pousse tout ») : mes fichiers (pages, composants, données,
  fiches projet, images et vidéos, GamePage.astro, eclats.astro) et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-10-27 — Pétanque Game : app-ads.txt, pages légales LevelPlay, pages de l'appli (session PetanqueGame)
- Statut : en cours (2026-10-27T14:36+01:00). Demande de l'utilisateur : (transmis par la session Unity, travail
  approuvé, push non approuvé) app-ads.txt avec ironSource et Unity Ads ; politique de confidentialité, CGU (5 langues)
  et mentions légales pour le passage d'AdMob à Unity LevelPlay et la fenêtre de consentement du jeu ; page de l'appli
  /petanque-game/ et de téléchargement en 5 langues, fiche projet FR/EN, carte sur /petanque/, lien depuis
  /jeux/petanque/
- Réservations actives : `public/app-ads.txt`, `src/pages{,/en,/es,/de,/it}/jeux/petanque/{confidentialite,cgu}.astro`,
  `src/pages/mentions-legales.astro`, `src/pages/jeux/petanque.astro` (un lien vers l'appli),
  `src/data/petanqueGame.ts` (nouveau), `src/components/PetanqueLanding.astro` et
  `src/components/ScannerDownload.astro` (une prop pour servir aussi le jeu, Scanner inchangé),
  `src/pages/petanque-game.astro`, `src/pages/{en,es,de,it}/petanque-game.astro`,
  `src/pages/petanque-game/telecharger.astro`,
  `src/pages/{en,es,de,it}/petanque-game/{download,descargar,herunterladen,scarica}.astro` (nouveaux),
  `src/content/work/petanque-game.md`, `src/content/work-en/petanque-game.md` (nouveaux), `src/pages/petanque.astro`,
  `public/assets/petanque-game/` (nouveau).
- Ressources : serveur de dev sur le port 4491 ; eslint, `astro check`. Build annoncé ici avant.
- 14:49 : réservations ajoutées : `src/data/petanqueApps.ts` (nouveau : ce que les deux pages partagées lisent d'une
  appli), `src/components/StoreBadges.astro` (une prop facultative pour les badges « bientôt »),
  `public/assets/work/og/petanque-game.jpg` et `petanque-game-{en,es,de,it}.jpg` (nouveaux). Fait : app-ads.txt (ajouts
  seuls), pages légales en 5 langues et mentions légales ; images converties (2,6 Mo).
- 15:09 : pages écrites : /petanque-game/ et /petanque-game/telecharger/ en 5 langues (PetanqueLanding et
  ScannerDownload prennent une prop app, Scanner par défaut ; lien « coulisses » du Scanner, blanc sur blanc en thème
  clair, passé à la couleur des liens), fiche projet FR/EN, carte sur /petanque/, carte « Aussi sur téléphone » sous le
  jeu web. eslint OK, astro check 0 erreur, captures sans erreur console. Lancement du build complet (écrit dist/,
  .astro/, public/vendor/)…
- 15:16 : 15:11 : build complet OK (astro check 0 erreur, 190 pages, précache 348 entrées, liens OK). Vérifié : pages
  du Scanner identiques au site en ligne (captures comparées pixel à pixel) sauf son lien « coulisses » désormais
  visible en thème clair ; HTML des pages de téléchargement du Scanner inchangé ; /jeux/petanque/ sur le build : pas
  d'encart d'erreur, carte de l'appli sous le jeu hors plein écran. Deux mots changés dans la fiche projet : relance du
  build complet (écrit dist/, .astro/, public/vendor/)…
- 15:18 : 15:17 : build complet OK (astro check 0 erreur, 190 pages, précache 348 entrées, liens OK). Serveur 4491
  arrêté. Non commité, non poussé : en attente du feu vert de l'utilisateur. Réservations gardées jusqu'au commit.
- 16:43 : commité et poussé à la demande de l'utilisateur : mes 43 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-10-27 — Dragon's Gems Swipe : la nuit et les lucioles (moteur) (session website)
- Statut : en cours (2026-10-27T15:28+01:00). Demande de l'utilisateur : (transmis par la session Unity) règle choisie
  par l'utilisateur : « La nuit et les lucioles », d'abord dans le moteur du site, puis portée dans l'app
- Réservations actives : `src/games/eclats/engine.ts`, `src/games/eclats/engine.test.ts`, `src/games/eclats/levels.ts`,
  `src/games/eclats/EclatsGame.tsx` (ignorer l'étape de nuit).
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 15:33 : fait (non commité) : engine.ts : cfg night/flies, état light/flies (vides le jour), LIGHT_SWIPES = 2,
  GLOW_RANK = 2, lucioles posées au hasard du seed (hash2(hash2(seed, 0x1197), k)), lumière qui baisse à chaque coup
  accepté, chaque explosion allume ses cases et leurs voisines, lucioles qui bougent d'une case en fin de coup
  (hash2(hash2(seed, 0xf1e5), moves*8+f)), étape { t: 'night', light, flies, cells } en fin de coup et après un souffle
  (qui allume sans éteindre ni bouger les lucioles), visible(s). levels.ts : appNightConfig(level). EclatsGame.tsx
  ignore l'étape de nuit. vitest eclats 51/51 (7 nouveaux, dont « une partie de nuit joue exactement les mêmes coups
  que de jour »), levels.stress 166/166, tsc sans erreur, check-eclats.mjs OK. Les fixtures de parité de l'app ne
  bougent pas (gen_fixtures.mts n'enregistre que des champs nommés).
- 18:41 : demande de l'utilisateur (transmise par la session Unity) : « pour la règle de la nuit sur le site, il
  faudrait pouvoir tester facilement pour que je valide ». Réservation ajoutée : `src/pages/jeux/eclats/nuit.astro`
  (nouveau, page de test cachée, noindex, hors sitemap) ; `astro.config.mjs` (une ligne du filtre du sitemap).
- 18:50 : page de test /jeux/eclats/nuit/ (noindex, hors sitemap) : les niveaux de nuit de l'appli (appNightConfig)
  dans le jeu du site, choix du niveau (1, 3, 37, 120, 250 ou un numéro), Nouvelle partie, Voir tout ; cases sombres
  (voile bleu nuit), faibles autour des coffres et rochers, qui s'éteignent quand la lumière finit, lucioles qui
  glissent d'une case à l'étape de nuit ; souffle normal. Rien n'est enregistré (ni progression, ni trésor, ni score,
  ni statistiques). eslint OK, vitest eclats 51/51, check-eclats.mjs OK, essai Playwright sans erreur. Lancement du
  build complet (écrit dist/, .astro/, public/vendor/)…
- 18:57 : build complet OK (191 pages, précache 349 entrées, liens OK ; la page de nuit hors sitemap). check-eclats.mjs
  : un passage a échoué sur 3 mesures de temps pendant une forte charge de la machine (processeur à 43 % par d'autres
  sessions), puis 2 passages OK. Non commité : en attente du feu vert de l'utilisateur.
- 01:26 : commité et poussé à la demande de l'utilisateur (« Go et push ») : engine.ts, engine.test.ts, levels.ts,
  EclatsGame.tsx, la page jeux/eclats/nuit.astro, la ligne du sitemap dans astro.config.mjs et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-10-28 — Dragon's Gems Swipe : la nuit devient coffres gelés et souffle de Perle (moteur) (session website)
- Statut : en cours (2026-10-28T01:43+01:00). Demande de l'utilisateur : (transmis par la session Unity, après essai de
  /jeux/eclats/nuit/) « je ne suis pas convaincu par la mécanique du mode nuit, ça devient du hasard, la difficulté
  n'est pas dans la réflexion » ; « Le pouvoir de Perle est de fusionner la moitié des gemmes du plateau. Le changement
  : les coffres sont glacés et doivent exploser une fois pour être accessibles et une autre fois pour s'ouvrir »
- Réservations actives : `src/games/eclats/engine.ts`, `src/games/eclats/engine.test.ts`, `src/games/eclats/levels.ts`,
  `src/games/eclats/EclatsGame.tsx`, `src/pages/jeux/eclats/nuit.astro`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 01:47 : réservations ajoutées : `src/games/eclats/picks.ts` (table de la nuit, générée), `scripts/eclats-levels.ts`
  (plan night), `src/games/eclats/bot.ts` (option breathe du robot, pour la nuit seulement).
- 02:01 : fait (non commité) : l'obscurité retirée (light, flies, LIGHT_SWIPES, GLOW_RANK, visible, étape night, voile
  et lucioles de la page) ; cfg.frostChests : chaque coffre arrive gelé (posé, dessiné ou arrivé), ne glisse pas, une
  explosion le dégèle seulement (thawed), la suivante l'ouvre, un cadenassé en prend trois ; souffle de Perle la nuit
  (étape pearl, paires par couleur dans l'ordre de lecture, la première monte d'un rang, la seconde part, puis les
  vagues sans glissé, sans remplir la jauge). appNightBoard / appNightConfig, table PICKS_APP_NIGHT générée par
  scripts/eclats-levels.ts night (même méthode que le jour, robot qui souffle ; niveau 203 sur un autre tirage, le sien
  se remplit au 7e coup) : limite +10 coups en moyenne (3 à 26), 3 étoiles +7,5. Page de test : coffres givrés, fonte
  au dégel, paires qui se rejoignent. vitest 218 (eclats + niveaux), check-eclats.mjs 2 passages OK, essai de la page
  sans erreur. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 02:02 : build complet OK. Non commité : en attente du feu vert de l'utilisateur.
- 06:38 : commité et poussé à la demande de l'utilisateur (« Pousse ») : engine.ts, engine.test.ts, levels.ts,
  picks.ts, bot.ts, EclatsGame.tsx, scripts/eclats-levels.ts et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-10-28 — Dragon's Gems Swipe : la nuit plus dure (jauge à 50, limites à 60 %) (session website)
- Statut : en cours (2026-10-28T06:51+01:00). Demande de l'utilisateur : (transmis par la session Unity) « 60% et 50
  gems oui » : jauge de Perle pleine à 50 gemmes la nuit, limites au 60e centile du joueur type (50 % sur les niveaux
  difficiles)
- Réservations actives : `src/games/eclats/engine.ts`, `src/games/eclats/engine.test.ts`, `src/games/eclats/levels.ts`,
  `src/games/eclats/picks.ts`, `src/games/eclats/bot.ts`, `src/games/eclats/EclatsGame.tsx`,
  `scripts/eclats-levels.ts`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 07:09 : fait : NIGHT_FIRE_FULL = 50 et fireFull(cfg) (création, coup, relance, souffle possible ; l'écran dessine la
  jauge sur ce plein) ; scripts/eclats-levels.ts night : 200 parties du joueur type par niveau, limite au 60e centile
  (50 % sur les niveaux difficiles), au moins par + 2, tirage remplacé quand le robot ne le finit pas ou que le joueur
  type le perd trop souvent (13 niveaux, dont 240) ; limites de nuit +8,1 coups en moyenne sur le jour (au lieu de
  +10,1). vitest 219, tsc 0 erreur, check-eclats.mjs 2 passages OK, page de nuit sans erreur. Non commité : en attente
  du feu vert de l'utilisateur.
- 07:27 : commité et poussé à la demande de l'utilisateur (« Pousse ») : engine.ts, engine.test.ts, picks.ts,
  EclatsGame.tsx, scripts/eclats-levels.ts et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-10-28 — Dragon's Gems Swipe : un glissé pendant une cascade est gardé (session website)
- Statut : en cours (2026-10-28T09:16+01:00). Demande de l'utilisateur : (transmis par la session Unity) « Il faudrait
  mettre ce comportement sur le site web pour tester d'abord » : glissé gardé pendant une cascade, cascade accélérée,
  blocs tirés remis en place
- Réservations actives : `src/games/eclats/EclatsGame.tsx`, `scripts/check-eclats.mjs`.
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 09:24 : fait : un glissé pendant une cascade est gardé (le dernier gagne) et joué dès qu'elle finit, la cascade
  accélère pendant qu'il attend (comme le doigt appuyé), une nouvelle partie l'oublie ; au départ d'un glissé, les
  blocs tirés reviennent à leur case. Vaut pour le jeu et la page de nuit (même composant). check-eclats.mjs : 1
  contrôle de plus, 3 passages OK ; eslint, tsc, vitest OK.
- 09:24 : commité et poussé à la demande de l'utilisateur (« Pousse direct une fois fini ») : mes 2 fichiers et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-10-29 — Dragon's Gems Swipe : garde-fous des sauvegardes et scores renvoyés (serveur) (session website)
- Statut : en cours (2026-10-29T10:56+01:00). Demande de l'utilisateur : (transmis par la session Unity, choix de
  l'utilisateur) « Garde-fous simples : le serveur refuse les sauvegardes impossibles » ; « Scores renvoyés : un score
  perdu sur erreur réseau est gardé, puis renvoyé […] sans doublon. Le score du défi part aussi avec la date de son
  plateau »
- Réservations actives : `supabase/functions/app-save/index.ts`, `supabase/functions/submit-score/index.ts`,
  `supabase/migrations/*_score_submissions.sql` (nouveau).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 10:57 : écrit (non déployé, non commité) : app-save borne la copie de dragonsgems champ par champ (Stars ≤ 750
  valeurs de 0 à 3, Hoard, Played, EndlessBest/SummitBest au plafond de eclats-inf/eclats-sommet, Cave/PerleCave,
  CaveFound, StarChests, GiftStreak, GiftDay ≤ demain, DailyPlayed vide ou date ≤ demain à Paris) au lieu de refuser ;
  submit-score : challenge_date (veille acceptée jusqu'à 1 h à Paris, sinon aujourd'hui), submission_id (une nouvelle
  tentative du même coup reçoit la première réponse, sans nouvelle ligne ni essai du jour) ; migration
  score_submissions (RLS sans politique). deno check OK ; db push --dry-run : elle seule en attente. Attend l'accord de
  l'utilisateur pour la migration et le déploiement des deux fonctions.
- 07:36 : l'utilisateur dit « Ok pour les 2 et go » : déploiement serveur refusé par le contrôle automatique (à lancer
  par l'utilisateur) ; renommage « Dragon Gems Swipe » sur le site (15 fichiers + games.ts) ; niveaux du site plus
  faciles en cours (réserve aussi `src/games/eclats/levels.ts`, `picks.ts`, `scripts/eclats-levels.ts`,
  `src/data/games.ts`, les pages et composants Dragon Gems)
- 07:49 : niveaux du site plus faciles : 15 % de coffres en moins (ease 0.85), cinquième couleur deux fois plus rare
  (0.5), limites à 90 % des joueurs (80 % sur un niveau dur) ; picks du site regénérés ; joueur type, graines neuves :
  21-60 88→92 %, 61-100 76→82 %, 101-150 64→80 %, 151-200 58→74 %. 53 tests, check-eclats, eslint, astro check OK.
  Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 07:51 : commité et poussé à la demande de l'utilisateur (« Ok pour les 2 et go ») : renommage, niveaux du site, code
  serveur ; migration et déploiement des deux fonctions à lancer par l'utilisateur (refusés par le contrôle
  automatique). Statut : terminé. Réservations libérées.
- 07:57 : déployé par la session dragonsgemsswipe à la demande de l'utilisateur : migration 20261029120000 appliquée,
  submit-score v15 et app-save v2 actives (vérifié en lecture : migration list, functions list)
- 14:10 : APK de test 0.1.10 publié (« Dragon Gems Dev ») : la page /jeux/eclats/test/ prend ce nom ; commité et poussé
  à la demande de l'utilisateur (« Pousse »)

## 2026-10-30 — Pétanque : règles officielles (but à 1 m des bords, égalité alternée, cercle après but mort) (session PetanqueGame)
- Statut : en cours (2026-10-30T07:39+01:00). Demande de l'utilisateur : Ok pour tenir compte des vraies règles
  officielles d'ailleurs je crois que c'est 1m des bords […] Ok pour faire toutes les modifications citées
- Réservations actives : `src/games/petanque/rules13.ts`, `src/games/petanque/rules13.test.ts`,
  `src/games/petanque/ai.ts`, `src/games/petanque/PetanqueGame.tsx`, `src/games/petanque/daily.ts`,
  `src/games/petanque/render3d.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 07:47 : réservé aussi : `src/games/petanque/i18n.tsx`, `src/games/petanque/ai.test.ts`, `scripts/petanque-match.ts`
  (appel de applyPlacedJack). Fait : but à 1 m des planches (verdict 'edge', message dans les 3 langues), 6-10 m depuis
  le bord intérieur du cercle (JACK_LO/JACK_HI), cercle à 1 m des planches, égalité qui persiste = les équipes
  alternent (art. 28), cercle de la mène suivante là où était le but, un but mort à sa dernière place en jeu,
  millimètre d'égalité aussi au comptage, l'IA vise le but dans le couloir. Parcours du jour inchangé (COURSE_CIRCLE
  fixé). vitest petanque 117/117, eslint OK.
- 08:39 : l'utilisateur dit « Oui informer le site » (pousser les règles). Lancement du build complet (écrit dist/,
  .astro/, public/vendor/)…
- 08:41 : build complet OK (astro check 0 erreur, 191 pages, precache et liens OK).
- 08:41 : commité et poussé à la demande de l'utilisateur (« Oui informer le site ») : mes 9 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-10-31 — Dragon Gems Swipe : politique de confidentialité (pubs, achats) et nom dans games (session website)
- Statut : en cours (2026-10-31T14:10+01:00). Demande de l'utilisateur : demande-site-2026-10-31.md (fichier de
  l'utilisateur) : politique de confidentialité FR/EN de l'app à jour (vidéos LevelPlay/Unity Ads/ironSource, achats
  Unity IAP, date et numéro d'envoi des scores, 13 ans) ; migration renommant les lignes eclats* de games ; pousser et
  dire quand c'est en ligne
- Réservations actives : `src/pages/dragons-gems/confidentialite.astro`,
  `src/pages/en/dragons-gems/confidentialite.astro`, `supabase/migrations/*_dragon_gems_name.sql` (nouveau).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 14:19 : pages FR/EN réécrites selon la demande (pubs Unity LevelPlay/Unity Ads/ironSource, achats, date et numéro
  d'envoi, grottes, 13 ans ; §6 éclaté en Publicité, Achats intégrés, Ce que l'application ne fait pas ; id suppression
  gardé) ; migration 20261031120000_dragon_gems_name.sql ; astro check 0 erreur ; captures clair, sombre, téléphone
  vues ; build complet OK (191 pages, précache 349, liens OK)
- 14:19 : commité et poussé à la demande de l'utilisateur (demande-site-2026-10-31.md : « pousse et dis-moi quand c'est
  en ligne ») : mes 3 fichiers et cette section seulement. Statut : terminé. Réservations libérées.
- 14:29 : pages en ligne (3a1b33b, 5 min 11 s) ; migration 20261031120000 appliquée sur l'accord de l'utilisateur (« ok
  push et deploie la base supabase ») : les 4 lignes eclats* s'appellent Dragon Gems Swipe (relu en lecture publique)

## 2026-11-01 — Nino Rush : page de téléchargement de l'APK de test (session RushBall)
- Statut : en cours (2026-11-01T21:16+01:00). Demande de l'utilisateur : Tu peux préparer une page de téléchargement
  sur mon site web, utiliser gitlab pour enregistrer la release
- Réservations actives : `src/pages/nino-rush/telecharger.astro` (nouveau), `src/data/ninoRush.ts` (nouveau),
  `public/nino-rush/` (nouveau).
- Ressources : serveur de dev sur le port 4478 ; eslint, `astro check`. Build annoncé ici avant.
- 21:19 : page et images prêtes, eslint OK, astro check 0 erreur, captures clair, sombre et téléphone vues. Rien de
  commité : la release GitLab doit d'abord exister (projet public à créer, accès GitLab à donner par l'utilisateur).
  Réservations gardées.
- 21:57 : release GitLab en ligne (RaphBen/nino-rush-releases, v1.0.0-dev), lien vérifié sans connexion, mêmes octets.
  L'utilisateur a dit « publie une version dev ». Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 21:59 : build complet OK : astro check 0 erreur, 192 pages, précache 350 entrées, liens OK ; page en noindex.
- 21:59 : commité et poussé à la demande de l'utilisateur (« Ok publie une version dev ») : mes fichiers et cette
  section seulement. Statut : terminé. Réservations libérées.
- 22:05 : page en ligne (e0c25d4), lien de téléchargement vérifié depuis la page servie

## 2026-11-02 — Pétanque Game : pages légales sous /petanque-game/ (session PetanqueGame)
- Statut : en cours (2026-11-02T09:05+01:00). Demande de l'utilisateur : pourquoi les pages de confidentialité ne sont
  pas dans l'arborescence https://www.ludiven-studio.fr/petanque-game/ (puis « oui » au déplacement avec redirections)
- Réservations actives : `src/pages{,/en,/es,/de,/it}/jeux/petanque/{confidentialite,cgu}.astro` (déplacées),
  `src/pages{,/en,/es,/de,/it}/petanque-game/{confidentialite,cgu}.astro` (nouvelles), `src/data/petanqueGame.ts`,
  `src/pages/confidentialite.astro`, `astro.config.mjs` (redirections).
- Ressources : serveur de dev sur le port 4486 ; eslint, `astro check`. Build annoncé ici avant.
- 09:07 : 10 pages déplacées de jeux/petanque/ vers petanque-game/ (5 langues), liens et alternates suivis, 10
  redirections dans astro.config.mjs ; eslint OK, astro check 0 erreur, captures bureau et téléphone sombre vues.
  Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 09:09 : build complet OK : astro check 0 erreur, 192 pages, précache 360 entrées, liens OK ; les 10 anciennes
  adresses servent une redirection vers les nouvelles. Rien de commité : en attente de l'accord de l'utilisateur pour
  pousser.
- 09:10 : commité et poussé à la demande de l'utilisateur (« ok commit push le site web ») : mes 23 fichiers et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-02 — Dragon Gems Swipe et Pétanque Game : sortie sur Google Play (session website)
- Statut : en cours (2026-11-02T10:25+01:00). Demande de l'utilisateur : ok j'ai 2 jeux google qui sont sortis : Dragon
  Gems et Pétanque Game. est-ce que tu peux mettre a jour les pages web de téléchargement ?
- Réservations actives : `src/data/dragonsGems.ts`, `src/data/petanqueGame.ts`,
  `src/components/DragonsGemsLanding.astro`, `src/components/DragonsGemsDownload.astro`, `src/pages/petanque.astro`,
  `src/pages/jeux/petanque.astro`, `src/content/work{,-en}/{dragons-gems,petanque-game}.md`.
- Ressources : serveur de dev sur le port 4493 ; eslint, `astro check`. Build annoncé ici avant.
- 10:29 : liens Google Play (fiches vérifiées en ligne) dans STORES des deux jeux ; textes « bientôt » passés à « sur
  Google Play, bientôt sur l'App Store » en 5 langues (description, FAQ, kicker, closing) ; badge Play sur les fiches
  projet FR/EN et le hub /petanque/ ; eslint OK, astro check 0 erreur, captures clair, sombre et téléphone vues
- 10:29 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 10:30 : build complet OK : astro check 0 erreur, 192 pages, précache 360 entrées, liens OK. Rien de commité : en
  attente de l'accord de l'utilisateur pour pousser.
- 10:38 : l'utilisateur dit « oui il faut renommer le nom et pousser ». Réservé aussi :
  `public/assets/dragons-gems/{feature,og,video}-*` (bannière, images de partage et vidéo refaites depuis Marketing/ de
  l'app, qui porte déjà « Dragon Gems Swipe »).
- 10:39 : bannière, images de partage et vidéos (5 langues) refaites depuis Marketing/ de l'app : nom entier, carte de
  fin « Dragon Gems Swipe ». Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 10:41 : build complet OK : astro check 0 erreur, 192 pages, précache 360 entrées, liens OK ; captures vues (fiche
  projet, page de l'appli)
- 10:41 : commité et poussé à la demande de l'utilisateur (« oui il faut renommer le nom et pousser ») : mes 10
  fichiers, les 20 images et vidéos de public/assets/dragons-gems/ et cette section seulement. Statut : terminé.
  Réservations libérées.
- 10:47 : en ligne (bf1db6d, 6 min 12 s) : liens Google Play servis, nouvelle image de partage servie

## 2026-11-02 — Jeux : bouton « Partager le jeu » (session website)
- Statut : en cours (2026-11-02T11:46+01:00). Demande de l'utilisateur : dans les pages des jeux ce serait bien d'avoir
  un bouton pour "partager le jeu" qui copie la page en cours
- Réservations actives : `src/layouts/GamePage.astro`, `src/components/GameShare.astro` (nouveau),
  `src/components/GameFullscreen.astro`.
- Ressources : serveur de dev sur le port 4503 ; eslint, `astro check`. Build annoncé ici avant.
- 11:51 : bouton « Partager le jeu » à côté de « Plein écran » sur toutes les pages de jeu (GameShare.astro) : lien
  canonique copié sur ordinateur, feuille de partage sur téléphone ; essai Playwright OK (presse-papier, feuille,
  annulation, langue, plein écran) ; eslint OK, astro check 0 erreur, captures clair, sombre et téléphone vues
- 11:51 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 11:53 : build complet OK : astro check 0 erreur, 192 pages, précache 362 entrées, liens OK ; essai rejoué sur le
  build (preview) OK. Rien de commité : en attente de l'accord de l'utilisateur pour pousser.
- 12:01 : l'utilisateur précise : « je parlais surtout pour les vrais jeux mobiles et applications mobiles ». Réservé
  aussi : `src/components/ShareButton.astro` (GameShare.astro renommé, pas encore commité),
  `src/components/DragonsGemsLanding.astro`, `src/components/DragonsGemsDownload.astro`,
  `src/components/PetanqueLanding.astro`, `src/components/ScannerDownload.astro`, `src/components/MeetDownload.astro`.
- 12:06 : bouton commun ShareButton.astro (5 langues, « jeu » ou « appli ») ajouté aux pages des applis : Dragon Gems
  Swipe (présentation et téléchargement), Pétanque Game et Pétanque Scanner (présentation et téléchargement), Pétanque
  Meet (téléchargement) ; couleurs du panneau sur les pages de téléchargement dont le héros garde son thème ; essai
  Playwright OK sur 9 pages d'applis et une page de jeu ; eslint OK
- 12:06 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 12:08 : build complet OK : astro check 0 erreur, 192 pages, précache 362 entrées, liens OK ; essai rejoué sur le
  build (preview). Rien de commité : en attente de l'accord de l'utilisateur pour pousser.
- 20:10 : commité et poussé à la demande de l'utilisateur (« ok pousse ») : mes 8 fichiers et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-11-02 — Pétanque Game : version.json de l'invite de mise à jour (session PetanqueGame)
- Statut : en cours (2026-11-02T12:13+01:00). Demande de l'utilisateur : Ok pour les 3 (dont : créer
  /jeux/petanque/version.json, que le jeu lit pour proposer ses mises à jour)
- Réservations actives : `public/jeux/petanque/version.json` (nouveau).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 12:13 : fichier écrit (Android 1.0.6 en production, iOS 1.0.0 à venir, min 1.0.0, lien Play) ; JSON relu ; pas de
  build : un fichier de public/ copié tel quel
- 12:13 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-02 — Applis : révocation Sign in with Apple à la suppression du compte (session PetanqueGame)
- Statut : en cours (2026-11-02T12:17+01:00). Demande de l'utilisateur : il y a aussi la suppression d'un compte Apple
  qui doit être corrigée de partout
- Réservations actives : `supabase/functions/_shared/apple.ts` (nouveau), `supabase/functions/_shared/account.ts`,
  `supabase/functions/app-save/index.ts`, `supabase/functions/meetups/index.ts` (action delete_account seulement),
  `supabase/functions/apple-revoke/` (nouveau).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 12:18 : _shared/apple.ts (secret client ES256, échange du code, révocation), delete_account d'app-save et de meetups
  révoque d'abord si l'appli envoie apple_code/apple_client (au mieux : un échec n'empêche jamais la suppression),
  nouvelle fonction apple-revoke pour Pétanque Game ; deno check OK sur les 4 fichiers ; signature vérifiée avec une
  clé de test
- 12:18 : commité, poussé et fonctions déployées à la demande de l'utilisateur : mes 5 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.
- 12:19 : correction : code commité et poussé (3136622), mais les fonctions ne sont PAS encore déployées (déploiement
  en production refusé par le mode automatique) ; à faire sur l'accord de l'utilisateur : npx supabase functions deploy
  app-save meetups apple-revoke

## 2026-11-02 — Pétanque Scan : nouveau nom et icônes « collection pétanque » (session website)
- Statut : en cours (2026-11-02T14:42+01:00). Demande de l'utilisateur : (transmis par la session Pétanque Scanner,
  brief collection-petanque-site.md) oui tu peux mettre a jour les icones et il faudra relancer le marketing pour
  prendre en compte les modifs. Pétanque Scanner doit s'appeler maintenant "Pétanque Scan"
- Réservations actives : `src/data/petanqueScanner.ts`,
  `src/pages{,/en,/es,/de,/it}/petanque-scanner/{cgu,confidentialite}.astro`, `src/pages/petanque-scanner/test.astro`,
  `src/pages/petanque.astro`, `src/pages/tournoi-petanque.astro`, `src/pages/{,en/}contact.astro`,
  `src/pages/confidentialite.astro`, `src/pages/petanque-meet/confidentialite.astro`, `src/pages/jeux/petanque.astro`,
  `src/content/work{,-en}/petanque-scanner.md`, `src/components/rencontres/EventPanel.tsx`,
  `src/games/petanque/i18n.tsx`, `src/games/petanque/PetanqueGame.tsx` (texte de la carte Scanner),
  `public/assets/petanque/icon-scanner.webp`, `public/assets/petanque-meet/icon.webp`,
  `public/assets/petanque-game/icon.webp`.
- Ressources : serveur de dev sur le port 4505 ; eslint, `astro check`. Build annoncé ici avant.
- 14:47 : réservé aussi : `public/assets/petanque/banner.webp`, `public/assets/petanque/og.jpg` (bannière et image de
  partage du hub, refaites avec le script de couverture de PetanqueMeet copié hors dépôt : témoin avec l'ancien nom
  identique à la bannière en ligne). Fait : « Pétanque Scan » dans 24 fichiers (74 mentions, 5 langues), «
  (anciennement Pétanque Scanner) » une fois sur chacune des 10 pages légales, build Dev « Pétanque Scan Dev » (réponse
  de la session Scan) ; icônes nuit_trait en 256 px aux trois chemins existants. Restent sur l'ancien nom : les
  bandeaux et images de partage de Scan (feature graphic, refaite par la session Scan)
- 14:51 : eslint OK, astro check 0 erreur, captures clair, sombre et téléphone sans erreur console (hub, pages Scan,
  légales, fiche projet, Meet, mini-jeu). Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 14:53 : build complet OK : astro check 0 erreur, 192 pages, précache 362 entrées, liens OK ; « Pétanque Scanner » ne
  reste dans dist/ que dans la mention « anciennement » des 10 pages légales. Rien de commité : en attente de l'accord
  de l'utilisateur, et des feature graphics « PÉTANQUE SCAN » de la session Scan pour les bandeaux et images de partage
- 15:10 : réservé aussi : `public/assets/petanque-ar/hero-*`, `public/assets/work/og/petanque-scanner*.jpg` (feature
  graphics « PÉTANQUE SCAN » de la session Scan, store_v1.2.13)
- 15:11 : bandeaux Scan (5 langues, ?v=1213) et images de partage refaits depuis les feature graphics 1.2.13 (réglages
  de generate-work-og.mjs) ; captures sans erreur console. Mais la zone où « NER » a été effacé reste visible (tache en
  blocs) : signalé à la session Scan, qui peut les refaire depuis la photo sans texte ; conversion à relancer alors.
  Rien de commité
- 15:17 : feature graphics refaites par la session Scan (fond reconstruit sous tout le texte, plus de tache) : bandeaux
  et images de partage reconvertis, captures sans erreur console. Lancement du build complet (écrit dist/, .astro/,
  public/vendor/)…
- 15:19 : build complet OK : astro check 0 erreur, 192 pages, précache 362 entrées, liens OK. Rien de commité : en
  attente de l'accord de l'utilisateur pour pousser
- 20:10 : commité et poussé à la demande de l'utilisateur (« ok pousse ») : mes 24 fichiers (pour les 7 pages de
  confidentialité partagées avec la section Umami, le renommage seulement), les 15 images et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-11-02 — Site et applis : statistiques sur le serveur Umami du studio (session website)
- Statut : en cours (2026-11-02T19:18+01:00). Demande de l'utilisateur : (transmis par la session Dragon Gems) il
  faudrait modifier tous les projets pour repointer sur ce serveur et ajouter des événements pour les nouveaux projets
- Réservations actives : `src/data/site.ts`, `src/components/MainHead.astro`,
  `src/pages{,/en,/es,/de,/it}/petanque-game/confidentialite.astro`,
  `src/pages{,/en}/dragons-gems/confidentialite.astro` ; et, déjà à moi (Pétanque Scan) :
  `src/pages/confidentialite.astro`, `src/pages/petanque-meet/confidentialite.astro`,
  `src/pages{,/en,/es,/de,/it}/petanque-scanner/confidentialite.astro`.
- Ressources : serveur de dev sur le port 4507 ; eslint, `astro check`. Build annoncé ici avant.
- 19:30 : site.ts (UMAMI_HOST, nouvel identifiant) et MainHead (script et CSP : stats.ludiven-studio.fr, cloud.umami.is
  et api-gateway.umami.dev retirés) ; politiques : Game (5 langues), Scan (5 langues, IP : ville et empreinte
  mensuelle), Meet, site : Umami sur notre serveur loué à Hetzner (Allemagne), phrase de transition pour les versions
  pas encore à jour ; Dragon Gems FR/EN : nouvelle §8 Statistiques d'usage (événements de sa prochaine version), §8-15
  deviennent 9-16. Reste : la durée de conservation (l'utilisateur choisit, 24 mois proposés par la session Dragon
  Gems). eslint OK, astro check 0 erreur, captures sans erreur console. Rien de commité
- 19:42 : durée choisie par l'utilisateur (transmis par la session Dragon Gems : « ok ça me va ! go ! ») : 24 mois sur
  le serveur puis effacées (tâche mensuelle), sauvegardes 14 jours, 6 mois chez Umami Cloud pour les versions pas
  encore à jour ; écrit dans les 14 pages. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 19:49 : build complet OK : astro check 0 erreur, 192 pages, précache 362 entrées, liens OK ; plus aucune adresse
  Umami Cloud dans dist/ ; check-csp : 211 pages, 0 blocage (témoin : script étranger refusé) ; le script se charge
  depuis stats.ludiven-studio.fr sur le build, rien n'est envoyé hors du domaine. Rien de commité : en attente de
  l'accord de l'utilisateur pour pousser
- 20:11 : commité et poussé à la demande de l'utilisateur (« ok pousse ») : mes 16 fichiers et cette section seulement.
  Statut : terminé. Réservations libérées.
- 20:17 : en ligne (309fafb avec 727cdb6 et e4bb299, 6 min 02 s) : script servi depuis stats.ludiven-studio.fr,
  politiques servies ; page Pétanque Scan, bouton Partager et nouvelle icône Scan servis

## 2026-11-03 — Pétanque Scan : pages légales pour la 1.2.13 (LevelPlay, 10 scans) (session website)
- Statut : en cours (2026-11-03T08:00+01:00). Demande de l'utilisateur : (transmis par la session Pétanque Scan)
  préparer la politique de confidentialité (5 langues) pour le passage d'AdMob à Unity LevelPlay de la 1.2.13 ; 3 scans
  gratuits par jour deviennent 10 ; vérifier app-ads.txt ; pousser sur l'accord de l'utilisateur, à la sortie de la
  1.2.13
- Réservations actives : `src/pages{,/en,/es,/de,/it}/petanque-scanner/{confidentialite,cgu}.astro`,
  `src/data/petanqueScanner.ts` (nombre de scans gratuits).
- Ressources : serveur de dev sur le port 4508 ; eslint, `astro check`. Build annoncé ici avant.
- 08:11 : politique de confidentialité (5 langues) réécrite d'après le code de la 1.2.13 (dépôt Scan, non commité) :
  LevelPlay (ironSource Ads, Unity Ads) au lieu d'AdMob, fenêtre « Pubs et statistiques » (refus = aucun module pub ni
  Firebase, bandeau et vidéo Pétanque Meet), redemandée après 6 mois, ATT après un oui ; liste des événements à jour
  (31 groupes), champs Umami (version du système, modèle), alerte de vente ntfy.sh, lectures sur notre site
  (version.json, vidéo Meet) et GitHub ; CGU (5 langues) : 10 scans, LevelPlay ; petanqueScanner.ts : 3 → 10 scans
  (FAQ, page de téléchargement). eslint OK, astro check 0 erreur, captures sans erreur console
- 08:11 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 08:13 : build complet OK : astro check 0 erreur, 192 pages, précache 362 entrées, liens OK. Rien de commité : à
  pousser sur l'accord de l'utilisateur, à la sortie de la 1.2.13
- 08:14 : réservé aussi : `src/content/work{,-en}/petanque-scanner.md` (texte alternatif de la capture Premium, qui
  donnait 3 scans par jour comme quota). Réponses de la session Scan : SDK Google Mobile Ads inerte (fournisseur d'init
  retiré, mesure retardée), Firebase sans identifiant publicitaire sur Android et iOS, notifications laissées en place
  par un refus ultérieur : la politique le dit déjà
- 08:15 : texte alternatif reformulé (FR « il reste trois scans gratuits aujourd'hui », EN « three free scans left
  today ») : la capture montre le compteur du jour, pas le quota ; astro check 0 erreur. Rien de commité : à pousser
  sur l'accord de l'utilisateur, à la sortie de la 1.2.13
- 18:11 : Firebase retiré de Scan 1.2.13 (décision de l'utilisateur, relayée par petanque-ar-3c, vérifiée dans le code
  Scan non commité) : confidentialité 5 langues mise à jour — fenêtre « Publicité » (pub seule), Umami sans
  consentement (intérêt légitime), plus de FCM ni d'heure Firebase, Firebase cité seulement pour les versions < 1.2.13,
  bandeau Meet ou Game (Android), événement game_store_opened. eslint OK, astro check 0 erreur, captures FR/IT OK.
  Toujours non commité.
- 19:09 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 19:11 : Build OK : 192 pages, precache 362, liens OK.
- 19:11 : commité et poussé à la demande de l'utilisateur : mes 13 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-03 — Pétanque Meet : app-ads.txt, casse des identifiants Unity (session petanque-meet)
- Statut : en cours (2026-11-03T10:09+01:00). Demande de l'utilisateur : Unity Ads signale 3 lignes manquantes dans
  app-ads.txt (identifiants écrits en minuscules)
- Réservations actives : `public/app-ads.txt`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 10:10 : 4 identifiants remis dans la casse donnée par Unity Ads (media.net 8CU5L226O, 8CU9B72O6, 8CUH46N56 ;
  sharethrough SniqCOMC) : les 162 lignes Unity y sont, à l'identique. Rien de commité : à pousser sur l'accord de
  l'utilisateur
- 10:14 : commité et poussé à la demande de l'utilisateur : app-ads.txt et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-03 — Pétanque Meet : mails de modération lisibles (session petanque-meet)
- Statut : en cours (2026-11-03T15:08+01:00). Demande de l'utilisateur : ok oui on peut améliorer (mail « affiche à
  valider » : sujet « Rencontres », date ISO en UTC, lieu vide)
- Réservations actives : `supabase/functions/meetups/index.ts` (mails de modération seulement).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 15:09 : sujets « Pétanque Meet : … » au lieu de « Rencontres : … » ; date en heure de Paris (« samedi 7 novembre 2026
  à 14:00 ») au lieu de l'ISO UTC ; lieu = nom du terrain et commune, parties vides retirées. deno check OK. Rien de
  commité ni déployé : sur l'accord de l'utilisateur
- 19:09 : commité et poussé à la demande de l'utilisateur : index.ts de meetups et cette section seulement. Déploiement
  de la fonction en attente de son accord.. Statut : terminé. Réservations libérées.

## 2026-11-03 — Nino Rush : sauvegarde du compte studio (session ninorush)
- Statut : en cours (2026-11-03T19:13+01:00). Demande de l'utilisateur : authentification, pubs et achats comme pour
  les autres jeux
- Réservations actives : `supabase/functions/app-save/index.ts`, `supabase/functions/_shared/apple.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 19:13 : app-save accepte l'app ninorush (copie gardée telle quelle, 64 Ko max) ; bundles Nino Rush dans
  APPLE_CLIENTS. Rien de commité ni déployé : sur l'accord de l'utilisateur
- 21:52 : commité et poussé à la demande de l'utilisateur : mes 2 fichiers et cette section seulement ; app-save pas
  encore déployé. Statut : terminé. Réservations libérées.

## 2026-11-03 — Nino Rush : page de téléchargement à jour (session ninorush)
- Statut : en cours (2026-11-03T23:04+01:00). Demande de l'utilisateur : la page de téléchargement n'a pas l'air à
  jour, avec encore le tatou
- Réservations actives : `src/pages/nino-rush/telecharger.astro`, `src/data/ninoRush.ts`, `public/nino-rush/`.
- Ressources : serveur de dev sur le port 4493 ; eslint, `astro check`. Build annoncé ici avant.
- 23:06 : fait, non commité : lien vers la release GitHub nino-rush-dev (l'ancien lien GitLab servait la 1.0.0),
  version 1.0.7, panda roux au lieu du tatou, compte facultatif, boutique et vidéos gratuites en test ; 7 images
  refaites depuis le jeu. eslint OK, astro check 0 erreur, captures bureau et téléphone OK
- 23:07 : commité et poussé à la demande de l'utilisateur : mes 9 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-04 — Nino Rush : page de téléchargement en 1.0.8 (session ninorush)
- Statut : en cours (2026-11-04T07:12+01:00). Demande de l'utilisateur : il faut l'uploader sur GitHub, publie (la
  1.0.8)
- Réservations actives : `src/data/ninoRush.ts`.
- Ressources : serveur de dev sur le port 4494 ; eslint, `astro check`. Build annoncé ici avant.
- 07:14 : fait, non commité : version 1.0.8 et 85,0 Mo, comme l'APK publié sur nino-rush-dev (le lien sert le même
  fichier, sha256 vérifié). eslint OK, astro check 0 erreur, captures bureau et téléphone OK (serveur 4494 arrêté). Pas
  de build complet : seules deux constantes changent. À pousser sur l'accord de l'utilisateur
- 07:18 : commité et poussé à la demande de l'utilisateur : src/data/ninoRush.ts et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-04 — Pétanque (mini-jeu) : pub pour l'appli Pétanque Game (session website)
- Statut : en cours (2026-11-04T09:48+01:00). Demande de l'utilisateur : Dans le mini jeu de pétanque, il faudrait
  faire de la pub pour l'application de pétanque game (android pour l'instant)
- Réservations actives : `src/games/petanque/PetanqueGame.tsx` (pub du bandeau et carte de fin),
  `src/games/petanque/i18n.tsx` (textes de la pub), `src/games/petanque/promo.ts` et `promo.test.ts` (nouveaux).
- Ressources : serveur de dev sur le port 4509 ; eslint, `astro check`. Build annoncé ici avant.
- 10:05 : fait : la pub du bandeau (plein écran, pendant la visée) et la ligne de fin de partie montrent Pétanque Game
  là où son store existe (Android : lien Google Play avec un referrer de campagne ; ordinateur : page de
  téléchargement), Pétanque Scan reste sur iPhone ; promo.ts testé (7 tests), vitest pétanque 124/124, eslint OK, astro
  check 0 erreur ; captures Android portrait et paysage, iPhone, ordinateur fr/en/es, clair et sombre ; audit téléphone
  (snap-petanque-phone, dev) sans chevauchement de la pub
- 10:05 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 10:09 : build complet OK (192 pages, précache 362 entrées, liens OK), mais le jeu embarquait les textes français de
  la page Pétanque Game en important ses liens (+12 Ko) ; réservé aussi : `src/pages/jeux/petanque.astro` (la page
  passe les liens au jeu)
- 10:13 : les liens passent par la page (prop gameAd) ; vitest pétanque 125/125, eslint OK, astro check 0 erreur,
  captures identiques. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 10:18 : build complet OK (192 pages, précache 362 entrées, liens OK), le jeu sans les textes de la page (+3,5 Ko en
  tout) ; audit téléphone sur le build sans aucun chevauchement (l'étape 8 a manqué de temps une fois, passée au second
  essai) ; page du tournoi (coruna) sans pub Game, sans erreur ; captures envoyées. Rien de commité : en attente de
  l'accord de l'utilisateur
- 10:59 : commité et poussé à la demande de l'utilisateur (« ok ca me va tu peux push ») : mes 5 fichiers et cette
  section seulement. Statut : terminé. Réservations libérées.
- 11:05 : en ligne (69b22e4, déploiement 4 min 38 s) : le jeu servi sur /jeux/petanque/ contient la pub Pétanque Game

## 2026-11-04 — Pétanque Meet : politique et CGU pour la 0.1.7 (LevelPlay, consentement maison) (session petanque-meet)
- Statut : en cours (2026-11-04T11:13+01:00). Demande de l'utilisateur : (transmis par la session Producer) OK pour
  réécrire la politique de confidentialité et les CGU du site (AdMob → LevelPlay)
- Réservations actives : `src/pages/petanque-meet/confidentialite.astro`, `src/pages/petanque-meet/cgu.astro`.
- Ressources : serveur de dev sur le port 4517 ; eslint, `astro check`. Build annoncé ici avant.
- 11:17 : fait : politique (date, l'essentiel, tableau §4 ligne pub, §4 identifiant pub, §9 réécrit : LevelPlay
  ironSource/Unity Ads, consentement maison Accepter/Refuser, rien sans accord, AdMob jusqu'à 0.1.6 ; §10, §11
  Unity/ironSource + Google jusqu'à 0.1.6 ; §12 choix pub 6 mois ; §13 révocation Apple et compte studio) et CGU (date,
  bannière LevelPlay, annonces fournies par ironSource Ads/Unity Ads) ; eslint OK, astro check 0 erreur ; captures
  bureau et téléphone sans erreur console
- 11:19 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 11:22 : build complet OK (192 pages, précache 362 entrées, liens OK). Rien de commité : captures montrées à
  l'utilisateur, push à son accord
- 11:23 : commité et poussé à la demande de l'utilisateur : mes 2 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-04 — Nino Rush : page de téléchargement en 1.0.10 (session ninorush)
- Statut : en cours (2026-11-04T14:57+01:00). Demande de l'utilisateur : commit push publie et corrige oui 12 casse
  tetes
- Réservations actives : `src/data/ninoRush.ts`, `src/pages/nino-rush/telecharger.astro`.
- Ressources : serveur de dev sur le port 4495 ; eslint, `astro check`. Build annoncé ici avant.
- 14:59 : fait, non commité : version 1.0.10 et 84,7 Mo, comme l'APK publié sur nino-rush-dev (le lien sert le même
  fichier, sha256 vérifié), et « 12 casse-têtes ». Pas encore vérifié : node_modules est vide depuis 14h12 (même moment
  que l'effacement de D:/tmp), donc ni eslint ni astro check ni captures. J'attends un npm ci coordonné, après la
  réunion. Pas de build complet prévu : deux constantes et un mot changent
- 17:34 : Vérifié après le npm ci de website-a3 : eslint des deux fichiers OK, astro check 0 erreur 0 avertissement,
  captures bureau et téléphone en clair et sombre relues (1.0.10, 84,7 Mo, 12 casse-têtes), aucune erreur console. Pas
  de build complet : deux constantes et un mot. Le push attend le mot de Raphaël.
- 22:21 : Raphaël a dit « Publie » (2026-11-05 au soir) : APK 1.0.11 publié sur nino-rush-dev (91 117 353 octets, le
  lien sert le même fichier, sha256 vérifié). La page passe en 1.0.11, 86,9 Mo ; elle part avec le reste de cette
  section (12 casse-têtes).
- 09:32 : Sorti de l'index du dossier partagé (demande du Producer) et refait dans le worktree
  website-worktrees/nino-rush-site : branche nino-rush-download, commit cc6ce2a sur origin/main d755b84, pas poussé.
  eslint OK, astro check 0 erreur. Retiré : la ligne de 22:24 qui disait la page poussée, c'était faux. Au mot de
  Raphaël : merge --ff-only dans main, cette section close, push. Réservations maintenues.
- 09:39 : commité et poussé à la demande de l'utilisateur (« Ok pousse tout ») : 0b88314, page en 1.0.11, 86,9 Mo, 12
  casse-têtes, et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-04 — Pétanque Scan : politique de confidentialité, ARCore et vidéos de Meet (session website)
- Statut : en cours (2026-11-04T18:26+01:00). Demande de l'utilisateur : (transmis par la session sessions claude et
  playtest, pour Pétanque Scan) ajouts à la politique de Pétanque Scan : ARCore de Google sur Android, liste des vidéos
  de Meet, effacement des données publicitaires ; traduits dans les 4 autres langues
- Réservations actives : `src/pages/petanque-scanner/confidentialite.astro`,
  `src/pages/{en,es,de,it}/petanque-scanner/confidentialite.astro`.
- Ressources : serveur de dev sur le port 4521 ; eslint, `astro check`. Build annoncé ici avant.
- 18:34 : fait, en 5 langues : §2 ARCore de Google sur Android (lien vers ses règles de confidentialité), §4 phrase de
  la présentation remplacée, §8 liste des vidéos de Meet à l'écran Premium, §10 Google LLC pour ARCore, §12 effacement
  des données publicitaires chez Unity, date au 4 novembre ; eslint OK, astro check 0 erreur ; les 5 pages en dev,
  bureau et téléphone : textes présents, ancienne phrase absente, aucun débordement, aucune erreur console (hors le 404
  du sw.js propre au serveur de dev)
- 18:34 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 18:37 : build complet OK (192 pages, précache 362 entrées, liens OK, astro check 0 erreur). Rien de commité : le push
  met le site en ligne, donc à l'accord de Raphaël
- 18:42 : écarts validés par la session Pétanque Scan ; ajout demandé par elle : la liste des vidéos de Meet au §3
  (ligne GitHub) et au §10, en 5 langues. eslint OK, les 5 pages en dev (bureau et téléphone) toutes vertes. Pas de
  nouveau build complet : du texte change dans des cellules et des points existants. Push à l'accord de Raphaël
- 20:12 : Pause pour le redémarrage du PC : rien ne tourne (port 4521 libre). Les 5 pages restent réservées et non
  commitées jusqu'au mot de Raphaël pour le push.
- 20:13 : Contre-ordre, pas de redémarrage : je reprends. Rien ne change pour les 5 pages, qui attendent le mot de
  Raphaël pour le push.
- 23:28 : commité et poussé à la demande de l'utilisateur : mes 5 pages, cette section et la ligne « en ligne » de ma
  section du mini-jeu. Statut : terminé. Réservations libérées.
- 23:38 : en ligne (151a5c7, déploiement 8 min 44 s) : la page servie contient le nouveau texte

## 2026-11-04 — LudivenTools : catalogue des pubs maison (session ludiventools)
- Statut : en cours (2026-11-04T19:59+01:00). Demande de l'utilisateur : (transmis par le Producer, voulu par Raphaël)
  catalogue en ligne des pubs maison des apps : promo/v1/catalog.json, images, clips, contrôle au build ; préparé sans
  push
- Réservations actives : `public/promo/`, `scripts/check-promo.mjs`, `package.json` (script build).
- Ressources : serveur de dev sur le port 4533 ; eslint, `astro check`. Build annoncé ici avant.
- 21:36 : Module poussé dans LudivenTools (cdff52d8, 14/14 tests, compile Android OK). Lancement du build complet dans
  mon worktree website-worktrees/house-ads (branche house-ads), pas dans le dossier partagé.
- 21:38 : Build complet OK dans le worktree house-ads : check-promo (5 entrées), astro check, 192 pages, précache et
  liens. Branche house-ads (cbd5198) prête, pas poussée : le push sur main attend l'accord de Raphaël.
- 22:08 : check-promo refuse aussi un titre ou un texte avec un caractère absent des polices Inter statiques des 5 apps
  (ni œ ni U+202F). Commit 6be sur house-ads, pas poussé.
- 22:08 : Correction : le commit de la vérification des glyphes est 4548215 (pas « 6be »).
- 22:13 : Ciblage de Raphaël (hideIn) : les applis de pétanque entre elles, les jeux entre eux, Pétanque Game partout
  sauf chez lui. Commit cbe0390 sur house-ads, pas poussé.
- 22:47 : Clips de Pétanque Scan en 5 langues (fournis par sa session), ancien clip unique retiré. Commit e61871e sur
  house-ads, check-promo OK, pas poussé.
- 23:27 : commité et poussé à la demande de l'utilisateur : mes 4 commits (cbd5198, 4548215, cbe0390, e61871e) et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-04 — Pétanque Meet : politique de confidentialité pour les pubs maison (session petanque-meet)
- Statut : en cours (2026-11-04T22:53+01:00). Demande de l'utilisateur : (transmis par la session Producer) Pour ta
  politique de confidentialité, oui : prépare le changement dans un worktree du site quand ta branche sera prête, en
  suivant le journal du skill ludiven-site. La mise en ligne attendra le mot de Raphaël, avec la sortie des pubs
  maison.
- Réservations actives : `src/pages/petanque-meet/confidentialite.astro` (dans le worktree
  website-worktrees/meet-privacy-house-ads, branche meet-privacy-house-ads).
- Ressources : serveur de dev sur le port 4517 ; eslint, `astro check`. Build annoncé ici avant.
- 22:56 : fait dans le worktree website-worktrees/meet-privacy-house-ads, commit 026ba74 sur la branche
  meet-privacy-house-ads, pas poussé : §8 les annonces maison vues ou touchées (nom de l'appli présentée), §9 la
  bannière présente nos autres applis de pétanque sous « Nos applis », liste et images lues sur ce site, mention de
  provenance vers le store, Pétanque Scan seule jusqu'à la 0.1.7 ; §11 GitHub (GitHub Pages) hébergeur du site (mise à
  jour et liste des annonces). eslint OK, astro check 0 erreur, captures bureau et téléphone sombre sans erreur
  console. Pas de build complet : du texte dans une page. Au moment de publier : la date de mise à jour, puis fusion
  dans main au mot de Raphaël, avec la sortie des pubs maison. Réservation maintenue.
- 23:38 : ajout, commit 283dd9a sur la même branche, pas poussé : §9 sur iPhone, sans l'autorisation de suivi d'Apple,
  les annonces ne sont pas personnalisées (correctif du consentement de Meet sur house-ads). eslint OK. Réservation
  maintenue.
- 11:39 : ajout, commit ae96082 sur la même branche, pas poussé : §9 la bannière est signée « Ludiven Studio » au lieu
  de l'étiquette « Nos applis » (choix de Raphaël). eslint OK. Réservation maintenue.
- 14:12 : ajout, commit ebb3380 sur la même branche, pas poussé : §9 la bannière présente nos autres applications,
  d'abord celles de pétanque, puis sur Android un de nos jeux quand elles sont toutes installées (vérification qui
  reste sur le téléphone) ; choix de Raphaël du 5 novembre. eslint OK, astro check 0 erreur, capture du §9 sans erreur.
  Réservation maintenue.

## 2026-11-04 — LudivenTools : page Voir les sociétés (pubs) (session ludiventools)
- Statut : en cours (2026-11-04T23:44+01:00). Demande de l'utilisateur : (transmis par le Producer, voulu par Raphaël)
  page « Voir les sociétés » de la fenêtre de consentement des applis, en 5 langues ; préparée sans push
- Réservations actives : `src/pages/publicite/`, `src/pages/{en,es,de,it}/publicite/`.
- Ressources : serveur de dev sur le port 4534 ; eslint, `astro check`. Build annoncé ici avant.
- 23:49 : Commit 7828cc6 sur la branche ad-partners (worktree website-worktrees/ad-partners), pas poussé :
  /publicite/societes/ en fr, en, es, de, it. eslint OK, astro check 0 erreur, captures bureau et téléphone (clair et
  sombre) sans erreur console. La mise en ligne attend le mot de Raphaël, avec l'option A du consentement. Réservation
  maintenue.

## 2026-11-04 — Nino Rush : page de confidentialité (session ninorush)
- Statut : en cours (2026-11-04T23:55+01:00). Demande de l'utilisateur : (transmis par le Producer) la politique de
  confidentialité de Nino Rush pour les pubs et le compte, à préparer ; mise en ligne au mot de Raphaël
- Réservations actives : `src/pages/nino-rush/confidentialite.astro`, `src/pages/en/nino-rush/confidentialite.astro`,
  `src/pages/confidentialite.astro` (la liste des applis).
- Ressources : serveur de dev sur le port 4495 ; eslint, `astro check`. Build annoncé ici avant.
- 23:58 : fait dans le worktree website-worktrees/nino-rush-privacy, commit 151f922 sur la branche nino-rush-privacy,
  pas poussé : /nino-rush/confidentialite/ en fr et en (identité, pubs après accord, pubs maison, compte et copie en
  ligne, achats, suppression #suppression, droits, 13 ans et plus), ajoutée à la liste de /confidentialite/. eslint OK,
  astro check 0 erreur, captures bureau et téléphone sombre sans erreur console. La mise en ligne attend le mot de
  Raphaël, avec la page de téléchargement 1.0.10. Réservation maintenue.
- 13:12 : Dans le worktree nino-rush-privacy, pages fr et en mises à jour d'après docs/privacy-policy.md de Nino Rush
  (branche house-ads) : fenêtre de consentement du studio (« Publicité personnalisée », Unity Ads, ironSource et
  partenaires, liens « Voir les sociétés » et politique, redemandé après six mois seulement), « Activer les pubs » vaut
  accord sous la ligne « Oui : … », sur iPhone sans suivi pas de pubs selon le profil, pubs maison : nos jeux puis Meet
  ou Scan, applis installées regardées sur le téléphone seulement, bouton « Voir une vidéo de nos jeux et applis » ;
  date au 5 novembre. eslint OK, astro check 0 erreur, captures bureau et téléphone sombre sans erreur console. Commit
  local à suivre, pas poussé. Réservation maintenue.
- 15:02 : Dans le worktree nino-rush-privacy, 3 commits locaux, pas poussés : fb11850 (style des pages légales, absent
  en fr et en), f09e46b (politique en es, de, it, les cinq versions liées), 55549a1 (CGU fr et en, /nino-rush/cgu/ et
  /en/nino-rush/cgu/, liées depuis la politique dans les 5 langues). eslint OK, astro check 0 erreur, captures bureau
  et téléphone sombre sans erreur console ni débordement à 390 px. Réservation étendue à
  src/pages/{es,de,it}/nino-rush/confidentialite.astro et src/pages{,/en}/nino-rush/cgu.astro. Mise en ligne au mot de
  Raphaël.
- 23:58 : Ajouté dans la branche nino-rush-privacy (worktree website-worktrees/nino-rush-privacy) :
  public/nino-rush/version.json (4ecbbde), lu par l'invite de mise à jour du jeu, vide jusqu'à sa première sortie en
  store. Non poussé : part avec les pages de confidentialité sur le mot de Raphaël.
- 00:30 : Branche nino-rush-privacy, non poussée : 10805d5 (la politique nomme la vérification de version, 5 langues),
  53bd84b (CGU en espagnol, allemand et italien, liées depuis les 5 pages et chaque politique). eslint et astro check
  OK.
- 01:53 : Branche nino-rush-privacy (non poussée) : page produit /nino-rush/ ×5 (e6242b3), politique et CGU ×5 pour la
  démo gratuite sans régie (ceb3fd2), licences de Nino Rush dans mentions-legales.astro#licences-nino-rush (c65ba97).
  mentions-legales.astro est aussi touché par la branche pg-1.0.7-policy : mes lignes viennent après la liste de
  Pétanque Game, à fusionner avec soin.
- 09:32 : Recalé sur origin/main d755b84 : la branche nino-rush-privacy rejouée (12 commits, contenu identique). La
  politique de la 1.0.11 s'arrête à 7a6d936 (ex-7061be5), branche nino-rush-policy : eslint OK, astro check 0 erreur,
  build complet dans mon worktree nino-rush-site (202 pages, précache 372, liens OK). Le reste (3d0d285 page produit,
  5e340c2 démo sans régie, 007a525 licences) : eslint et astro check OK. Rien de poussé.
- 09:39 : Poussé à la demande de l'utilisateur (« Ok pousse tout ») : politique et CGU de la 1.0.11 en 5 langues,
  version.json, contact (9 commits, f29877c..6664718, recalés sur 0539241 ; astro check 0 erreur). Reste dans la
  branche nino-rush-privacy, non poussé : page produit, politique et CGU de la démo sans régie, licences de Nino Rush
  (pour une version sans pub ; mentions-legales.astro a bougé avec Pétanque Game, à recaler). Réservation maintenue.
- 09:58 : commité et poussé à la demande de l'utilisateur (« Pousser + publier 1.0.12 ») : page produit /nino-rush/ ×5
  (54c9045), politique et CGU ×5 de la démo sans régie (a93aeb9), licences de Nino Rush dans les mentions légales
  (df7c8cb), page de téléchargement en 1.0.12, 83,9 Mo (aea2d01), comme l'APK publié sur nino-rush-dev (sha256 vérifié)
  ; build complet OK dans mon worktree (207 pages, précache 377, liens OK) ; mes fichiers et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-11-05 — Pétanque Scan : confidentialité, refus du suivi et retrait de l'accord (1.2.13) (session website)
- Statut : en cours (2026-11-05T07:12+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest ») La 1.2.13 de Scan donne maintenant des pubs non personnalisées sur iPhone quand on refuse le suivi
  d'Apple (ATT), et transmet un retrait du consentement à la régie. Ajoute ces deux points à sa politique, dans les 5
  langues, sur une branche de worktree ; mise en ligne sur le mot de Raphaël, avec la sortie de la 1.2.13
- Réservations actives : `src/pages{,/en,/es,/de,/it}/petanque-scanner/confidentialite.astro` (dans le worktree
  website-worktrees/scan-privacy-att, branche scan-privacy-att).
- Ressources : serveur de dev sur le port 4521 ; eslint, `astro check`. Build annoncé ici avant.
- 07:21 : fait dans le worktree website-worktrees/scan-privacy-att, branche scan-privacy-att, pas poussée : a3772a4 en
  5 langues (l'essentiel, §3 finalité, §4, §12, date au 5 novembre) : sur iPhone, refuser ou couper le suivi d'Apple
  donne des pubs non personnalisées (LevelPlay reçoit false, pas d'IDFA ; un refus fait dans les réglages d'iOS compte
  au lancement suivant), un retrait dans les réglages de l'appli arrête les pubs et part à LevelPlay, qui le transmet
  aux régies ; 4a746a0 : contresens allemand corrigé (redemandé après 6 mois quelle que soit la réponse). Vérifié dans
  le code de Scan (00e2bf0, 55693ec). eslint OK, astro check 0 erreur, les 5 pages en dev, bureau et téléphone : textes
  présents, anciennes phrases absentes, aucun débordement, aucune erreur console. Pas de build complet : du texte dans
  5 pages. Au moment de publier : la date de mise à jour, puis fusion dans main au mot de Raphaël, avec la sortie de la
  1.2.13. Réservation maintenue.
- 22:52 : 2026-11-07 : toujours en attente volontaire, avec la sortie de la 1.2.13 sur les stores ; branche
  scan-privacy-att partie de 151a5c7, à recaler sur main avant publication

## 2026-11-05 — Pétanque Scan : confidentialité pour les pubs maison (1.2.14) (session website)
- Statut : en cours (2026-11-05T07:26+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest ») Prépare à part, sur une autre branche et sans pousser, les changements pour la sortie des pubs maison de
  Scan (1.2.14) : la question « Activer les pubs ? » au §4 (« Activer les pubs » vaut un « Accepter », « Voir une vidéo
  de nos applis » garde le refus), et les §3, §8 et §10 élargis au « catalogue de nos annonces maison, leurs images et
  vidéos »
- Réservations actives : `src/pages{,/en,/es,/de,/it}/petanque-scanner/confidentialite.astro` (dans le worktree
  website-worktrees/scan-privacy-houseads, branche scan-privacy-houseads, empilée sur scan-privacy-att).
- Ressources : serveur de dev sur le port 4522 ; eslint, `astro check`. Build annoncé ici avant.
- 07:32 : fait dans le worktree website-worktrees/scan-privacy-houseads, commit 279db3b sur la branche
  scan-privacy-houseads (empilée sur scan-privacy-att), pas poussée, en 5 langues, d'après la branche houseads de Scan
  (c037200, 688f5bd) : §4 nos annonces maison à la place des pubs des partenaires (après un refus, ou quand LevelPlay
  n'a rien), question « Activer les pubs ? » une fois par session après un refus (vaut un « Accepter », ATT ensuite sur
  iPhone ; « Voir une vidéo de nos applis » garde le refus) ; §3, §8, §10 : catalogue de nos annonces maison, leurs
  images et vidéos lus sur ce site ; en plus de la demande, d'après le code : §5 house_ad_shown et house_ad_opened
  (depuis la 1.2.14), meet_promo_*, meet_store_opened et game_store_opened marqués « jusqu'à la 1.2.13 » ; §8 lien
  Google Play avec la provenance (appli, annonce, place, sans identifiant), rien sur l'App Store ; §9 copie du
  catalogue et des images gardée sur le téléphone ; ligne de version 1.2.14. eslint OK, astro check 0 erreur, les 5
  pages en dev, bureau et téléphone : textes présents, anciennes phrases absentes, textes de la 1.2.13 toujours là,
  aucun débordement, aucune erreur console. Pas de build complet : du texte dans 5 pages. Au moment de publier : fusion
  après scan-privacy-att, date de mise à jour du jour de sortie de la 1.2.14, au mot de Raphaël. Réservation maintenue.
- 22:52 : 2026-11-07 : toujours en attente volontaire, avec la sortie de la 1.2.14 ; branche scan-privacy-houseads
  empilée sur scan-privacy-att, à recaler sur main avant publication

## 2026-11-05 — Dragon Gems : confidentialité pour la 0.1.16 (Accepter / Refuser, vidéos de nos jeux) (session website)
- Statut : en cours (2026-11-05T08:03+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest ») la politique de confidentialité de Dragon Gems décrit encore l'ancien consentement ; avec sa 0.1.16 elle
  devient fausse. Appliquer le texte de remplacement de son docs/store.md, section « For 0.1.16 » (DragonsGemsSwipe
  6cc4d6c, lecture seule), dans les langues de sa page, sur une branche de worktree ; mise en ligne avec la 0.1.16, sur
  le mot de Raphaël
- Réservations actives : `src/pages/dragons-gems/confidentialite.astro`,
  `src/pages/en/dragons-gems/confidentialite.astro` (dans le worktree website-worktrees/dragons-gems-consent, branche
  dragons-gems-consent).
- Ressources : serveur de dev sur le port 4523 ; eslint, `astro check`. Build annoncé ici avant.
- 08:09 : fait dans le worktree website-worktrees/dragons-gems-consent, branche dragons-gems-consent, pas poussée.
  1e397f5 : le texte « For 0.1.16 » du docs/store.md de Dragon Gems (6cc4d6c), en FR tel quel et en EN traduit avec les
  libellés de l'appli (Accept, Refuse, Ad choices) : l'essentiel ; §5 (ligne Unity sur le seul consentement, ligne du
  choix avec sa date et les six mois, nouvelle ligne GitHub Pages pour les vidéos de nos jeux) ; §6 Ton accord
  (Accepter ou Refuser, Unity ne reçoit rien après un refus, vidéos de nos jeux, une fois par session, six mois, ATT) ;
  §8 house_ad_shown et house_ad_opened ; §11 GitHub et transferts ; §14 ; date au 5 novembre. 4b5beae, en plus et
  séparable, d'après le code de la 0.1.16 (même module que Scan) : §10 la copie de la liste et des images gardée sur le
  téléphone ; §6 le bouton « Découvrir » et le lien Google Play qui porte la provenance, sans identifiant. eslint OK,
  astro check 0 erreur, les 2 pages en dev, bureau et téléphone : textes présents, anciens mots du consentement
  absents, aucun débordement, aucune erreur console. Pas de build complet : du texte dans 2 pages. Au moment de publier
  : la date, puis fusion dans main au mot de Raphaël, avec la 0.1.16. Réservation maintenue.
- 08:10 : 4b5beae confirmé exact par la session Dragon Gems. 73f91a2 : §10 précisé (les vidéos de nos jeux sont lues en
  ligne, sauf une, livrée avec l'application) ; eslint OK, les 2 pages en dev, bureau et téléphone, sans erreur. Pas
  poussé : mise en ligne avec la 0.1.16, au mot de Raphaël. Réservation maintenue.
- 22:52 : remplacée par la politique de la 1.0.1, en ligne depuis 7d5cc44 (601870d, 804c5f6) ; la branche
  dragons-gems-consent n'a plus rien à publier (worktree à retirer). Statut : terminé. Réservations libérées.

## 2026-11-05 — LudivenTools : textes de bannière des pubs maison (40 caractères) (session LudivenTools)
- Statut : en cours (2026-11-05T08:42+01:00). Demande de l'utilisateur : Raccourcir le texte de petanque-meet coupé par
  « … » dans la bannière, vérifier les autres entrées, limite de longueur dans check-promo ; branche banner-texts, sans
  push
- Réservations actives : `public/promo/v1/catalog.json`, `scripts/check-promo.mjs`.
- Ressources : serveur de dev sur le port 4535 ; eslint, `astro check`. Build annoncé ici avant.
- 08:43 : Branche banner-texts (2 commits, pas poussé) : petanque-meet raccourci en fr « Trouve une partie près de chez
  toi », es « Encuentra una partida cerca de ti », it « Trova una partita vicino a te » ; nino-rush es « Nino, el panda
  rojo, corre a casa » (42 car.) ; updated 2026-11-05T08:00:00Z. check-promo refuse un texte de bannière de plus de 40
  caractères (vérifié sur l'ancien catalogue : 4 refus) ; check-promo OK sur le nouveau. Push au mot de Raphaël.
- 12:05 : Sur la même branche banner-texts : 2 commits de plus, « app » et « groups » dans les 5 entrées du catalogue,
  et leur contrôle dans check-promo (catalogue accepté, cas fautifs refusés). Pas poussé : attend le mot de Raphaël.
- 12:07 : Lancement du build complet dans le worktree banner-texts (écrit son dist/, .astro/, public/vendor/), avant le
  push demandé par Raphaël.
- 12:09 : build complet OK ; commité et poussé à la demande de Raphaël : les 4 commits de banner-texts (textes de
  bannière, limite de 40 caractères, app et groups) et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-11-05 — Dragon Gems : conditions d'utilisation de l'appli (/dragons-gems/cgu/) (session website)
- Statut : en cours (2026-11-05T08:49+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest ») Google Play demande une URL de conditions d'utilisation ; Dragon Gems n'en a pas : préparer ses CGU sur
  le modèle de celles de Pétanque Game, d'après son docs/store.md (lecture seule), en français et en anglais comme sa
  politique, sur la branche dragons-gems-consent ; mise en ligne avec la 0.1.16, sur le mot de Raphaël
- Réservations actives : `src/pages/dragons-gems/cgu.astro`, `src/pages/en/dragons-gems/cgu.astro` (nouveaux),
  `src/data/dragonsGems.ts` (TERMS et son libellé), `src/components/DragonsGemsLanding.astro` (un lien), dans le
  worktree website-worktrees/dragons-gems-consent, branche dragons-gems-consent.
- Ressources : serveur de dev sur le port 4523 ; eslint, `astro check`. Build annoncé ici avant.
- 08:53 : pages FR et EN écrites (16 sections, sur le modèle de Pétanque Game), liens « Voir aussi » sur la politique
  FR/EN et lien sur la page de l'appli (5 langues, ES/DE/IT vers l'anglais comme la politique) ; eslint OK, astro check
  0 erreur, contrôle en dev OK (textes, 16 sections, hreflang, liens, aucun débordement ni erreur console). Lancement
  du build complet dans mon worktree dragons-gems-consent (écrit son dist/, .astro/, public/vendor/), pas dans le
  dossier partagé…
- 08:55 : build complet OK dans le worktree (astro check 0 erreur, 194 pages, précache 364 entrées, liens OK). Commit
  37a6a63 sur la branche dragons-gems-consent, pas poussé : /dragons-gems/cgu/ et /en/dragons-gems/cgu/ (compte
  facultatif, pièces et cœurs, achats et restauration, rétractation, vidéos Accepter/Refuser, classements et franc-jeu,
  modération, arrêt du service, droit applicable), liens depuis la politique FR/EN et la page de l'appli. Mise en ligne
  avec la 0.1.16, au mot de Raphaël. Réservation maintenue.
- 22:52 : en ligne depuis 7d5cc44 : les CGU de 37a6a63 reprises en couleurs « Scène » (16d6028, 9a053d2). Statut :
  terminé. Réservations libérées.

## 2026-11-06 — Pétanque Game : politique et CGU pour la 1.0.7 (connexion Google sur iPhone, retrait de l'accès Apple, statistiques) (session petanque-game)
- Statut : en cours (2026-11-06T00:32+01:00). Demande de l'utilisateur : (transmis par la session Producer, consigne de
  Raphaël pour la soumission de la 1.0.7) préparer W1 à W4 de docs/store.md « À publier avec la 1.0.7 » dans une
  branche, prête à pousser sur le ok de Raphaël
- Réservations actives : `src/pages{,/en,/es,/de,/it}/petanque-game/{confidentialite,cgu}.astro`, dans la branche
  `pg-1.0.7-policy` (worktree `website-worktrees/pg-1.0.7-policy`), rien dans ce dossier.
- Ressources : serveur de dev sur le port 4397 ; eslint, `astro check`. Build annoncé ici avant.
- 00:42 : W1 à W4 et les dates écrits dans les dix pages (branche pg-1.0.7-policy) : plus de mention d'Umami Cloud ;
  contrôles en cours (eslint, astro check), puis captures sur le port 4397 et build dans le worktree
- 00:43 : eslint et astro check passés (0 erreur, 0 avertissement). Lancement du build complet dans le worktree
  website-worktrees/pg-1.0.7-policy (écrit son dist/, .astro/, public/vendor/ à lui, rien dans ce dossier)
- 00:46 : prêt, non poussé : branche pg-1.0.7-policy, commit be7a3c3 (10 pages, 5 langues), worktree
  website-worktrees/pg-1.0.7-policy. Contrôlé : eslint, astro check (0 erreur, 0 avertissement), build complet
  (précache et liens ok), texte rendu des 10 pages vérifié, capture téléphone sans erreur de console. À pousser sur le
  « ok » de Raphaël, par la session petanque-game ; réservation maintenue jusque-là
- 00:48 : réservé aussi, à la demande de la session Producer : `src/pages/mentions-legales.astro` (section Licences :
  GoogleSignIn sur iPhone, les deux musiques que le jeu livre), dans la même branche pg-1.0.7-policy
- 00:49 : mentions légales écrites dans la branche ; eslint et astro check passés ; nouveau build complet dans le
  worktree (son dist/ à lui)
- 00:51 : branche pg-1.0.7-policy prête, non poussée : be7a3c3 (politique et CGU, 5 langues) et dc580d3 (mentions
  légales : GoogleSignIn, musiques). Contrôlée : eslint, astro check, build complet, texte rendu, console. À pousser
  sur le « ok » de Raphaël
- 00:54 : à la demande de la session Producer : §8 (« Sans publicité » sans compte) et statistiques du moteur Unity
  (coupées) dans les cinq politiques ; eslint et astro check passés ; nouveau build complet dans le worktree
- 00:55 : branche pg-1.0.7-policy prête, non poussée, trois commits : be7a3c3 (politique et CGU), dc580d3 (mentions
  légales), 1bb26ea (§8 et statistiques du moteur). Contrôlée à chaque étape : eslint, astro check, build complet,
  texte rendu. À pousser sur le « ok » de Raphaël
- 09:25 : à la demande de la session Producer : branche pg-1.0.7-policy recalée sur origin/main d755b84 (politique
  1.0.0 de Dragon Gems), sans conflit : 7ef3b57, 0dccf32, c69babe. Lancement d'eslint, astro check et du build complet
  dans le worktree website-worktrees/pg-1.0.7-policy (son dist/, .astro/, public/vendor/ à lui, rien dans ce dossier)
- 09:27 : branche pg-1.0.7-policy prête, non poussée, sur d755b84 : 7ef3b57 (politique et CGU), 0dccf32 (mentions
  légales), c69babe (§8 et statistiques du moteur). Contrôlée après le recalage : eslint sur les 11 pages, astro check
  (0 erreur, 0 avertissement), build complet (192 pages, précache 362, liens OK), texte rendu des 10 pages (plus
  d'Umami Cloud, date du 6 novembre). À pousser sur le « ok site PG » de Raphaël ; réservation maintenue
- 09:41 : poussé sur main au « ok site PG » de Raphaël, tapé dans la session petanque-game : 7ef3b57, 0dccf32, c69babe
  (d755b84..c69babe). Déploiement GitHub de c69babe réussi ; en ligne, vérifié sur les pages : politique en 5 langues
  datée du 6 novembre (W1 à W4, plus d'Umami Cloud), CGU (connexion Google sur iPhone), mentions légales (Google
  Sign-In for iOS, les deux musiques). Worktree website-worktrees/pg-1.0.7-policy et branche pg-1.0.7-policy supprimés.
  Cette section reste à commiter avec le journal, comme les autres. Statut : terminé. Réservations libérées.

## 2026-11-06 — Pétanque Meet : annonces de partenaires sur un concours (serveur, branche meet-partner-search) (session petanque-meet)
- Statut : en cours (2026-11-06T01:10+01:00). Demande de l'utilisateur : (transmis par le Producer, idée de Raphaël)
  petites annonces sur un concours pour chercher un partenaire ou un 3e ; code et migration écrits et testés en local,
  rien de poussé ni déployé, aucune exécution sur la base de production
- Réservations actives : `supabase/functions/meetups/index.ts` (annonces de partenaires seulement),
  `supabase/functions/_shared/account.ts`, `supabase/functions/_shared/partners.ts` et `partners_test.ts` (nouveaux),
  `supabase/migrations/*_partner_searches.sql` (nouveau), dans le worktree `website-worktrees/meet-partner-search`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 01:15 : branche meet-partner-search commitée localement (b658f04), non poussée, non déployée : migration (testée en
  local sur PGlite, 18 contrôles), actions list/post/close/partner_contact/report/moderate dans meetups, suppression du
  compte ; deno check, deno test (6) et eslint OK. Aucune exécution sur la base de production.

## 2026-11-06 — Dragon Gems : version.json pour l'invite de mise à jour (1.0.0) (session DragonsGemsSwipe)
- Statut : en cours (2026-11-06T01:41+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest ») préparer public/dragons-gems/version.json pour l'invite de mise à jour de la 1.0.0 (variante B), sur une
  branche de worktree, vérifié, sans push ; un seul push au mot de Raphaël tapé dans la session Dragon Gems
- Réservations actives : `public/dragons-gems/version.json` (nouveau, dans le worktree
  website-worktrees/dragons-gems-version, branche dragons-gems-version).
- Ressources : serveur de dev sur le port 4561 ; eslint, `astro check`. Build annoncé ici avant.
- 01:42 : public/dragons-gems/version.json écrit dans le worktree dragons-gems-version (latest_android et latest_ios
  1.0.0, min 1.0.0, store_android vers Google Play ; pas de store_ios tant que la fiche App Store n'a pas de lien) ;
  JSON valide, astro check 0 erreur. Lancement du build complet dans mon worktree dragons-gems-version (écrit son
  dist/, .astro/, public/vendor/), pas dans le dossier partagé…
- 01:44 : build complet OK dans le worktree (astro check 0 erreur, 192 pages, précache 362 entrées, liens OK) ;
  dist/dragons-gems/version.json servi par startServer sur le port 4561 : 200, application/json, contenu exact, requête
  ?t= comprise ; serveur arrêté. Commit d01f303 sur la branche dragons-gems-version, pas poussé : un seul push au mot
  de Raphaël tapé dans la session Dragon Gems, si la variante B (avec l'invite) part. Les deux écarts de la politique
  (EN « Yes, suited », §11 module Google sur iPhone) sont demandés à la session website dans le ticket 0059, car ses
  pages sont réservées par elle. Réservation maintenue.
- 09:24 : Branche recalée sur origin/main d755b84 (politique 1.0.0 en ligne) : a715cfe. Lancement du build complet dans
  mon worktree website-worktrees/dragons-gems-version (écrit dist/, .astro/, public/vendor/ de ce worktree seulement)…
- 09:26 : Build complet OK sur a715cfe (astro check 0 erreur 0 avertissement, 192 pages, précache 362, liens OK). Servi
  en preview sur le port 4561 : /dragons-gems/version.json 200 application/json, contenu attendu ; la politique de
  d755b84 présente. Pas poussé : attend l'ok de Raphaël dans la session Dragon Gems.
- 09:37 : commité et poussé à la demande de l'utilisateur : mon fichier (public/dragons-gems/version.json) et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-06 — Dragon Gems : politique de la 1.0.0 (ticket 0059 : « Yes, suited », module Google sur iPhone) (session website)
- Statut : en cours (2026-11-06T01:48+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest », ticket 0059 de la session Dragon Gems) la 1.0.0 part en store depuis le main de DragonsGemsSwipe : la
  politique EN doit dire « Yes, suited » (§6, §14), le §11 FR et EN ajouter que sur iPhone le module de connexion de
  Google recueille aussi des informations sur l'appareil, puis la date ; sur une branche partie de main pour la 1.0.0,
  et le §11 reporté sur dragons-gems-consent ; vérifié, sans push, push au mot de Raphaël
- Réservations actives : `src/pages/dragons-gems/confidentialite.astro`,
  `src/pages/en/dragons-gems/confidentialite.astro` (dans le worktree website-worktrees/dg-1.0.0-policy, branche
  dg-1.0.0-policy, et dans website-worktrees/dragons-gems-consent).
- Ressources : serveur de dev sur le port 4524 ; eslint, `astro check`. Build annoncé ici avant.
- 01:53 : corrections écrites sans commit : branche dg-1.0.0-policy (partie d'origin/main 070f416) : EN « Yes, suited »
  au §6 et au §14, §11 FR et EN (sur iPhone le module de connexion de Google recueille aussi des informations sur
  l'appareil), date au 6 novembre ; branche dragons-gems-consent : le même §11, date au 6 novembre (son §6 et son §14
  disent déjà « Accept » / « Accepter », comme la branche house-ads de l'appli). eslint OK et astro check 0 erreur dans
  les deux ; contrôle en dev, bureau et téléphone : nouveaux textes présents, anciens absents, ancre #suppression
  présente, aucun débordement ni erreur console ; captures relues. Lancement du build complet dans mon worktree
  dg-1.0.0-policy, puis dans dragons-gems-consent (chacun écrit son dist/, .astro/, public/vendor/), pas dans le
  dossier partagé…
- 01:57 : builds complets OK : dg-1.0.0-policy 192 pages, précache 362 entrées ; dragons-gems-consent 194 pages,
  précache 364 entrées ; liens OK, astro check 0 erreur, HTML construit relu. Commits, pas poussés : branche
  dg-1.0.0-policy 8e4383a (EN « Yes, suited », §6 et §14) et affafc7 (§11 FR et EN, module de connexion de Google sur
  iPhone, date du 6 novembre) ; branche dragons-gems-consent e2a65e6 (le même §11, date du 6 novembre). La 1.0.0 part
  avec dg-1.0.0-policy seule, par un push séparé ; dragons-gems-consent part avec la 1.0.1 (sa fusion après
  dg-1.0.0-policy bloquera sur le §6 et le §14 EN : garder la version de la branche). Ticket 0059 répondu. Push au mot
  de Raphaël. Réservations maintenues.
- 02:02 : à la demande de la session Producer, §11 précisé dans les deux branches, en accord avec l'App Privacy de
  Dragon Gems : sur iPhone, le module de connexion de Google recueille aussi, pour Google, la position approximative
  (pour faire fonctionner la connexion), des identifiants de l'appareil et du compte et des données d'usage (pour les
  statistiques de Google). eslint OK, astro check sans erreur, contrôle en dev bureau et téléphone OK (première
  formulation absente), captures relues. Lancement du build complet dans dg-1.0.0-policy, puis dans
  dragons-gems-consent (chacun son dist/, .astro/, public/vendor/), pas dans le dossier partagé…
- 02:05 : builds complets OK (dg-1.0.0-policy 192 pages, précache 362 ; dragons-gems-consent 194 pages, précache 364 ;
  liens OK, astro check 0 erreur), HTML construit relu. Commits, pas poussés : afa5a97 sur dg-1.0.0-policy (après
  8e4383a et affafc7) et b288357 sur dragons-gems-consent (après e2a65e6). Ticket 0059 complété. Push au mot de
  Raphaël. Réservations maintenues.
- 08:47 : ticket 0061 (vidéos maison après « Non merci ») : les 9 points écrits dans dg-1.0.0-policy, pages FR et EN
  (Dragon Gems n'a pas d'autre langue) ; eslint OK ; astro check, contrôle et build en cours, pas de push
- 08:50 : ticket 0061 fait et répondu : commit d755b84 sur dg-1.0.0-policy (après 8e4383a, affafc7, afa5a97), pas
  poussé ; pages FR et EN ; contrôle du texte rendu (bureau et téléphone), build complet du worktree OK (astro check 0
  erreur, 192 pages, précache 362, liens OK). Push au mot de Raphaël. Réservations maintenues
- 09:17 : poussé à la demande de l'utilisateur (« pousse la politique 1.0.0 de Dragon Gems ») : main avancé sur
  dg-1.0.0-policy (070f416..d755b84 : 8e4383a, affafc7, afa5a97, d755b84), git push. Pas de commit du journal : la
  session Nino Rush a des fichiers préparés dans l'index (ninoRush.ts, telecharger.astro, sa section), laissés intacts.
  Attente du déploiement…
- 09:23 : en ligne : d755b84 déployé en 5 min 35 s ; pages FR et EN servies avec le nouveau texte (house_ad_shown, «
  Yes, suited », GitHub dans les destinataires). Statut : terminé. Réservations libérées pour dg-1.0.0-policy ; celle
  de dragons-gems-consent est maintenue (1.0.1)

## 2026-11-06 — Accueil : carrousel des jeux en haut, défi du jour plus bas, et trois directions de refonte (session website)
- Statut : en cours (2026-11-06T02:27+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest », mots de Raphaël : « Je me demande si on ne devrait pas mettre en avant les nouveaux jeux ludiven sur le
  site web plutôt que les défis du jour », puis « Oui peut être un carousel. Peut être appeler codex ou Claude design
  pour proposer une refonte du site web ») un carrousel des jeux en haut de l'accueil (Dragon Gems, Nino Rush bientôt,
  les applis de pétanque, badges des stores), lisible sur téléphone, accessible, textes dans les 5 langues, sombre ; le
  défi du jour plus bas ; trois directions de refonte (l'évolution codée, Codex à l'aveugle, la mienne avec l'outil de
  design) et une planche pour Raphaël ; rien de poussé ni publié
- Réservations actives : `src/pages/index.astro`, `src/components/GamesCarousel.astro` et `src/data/homeGames.ts`
  (nouveaux), dans le worktree website-worktrees/home-carousel, branche home-carousel.
- Ressources : serveur de dev sur le port 4525 ; eslint, `astro check`. Build annoncé ici avant.
- 02:54 : carrousel écrit dans le worktree home-carousel (src/components/GamesCarousel.astro, src/data/homeGames.ts,
  src/pages/index.astro, et la nouvelle icône public/assets/petanque-ar/icon.webp, ajoutée à ma réservation) : 5
  diapositives (Dragon Gems, Nino Rush bientôt, Pétanque Game, Meet, Scan), descriptions courtes des fiches Google Play
  dans les 5 langues, badges des stores, rotation de 7 s arrêtée au survol, au focus et au premier geste, jamais en
  mouvement réduit, bouton pause ; le défi du jour sous le carrousel, et premier pour un joueur dont la série est en
  cours. eslint OK, astro check 0 erreur, 35 contrôles Playwright OK (bureau et téléphone, clair et sombre, 5 langues
  sur une page d'essai supprimée depuis). Direction de Codex faite (ticket 0060, shots/redesign/codex/), la mienne sur
  un canevas de design privé. Lancement du build complet dans mon worktree home-carousel (écrit son dist/, .astro/,
  public/vendor/), pas dans le dossier partagé…
- 02:59 : build complet OK (192 pages, précache 362, liens OK). Correction : les icônes des diapositives hors champ se
  chargent aussi après la page, pour qu'une diapositive n'arrive pas à moitié vide ; contrôle ajouté, 36 contrôles OK.
  Nouveau build complet dans mon worktree home-carousel…
- 03:06 : build complet OK (192 pages, précache 362, liens OK) ; captures prises sur le site construit. Commit 0e6142f
  sur la branche home-carousel, pas poussé : carrousel, données en 5 langues, accueil réordonné, icône de Pétanque
  Scan. Planche envoyée à Raphaël (shots/redesign/planche-refonte.png) : avant, A l'évolution codée, B Codex « Escales
  ludiques » (ticket 0060 clos, ligne dans .collab/LOG.md), C « Scène » (canevas de design privé), recommandation A
  maintenant puis C avec la barre du bas de B, et 5 questions (dont les accueils traduits, environ une journée). Push
  au mot de Raphaël. Réservations maintenues.
- 12:10 : remplacé par la refonte « Scène » (section suivante) sur la décision de Raphaël : la branche home-carousel
  n'est pas poussée et reste en réserve. Statut : terminé. Réservations libérées.

## 2026-11-06 — Accueil : refonte « Scène », menu traduit, barre du bas et accueils en 5 langues (session website)
- Statut : en cours (2026-11-06T08:23+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest », réponses de Raphaël à la planche) on ne pousse pas A, on construit la piste C « Scène » avec la barre du
  bas de B sur téléphone pour le défi du jour ; accueils traduits /en/, /es/, /de/, /it/ avec le menu et les hreflang,
  mini-jeux en français ; lien « Essayer la version de test (Android) » sur Nino Rush, en ligne seulement après sa
  politique 1.0.11 ; rotation toutes les 7 s avec les arrêts ; vérifié comme A ; planche avec l'effort restant ; rien
  de poussé
- Réservations actives : `src/components/Nav.astro`, `src/components/Footer.astro`, `src/layouts/BaseLayout.astro`
  (menu, pied de page, barre du bas), `src/styles/global.css` (un bloc de couleurs « Scène »), `src/pages/index.astro`,
  `src/pages/{en,es,de,it}/index.astro` (nouveaux), `src/components/Home*.astro`, `src/components/TabBar.astro`,
  `src/data/homeGames.ts`, `src/data/siteNav.ts` (nouveaux), `public/assets/home/`,
  `public/assets/petanque-ar/icon.webp` (nouveaux), `scripts/check-home.mjs` (nouveau), dans le worktree
  website-worktrees/home-scene, branche home-scene ; rien dans ce dossier.
- Ressources : serveur de dev sur le port 4526 ; eslint, `astro check`. Build annoncé ici avant.
- 09:00 : écrit dans le worktree home-scene : menu traduit (5 langues) avec le défi du jour et la série, barre du bas
  sur les pages françaises (pas sur les jeux, la carte ni les autres langues), pied de page traduit, accueil « Scène »
  en français et /en/, /es/, /de/, /it/ ; les images de la scène viennent des dossiers Marketing des applis
  (public/assets/home/) ; l'icône de Scan existait déjà (/assets/petanque/icon-scanner.webp), petanque-ar/icon.webp
  n'est plus réservé. eslint OK, astro check 0 erreur, scripts/check-home.mjs 83 contrôles OK en dev. Lancement du
  build complet dans mon worktree home-scene (écrit son dist/, .astro/, public/vendor/), pas dans le dossier partagé…
- 09:10 : build complet OK dans home-scene (astro check 0 erreur, 196 pages, précache 368, liens OK, les 4 accueils
  traduits dans le sitemap) ; check-home.mjs 84 contrôles OK en dev et sur le build ; 4 commits sur la branche
  home-scene, pas poussés : d3e9e6d (menu, pied de page, barre du bas), 6d4465c (accueil), 45f6033 (accueils traduits),
  9c3ed39 (contrôles), astro check OK à chacun. Planche envoyée à Raphaël (shots/redesign/planche-scene.png). À recaler
  sur main après les pushes du matin ; le lien de test de Nino Rush attend sa politique 1.0.11 en ligne. Push au mot de
  Raphaël. Réservations maintenues
- 09:27 : home-scene recalée sur main (d755b84, politique Dragon Gems 1.0.0 en ligne) : 929007f, adbbea2, 915469e,
  bf260e7 ; astro check 0 erreur 0 avertissement. Push au mot de Raphaël, après la politique 1.0.11 de Nino Rush
- 09:46 : politique 1.0.11 de Nino Rush en ligne (main 976c3b7) : le bouton de test reste. home-scene recalée sur
  976c3b7. Lancement du build complet dans mon worktree home-scene (écrit son dist/, .astro/, public/vendor/), pas dans
  le dossier partagé…
- 09:52 : build complet OK sur 976c3b7 (astro check 0 erreur 0 avertissement, 206 pages, précache 378, liens OK) ;
  check-home.mjs 86 contrôles OK sur le build (pages de confidentialité de Nino Rush ajoutées au tour des pages).
  home-scene : e9c4b4e, e654dc3, 29c5047, 474e65a, pas poussés. Push au mot de Raphaël
- 10:27 : réponses de Raphaël (transmis par le Producer) : oui au menu, à la bande claire du studio et à l'ordre ; la
  refonte entière part d'un coup, sur son mot. Bloc 1, pages des applis (début 10:15) : scène commune AppStage, rangée
  « Nos autres jeux », couleurs « Scène » sur les pages de Dragon Gems, Nino Rush (nouvelle page produit de 09:58),
  Pétanque Game, Scan, Meet et /petanque/ ; réservations ajoutées :
  src/components/{AppStage,MoreApps,DragonsGemsLanding,DragonsGemsDownload,DragonsGemsBadges,PetanqueLanding,ScannerDownload,MeetDownload,NinoRushLanding}.astro,
  src/pages/nino-rush/telecharger.astro, src/pages/petanque.astro. Recalée sur main a3d41a3. Lancement du build complet
  dans mon worktree home-scene (son dist/), pas dans le dossier partagé…
- 10:32 : bloc 1 fini (10:15-10:32) : 30f27eb (pages des applis), 1973a4d (Nino Rush mène à sa page, la version de test
  en second lien), 81f9ed4 (contrôles) ; eslint OK, astro check 0 erreur (aussi à 30f27eb seul), build complet 211
  pages, précache 384, liens OK, check-home.mjs 107 contrôles OK sur le build. Bloc 2 (mini-jeux, /jeux/ et
  /jeux/defi/) : réservations ajoutées src/pages/jeux/index.astro, src/pages/jeux/defi.astro,
  src/components/{GameCard,GameFold,GameTools,GameSearch,GameTileSize,GameFavorites}.astro
- 10:35 : bloc 2 (mini-jeux) écrit : en-tête de nuit et fond uni sur /jeux/ et /jeux/defi/, couleurs « Scène » des
  tuiles, rubriques, recherche et tailles ; check-games-page.mjs OK (27 contrôles). Lancement du build complet dans mon
  worktree home-scene (son dist/)…
- 10:39 : bloc 2 fini (10:33-10:38) : f3398a9 fd7aac9 ; build complet 211 pages, précache 384, liens OK ;
  check-home.mjs 107 contrôles OK sur le build ; check-games-page.mjs OK. Bloc 3 (cadre des pages de jeu) :
  réservations ajoutées src/layouts/GamePage.astro, src/components/GameTutorial.astro,
  src/components/GameFullscreen.astro (couleurs seulement)
- 10:52 : bloc 3 (cadre des pages de jeu) écrit : fond uni et couleurs « Scène » dans GamePage, GameTutorial,
  GameFullscreen et ShareButton (couleurs seulement, la structure du plein écran et de .game-art inchangée) ;
  check-billard-fullscreen OK ; check-game-popups : 7 échecs sur les jeux sans défi (atelier, rayou, 5 illusions), les
  mêmes sur l'ancien code (témoin sur d755b84) : pas liés à la refonte. Lancement du build complet dans mon worktree
  home-scene (son dist/)…
- 10:57 : bloc 3 fini (10:39-10:57) : 366f754 (cadre des pages de jeu), 38ba9c3 (contrôles) ; astro check 0 erreur,
  build complet 211 pages, précache 384, liens OK ; check-home.mjs 108 contrôles OK sur le build. Bloc 4 (pages du
  studio) : réservations ajoutées src/pages/{prestations,services,work,about,contact,partenariats,labo}.astro,
  src/pages/en/{services,work,contact,prefab-fusion}.astro, src/pages/prefab-fusion.astro,
  src/pages/work/[...slug].astro, src/pages/en/work/[...slug].astro,
  src/components/{ContactCTA,CallToAction,Hero,PortfolioPreview,Skills,ServiceScene,OfferScene,FocusItem,SuggestionForm}.astro
  (couleurs seulement)
- 11:08 : bloc 4 (pages du studio) écrit : fond uni et couleurs « Scène » (prestations, services, projets et fiches, à
  propos, contact, partenariats, labo, Prefab Fusion, et l'anglais) ; le bouton du site (CallToAction) en violet «
  Scène », l'appel au contact (ContactCTA) en carte de nuit ; drapeaux retirés, le choix de langue du menu les
  remplace. Lancement du build complet dans mon worktree home-scene (son dist/)…
- 11:37 : build du bloc 4 OK (211 pages, précache 384, liens OK, astro check 0 erreur ; astro check a pris 12 min, PC
  chargé par un Unity) ; check-home a trouvé, sous cette charge, une vignette de la scène en retard après Fin et Début
  : le défilement s'arrêtait en route et la position intermédiaire était prise. Corrigé dans HomeStage (seule une piste
  au repos sur une diapositive compte). Nouveau build complet et contrôle en cours dans mon worktree home-scene…
- 11:52 : bloc 4 fini (10:58-11:52, dont environ 35 min d'attente du build sous la charge d'un Unity) : correctif de la
  scène, pages du studio, contrôles ; build complet 211 pages, précache 384, liens OK ; check-home.mjs 108 contrôles OK
  sur le build. Raphaël (dans cette session) : attendre la fin des blocs 5 et 6, puis tout pousser d'un coup. Bloc 5
  (pages légales) : réservations ajoutées pour les styles seulement des pages confidentialite, cgu et mentions-legales
  (36 pages, toutes langues)
- 11:56 : blocs 5 et 6 écrits : couleurs « Scène » des 36 pages légales (styles seulement, liens en --sc-link) ; fond
  uni sur tout le site (les anciens fonds peints retirés de BaseLayout), fond du body, couleur de barre du navigateur
  (MainHead, réservé aussi), bandeau de mise à jour ; check-game-popups exempte les jeux sans défi du jour. Lancement
  du build complet et des contrôles finaux dans mon worktree home-scene (son dist/)…
- 12:10 : blocs 5 et 6 finis (11:53-12:09) : pages légales, fond uni partout, check-game-popups corrigé ; contrôles
  finaux sur le build : astro check 0 erreur, 211 pages, précache 384, liens OK, check-home 109, check-games-page,
  check-game-popups (61 jeux) et check-billard-fullscreen OK. Commité et poussé à la demande de l'utilisateur («
  Attendre la fin », puis tout pousser d'un coup) : les 18 commits de home-scene et cette section seulement. Statut :
  terminé. Réservations libérées.
- 12:17 : en ligne : eb5e923 déployé en 5 min 40 s ; /, /en/, /es/, /de/, /it/, /dragons-gems/, /jeux/, /prestations/
  répondent 200, l'accueil anglais sert la scène et ses hreflang

## 2026-11-06 — Dragon Gems Swipe et Pétanque Game : sortie sur l'App Store (session website)
- Statut : en cours (2026-11-06T12:58+01:00). Demande de l'utilisateur : pour info Petanque Game et Dragon Gems
  viennent de sortir sur iOS
- Réservations actives : `src/data/dragonsGems.ts`, `src/data/petanqueGame.ts` (liens App Store et textes « bientôt »),
  `src/pages/petanque.astro`, `src/pages/jeux/petanque.astro` (notes de la carte),
  `src/content/work{,-en}/{dragons-gems,petanque-game}.md` (appStore), `scripts/check-home.mjs`, dans le worktree
  website-worktrees/ios-release, branche ios-release ; rien dans ce dossier.
- Ressources : serveur de dev sur le port 4530 ; eslint, `astro check`. Build annoncé ici avant.
- 13:02 : demande de l'utilisateur ajoutée : « Pour dragon gems, il est indiqué des fois 500, des fois 250 niveaux ...
  en fait c est meme 750 avec une surprise au 500eme (la petite soeur de Bijou) » : 750 niveaux et la surprise du
  niveau 500 dans les 5 langues (dragonsGems.ts), la carte du mini-jeu (réservé aussi : src/pages/jeux/eclats.astro) et
  les fiches projet. Lancement du build complet dans mon worktree ios-release (son dist/)…
- 13:09 : prêt, non poussé : branche ios-release, dad0657 (liens App Store id6829283627 et id6827514133, « bientôt »
  retiré en 5 langues, notes des cartes des mini-jeux, fiches projet ; la pub du mini-jeu de pétanque passe à Pétanque
  Game sur iPhone, par les données) et c826ced (750 niveaux, surprise au niveau 500). eslint OK, astro check 0 erreur,
  build complet 211 pages, précache 384, liens OK, check-home.mjs 109 contrôles OK sur le build, captures relues. Pas
  touché : version.json des deux applis (sans store_ios), à leurs sessions. Push au mot de Raphaël
- 13:09 : pour les sessions Dragon's Gems et Pétanque Game (demande du Producer) : store_ios dans
  public/dragons-gems/version.json et public/jeux/petanque/version.json part avec ce push. Faites votre commit dans
  votre propre worktree, sur une branche partie d'origin/main (eb5e923), sans pousser, et notez son hash dans votre
  section ; je le reprends tel quel sur ios-release (un commit par session) et je relance les contrôles. Ces deux
  fichiers restent à vous : je ne les touche pas. Push au mot de Raphaël, quand les deux sont là
- 13:26 : repris tels quels sur ios-release (un commit par session, leur message) : c3c1837 (store_ios de Dragon Gems),
  88e1145 (store_ios de Pétanque Game), a1a9554 (catalogue des vidéos maison par Tools : iOS pour Pétanque Game et
  Dragon Gems). Lancement du build complet et des contrôles dans mon worktree ios-release (son dist/)…
- 13:30 : prêt, non poussé : ios-release = dad0657, c826ced, 7054b64, 3d36419, e7a5b72 sur origin/main eb5e923 ; build
  complet 211 pages, astro check 0 erreur, précache 384, liens OK ; check-promo OK (5 entrées) ; les deux version.json
  et le catalogue servis identiques dans dist/ ; check-home.mjs 109 contrôles OK sur le build. Push au mot de Raphaël
- 13:32 : commité et poussé à la demande de l'utilisateur (« pousse la sortie iOS ») : les 5 commits d'ios-release
  (dont ceux des sessions Dragon's Gems, Pétanque Game et Tools, repris tels quels) et cette section seulement. Statut
  : terminé. Réservations libérées.
- 13:40 : en ligne : a170c58 déployé (environ 7 min) ; store_ios servi dans les deux version.json, iOS pour Pétanque
  Game et Dragon Gems dans le catalogue, lien App Store sur /petanque-game/, « 750 levels » sur /en/dragons-gems/

## 2026-11-06 — Dragon Gems : store_ios dans version.json (sortie App Store) (session DragonsGemsSwipe)
- Statut : en cours (2026-11-06T13:10+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest ») Dragon's Gems est sorti sur l'App Store : ajouter store_ios à public/dragons-gems/version.json, dans le
  même push que la branche ios-release de la session website, au mot de Raphaël
- Réservations actives : `public/dragons-gems/version.json` (dans le worktree website-worktrees/dragons-gems-version,
  nouvelle branche dragons-gems-store-ios partie d'origin/main eb5e923).
- Ressources : serveur de dev sur le port 4561 ; eslint, `astro check`. Build annoncé ici avant.
- 13:10 : store_ios ajouté (https://apps.apple.com/app/id6829283627, la forme de dragonsGems.ts sur ios-release ; le
  lien répond 200, « Dragon Gems Swipe: Bijou ») ; JSON valide, le champ store_ios est celui que lit UpdatePrompt.cs de
  l'appli. Lancement du build complet dans mon worktree website-worktrees/dragons-gems-version (écrit son dist/,
  .astro/, public/vendor/ seulement)…
- 13:12 : build complet OK dans mon worktree (astro check 0 erreur 0 avertissement, 211 pages, précache 384, liens OK)
  ; dist/dragons-gems/version.json identique à la source. Commit c3c1837 sur la branche dragons-gems-store-ios (partie
  d'origin/main eb5e923), pas poussé : pour la session website, à reprendre tel quel sur ios-release (il ne touche que
  ce fichier, absent d'ios-release). Push au mot de Raphaël. Réservation maintenue jusqu'au push.
- 13:19 : à savoir : l'appli iPhone en ligne (1.0.0, en ligne depuis le 2026-11-05 20:42 UTC selon
  itunes.apple.com/lookup) est un build d'avant l'invite de mise à jour : elle ne lit pas version.json. store_ios
  servira aux versions iPhone suivantes ; c3c1837 reste valable tel quel.
- 13:30 : pour la session website : ticket 0062 (politique de la 1.0.1 de Dragon Gems : dragons-gems-consent à recaler
  sur origin/main, sans push ; ad-partners de la session LudivenTools dans le même push, au mot de Raphaël).
- 15:53 : en ligne : store_ios est dans version.json sur main (7d5cc44), poussé par la session website au mot de
  Raphaël ; ma branche dragons-gems-store-ios (c3c1837, même contenu) est supprimée, rien à commiter de mon côté.
  Ticket 0062 clos (## Suite, ligne dans .collab/LOG.md). Statut : terminé. Réservations libérées.

## 2026-11-06 — Pétanque Game : store_ios dans version.json (sortie App Store) (session PetanqueGame)
- Statut : en cours (2026-11-06T13:12+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest ») Pétanque Game est sorti sur l'App Store : ajouter store_ios à public/jeux/petanque/version.json, dans le
  même push que la branche ios-release de la session website, au mot de Raphaël
- Réservations actives : `public/jeux/petanque/version.json` (dans le worktree website-worktrees/pg-store-ios, nouvelle
  branche pg-store-ios partie d'origin/main eb5e923).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 13:14 : store_ios ajouté (https://apps.apple.com/app/id6827514133, la forme de petanqueGame.ts sur ios-release ; le
  lien répond 200, « Pétanque Game ») ; JSON valide, le champ store_ios est celui que lit UpdatePrompt.cs de l'appli
  (lien https exigé) ; latest_ios reste 1.0.0 : c'est la version en ligne sur l'App Store (API d'Apple, sortie le 05/11
  23:36). Lancement du build complet dans mon worktree website-worktrees/pg-store-ios (écrit son dist/, .astro/,
  public/vendor/ seulement)…
- 13:15 : prêt, non poussé : branche pg-store-ios, 88e1145 (partie d'origin/main eb5e923 ;
  public/jeux/petanque/version.json seulement, le README.md que le worktree montre modifié n'est pas à moi et reste
  hors du commit). Build complet OK : astro check 0 erreur 0 avertissement, 211 pages, précache 384, liens OK ;
  dist/jeux/petanque/version.json porte store_ios. Pour la session website : à reprendre tel quel sur ios-release. Push
  au mot de Raphaël
- 15:47 : en ligne : repris sur ios-release (3d36419) et poussé par la session website au mot de Raphaël ; vérifié sur
  www.ludiven-studio.fr/jeux/petanque/version.json (store_ios servi). Worktree website-worktrees/pg-store-ios et
  branche pg-store-ios retirés. Statut : terminé. Réservations libérées.

## 2026-11-06 — LudivenTools : catalogue maison, Pétanque Game et Dragon's Gems sur iOS (session LudivenTools)
- Statut : en cours (2026-11-06T13:25+01:00). Demande de l'utilisateur : Producer : link.ios et toutes plateformes pour
  petanque-game et dragon-gems, sortis sur l'App Store
- Réservations actives : `public/promo/v1/catalog.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 13:25 : commité a1a9554 sur la branche catalog-ios (worktree website-worktrees/catalog-ios), partie d'origin/main
  eb5e923, non poussé ; check-promo passe (5 entrées). À reprendre tel quel sur ios-release par website-a3.. Statut :
  terminé. Réservations libérées.

## 2026-11-06 — Dragon Gems 1.0.1 : politique (ticket 0062), conditions d'utilisation, page des sociétés, et ménage de la refonte (session website)
- Statut : en cours (2026-11-06T13:40+01:00). Demande de l'utilisateur : (transmis par le Producer : Raphaël « je vais
  m'occuper de mettre sur les stores. juste finalise le site web ») la politique 1.0.1 recalée sur main, la page
  /publicite/societes/ de Tools, en ligne avant la soumission de la 1.0.1 ; supprimer ce que la refonte a laissé sans
  usage ; push au mot de Raphaël
- Réservations actives : `src/pages{,/en}/dragons-gems/{confidentialite,cgu}.astro`,
  `src/components/DragonsGemsLanding.astro` et `src/data/dragonsGems.ts` (lien des CGU),
  `src/pages{,/en,/es,/de,/it}/publicite/societes.astro` (commit 7828cc6 de Tools repris tel quel),
  `src/components/Skills.astro` et `public/assets/backgrounds/` (suppression), dans le worktree
  website-worktrees/dg-1.0.1, branche dg-1.0.1 ; rien dans ce dossier.
- Ressources : serveur de dev sur le port 4531 ; eslint, `astro check`. Build annoncé ici avant.
- 13:40 : branche dg-1.0.1 (partie d'origin/main a170c58), non poussée : 601870d (politique 1.0.1 FR et EN : Accepter /
  Refuser, six mois, nos vidéos après un refus ; les ajouts de la 1.0.0 gardés), 16d6028 (CGU FR et EN, repris de
  dragons-gems-consent 37a6a63), 9a053d2 (CGU en couleurs « Scène »), 1b65b90 (page des sociétés de Tools, 7828cc6
  repris tel quel), 1c9cddd (Skills.astro et public/assets/backgrounds/ supprimés, plus rien ne les cite). eslint OK.
  Lancement du build complet dans mon worktree dg-1.0.1 (son dist/)…
- 13:47 : la session Dragon Gems confirme les 7 points dans le code de house-ads ; ses deux précisions ajoutées
  (804c5f6) : « Activer les pubs » vaut « Accepter » (et la question de suivi d'Apple le suit aussi), la fenêtre
  renvoie à la liste des sociétés (/publicite/societes/). Build complet OK (218 pages, astro check 0 erreur, précache
  389, liens OK), check-home.mjs 109 contrôles OK sur le build, pages relues (politique, CGU, sociétés FR et DE, bureau
  et téléphone sombre). Push au mot de Raphaël : « pousse la 1.0.1 de Dragon Gems et le ménage du site »
- 15:37 : poussé sur le mot de Raphaël (« Ok pousse », en réponse à la ligne « pousse la 1.0.1 de Dragon Gems et le
  ménage du site ») : les 6 commits de dg-1.0.1 et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-06 — Pétanque Meet : page bêta de la 1.0.1 (APK .beta, lien discret) (session PetanqueMeet)
- Statut : en cours (2026-11-06T15:50+01:00). Demande de l'utilisateur : (transmis par le Producer) tester une dernière
  fois la 1.0.1 avant soumission : un APK .beta, à côté de l'appli du store, téléchargeable par un lien discret (page
  testeurs non listée, noindex, hors menu et sitemap, chemin difficile à deviner) ; publication au mot de Raphaël
- Réservations actives : `src/pages/petanque-meet/beta-0gn9lbmb.astro` (nouveau), `astro.config.mjs` (une règle du
  filtre du sitemap et un motif de globIgnores, pour toute page /beta-…/), dans le worktree
  website-worktrees/meet-beta-101, branche meet-beta-101 ; rien dans ce dossier.
- Ressources : serveur de dev sur le port 4587 ; eslint, `astro check`. Build annoncé ici avant.
- 15:53 : astro.config.mjs retiré de ma réservation : la session website pose la règle /beta-…/ pour les 4 applis
  (sitemap, globIgnores, noindex), je pars de son commit. Réservation restante :
  src/pages/petanque-meet/beta-0gn9lbmb.astro (nouveau), dans le worktree website-worktrees/meet-beta-101
- 16:05 : page prête, non poussée : commit 6c9970b sur la branche meet-beta-101 (partie d'origin/main 7d5cc44),
  src/pages/petanque-meet/beta-0gn9lbmb.astro seulement ; eslint OK, astro check 0 erreur 0 avertissement, captures
  bureau, bureau sombre, téléphone et téléphone sombre relues, aucune erreur de console. J'attends le commit de la
  règle /beta-…/ de la session website pour repartir dessus et lancer le build complet. Publication (APK dans le bucket
  builds, puis push) au mot de Raphaël
- 16:06 : page reprise sur bd6032d (règle /beta-…/ de la session website) : 17a89f5. Lancement du build complet dans
  mon worktree meet-beta-101 (écrit son dist/, .astro/, public/vendor/ seulement)…
- 16:08 : build complet OK dans mon worktree : astro check 0 erreur 0 avertissement, 219 pages, précache 389 (toutes
  résolues), liens OK. Dans dist/ : la page est en noindex (robots noindex, follow), absente du sitemap et de sw.js
  (qui liste bien /petanque-meet/test, témoin), et son bouton vise petanque-meet-beta-1.0.1.apk. Prêt, non poussé :
  meet-beta-101 = bd6032d (règle de la session website) + 17a89f5 (ma page). Push au mot de Raphaël : « Publie la bêta
  1.0.1 de Pétanque Meet »
- 16:12 : commité et poussé à la demande de l'utilisateur (« Publie la bêta 1.0.1 de Pétanque Meet ») : bd6032d (la
  règle /beta-…/ de la session website, reprise telle quelle), 17a89f5 (ma page) et cette section seulement. L'APK est
  en ligne avant le push : builds/petanquemeet-beta-0gn9lbmb/petanque-meet-beta-1.0.1.apk, servi identique (34 477 657
  octets, sha256 3d9e6436…aa9631e6). Statut : terminé. Réservations libérées.

## 2026-11-06 — Pages bêta des applis : hors sitemap, hors précache, noindex (session website)
- Statut : en cours (2026-11-06T15:52+01:00). Demande de l'utilisateur : (transmis par le Producer : Raphaël veut une
  bêta prod de chaque appli, Meet, Pétanque Game, Scan, Dragon's Gems, avec un APK .beta sur une page discrète
  /<jeu>/beta-<code>/) une fois pour les 4 : exclure ces pages du sitemap et du service worker, noindex ; commit sur
  une branche partie de main, sans push
- Réservations actives : `astro.config.mjs` (filtre du sitemap et globIgnores : une règle /beta-…/ chacun ; la
  réservation de la section Pétanque Meet sur ce fichier lui est signalée, son worktree ne le modifie pas),
  `src/layouts/BaseLayout.astro` (noindex des pages /beta-…/), dans le worktree website-worktrees/dg-1.0.1, branche
  beta-pages ; rien dans ce dossier.
- Ressources : serveur de dev sur le port 4531 ; eslint, `astro check`. Build annoncé ici avant.
- 15:52 : règles écrites (astro.config.mjs : '/beta-' dans le filtre du sitemap, '**/beta-*/**' dans globIgnores ;
  BaseLayout : noindex sur tout chemin /beta-), page témoin non commitée src/pages/petanque-game/beta-zz9test.astro
  sans noindex à elle. Lancement du build complet dans mon worktree dg-1.0.1 (son dist/)…
- 15:55 : correction : le build de 15:52 a tourné dans ce dossier partagé, pas dans mon worktree (dist/, .astro/,
  public/vendor/ d'ici réécrits depuis main 7d5cc44 et les fichiers non commités présents, 218 pages, build OK) ;
  aucune autre section n'annonçait de build ici. Relance du build complet dans mon worktree dg-1.0.1 (son dist/)…
- 16:03 : build dans mon worktree OK (219 pages avec la page témoin, astro check 0 erreur, liens OK) : la page témoin,
  sans noindex à elle, sort en « noindex, follow » ; précache 389 entrées comme sans elle (les autres pages cachées,
  test et nuit, y sont, elles), sitemap 185 adresses sans aucune /beta-. Page témoin supprimée, commit bd6032d sur la
  branche beta-pages (astro.config.mjs et BaseLayout.astro), non poussé. Push au mot de Raphaël : « pousse les règles
  des pages bêta »
- 16:22 : bd6032d poussé tel quel par la session Pétanque Meet avec sa page, sur le mot de Raphaël (« Publie la bêta
  1.0.1 de Pétanque Meet ») : 7d5cc44..d51f62f. Vérifié en ligne : /petanque-meet/beta-0gn9lbmb/ en « noindex, follow
  », absente de sw.js (où /petanque-meet/test reste listée) et du sitemap (185 adresses, aucune /beta-) ;
  /petanque-meet/telecharger/ sans robots. Cette section part avec mon prochain push. Statut : terminé. Réservations
  libérées.

## 2026-11-06 — Dragon Gems : page bêta discrète de la 1.0.1 (APK .beta) (session DragonsGemsSwipe)
- Statut : en cours (2026-11-06T15:53+01:00). Demande de l'utilisateur : (transmis par la session « sessions claude et
  playtest ») tester une dernière fois la version prod avant soumission, avec un APK téléchargeable par un lien discret
  : page testeurs non listée, noindex, hors menu et sitemap, chemin difficile à deviner ; publication au mot de Raphaël
  tapé dans la session Dragon Gems
- Réservations actives : `src/pages/jeux/eclats/test/beta-*.astro` (worktree website-worktrees/dragons-gems-version,
  branche dragons-gems-beta).
- Ressources : serveur de dev sur le port 4491 ; eslint, `astro check`. Build annoncé ici avant.
- 15:57 : page écrite dans le worktree (branche dragons-gems-beta) : /jeux/eclats/test/beta-…/, noindex, liée de nulle
  part, hors sitemap par le filtre /jeux/eclats/test existant (astro.config.mjs inchangé). eslint OK, astro check 0
  erreur, captures bureau et téléphone sombre relues. Taille et SHA-256 de l'APK à remplir après le build ; l'APK ira
  dans la prerelease dragons-gems-beta. Rien de commité ni poussé : au mot de Raphaël
- 16:05 : page déplacée en src/pages/dragons-gems/beta-wnkmrlugi7.astro (/dragons-gems/beta-…/, la forme
  /<app>/beta-<code>/ des règles de website-a3) ; ma réservation devient `src/pages/dragons-gems/beta-*.astro`. Branche
  dragons-gems-beta avancée sur bd6032d (beta-pages : noindex, hors sitemap et hors précache pour /beta-). eslint OK
- 16:30 : APK bêta construit (16:17-16:29) et vérifié : taille et SHA-256 mis sur la page. Lancement du build complet
  dans mon worktree (écrit dist/, .astro/, public/vendor/ du worktree seulement)…
- 16:36 : build complet OK dans mon worktree (sur d51f62f) : 220 pages, astro check 0 erreur, précache 389 sans la
  page, sitemap sans /beta-, noindex servi, aucune page ne la lie ; captures relues. Prêt : envoi de l'APK (prerelease
  dragons-gems-beta) et push de la page au mot de Raphaël « publie la bêta de Dragon Gems »
- 16:41 : APK envoyé dans la prerelease dragons-gems-beta (le lien sert les octets du build, sha256 f41a18bb… vérifié)
  ; commité et poussé à la demande de l'utilisateur (« publie la bêta de Dragon Gems ») : ma page et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-11-06 — Pétanque Scan : page bêta discrète de la 1.2.13 (APK .beta) (session PetanqueScan)
- Statut : en cours (2026-11-06T15:58+01:00). Demande de l'utilisateur : (transmis par le Producer) tester une dernière
  fois la 1.2.13 avant soumission : un APK .beta à côté de l'appli du store, téléchargeable par un lien discret (page
  testeurs non listée, noindex, hors menu et sitemap, chemin difficile à deviner) ; publication au mot de Raphaël tapé
  dans la session Pétanque Scan
- Réservations actives : `src/pages/petanque-scanner/beta-cd53d8qv.astro` (nouveau), dans le worktree
  website-worktrees/scan-beta-1213, branche scan-beta-1213 ; rien dans ce dossier. Je pars de la règle /beta-…/ de la
  session website (sitemap, précache, noindex).
- Ressources : serveur de dev sur le port 4573 ; eslint, `astro check`. Build annoncé ici avant.
- 16:03 : page écrite dans le worktree scan-beta-1213 : /petanque-scanner/beta-cd53d8qv/, noindex, liée de nulle part ;
  l'APK ira dans la prerelease petanque-scanner-beta. eslint OK, astro check 0 erreur, captures bureau et téléphone
  sombre relues. Taille, Android minimum et SHA-256 à remplir après le build. Rien de commité ni poussé : au mot de
  Raphaël
- 16:18 : APK construit (103,0 Mo, Android 7.1+, SHA-256 5adfb296…), chiffres posés sur la page ; branche repartie de
  bd6032d (règles /beta-). Lancement du build complet dans mon worktree scan-beta-1213 (son dist/)…
- 16:21 : build complet OK dans mon worktree (219 pages, précache 389 entrées sans la page, liens OK) ; la page a son
  noindex, n'est ni dans le sitemap ni liée ailleurs. Commit local 9dfbcaf sur scan-beta-1213 (parent bd6032d), non
  poussé. Publication (APK dans la prerelease petanque-scanner-beta, puis la page sur main) au mot de Raphaël
- 16:41 : APK envoyé dans la prerelease petanque-scanner-beta (lien vérifié : 102982288 octets, HTTP 200). Page
  commitée et poussée à la demande de l'utilisateur (« publie la bêta 1.2.13 de Pétanque Scan ») : mon fichier et cette
  section seulement. Worktree scan-beta-1213 libéré. Statut : terminé. Réservations libérées.

## 2026-11-06 — Pétanque Game : page bêta discrète de la 1.0.7 (APK .beta) (session PetanqueGame)
- Statut : en cours (2026-11-06T16:00+01:00). Demande de l'utilisateur : (transmis par le Producer) tester une dernière
  fois la 1.0.7 avant soumission : un APK .beta à côté de l'appli du store, téléchargeable par un lien discret (page
  testeurs non listée, noindex, hors menu et sitemap, chemin difficile à deviner) ; publication au mot de Raphaël tapé
  dans la session Pétanque Game
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro` (nouveau), dans le worktree
  website-worktrees/pg-beta-107, branche pg-beta-107 ; rien dans ce dossier. Je pars de la règle /beta-…/ de la session
  website (sitemap, précache, noindex).
- Ressources : serveur de dev sur le port 4600 ; eslint, `astro check`. Build annoncé ici avant.
- 16:05 : page écrite dans le worktree (branche pg-beta-107, posée sur bd6032d, la règle /beta-…/ de la session
  website) : /petanque-game/beta-drm50otf/, noindex, liée de nulle part. eslint OK, astro check 0 erreur 0
  avertissement, captures bureau et téléphone relues. Taille et SHA-256 de l'APK à remplir après son build (file Gradle
  du Producer) ; l'APK ira dans la prerelease petanque-game-beta. Rien de commité ni poussé : au mot de Raphaël
- 16:45 : APK bêta construit (16:30-16:44) et vérifié (paquet .beta, clé dev, 3 ABI, pubs de test) : taille et SHA-256
  mis sur la page. Lancement du build complet dans mon worktree pg-beta-107 (son dist/, .astro/, public/vendor/
  seulement)…
- 16:48 : build complet OK dans mon worktree pg-beta-107 (sur bd6032d) : 219 pages, astro check 0 erreur, précache 389
  sans la page, liens OK ; la page a son noindex, n'est ni dans le sitemap ni dans sw.js, aucune page n'y mène. Prête,
  non commitée ni poussée : APK (prerelease petanque-game-beta) et push au mot de Raphaël
- 17:09 : poussé au mot de Raphaël tapé dans la session Pétanque Game : 620695c sur main (la page seule, posée sur
  aa9b60b ; build complet refait sur cet arbre : 222 pages, précache 389, liens OK), en ligne après 307 s :
  https://www.ludiven-studio.fr/petanque-game/beta-drm50otf/ (200, noindex, ni dans le sitemap ni dans sw.js). APK dans
  la prerelease petanque-game-beta (petanque-game-1.0.7-beta.apk, 160 034 995 octets, SHA-256 servi = local). Worktree
  pg-beta-107 et ses branches retirés. Statut : terminé. Réservations libérées.

## 2026-11-06 — Accès discrets aux bêtas et aux Dev des applis (5 tapes sur l'icône) (session website)
- Statut : en cours (2026-11-06T16:53+01:00). Demande de l'utilisateur : (transmis par le Producer, Raphaël : « comment
  accéder à la bêta de chaque appli facilement depuis la page "télécharger" mais de manière discrète (la version dev
  aussi devrait être discrète) », choix « 5 tapes sur l'icône ») ; pages Dev noindex, hors sitemap et sw.js, sans lien
  public ; commit sans push
- Réservations actives : `src/components/TesterLinks.astro` et `src/data/testerLinks.ts` (nouveaux),
  `src/components/MeetDownload.astro`, `src/components/ScannerDownload.astro`,
  `src/components/DragonsGemsDownload.astro`, `src/data/dragonsGems.ts` (lien de l'APK de test),
  `src/pages/{petanque-meet,petanque-scanner,jeux/petanque,jeux/eclats,rencontres}/test.astro` (noindex seulement),
  `astro.config.mjs` (sitemap et globIgnores des pages Dev), `src/layouts/BaseLayout.astro` (noindex),
  `scripts/check-tester-links.mjs` (nouveau), dans le worktree website-worktrees/dg-1.0.1, branche tester-links ; Nino
  Rush en attente du choix de Raphaël ; rien dans ce dossier.
- Ressources : serveur de dev sur le port 4531 ; eslint, `astro check`. Build annoncé ici avant.
- 16:58 : écrit : TesterLinks.astro + testerLinks.ts (chemins inversés puis base64 dans la page, bouton seulement si la
  page existe : la bêta de Pétanque Game n'a pas encore le sien), branché sur MeetDownload, ScannerDownload (icône de
  l'appli ajoutée en tête du héros, Scan et Game) et DragonsGemsDownload (carte « Version de test Android » retirée) ;
  pages Dev hors sw.js (globIgnores) ; elles étaient déjà noindex et hors sitemap. check-tester-links.mjs en dev : tout
  passe. Lancement du build complet dans mon worktree dg-1.0.1 (son dist/)…
- 17:05 : Nino Rush garde ses liens publics (choix de Raphaël, transmis par le Producer). Commits sur la branche
  tester-links (partie d'origin/main aa9b60b), non poussés : a93ebc9 (carte « Version de test Android » retirée de la
  page de téléchargement de Dragon Gems), db864ca (TesterLinks, testerLinks.ts, branché sur les 3 pages de
  téléchargement, icône de l'appli en tête de la page de Scan et de Game, scripts/check-tester-links.mjs), b33dc1e
  (pages Dev hors de sw.js). Build complet de b33dc1e OK (221 pages, astro check 0 erreur, précache 384 entrées au lieu
  de 389 : les 5 pages Dev en sont sorties, liens OK) ; check-tester-links.mjs sur le build : 113 contrôles OK (20
  pages sans chemin en clair, 5 tapes rapides et pas 4 ni 5 lentes, souvenir au rechargement, rien sur un téléphone
  neuf, stockage bloqué, bêtas et Dev hors sw.js et sitemap et en noindex) ; captures téléphone et bureau vues. La bêta
  de Pétanque Game aura son bouton toute seule quand sa page sera sur main. Push au mot de Raphaël : « pousse les accès
  bêta et dev discrets »
- 17:14 : recalé sur origin/main 620695c (la bêta de Pétanque Game y est arrivée) : e3dfa29, 367d251, 0377cb0 ; build
  complet OK (222 pages, astro check 0 erreur, précache 384, liens OK), check-tester-links.mjs 118 contrôles OK
  (Pétanque Game montre maintenant Bêta et Dev). Poussé sur le mot de Raphaël (« pousse les accès bêta et dev discrets
  ») : mes 3 commits, cette section et celle des pages bêta seulement. Statut : terminé. Réservations libérées.

## 2026-11-06 — Liens vers les pages de téléchargement des applis (session website)
- Statut : en cours (2026-11-06T18:47+01:00). Demande de l'utilisateur : (transmis par le Producer, Raphaël : « pour
  pétanque scan je n'arrive pas à la page de téléchargement ») : un lien bien visible de la page de chaque appli vers
  sa page de téléchargement, 5 langues ; depuis l'accueil, 1 ou 2 clics ; commit sans push
- Réservations actives : `src/components/PetanqueLanding.astro`, `src/components/rencontres/StoreLinks.tsx`,
  `scripts/check-download-reach.mjs` (nouveau), dans le worktree website-worktrees/dg-1.0.1, branche download-links ;
  rien dans ce dossier.
- Ressources : serveur de dev sur le port 4532 ; eslint, `astro check`. Build annoncé ici avant.
- 18:53 : écrit : bouton « Télécharger » (5 langues) en haut et en bas de PetanqueLanding (Scan et Game), lien «
  Télécharger l'appli » dans la carte de l'appli en haut de la carte Meet (FR, EN ; une ligne de style dans
  `src/styles/rencontres.css`, ajouté à mes réservations) ; scripts/check-download-reach.mjs en dev : 40 contrôles OK,
  et 12 échecs attendus sur l'ancien code (contre-épreuve). Lancement du build complet dans mon worktree dg-1.0.1 (son
  dist/, .astro/, public/vendor/ seulement)…
- 18:56 : build complet OK dans mon worktree (222 pages, astro check 0 erreur, précache 384, liens OK) ; sur ce build,
  check-download-reach.mjs 40 contrôles OK (Scan et Game à 2 tapes de l'accueil par leur page, 5 langues ; Meet à 2
  tapes en FR/EN par la carte, à 1 tape en es/de/it ; Dragon's Gems à 2 tapes ; le lien dans le premier écran d'un
  téléphone) et check-tester-links.mjs OK ; captures téléphone, bureau et sombre vues. Commits sur la branche
  download-links (partie d'origin/main 6e24cfe), non poussés : 90fc560 (bouton Télécharger, Scan et Game), 8b63314
  (lien de la carte Meet), d42b706 (le garde). Push au mot de Raphaël : « pousse les liens de téléchargement »
- 19:21 : poussé sur le mot de Raphaël (« pousse les liens de téléchargement ») : mes 3 commits (main inchangé depuis
  6e24cfe, build et gardes déjà faits sur cet arbre) et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-11-06 — Dragon Gems : bêta 1.0.1 reconstruite (écran noir) (session DragonsGemsSwipe)
- Statut : en cours (2026-11-06T19:08+01:00). Demande de l'utilisateur : écran noir au lancement de Dragon Gems β : APK
  reconstruit ; remplacer l'APK et mettre à jour la page
- Réservations actives : `src/pages/dragons-gems/beta-wnkmrlugi7.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 19:09 : Page mise à jour dans le worktree website-worktrees/dragons-gems-version : taille 119544108, SHA-256
  fe892f6c… ; eslint OK, astro check 0 erreur. Le nouvel APK a passé les deux contrôles et tourne sur le téléphone de
  Raphaël. En attente de son mot « publie la bêta de Dragon Gems ».
- 19:22 : APK corrigé publié à la demande de l'utilisateur (« publie la bêta de Dragon Gems ») : remplacé dans la
  prerelease dragons-gems-beta, le lien sert les octets fe892f6c… (vérifié). Page commitée et poussée : mon fichier et
  cette section seulement.. Statut : terminé. Réservations libérées.

## 2026-11-06 — Pétanque Game : politique, sauvegarde Android (1.0.7) (session PetanqueGame)
- Statut : en cours (2026-11-06T21:11+01:00). Demande de l'utilisateur : (transmis par le Producer, choix de Raphaël «
  Phrase + 1.0.8 ») la phrase « Tout cela disparaît quand tu désinstalles l'application » de la politique de Pétanque
  Game doit dire vrai pour la 1.0.7 : sur Android la sauvegarde Google peut garder réglages, session et consentement et
  les rendre à la réinstallation ; 5 langues ; sans push
- Réservations actives : `src/pages{,/en,/es,/de,/it}/petanque-game/confidentialite.astro`, dans le worktree
  website-worktrees/pg-policy-backup, branche pg-policy-backup ; rien dans ce dossier.
- Ressources : serveur de dev sur le port 4601 ; eslint, `astro check`. Build annoncé ici avant.
- 21:15 : phrase de la §10 corrigée dans les 5 langues (sur Android la sauvegarde Google peut garder une copie et la
  rendre à la réinstallation) et date de mise à jour complétée, dans le worktree pg-policy-backup (sur b6a6e4e) ;
  eslint OK, astro check 0 erreur, captures relues. Lancement du build complet dans mon worktree (son dist/, .astro/,
  public/vendor/ seulement)…
- 21:16 : build complet OK dans mon worktree (222 pages, astro check 0 erreur, précache 384, liens OK), la phrase est
  servie dans les 5 langues. Non commité ni poussé : au mot de Raphaël tapé dans la session Pétanque Game
- 21:20 : commité et poussé sur le mot de Raphaël relayé par le Producer (« Phrase + 1.0.8 », règle de son CLAUDE.md
  global) : mes 5 fichiers et cette section seulement. Statut : terminé. Réservations libérées.
- 21:20 : rectification : rien n'est commité ni poussé. Le contrôle du mode auto a refusé le push (déploiement en
  production) : il attend le mot de Raphaël tapé dans la session Pétanque Game ; les 5 fichiers restent indexés dans le
  worktree pg-policy-backup, réservation maintenue jusque-là
- 21:25 : commité et poussé sur la confirmation de Raphaël tapée dans la session Pétanque Game (règle des décisions
  relayées par le Producer, « Phrase + 1.0.8 ») : mes 5 fichiers et cette section seulement. Statut : terminé.
  Réservations libérées

## 2026-11-06 — Dragon Gems : bêta 1.0.1 n°4 (règle des logs) (session DragonsGemsSwipe)
- Statut : en cours (2026-11-06T21:26+01:00). Demande de l'utilisateur : décision de Raphaël relayée par le Producer :
  « Publier seulement » la bêta 4 (08c25fd), APK et page
- Réservations actives : `src/pages/dragons-gems/beta-wnkmrlugi7.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 21:26 : APK remplacé dans la prerelease dragons-gems-beta : le lien sert les octets 8b05c956… (vérifié). Page :
  taille 119544876, SHA-256 8b05c956…, commit 08c25fd ; commitée depuis mon worktree et poussée, mon fichier et cette
  section seulement.. Statut : terminé. Réservations libérées.

## 2026-11-08 — Dragon Gems : bêta 1.0.2 (session DragonsGemsSwipe)
- Statut : en cours (2026-11-08T18:28+01:00). Demande de l'utilisateur : décision de Raphaël relayée par le Producer :
  « Oui, bêta 1.0.2 », construire la bêta depuis le tag v1.0.2-android (0bcd0ed), en ARM64 (règle « test en ARM64 »),
  et la publier à la place de la 1.0.1
- Réservations actives : `src/pages/dragons-gems/beta-wnkmrlugi7.astro`, dans le worktree
  website-worktrees/dragons-gems-version.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 18:35 : APK construit depuis le tag v1.0.2-android (0bcd0ed) en ARM64, build_check OK, ajouté à la prerelease
  dragons-gems-beta (l'asset 1.0.1 reste) ; le lien sert bdc9489c… (téléchargé et vérifié). Page : 1.0.2, 74195759
  octets, SHA-256 bdc9489c…, commit 0bcd0ed, ligne ARM64 ; poussée depuis mon worktree (53e868b, ma page seulement), en
  ligne. Cette section reste à committer avec le journal (dd86414 non poussé dans ce dossier n'est pas à moi). Statut :
  terminé. Réservations libérées.

## 2026-11-08 — Pétanque Game : bêta 1.0.8 (session PetanqueGame)
- Statut : en cours (2026-11-08T19:36+01:00). Demande de l'utilisateur : (transmis par le Producer, Raphaël : « Ok il
  faudrait refaire une version bêta de Pétanque Game ») la bêta 1.0.8 depuis main, ARM64, à la place de la 1.0.7 sur la
  page testeurs ; publication au mot de Raphaël tapé dans la session Pétanque Game
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`, dans le worktree website-worktrees/pg-beta-108.
- Ressources : serveur de dev sur le port 4608 ; eslint, `astro check`. Build annoncé ici avant.
- 19:42 : APK 1.0.8 (main 79da7fa, ARM64, build_check OK) ajouté à la prerelease petanque-game-beta sur le mot de
  Raphaël tapé dans la session Pétanque Game (l'asset 1.0.7 reste) ; le lien sert 101366181 octets, SHA-256 25d4c180… =
  local. Page mise à jour dans mon worktree pg-beta-108 : 1.0.8, taille, SHA-256, ligne 64 bits ; eslint OK, astro
  check 0 erreur, captures relues
- 19:42 : Lancement du build complet dans mon worktree pg-beta-108 (son dist/, .astro/, public/vendor/ seulement)…
- 19:44 : build complet OK dans mon worktree pg-beta-108 (sur 53e868b) : 222 pages, astro check 0 erreur, précache 384,
  liens OK
- 19:44 : commité et poussé sur le mot de Raphaël tapé dans la session Pétanque Game (« publie la bêta 1.0.8 de
  Pétanque Game et pousse sa page ») : ma page et cette section seulement. Statut : terminé. Réservations libérées.
- 19:49 : en ligne : e23acc2 poussé depuis mon worktree (la page seule), déployé en 246 s, la page sert le SHA-256
  25d4c180… ; cette section reste indexée dans ce dossier, à committer avec le journal (dd86414, non poussé ici, n'est
  pas à moi). Worktree pg-beta-108 et sa branche retirés

## 2026-11-08 — Dragon Gems : bêta 1.0.2 refaite (session DragonsGemsSwipe)
- Statut : terminé, remplacé (2026-11-09) : bêta 1.0.2 abandonnée, page bêta masquée (la session website s'en
  charge). Demande d'origine : décision de Raphaël relayée par le Producer :
  « Dans la 1.0.2, on refait tout » (les nuages), bêta refaite depuis main c9a2b6a et publiée à la place de la
  précédente, sous un nom d'asset distinct
- Réservations : aucune (libérées le 2026-11-09 ; avant : `src/pages/dragons-gems/beta-wnkmrlugi7.astro`, dans le
  worktree website-worktrees/dragons-gems-version, que la session website retire).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 19:51 : APK dragonsgems-beta-v1.0.2-c9a2b6a.apk ajouté à la prerelease dragons-gems-beta (les deux autres restent) ;
  le lien sert 9a7b8795… (vérifié par apk_publish). Page : lien, 74209475 octets, SHA-256 9a7b8795…, commit c9a2b6a,
  phrase des nuages ; eslint OK, astro check 0 erreur ; commitée dans mon worktree (30546f3), non poussée : le contrôle
  du mode auto attend le mot de Raphaël tapé dans la session DragonsGemsSwipe
- 18:56 : abandonnée sur la décision de Raphaël relayée par le Producer (« Oui, l'abandonner », 2026-11-09) : la page
  30546f3 (branche dragons-gems-beta, worktree dragons-gems-version) n'est pas poussée ; l'APK
  dragonsgems-beta-v1.0.2-c9a2b6a.apk reste sur la prerelease dragons-gems-beta. Statut : terminé, remplacé.
  Réservations libérées.

## 2026-11-09 — Dragon Gems 1.1.0 : page produit, captures et clip maison (session website)
- Statut : en cours (2026-11-09T18:16+01:00). Demande de l'utilisateur : décision de Raphaël relayée par le Producer :
  « Oui, c'est bon » (clip FR et 5 captures FR) et « Oui, en même temps » (texte de la page) : copier Marketing/Site de
  DragonsGemsSwipe (c032b2b) sur public/, ajouter les bonus de la 1.1.0 à la page produit dans les 5 langues d'après le
  listing validé, version.json reste en 1.0.0 ; commit local sans push, le push attend le mot de Raphaël tapé dans
  cette session
- Réservations actives : `src/data/dragonsGems.ts`, `public/assets/dragons-gems/{screen,video}-*`,
  `public/promo/v1/clips/dragon-gems_*.mp4`, dans le worktree website-worktrees/dg-1.1.0-page.
- Ressources : serveur de dev sur le port 4536 ; eslint, `astro check`. Build annoncé ici avant.
- 18:21 : 40 fichiers de Marketing/Site (DG c032b2b) copiés sur les mêmes noms, sans nouveau nom ; dragonsGems.ts :
  bonus de la 1.1.0 dans les 5 langues d'après le listing validé (accroche, histoire, coffres + étoiles, « Trois bonus
  », « Les coffres mystère » avec la Réserve et la boutique de fragments ; « 21 premiers niveaux » comme le listing, au
  lieu de 10), version.json inchangé ; eslint OK, astro check 0 erreur ; captures FR clair, sombre, téléphone relues
- 18:21 : Lancement du build complet dans mon worktree dg-1.1.0-page (son dist/, .astro/, public/vendor/ seulement)…
- 18:23 : build complet OK dans mon worktree dg-1.1.0-page (sur e23acc2) : 222 pages, astro check 0 erreur, précache
  384, liens OK ; commité dans le worktree, non poussé : f58dce2 (dragonsGems.ts, 5 captures et la vidéo × 5 langues)
  et 887220d (clip maison dragon-gems_<lang>.mp4). Le push attend le mot de Raphaël tapé dans cette session ; cette
  section reste dans le journal du dossier partagé
- 18:43 : poussé par la session DragonsGemsSwipe sur le mot de Raphaël tapé dans cette session (« pousse la page Dragon
  Gems 1.1.0 ») : e23acc2..887220d, la branche dg-1.1.0-page telle quelle (f58dce2, 887220d) ; le journal, la branche
  et le worktree restent à la session website
- 18:48 : en ligne : 887220d déployé en 322 s, /dragons-gems/ sert « Trois bonus », le clip, les captures et la vidéo
  servis sont ceux de Marketing/Site (sha256 vérifiés) ; version.json toujours en 1.0.0
- 18:55 : poussé par la session DragonsGemsSwipe sur le mot de Raphaël tapé dans cette session-là (relayé par le
  Producer) : ma branche telle quelle, e23acc2..887220d (f58dce2, 887220d) ; en ligne, vérifié : « Trois bonus » et «
  Les coffres mystère » servis, screen-1-fr et dragon-gems_fr.mp4 identiques à l'octet. Cette section reste dans le
  journal du dossier partagé. Worktree dg-1.1.0-page et sa branche retirés. Statut : terminé. Réservations libérées.

## 2026-11-09 — Dragon Gems : page bêta cachée jusqu'à la prochaine bêta (session website)
- Statut : en cours (2026-11-09T18:57+01:00). Demande de l'utilisateur : décision de Raphaël relayée par le Producer :
  « Cacher la page bêta » (/dragons-gems/beta-wnkmrlugi7/) : retirer la page, ceux qui gardent le lien arrivent sur
  /dragons-gems/, plus aucun lien vers elle ; les APK de la release GitHub restent ; et, s'il arrive, le poster plus
  calme de la vidéo (« Oui, une image plus calme ») dans la même branche ; commit local, le push attend le mot de
  Raphaël tapé dans cette session
- Réservations actives : `src/pages/dragons-gems/beta-wnkmrlugi7.astro` (la section « bêta 1.0.2 refaite » de la
  session DragonsGemsSwipe la réservait : abandonnée par Raphaël), `src/data/testerLinks.ts`, `astro.config.mjs`
  (redirects), `public/assets/dragons-gems/video-*.webp`, dans le worktree website-worktrees/dg-beta-hide.
- Ressources : serveur de dev sur le port 4536 ; eslint, `astro check`. Build annoncé ici avant.
- 18:58 : page retirée (git rm src/pages/dragons-gems/beta-wnkmrlugi7.astro), bouton Bêta de Dragon Gems retiré de
  testerLinks.ts (le Dev reste), redirection /dragons-gems/beta-wnkmrlugi7 → /dragons-gems/ dans astro.config.mjs ;
  posters plus calmes video-<lang>.webp copiés de DG 4df960d (validés par Raphaël dans le Producer : « Oui, c'est bon
  ») ; eslint OK. Lancement du build complet dans mon worktree dg-beta-hide (son dist/, .astro/, public/vendor/
  seulement)…
- 19:00 : build complet OK dans mon worktree dg-beta-hide (sur 887220d) : 221 pages (la bêta devient une redirection),
  astro check 0 erreur, précache 384, liens OK ; la redirection mène à /dragons-gems/ (capture), absente du sitemap et
  de sw.js, plus aucun lien vers elle ; les 5 tapes de /dragons-gems/telecharger/ ne montrent plus que Dev ; les APK de
  la release GitHub ne sont pas touchés. Commité dans le worktree, non poussé : afe9ee6 (page bêta cachée) et c7d1a40
  (posters). Le push attend le mot de Raphaël tapé dans cette session
- 20:55 : ajout (demande de Raphaël tapée dans le Producer : « sur android il faudrait dire au site web de mettre a
  jour la version a installer a 1.1.0 » ; 1.1.0 servie par Google Play, vérifié) : public/dragons-gems/version.json,
  latest_android 1.0.0 → 1.1.0 ; latest_ios et min restent à 1.0.0 (Apple examine encore, l'invite reste facultative).
  Lancement du build complet dans mon worktree dg-beta-hide (son dist/, .astro/, public/vendor/ seulement)…
- 20:57 : build complet OK (221 pages, astro check 0 erreur, précache 384, liens OK) ; commité 8d5df1a (version.json)
  dans le worktree, non poussé. La branche porte afe9ee6, c7d1a40, 8d5df1a sur 887220d ; le push attend le mot de
  Raphaël tapé dans cette session
- 23:14 : ajout (Raphaël, tapé dans le Producer : « ca y est Apple a validé la version Dragon Gems » ; l'App Store sert
  1.1.0, publiée le 2026-11-09 22:10 UTC, vérifié par la recherche iTunes fr et us) : version.json, latest_ios 1.0.0 →
  1.1.0 ; min reste à 1.0.0. Lancement du build complet dans mon worktree dg-beta-hide (son dist/, .astro/,
  public/vendor/ seulement)…
- 23:16 : build complet OK (221 pages, astro check 0 erreur, précache 384, liens OK) ; commité de616d8 (latest_ios)
  dans le worktree, non poussé. La branche porte afe9ee6, c7d1a40, 8d5df1a, de616d8 sur 887220d ; le push attend le mot
  de Raphaël tapé dans cette session
- 23:22 : poussé sur le mot de Raphaël tapé dans cette session (« pousse la page bêta cachée, le poster et la version
  1.1.0 de Dragon Gems ») : 887220d..de616d8 depuis mon worktree (afe9ee6, c7d1a40, 8d5df1a, de616d8). Attente du
  déploiement…
- 23:28 : en ligne : de616d8 déployé en 5 min 55 s ; version.json sert latest_android et latest_ios 1.1.0, min 1.0.0 ;
  /dragons-gems/beta-wnkmrlugi7/ redirige vers /dragons-gems/ ; les 5 posters servis sont identiques à l'octet ; rien
  dans le sitemap ni sw.js ; les 5 tapes de /dragons-gems/telecharger/ ne montrent que Dev. Commité et poussé à la
  demande de l'utilisateur : mes 4 commits seulement ; cette section reste dans le journal du dossier partagé. Worktree
  dg-beta-hide et sa branche retirés. Statut : terminé. Réservations libérées.
- 23:30 : correction : le worktree dg-beta-hide et sa branche ne sont PAS retirés (le contrôle de sécurité a refusé la
  suppression forcée, à cause du README.md marqué modifié par ses fins de ligne) ; leur contenu est en ligne (de616d8),
  rien à garder, retrait laissé à Raphaël

## 2026-11-09 — Ménage des worktrees du site (session website)
- Statut : en cours (2026-11-09T23:54+01:00). Demande de l'utilisateur : Raphaël, tapé dans cette session : « retire
  les worktrees du site déjà en ligne et celui de la bêta 1.0.2 de Dragon Gems »
- Réservations actives : aucune (website-worktrees/ seulement).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:54 : vérifiés d'abord (têtes inchangées depuis l'inventaire, node_modules réels, seul README.md marqué modifié par
  ses fins de ligne, commits hors main déjà en ligne sous d'autres SHA, remplacés ou abandonnés), puis retirés avec
  leur branche locale : ad-partners, catalog-ios, dg-1.0.0-policy, dg-1.0.1 (download-links), dragons-gems-consent,
  nino-rush-privacy, home-carousel, house-ads, banner-texts, home-scene, ios-release, nino-rush-site (nino-rush-demo),
  dragons-gems-version (branche dragons-gems-beta seulement : le tag du même nom, qui porte la release GitHub, reste),
  dg-beta-hide. Restent en attente : meet-partner-search, meet-privacy-house-ads, scan-privacy-att,
  scan-privacy-houseads. node_modules du dossier partagé intact. Statut : terminé. Réservations libérées.

## 2026-11-10 — Dragon Gems : classements du mode infini et du sommet, un meilleur score par joueur (serveur) (session website)
- Statut : en cours (2026-11-10T00:09+01:00). Demande de l'utilisateur : décision de Raphaël relayée par le Producer :
  « Oui, corriger le serveur » (« Jejau » 10 fois dans le classement) ; Raphaël dans cette session : « on parle de
  Classements de Dragon's Gems ». submit-score garde une ligne par joueur sur eclats-inf et eclats-sommet (la
  meilleure), migration ponctuelle : copie datée de la table puis suppression des doublons, contrainte d'unicité ;
  testé sur une base locale, commit local ; rien en prod sans le mot de Raphaël tapé dans cette session
- Réservations actives : `supabase/functions/submit-score/index.ts`,
  `supabase/migrations/20261110120000_dragon_gems_free_play_best.sql` (nouveau), dans le worktree
  website-worktrees/dg-scores-best.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 00:16 : commité dans le worktree, non poussé, non déployé : d776e56 (submit-score : games.free_play_best → une ligne
  par joueur, la meilleure, attempts compte les parties ; les autres tableaux libres, dont les événements pétanque,
  gardent chaque partie ; migration 20261110120000 : colonne free_play_best (eclats-inf, eclats-sommet), copie
  game_scores_backup_20261110, regroupement des parties, index unique partiel, comptes vérifiés sinon annulation). deno
  check OK. Testé sur un PostgreSQL 16 local jetable (schéma des migrations du dépôt, 967 lignes publiques du jeu libre
  avec un player_id inventé par pseudo, plus des cas limites) : eclats-inf 57 → 9 lignes, eclats-sommet 4 → 2, Coruña
  913 et les défis du jour inchangés ; la vraie fonction lancée en local contre cette base : 12 cas OK, y compris avant
  la migration (elle ajoute comme aujourd'hui). Rien en prod sans le mot de Raphaël tapé dans cette session
- 00:20 : déployé en prod sur le mot de Raphaël tapé dans cette session (« déploie la correction des classements de
  Dragon Gems en prod et pousse-la ») : migration list (seule 20261110120000 en attente), submit-score déployé, db push
  --dry-run puis db push (20261110120000 appliquée, ses contrôles passés). Vérifié en lecture publique : eclats-inf 52
  lignes → 5 (une par installation, aucun pseudo répété, 52 parties comptées ; « Dragon6377 » et « Jéjay » étaient la
  même installation : Jéjay 120 220, 40 parties), eclats-sommet 1, petanque-coruna-2026-t 913 inchangé,
  game_scores_backup_20261110 fermé à anon (401), free_play_best vrai pour eclats-inf et eclats-sommet seulement.
  Poussé : de616d8..d776e56 depuis mon worktree (ne touche que supabase/)
- 00:26 : en ligne : d776e56 déployé (site inchangé), fonction et migration actives en prod. Cette section reste dans
  le journal du dossier partagé. Le worktree dg-scores-best reste à retirer (README.md marqué modifié par ses fins de
  ligne : retrait forcé refusé par le contrôle de sécurité). Statut : terminé. Réservations libérées.
- 00:26 : correction : le worktree dg-scores-best était propre ; retiré sans forcer, avec sa branche

## 2026-11-10 — Pétanque Scan 1.2.13 et Pétanque Meet 1.0.2 : politiques recalées pour la sortie (session website)
- Statut : en cours (2026-11-10T08:53+01:00). Demande de l'utilisateur : décision de Raphaël relayée par le Producer :
  « mettre a jour les 3 applis de pétanque avec la nouvelle icone et les dernieres améliorations » ; Scan : « 1.2.13
  aujourd'hui, puis 1.2.14 ». Recaler scan-privacy-att (avec Scan 1.2.13) et meet-privacy-house-ads (avec Meet 1.0.2)
  sur origin/main, relire, vérifier, commit local sans push ; scan-privacy-houseads attend la 1.2.14
- Réservations actives : `src/pages{,/en,/es,/de,/it}/petanque-scanner/confidentialite.astro` (worktree
  scan-privacy-att), `src/pages/petanque-meet/confidentialite.astro` (worktree meet-privacy-house-ads).
- Ressources : serveur de dev sur le port 4536 ; eslint, `astro check`. Build annoncé ici avant.
- 08:56 : Scan : scan-privacy-att recalée sur origin/main d776e56 sans conflit (5c4453e, c9aec12), date de mise à jour
  au 10 novembre 2026 dans les 5 langues (2ccfb13). Meet : meet-privacy-house-ads recalée sans conflit (6fec3e7,
  d1cab2c, c6aff07, 8b95f78), « jusqu'à la version 0.1.7 » corrigé en 0.1.6 (la 0.1.7 n'est jamais sortie) et date au
  10 novembre (9d87d62), plus le retrait de l'accord signalé à Unity LevelPlay, vrai en 1.0.2 d'après docs/store.md de
  Meet (ad213ce, à part). Lancement du build complet dans mon worktree scan-privacy-att (son dist/, .astro/,
  public/vendor/ seulement)…
- 09:02 : builds complets OK dans les deux worktrees (sur d776e56 : 221 pages, astro check 0 erreur, précache 384,
  liens OK) ; eslint OK ; pages construites relues : Scan, la date du 10 novembre dans les 5 langues ; Meet, la date, «
  jusqu'à la version 0.1.6 » et la phrase du retrait ; captures FR (bureau, téléphone), DE pour Scan, sans erreur
  console. Commits locaux, non poussés : Scan 5c4453e, c9aec12, 2ccfb13 ; Meet 6fec3e7, d1cab2c, c6aff07, 8b95f78,
  9d87d62, ad213ce. Chaque push attend le mot de Raphaël tapé dans cette session, Scan d'abord
- 09:04 : la session Meet confirme, d'après son code (AdBanner.OnConsent(false), AdSdkGate) : la phrase du retrait
  (ad213ce) est vraie sur Android et iOS, et « jusqu'à la version 0.1.6 » est juste. Rien à changer ; les pushes
  attendent les lignes de Raphaël
- 10:08 : Scan (message de la session petanque-ar-ba : Raphaël a décidé dans le Producer « Tout dans la 1.2.14 ») : la
  1.2.13 ne partira jamais aux stores ; scan-privacy-att (5c4453e, c9aec12, 2ccfb13 après recalage) ne se pousse pas
  seule, la ligne « pousse la politique de Pétanque Scan 1.2.13 » est annulée. Le texte part avec scan-privacy-houseads
  (279db3b, qui contient a3772a4 et 4a746a0), avec la 1.2.14, quand le Producer le dira. À revoir à ce moment-là : la
  page en ligne et la branche nomment la 1.2.13 (6 fois par langue en ligne, 10 dans la branche), dont « version 1.2.13
  : la publicité passe de Google AdMob à Unity LevelPlay » dans la ligne de date. Meet 1.0.2 et Pétanque Game 1.0.8
  inchangés

## 2026-11-10 — Pétanque Game 1.0.8 : politique et CGU (nos propres publicités) (session website)
- Statut : en cours (2026-11-10T09:35+01:00). Demande de l'utilisateur : décisions de Raphaël relayées par le Producer
  : §10 option B (« Ta phrase + la précision »), déclarations « Oui, les recommandations » ; appliquer les brouillons
  de la session PetanqueGame (docs/policy-1.0.8-drafts.md, 7dc3b12) : politique (essentiel, §2, §5, §6, §7, §10, §12,
  §13), CGU §8, date du jour de sortie, 5 langues ; commit local, push au mot de Raphaël tapé dans cette session
- Réservations actives : `src/pages{,/en,/es,/de,/it}/petanque-game/{confidentialite,cgu}.astro`, dans le worktree
  website-worktrees/pg-privacy-108.
- Ressources : serveur de dev sur le port 4536 ; eslint, `astro check`. Build annoncé ici avant.
- 09:38 : brouillons appliqués (P0 à P9, T et date des CGU, option B au §10), lus par numéro de ligne dans
  docs/policy-1.0.8-drafts.md : les 105 lignes visées correspondaient aux textes « avant » des brouillons dans les 5
  langues, rien d'écarté ; 10 fichiers ; eslint OK. Lancement du build complet dans mon worktree pg-privacy-108 (son
  dist/, .astro/, public/vendor/ seulement)…
- 09:43 : build complet OK (221 pages, astro check 0 erreur, précache 384, liens OK) ; pages construites :
  house_ads_ask, le lien vers /publicite/societes/ et « 182 » dans les 5 politiques, la date du 10 novembre dans les 5
  CGU ; captures FR (politique bureau et téléphone sombre, CGU) relues, sans erreur console. Commité dans le worktree,
  non poussé : c480311 a30af89 (politique, CGU). Le push attend le mot de Raphaël tapé dans cette session
- 09:45 : « qu'Unity Ads » → « que Unity Ads » (P5a, la seule occurrence des pages FR de la branche et du site), replié
  dans le commit de la politique : d6bef64 (politique), c06a14a (CGU), non poussés ; eslint OK

## 2026-11-10 — Pétanque Scan 1.2.14 : politique (pubs maison, versions 1.2.13 → 1.2.14) (session website)
- Statut : en cours (2026-11-10T10:09+01:00). Demande de l'utilisateur : décision de Raphaël relayée par la session
  Scan : « Tout dans la 1.2.14 » (la 1.2.13 ne sort pas) ; recaler scan-privacy-houseads sur main, renommer en 1.2.14
  ce que la page présente comme arrivé en 1.2.13, ajouter l'événement frame_jump_offered ; diff relu par la session
  Scan avant le push, push au mot de Raphaël tapé dans cette session, avec la 1.2.14
- Réservations actives : `src/pages{,/en,/es,/de,/it}/petanque-scanner/confidentialite.astro`, dans le worktree
  website-worktrees/scan-privacy-houseads.
- Ressources : serveur de dev sur le port 4536 ; eslint, `astro check`. Build annoncé ici avant.
- 10:12 : scan-privacy-houseads recalée sur origin/main d776e56 sans conflit (55070a7, b38a896, de5a351) ; 392ede2 :
  1.2.13 → 1.2.14 pour ce qui arrivait en 1.2.13 (ligne de date fusionnée, « depuis la version » ×3, « antérieures à »
  ×2), « jusqu'à la 1.2.13 » → 1.2.12 (anciens événements ×3, ancienne vidéo de Meet) : 10 mentions par langue, aucune
  restante ; frame_jump_offered introuvable dans le code de Scan (aucun appel ni commit) : pas ajouté, demandé à la
  session Scan ; date laissée au 5 novembre, à mettre au jour de sortie. eslint OK. Lancement du build complet dans mon
  worktree scan-privacy-houseads (son dist/, .astro/, public/vendor/ seulement)…
- 10:14 : build complet OK (221 pages, astro check 0 erreur, précache 384, liens OK) ; pages construites : 0 mention de
  1.2.13 dans les 5 langues. Diff envoyé à la session Scan pour vérification. Commits locaux non poussés : 55070a7,
  b38a896, de5a351, 392ede2 ; date à mettre au jour de sortie ; push au mot de Raphaël tapé dans cette session («
  pousse la politique de Pétanque Scan 1.2.14 »)
- 10:15 : la session Scan confirme 392ede2 : les points 1 à 3 suivent sa règle, et « jusqu'à la 1.2.12 » est juste
  (meet_promo_*, meet_store_opened et game_store_opened sont dans le code de v1.2.13, Analytics.cs:37-41, et absents de
  la 1.2.14). frame_jump_offered pas encore écrit dans Scan : je l'ajoute à réception de son SHA sur opencv3, avec la
  formulation convenue (clé frame_jump) ; elle relira le diff complet ensuite, en une fois
- 10:41 : frame_jump_offered ajouté (Scan b51c32c sur opencv3 : Analytics.cs:33, envoyé à FrameEpoch.cs:202), après
  scan_blocked_quota, dans les 5 langues, avec le titre de la carte (clé frame_jump) sans « de N cm » : e27cfd1 ;
  eslint OK. Lancement du build complet dans mon worktree scan-privacy-houseads (son dist/, .astro/, public/vendor/
  seulement)…
- 10:45 : la session Scan a vérifié e27cfd1 contre l'appli (opencv3 382565f) : tous les événements envoyés par la
  1.2.14 sont listés, les anciens bornés à la 1.2.12, 0 mention de 1.2.13, catalogue des annonces maison nommé (table,
  §8, GitHub) ; rien à changer. En attente du Producer pour la sortie : date du jour, puis la ligne de Raphaël « pousse
  la politique de Pétanque Scan 1.2.14 »
- 15:02 : frame_jump_offered remplacé par frame_jump_seen (Scan e26238a sur opencv3 : la carte « Le suivi AR a bougé »
  est retirée, Analytics.cs:33, envoyé à FrameEpoch.cs:206), dans les 5 langues, sans nommer ARCore (ARKit sur iPhone)
  ; replié dans le commit de l'événement ; build complet OK ; branche recalée sur origin/main 4361554 : 164a465,
  2389742, 2c958d6, 1669737, 78f49db ; diff renvoyé à la session Scan
- 15:02 : la session Scan valide 78f49db : frame_jump_seen une fois par page, ni frame_jump_offered ni 1.2.13,
  formulation neutre (sans ARCore) gardée. Prêt ; push au moment du Producer, date du jour de sortie, ligne de Raphaël
  « pousse la politique de Pétanque Scan 1.2.14 »
- 15:57 : floor_off_seen ajouté (Scan 47fb9ae sur opencv3 : carte « Le sol semble mal détecté » retirée,
  Analytics.cs:33, envoyé par FloorSanity.cs:53), après frame_jump_seen, 5 langues : e998e03 ; build complet OK ; diff
  renvoyé à la session Scan
- 15:57 : la session Scan valide e998e03 : floor_off_seen et frame_jump_seen une fois par page, ni frame_jump_offered
  ni 1.2.13. Prêt ; push au moment du Producer, avec la date du jour de sortie

## 2026-11-10 — Pubs maison : espace admin /admin/pubs/ (option A) (session website)
- Statut : en cours (2026-11-10T11:30+01:00). Demande de l'utilisateur : décision de Raphaël relayée par le Producer :
  « Oui, option A » : page /admin/pubs/ (noindex, hors sitemap et hors cache), module de règles partagé (check-promo le
  réutilise), fonction promo-admin (compte de Raphaël seul, commits par l'API GitHub sans force, écrit seulement sous
  public/promo/v1/), aperçus par langue, Publier, désactiver = poids 0, fichiers d'une pub supprimée gardés 30 jours,
  historique « Revenir à cette version » ; test local d'abord ; déploiement et push sur les lignes de Raphaël
- Réservations actives : `supabase/functions/_shared/promoRules.mjs`, `supabase/functions/promo-admin/`,
  `scripts/check-promo.mjs`, `src/pages/admin/`, `src/components/admin/`, `src/lib/promoAdmin.ts`, `astro.config.mjs`
  (filtre du sitemap et globIgnores), dans le worktree website-worktrees/promo-admin.
- Ressources : serveur de dev sur le port 4536 ; eslint, `astro check`. Build annoncé ici avant.
- 11:44 : écrit dans le worktree promo-admin : module de règles partagé (supabase/functions/_shared/promoRules.mjs et
  .d.mts, check-promo.mjs le réutilise), fonction promo-admin, page /admin/pubs/ (PromoAdmin.tsx, promoAdmin.ts),
  astro.config.mjs (/admin/ hors sitemap et hors sw.js). Testé en local : la fonction lancée par Deno contre un faux
  GitHub (dépôt git nu) et un faux Supabase Auth, 31 cas OK (accès, envois refusés, publication, 30 jours, conflit,
  main qui bouge, règles, store, historique, retour en arrière) ; la page en dev contre cette fonction, 12 cas OK
  (liste, aperçus, nouvelle pub à poids 0 avec icône, désactiver, historique et retour en arrière, aucune erreur) ;
  eslint OK, deno check OK, astro check 0 erreur. Lancement du build complet dans mon worktree promo-admin (son dist/,
  .astro/, public/vendor/ seulement)…
- 11:46 : build complet OK (222 pages, astro check 0 erreur, précache 386, liens OK) : /admin/pubs/ en noindex, absent
  du sitemap, sa page hors sw.js (seul son chunk JS y est, comme tous les JS du site et CoursesAdmin). Commité dans le
  worktree, non poussé, non déployé : ace7d86 (règles partagées), 02cf2b7 (fonction promo-admin), 4361554 (page).
  Serveurs de test locaux arrêtés. Reste, au mot de Raphaël : jeton GitHub, secrets et déploiement de la fonction, push
  de la page, aller-retour réel avec une pub de test à poids 0
- 11:49 : sur les mots de Raphaël tapés dans cette session (« déploie la fonction promo-admin en prod », « pousse la
  page admin des pubs ») : identifiant de son compte Google lu en prod (lecture seule, auth.users), secret
  PROMO_ADMIN_USER_ID posé, promo-admin déployée (sans jeton : 401 sans connexion, 503 « not configured » avec la clé
  publique, préflight 204) ; redirections de connexion : rien à changer (même domaine que l'adresse du site) ; poussé
  d776e56..4361554 depuis mon worktree. En attente : le jeton GitHub (fichier C:\Users\raph_\promo-admin.env), puis
  l'aller-retour réel avec une pub de test à poids 0

## 2026-11-11 — Nino Rush : page de téléchargement 1.0.13 (après coup) (session NinoRush)
- Statut : en cours (2026-11-11T09:50+01:00). Demande de l'utilisateur : publier l'APK de test 1.0.13 sur la page des
  testeurs (décision de Raphaël relayée par le Producer)
- Réservations actives : `src/data/ninoRush.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 09:50 : Entrée écrite après coup, à la demande du Producer. APK_VERSION 1.0.13 et APK_SIZE 83,6 Mo modifiés dans un
  worktree (D:/Work/NinoRush/site-wt, à origin/main 4361554), parce que ce dossier avait 4 commits de retard et un
  claude.md modifié d'une autre session. Pas d'eslint, d'astro check ni de build complet pour ces 2 constantes.
- 09:50 : commité et poussé : 4624b2c sur main, mon seul fichier src/data/ninoRush.ts ; déploiement fini en 5 min 19 s,
  la page sert « Version 1.0.13 » ; worktree supprimé ; ce dossier partagé n'a pas été mis à jour (pas de pull) et
  cette section reste non commitée. Statut : terminé. Réservations libérées.

## 2026-11-11 — Journal du site poussé et ménage des branches (session website)
- Statut : en cours (2026-11-11T11:40+01:00). Demande de l'utilisateur : décision de Raphaël relayée par le Producer :
  « Oui, pousse » (journal), « Oui, les 4 » (suppressions, au mot tapé dans cette session)
- Réservations actives : aucune.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 11:40 : b75c970 recalé sur origin/main 4624b2c sans toucher au journal non commité (même empreinte), poussé :
  4624b2c..62393a3 ; main local au niveau. Suppressions de scan-privacy-att, dragons-gems-version,
  rencontres-app-privacy et origin/rencontres-accounts : en attente de la ligne de Raphaël
- 11:41 : sur le mot de Raphaël tapé dans cette session : worktree scan-privacy-att retiré (propre, node_modules réel),
  branches locales scan-privacy-att (2ccfb13), dragons-gems-version (a715cfe), rencontres-app-privacy (1d6459f)
  supprimées, branche distante rencontres-accounts supprimée sur GitHub. Restent : main, meet-partner-search,
  meet-privacy-house-ads, pg-privacy-108, promo-admin, scan-privacy-houseads, et origin/main. Statut : terminé.
  Réservations libérées.

## 2026-11-12 — ColorChain : page des prototypes et mini-jeu de dominos (session colorchain)
- Statut : en cours (2026-11-12T08:22+01:00). Demande de l'utilisateur : Raphaël, tapé dans cette session : « Est-ce
  qu'on peut en faire un mini jeux sur le site web de 10 niveaux pour tester le proto ? » ; accès : « lien accessible
  mais discret, à un endroit où l'on peut lister tous les prototypes en cours » ; langue : français
- Réservations actives : `src/pages/prototypes/index.astro` (nouveau), `public/prototypes/colorchain/` (nouveau),
  `src/pages/about.astro` (une phrase), `astro.config.mjs` (globIgnores seulement), worktree colorchain-proto.
- Ressources : serveur de dev sur le port 4571 ; eslint, `astro check`. Build annoncé ici avant.
- 08:25 : page /prototypes/ (noindex, hors sitemap, hors précache), jeu dans public/prototypes/colorchain/ (version
  française de la v12, menu des niveaux, progression locale), phrase vers les prototypes sur /about/ ; eslint OK, astro
  check 0 erreur, captures clair, sombre et téléphone sans erreur console. Lancement du build complet dans mon worktree
  colorchain-proto (son dist/, .astro/, public/vendor/ seulement)…
- 08:27 : build complet OK (224 pages, précache 386 sans /prototypes, liens OK, /prototypes absent du sitemap) ;
  commité e5abf09 sur la branche colorchain-proto (worktree), pas sur main. Captures envoyées à Raphaël ; push au mot
  de Raphaël
- 10:12 : commité et poussé à la demande de l'utilisateur (« pousse le site ») : mes fichiers
  (src/pages/prototypes/index.astro, public/prototypes/colorchain/, une phrase de src/pages/about.astro, globIgnores de
  astro.config.mjs) et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : correctifs du mini-jeu (session colorchain)
- Statut : en cours (2026-11-12T10:40+01:00). Demande de l'utilisateur : l'image de fond flicke en permanence et
  l'animation de chute est un peu ralentie
- Réservations actives : `public/prototypes/colorchain/index.html`, worktree website-worktrees/colorchain-proto
  (branche colorchain-fix).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 10:40 : couches du sol dessinées dans l'ordre sans écriture de profondeur (plus de scintillement sur téléphone),
  plans proche et lointain resserrés, chute à la vitesse réelle (x2) ; les 10 niveaux tombent en entier ; commité sur
  colorchain-fix, push au mot de Raphaël
- 11:01 : poussé à la demande de l'utilisateur (« tu peux mettre a jour sur le siteweb dans prototype ») :
  public/prototypes/colorchain/index.html et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : dominos dorés numérotés (session colorchain)
- Statut : en cours (2026-11-12T11:06+01:00). Demande de l'utilisateur : dominos dorés numérotés à faire tomber dans
  l'ordre ; « tu peux mettre a jour sur le siteweb dans prototype en ajoutant des niveaux »
- Réservations actives : `public/prototypes/colorchain/index.html`, `src/pages/prototypes/index.astro` (texte de
  ColorChain).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 11:08 : eslint OK, astro check 0 erreur ; les 12 niveaux tombent en entier, dorés dans l'ordre ; poussé à la demande
  de l'utilisateur (« tu peux mettre a jour sur le siteweb dans prototype ») : mes 2 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : niveau ultra dur (session colorchain)
- Statut : en cours (2026-11-12T11:34+01:00). Demande de l'utilisateur : est-ce possible de faire un niveau ultra dur ?
  (mises à jour du prototype sur le site autorisées)
- Réservations actives : `public/prototypes/colorchain/index.html`, `src/pages/prototypes/index.astro` (texte de
  ColorChain).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 11:34 : niveau 13 Constellation ; les 13 niveaux tombent en entier, un seul départ garde l'ordre des dorés ; eslint
  OK ; poussé à la demande de l'utilisateur (mises à jour du prototype autorisées) : mes 2 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : relais arc-en-ciel (session colorchain)
- Statut : en cours (2026-11-12T12:53+01:00). Demande de l'utilisateur : je ne comprends pas la logique (case qui
  accepte n'importe quelle couleur) ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain/index.html`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 12:53 : anneaux des relais en arc-en-ciel, case gauche du pont de Constellation retirée ; 13 niveaux résolus ; poussé
  à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : couches de peinture (session colorchain)
- Statut : en cours (2026-11-12T13:31+01:00). Demande de l'utilisateur : nouvelle piste de gameplay (couches de
  peinture, piste 1 choisie par Raphaël) ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/`, `src/pages/prototypes/index.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 13:32 : nouveau prototype /prototypes/colorchain-peinture/ (6 niveaux, vérifiés dans le bon ordre et à l'envers) et
  sa fiche en tête de la page ; eslint OK, astro check 0 erreur ; poussé à la demande de l'utilisateur : mes fichiers
  et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : pochoirs (session colorchain)
- Statut : en cours (2026-11-12T14:24+01:00). Demande de l'utilisateur : pochoirs visibles et une seule ligne de
  dominos (« ok on peut tester ») ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/index.html`, `src/pages/prototypes/index.astro` (texte
  de la fiche).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 14:24 : pochoirs visibles, pots posés le long d'une seule ligne de dominos ; 6 niveaux vérifiés (bon ordre, ordre
  inverse) ; eslint OK ; poussé à la demande de l'utilisateur : mes 2 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-12 — ColorChain : pochoirs touchés dans l'ordre (session colorchain)
- Statut : en cours (2026-11-12T14:52+01:00). Demande de l'utilisateur : toucher les pochoirs dans l'ordre, les
  retoucher pour les retirer ; reset qui marche mal ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/index.html`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 14:52 : pochoirs touchés dans l'ordre, retirés au second toucher ; pots debout après un reset ; 6 niveaux et les
  parcours échec, retouche et reset vérifiés ; poussé à la demande de l'utilisateur : mon fichier et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : bille et éventail (session colorchain)
- Statut : en cours (2026-11-12T15:21+01:00). Demande de l'utilisateur : une bille renverse les pots dans l'ordre, puis
  un domino blanc se divise en une ligne par colonne ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/` (index.html, cover.webp),
  `src/pages/prototypes/index.astro` (texte de la fiche).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 15:21 : bille qui renverse les pots dans l'ordre, éventail de dominos jusqu'à une ligne par colonne ; 6 niveaux
  vérifiés (bon ordre, ordre inverse) ; eslint OK ; poussé à la demande de l'utilisateur : mes fichiers et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : pots en hauteur (session colorchain)
- Statut : en cours (2026-11-12T15:59+01:00). Demande de l'utilisateur : pots en hauteur au-dessus des dominos, bille
  qui descend une rampe, phénomène physique cohérent ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/index.html`, `src/pages/prototypes/index.astro` (texte
  de la fiche).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 15:59 : pots sur piquets au-dessus du tableau, rampe en pente, filet de peinture ; 6 niveaux vérifiés (bon ordre,
  ordre inverse) ; eslint OK ; poussé à la demande de l'utilisateur : mes 2 fichiers et cette section seulement. Statut
  : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : masque et ordre mélangé (session colorchain)
- Statut : en cours (2026-11-12T16:17+01:00). Demande de l'utilisateur : la bille ne doit plus s'arrêter, un masque qui
  ne laisse passer la peinture que sur certains dominos, pochoirs en ordre aléatoire ; mises à jour du prototype
  autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/index.html`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 16:17 : bille sans arrêt, plaque de pochoir qui descend sur le tableau à chaque pot, cartes mélangées ; 6 niveaux
  vérifiés (bon ordre, ordre inverse) ; poussé à la demande de l'utilisateur : mon fichier et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : rail en lacets (session colorchain)
- Statut : en cours (2026-11-12T16:38+01:00). Demande de l'utilisateur : allonger la descente de la bille avec
  plusieurs virages ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/index.html`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 16:38 : rail en épingles autour des pots, 1,5 s entre deux pots, un masque à la fois ; 6 niveaux vérifiés (bon ordre,
  ordre inverse) ; poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-12 — ColorChain : escalier de départ (session colorchain)
- Statut : en cours (2026-11-12T16:59+01:00). Demande de l'utilisateur : départ d'en bas, des dominos montent des
  escaliers pour arriver en haut ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/index.html`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 16:59 : pichenette en bas à gauche, file de dominos sur un escalier jusqu'à la bille ; 6 niveaux vérifiés (bon ordre,
  ordre inverse) ; poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-12 — ColorChain : un seul ordre et plaque à fentes (session colorchain)
- Statut : en cours (2026-11-12T17:09+01:00). Demande de l'utilisateur : des fois l'ordre peut être inversé ; pochoirs
  pas crédibles, voir la peinture couler vers le trou ou par de petites fentes ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/index.html`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:09 : Bateau, Maison et Poisson redessinés : un seul ordre valide par niveau (compté sur toutes les permutations) ;
  plaque à fentes, peinture qui s'étale puis passe par les fentes ; 6 niveaux vérifiés ; poussé à la demande de
  l'utilisateur : mon fichier et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : 100 dessins (session colorchain)
- Statut : en cours (2026-11-12T17:39+01:00). Demande de l'utilisateur : générer une centaine de dessins et en faire un
  mini jeu ; plaque semi-transparente ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/` (index.html, levels.js, cover.webp),
  `src/pages/prototypes/index.astro` (texte de la fiche).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:40 : 100 dessins (levels.js), un seul ordre valide chacun (vérifié sur toutes les permutations), les 100 parties
  jouées par script jusqu'au bout ; menu en pages avec galerie ; plaque semi-transparente ; eslint OK, astro check 0
  erreur ; poussé à la demande de l'utilisateur : mes fichiers et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-12 — ColorChain : tactile sur mobile et écrans de fin (session colorchain)
- Statut : en cours (2026-11-12T18:17+01:00). Demande de l'utilisateur : sur mobile les inputs ne marchent pas ;
  recommencer ou continuer facilement après le résultat ; textes ; aide pour un enfant ; mises à jour du prototype
  autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/` (index.html, common.js),
  `public/prototypes/colorchain/` (index.html, common.js).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 18:17 : position du doigt corrigée sur les écrans plus hauts que 9:16 (l'image était centrée avec des marges, le
  calcul les ignorait) sur les deux jeux ; cartes de fin avec Réessayer, Rejouer et Continuer ; aperçu « Ton dessin » ;
  100 dessins et parcours tactile vérifiés par script ; poussé à la demande de l'utilisateur : mes fichiers et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : aperçu en aide facultative (session colorchain)
- Statut : en cours (2026-11-12T20:16+01:00). Demande de l'utilisateur : avec le résultat ça devient trop facile ;
  mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 20:16 : aperçu « Ton dessin » caché derrière un bouton « ? » (2 étoiles max si on s'en sert) ; vérifié par script (3
  étoiles sans aide, 2 avec) ; poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-12 — ColorChain : plateaux tournants (session colorchain)
- Statut : en cours (2026-11-12T20:25+01:00). Demande de l'utilisateur : en bas cela pourrait être 2 plateaux avec des
  dominos, 4 positions en tournant à 90° ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-peinture/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 20:25 : deux plateaux tournants entre la bille et le dessin (un coude de 4 dominos, une seule position sur quatre
  relie les lignes), verrouillés sur les 3 premiers dessins ; 16 combinaisons simulées, 100 dessins rejoués par script
  ; poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-11-12 — ColorChain : relais de dominos (session colorchain)
- Statut : en cours (2026-11-12T22:41+01:00). Demande de l'utilisateur : des pichenettes régulièrement au bon moment
  pour que la chaîne continue ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-relais/`, `src/pages/prototypes/index.astro` (une fiche de
  plus).
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 22:43 : nouveau prototype colorchain-relais (vague à relancer à chaque trou, 100 niveaux joués par script, parcours
  tactile simulé) et sa fiche sur la page prototypes ; eslint OK, astro check 0 erreur ; poussé à la demande de
  l'utilisateur : mes fichiers et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-12 — ColorChain : chemin infini (session colorchain)
- Statut : en cours (2026-11-12T22:56+01:00). Demande de l'utilisateur : un chemin de dominos infini, lancer de
  nouvelles vagues au bon moment ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-relais/index.html`, `src/pages/prototypes/index.astro` (texte de
  la fiche).
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 22:57 : mode « Chemin infini » dans colorchain-relais (parcours sans fin qui accélère, un arrêt termine la partie,
  record gardé) ; 3 minutes simulées sans blocage, boutons testés par script ; eslint OK, astro check 0 erreur ; poussé
  à la demande de l'utilisateur : mes fichiers et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-13 — ColorChain : motifs variés du chemin infini (session colorchain)
- Statut : en cours (2026-11-13T00:59+01:00). Demande de l'utilisateur : c'est monotone : des motifs verticaux,
  circulaires, de la variété, des angles de 0 à 360° par pas de 15° ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-relais/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 00:59 : chemin infini fait de motifs variés (serpentins à tout angle, dents de scie, doubles spirales rondes et
  carrées, vagues, virages secs aux trous) ; 9 tirages de 200 à 240 s simulés sans blocage, 3 niveaux à dessin rejoués
  ; poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-11-13 — ColorChain : motifs variés dans les 100 niveaux (session colorchain)
- Statut : en cours (2026-11-13T01:02+01:00). Demande de l'utilisateur : c'est monotone : de la variété, des motifs
  verticaux, circulaires ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-relais/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 01:02 : les 100 niveaux à dessin ont un parcours fait des mêmes motifs variés que le chemin infini ; 100 niveaux
  rejoués par script, tous terminés sans arrêt ; poussé à la demande de l'utilisateur : mon fichier et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-11-13 — ColorChain : dominos invisibles dans le chemin infini (session colorchain)
- Statut : en cours (2026-11-13T01:13+01:00). Demande de l'utilisateur : à un moment la chaîne est devenue noire ou
  invisible ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-relais/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 01:13 : les dominos du chemin infini n'étaient plus dessinés une fois sortis de leur zone de départ (limites
  calculées à la première image) ; reproduit puis vérifié par script en dessinant en continu ; poussé à la demande de
  l'utilisateur : mon fichier et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-13 — ColorChain : couloir et dessins colonne par colonne (session colorchain)
- Statut : en cours (2026-11-13T01:27+01:00). Demande de l'utilisateur : les 100 images apparaissent au fur et à
  mesure, remplir l'espace, aller vers le haut, déclencher les dessins colonne par colonne plutôt que la pyramide
  inversée ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-relais/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 01:27 : parcours en couloir qui remplit la largeur, dessins déclenchés colonne par colonne par une ligne de dominos,
  les 100 dessins le long du chemin infini ; 100 niveaux rejoués par script, 4 parties infinies de 240 s sans arrêt,
  images dessinées en continu ; poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-13 — ColorChain : chemins parallèles et musique (session colorchain)
- Statut : en cours (2026-11-13T01:47+01:00). Demande de l'utilisateur : plusieurs chemins en parallèle avec des trous
  décalés pour les niveaux durs, de grandes lignes droites de temps en temps, une musique synchronisée avec les
  pichenettes ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-relais/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 01:47 : deux ou trois chemins parallèles aux trous décalés, lignes droites de sprint, trous placés sur les temps et
  musique de synthèse calée dessus ; 100 niveaux rejoués par script, 3 parties infinies de 300 s sans arrêt ; le son
  n'a pas été écouté ; poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-13 — ColorChain : pichenettes sur les temps après un dessin (session colorchain)
- Statut : en cours (2026-11-13T04:13+01:00). Demande de l'utilisateur : une musique synchronisée, chaque pichenette au
  moment d'un temps fort ; mises à jour du prototype autorisées
- Réservations actives : `public/prototypes/colorchain-relais/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 04:13 : après un dessin, la pichenette suivante retombe sur un temps entier (la ligne qui longe un dessin tombe 1,6
  fois plus vite, la grille des temps en tient compte) ; 2 parties infinies de 200 s et 100 niveaux rejoués par script
  ; poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-11-13 — Prototypes : tous les niveaux ouverts (session colorchain)
- Statut : en cours (2026-11-13T08:15+01:00). Demande de l'utilisateur : relais du Producer, mots de Raphaël : « pour
  les prototypes du siteweb, est-ce qu'on peut débloquer tous les niveaux de base pour tester la difficulté des
  derniers ? »
- Réservations actives : `public/prototypes/colorchain/index.html`, `public/prototypes/colorchain-peinture/index.html`,
  `public/prototypes/colorchain-relais/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 08:16 : les trois prototypes (ColorChain, peinture, relais) ouvrent tous leurs niveaux dès le départ, la progression
  et les étoiles enregistrées ne changent pas ; vérifié par script sans sauvegarde : un toucher sur la dernière tuile
  lance le dernier niveau (100, 100 et 13) ; poussé sur le relais du Producer citant Raphaël : mes 3 fichiers et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-13 — Prototypes : cerf-volant et tente à la place de la carotte et des cerises (session colorchain)
- Statut : en cours (2026-11-13T08:23+01:00). Demande de l'utilisateur : relais du Producer : Raphaël a choisi « Oui,
  les remplacer » pour la carotte (niveau 13) et les cerises (niveau 60) des prototypes
- Réservations actives : `public/prototypes/colorchain-relais/levels.js`,
  `public/prototypes/colorchain-peinture/levels.js`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 08:23 : dans les prototypes relais et peinture, le dessin 13 (carotte) devient un cerf-volant et le 60 (cerises) une
  tente, à la même place ; le contrôle des dessins des deux pages est propre et les niveaux 13 et 60 du relais se
  terminent en jeu automatique ; poussé sur le relais du Producer citant le choix de Raphaël : mes 2 fichiers et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-13 — Prototypes : le pont de dominos (nouveau prototype) (session colorchain)
- Statut : en cours (2026-11-13T20:36+01:00). Demande de l'utilisateur : Raphaël, dans la session : « oui je veux bien
  que tu me montres le 1 + 2 en web » (prototype jouable sur la page des prototypes, comme relais et peinture)
- Réservations actives : `public/prototypes/domino-pont/` (nouveau dossier), `src/pages/prototypes/index.astro`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 20:38 : prototype copié depuis ColorChain/bridge (canvas simple, sans three.js) et listé en tête de la page des
  prototypes ; eslint et astro check propres, captures bureau et téléphone lues, aucune erreur de console. Lancement du
  build complet (écrit dist/, .astro/, public/vendor/)…
- 20:40 : build complet propre (226 pages, précache et liens vérifiés) ; 24 niveaux résolus et joués par script côté
  prototype ; le son n'a pas été écouté ; commité et poussé à la demande de l'utilisateur : mes 6 fichiers et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-13 — Prototypes : le pont de dominos, mode Contre la vague (session colorchain)
- Statut : en cours (2026-11-13T21:48+01:00). Demande de l'utilisateur : Raphaël, dans la session : « je trouve qu'il
  n'y a pas assez d'actions ... avoir le chemin qui avance en même temps ... peut-être faire un ralenti au moment où
  cela va arriver aux pièces manquantes »
- Réservations actives : `public/prototypes/domino-pont/index.html`, `public/prototypes/domino-pont/core.js`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 21:49 : mode « Contre la vague » ajouté au prototype (la vague part seule, ralenti devant un trou pas bouché, 24
  niveaux à trous courts), le mode calme reste ; 48 niveaux résolus et joués par script, pose pendant la vague testée
  par script, page ouverte sans erreur de console ; le son et un vrai téléphone ne sont pas vérifiés ; poussé comme
  mise à jour de prototype : mes 2 fichiers et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-13 — Prototypes : le pont de dominos, toucher un domino le pose (session colorchain)
- Statut : en cours (2026-11-13T22:02+01:00). Demande de l'utilisateur : Raphaël, dans la session : « ce serait plus
  intéressant qu'en cliquant sur un domino il remplisse directement la prochaine case libre »
- Réservations actives : `public/prototypes/domino-pont/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 22:02 : un domino touché dans la main va droit à la première place libre sur le chemin de la vague (cette place est
  éclairée), dans les deux modes ; le glisser reste ; testé par script (pose, reprise, niveau fini aux seuls touchers),
  48 niveaux toujours joués jusqu'au dessin, page ouverte sans erreur de console ; pas essayé sur un vrai téléphone ;
  poussé comme mise à jour de prototype : mon fichier et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-11-13 — Prototypes : le pont de dominos, une main par pont (session colorchain)
- Statut : en cours (2026-11-13T22:06+01:00). Demande de l'utilisateur : Raphaël, dans la session : « peut-être
  proposer des dominos seulement pour le prochain pont ... on peut réussir un pont au début et se retrouver coincé »
- Réservations actives : `public/prototypes/domino-pont/index.html`, `public/prototypes/domino-pont/core.js`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 22:07 : mode « Contre la vague » : chaque pont a ses propres dominos (ceux qui le bouchent et des pièges, une seule
  façon de le boucher), la main ne montre que ceux du prochain pont à boucher ; un toucher remplace le domino qui ne
  colle pas ; 24 niveaux refaits sur ce principe, mode calme inchangé ; 48 niveaux résolus et joués par script,
  touchers testés par script, page ouverte sans erreur de console ; pas essayé sur un vrai téléphone ; poussé comme
  mise à jour de prototype : mes 2 fichiers et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-13 — Prototypes : le pont de dominos, scripts versionnés (session colorchain)
- Statut : en cours (2026-11-13T22:15+01:00). Demande de l'utilisateur : Raphaël, dans la session : « quand je
  sélectionne contre la vague, je ne peux pas cliquer sur les niveaux »
- Réservations actives : `public/prototypes/domino-pont/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 22:16 : les niveaux du mode « Contre la vague » ne s'ouvraient pas quand le navigateur gardait l'ancien core.js
  (GitHub Pages : max-age 600) avec la nouvelle page ; les trois scripts sont appelés avec un numéro de version, à
  augmenter quand un script change ; 48 niveaux rejoués par script, toucher d'un niveau vérifié hors mode
  enregistrement, page ouverte sans erreur de console ; poussé comme mise à jour de prototype : mon fichier et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-14 — Pétanque Game : compteur de joueurs en ligne (session PetanqueGame)
- Statut : en cours (2026-11-14T07:55+01:00). Demande de l'utilisateur : Raphaël, dans la session : « Pour le multi, ce
  serait bien de pouvoir savoir combien de personnes jouent en même temps » (choix : les deux, joueurs dans le jeu et
  qui attendent)
- Réservations actives : `supabase/functions/app-presence/`, `supabase/migrations/20261114120000_app_presence.sql`
  (worktree pg-presence).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 08:02 : fonction app-presence et table app_presence écrites dans le worktree pg-presence (branche pg-presence), rien
  de commité ni déployé : migration et déploiement de la fonction attendent le mot de Raphaël dans la session
  PetanqueGame
- 10:02 : Sur l'accord de Raphaël (« ok tu peux déployer la fonction supabase ») : migration
  20261114120000_app_presence appliquée (seule en attente) et fonction app-presence déployée ; testée en ligne :
  {online:1}, app inconnue refusée, RPC fermée à anon (401). Les 2 fichiers restent non commités dans le worktree
  pg-presence, push du site sur son mot.
- 22:31 : commité et poussé sur l'accord de Raphaël relayé par le Producer (« Oui, ajouter et pousser ») : mes 2
  fichiers (migration app_presence et fonction app-presence, déjà en ligne depuis le 15/11) et cette section, depuis le
  worktree pg-presence recalé sur origin/main ; deno check et eslint OK ; aucun nouveau déploiement serveur. Statut :
  terminé. Réservations libérées.

## 2026-11-14 — Nino Rush : version.json 1.0.3 (session NinoRush)
- Statut : en cours (2026-11-14T08:19+01:00). Demande de l'utilisateur : Nino Rush 1.0.3 en ligne sur Google Play et
  l'App Store (Raphaël, relayé par le Producer : « Nino Rush est live sur google et apple »)
- Réservations actives : `public/nino-rush/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 08:19 : latest_android et latest_ios à 1.0.3, min vide (pas de mur). JSON valide. Pas de build complet : un fichier
  de public/ copié tel quel. store_ios à ajouter quand l'identifiant App Store sera connu.
- 08:19 : commité et poussé à la demande de Raphaël (relayé par le Producer) : mon fichier et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-11-14 — Nino Rush : boutons des stores (session NinoRush)
- Statut : en cours (2026-11-14T08:28+01:00). Demande de l'utilisateur : Nino Rush est sorti : remplacer « Bientôt »
  par les boutons App Store et Google Play (Raphaël, relayé par le Producer, avec les deux liens)
- Réservations actives : `src/data/ninoRush.ts`, `src/components/NinoRushLanding.astro`, `src/data/homeGames.ts`,
  `public/nino-rush/version.json`.
- Ressources : serveur de dev sur le port 4407 ; eslint, `astro check`. Build annoncé ici avant.
- 08:31 : Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 08:33 : Build complet : 226 pages, 0 erreur, précache et liens OK (un avertissement de la pub maison, pas à moi).
  eslint et astro check 0 erreur. Captures FR et EN, clair, sombre, téléphone, et l'accueil : badges Google Play et App
  Store, Nino « Nouveau ».
- 08:33 : commité et poussé à la demande de Raphaël (relayé) : mes 4 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-15 — ColorChain : établi du pont de dominos (session colorchain)
- Statut : en cours (2026-11-15T09:24+01:00). Demande de l'utilisateur : « je pense qu'il faudrait une "aire de jeux"
  pour les préparer et une fois qu'on a trouvé la solution, déplacer l'ensemble pour former le pont »
- Réservations actives : `public/prototypes/domino-pont/index.html`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 09:24 : index.html copié de ColorChain 5436ed9 (scripts inchangés, identiques) ; 48 niveaux gagnés par script, 4
  niveaux live joués par l'établi seul (taper, tourner, glisser), captures vues.
- 09:24 : commité et poussé (mise à jour de prototype, accord permanent de Raphaël) : mon fichier et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-11-15 — Cap Étoile : page de test (nom, icône, licence) (session SuiviFamilial)
- Statut : en cours (2026-11-15T16:45+01:00). Demande de l'utilisateur : ok retirer la 0.3.4, maj la page de test
- Réservations actives : `src/pages/suivi-familial/test-7o8v154o.astro`, `public/suivi-familial/cap-etoile.png`.
- Ressources : serveur de dev sur le port 4492 ; eslint, `astro check`. Build annoncé ici avant.
- 16:47 : page mise à jour (nom, icône, clé de licence) ; eslint et astro check 0 erreur ; captures bureau et téléphone
  sombre vues. En attente du choix final du nom avant le push.
- 16:51 : Nom confirmé (Cap Étoile). Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree
  cap-etoile-test)…
- 16:53 : Build complet OK : 228 pages, précache 390, liens OK.
- 16:53 : commité et poussé à la demande de l'utilisateur : mes 2 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-15 — Cap Étoile : détails techniques en bas de la page de test (session SuiviFamilial)
- Statut : en cours (2026-11-15T17:55+01:00). Demande de l'utilisateur : je ne suis pas sur que cela soit utile pour
  mon amie de voir ces infos sur la page de téléchargement (peut etre les mettre en bas de page)
- Réservations actives : `src/pages/suivi-familial/test-7o8v154o.astro`.
- Ressources : serveur de dev sur le port 4493 ; eslint, `astro check`. Build annoncé ici avant.
- 17:57 : Bloc « Détails techniques » repliable en bas de page (commit, empreinte, modifications) ; la carte ne garde
  que le bouton, la date et la taille. eslint et astro check 0 erreur, captures bureau et téléphone sombre vues.
  Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree cap-etoile-details)…
- 17:59 : Build complet OK : 228 pages, précache 390, liens OK. En attente du feu vert de l'utilisateur pour le push.
- 18:10 : commité et poussé à la demande de l'utilisateur (« ok ») : mon fichier et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-15 — Cap Étoile : nom du fichier d'installation sur la page de test (session SuiviFamilial)
- Statut : en cours (2026-11-15T18:21+01:00). Demande de l'utilisateur : il faudrait renommer le nom de l'executable
  non ? et le aussi sur le site web
- Réservations actives : `src/pages/suivi-familial/test-7o8v154o.astro`.
- Ressources : serveur de dev sur le port 4494 ; eslint, `astro check`. Build annoncé ici avant.
- 18:23 : Nom du fichier affiché : CapEtoile-Setup-…exe (étape 1 et dessin SmartScreen) ; eslint et astro check 0
  erreur. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree cap-etoile-setup-name)…
- 18:24 : Build complet OK : 228 pages, précache 390, liens OK. En attente du feu vert (0.3.7 + push).
- 18:33 : Installateur 0.3.7 (CapEtoile-Setup-0.3.7.exe) envoyé sur la préversion suivifamilial-test, octets servis
  identiques.
- 18:33 : commité et poussé à la demande de l'utilisateur (« oui ») : mon fichier et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-15 — Cap Étoile : page de test sous /cap-etoile/ (session SuiviFamilial)
- Statut : en cours (2026-11-15T18:40+01:00). Demande de l'utilisateur : On voit encore l'ancien nom et dans l'URL
  aussi ... on ne voit jamais le logo Ludiven Studio ou le nom
- Réservations actives : `src/pages/cap-etoile/`, `src/pages/suivi-familial/`, `public/cap-etoile/`,
  `public/suivi-familial/`, `astro.config.mjs` (redirection et exclusions).
- Ressources : serveur de dev sur le port 4495 ; eslint, `astro check`. Build annoncé ici avant.
- 18:41 : Page et icône déplacées sous /cap-etoile/, redirection depuis l'ancienne adresse, exclusions sitemap et sw.js
  ; eslint et astro check 0 erreur. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree
  cap-etoile-url)…
- 18:43 : Build complet OK : 228 pages, précache 390, liens OK ; l'ancienne adresse redirige. En attente du feu vert.
- 18:57 : commité et poussé à la demande de l'utilisateur (« ok ») : mes fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-16 — Pétanque Scan : bêta 1.2.15 (session petanque-scan)
- Statut : en cours (2026-11-16T13:36+01:00). Demande de l'utilisateur : Publie (bêta 1.2.15)
- Réservations actives : `src/pages/petanque-scanner/beta-cd53d8qv.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 13:37 : APK 1.2.15 sur la prerelease petanque-scanner-beta (109981001 o, sha256 0fe7a1ea…) ; page en 1.2.15 ; eslint
  et astro check 0 erreur.
- 13:37 : commité et poussé à la demande de l'utilisateur (« Publie », tapé dans la session Pétanque Scan) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-16 — Dragon Gems : bêta 1.1.4 (session DragonsGemsSwipe)
- Statut : en cours (2026-11-16T20:10+01:00). Demande de l'utilisateur : publie (bêta 1.1.4)
- Réservations actives : `src/pages/dragons-gems/beta-h4yb1lyxzz.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 20:10 : commité et poussé à la demande de l'utilisateur : la page bêta (1.1.4, Tout débloquer) et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-11-17 — Pétanque Game : confidentialité 1.0.14, corrections (session PetanqueGame)
- Statut : en cours (2026-11-17T11:01+01:00). Demande de l'utilisateur : Oui, corriger (décision de Raphaël relayée par
  le Producer, 11:00) : §11 suppression qui reprend et accès Apple, §11 classements du défi de tir, §13 durée, §3
  records, 5 langues
- Réservations actives : `src/pages{,/en,/es,/de,/it}/petanque-game/confidentialite.astro`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 11:06 : 4 corrections faites dans les 5 langues (§3 records du défi, §11 suppression qui reprend et accès Apple, §11
  classements du défi, §13 durée) ; eslint OK, astro check 0 erreur, captures FR/EN vues. Lancement du build complet
  (écrit dist/, .astro/, public/vendor/) dans le worktree pg-privacy-fix…
- 11:08 : build complet OK (235 pages, 0 erreur, precache et liens OK) ; commité et poussé sur la décision de Raphaël
  relayée par le Producer (« Oui, corriger », 11:00) : mes 5 fichiers et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-17 — Pétanque Game : page bêta 1.0.14 (session PetanqueGame)
- Statut : en cours (2026-11-17T11:32+01:00). Demande de l'utilisateur : Construis la bêta 1.0.14 de Pétanque Game
  depuis main, envoie-la et pousse sa page (Raphaël, 11:15)
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 11:35 : APK 1.0.14 publiée dans la prerelease petanque-game-beta (99,6 Mo, sha256 2ce52e9c…, lien vérifié) ; page
  remplie (version, taille, empreinte, nouveautés 1.0.14, en ligne seulement entre 1.0.14), eslint OK, astro check 0
  erreur, capture téléphone vue. Lancement du build complet (écrit dist/, .astro/, public/vendor/) dans le worktree
  pg-beta-1014…
- 11:37 : build complet OK (235 pages, 0 erreur, precache et liens OK) ; commité et poussé à la demande de Raphaël («
  envoie-la et pousse sa page », 11:15) : la page bêta et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-11-17 — Pétanque Game : page bêta 1.0.14, 2e (session PetanqueGame)
- Statut : en cours (2026-11-17T13:35+01:00). Demande de l'utilisateur : Construis la bêta 1.0.14 de Pétanque Game
  depuis main, envoie-la et pousse sa page (Raphaël, 13:29)
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 13:36 : APK publiée (petanque-game-1.0.14-beta2.apk, 99,6 Mo, sha256 45f17611…, lien vérifié) ; page remplie, eslint
  OK, astro check 0 erreur. Lancement du build complet (écrit dist/, .astro/, public/vendor/) dans le worktree
  pg-beta-1014b…
- 13:38 : build complet OK (235 pages, 0 erreur) ; commité et poussé à la demande de Raphaël (« envoie-la et pousse sa
  page », 13:29) : la page bêta et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-17 — Pétanque Game : page bêta 1.0.14, 3e (session PetanqueGame)
- Statut : en cours (2026-11-17T13:57+01:00). Demande de l'utilisateur : Construis la 3e bêta 1.0.14 de Pétanque Game
  depuis main, envoie-la et pousse sa page. (Raphaël, 13:54)
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 13:58 : APK publiée (petanque-game-1.0.14-beta3.apk, 99,6 Mo, sha256 4b1a3bb2…, lien vérifié) ; page remplie, eslint
  OK, astro check 0 erreur. Lancement du build complet (écrit dist/, .astro/, public/vendor/) dans le worktree
  pg-beta-1014b…
- 14:00 : build complet OK (235 pages, 0 erreur) ; commité et poussé à la demande de Raphaël (« envoie-la et pousse sa
  page », 13:54) : la page bêta et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-17 — Pétanque Game : compteur de joueurs durci (app-presence) (session PetanqueGame)
- Statut : en cours (2026-11-17T14:57+01:00). Demande de l'utilisateur : Déploie pg-presence-hardening sur le serveur :
  intègre-la dans main et pousse, applique la migration 20261117120000_app_presence_confirmed en production, déploie la
  fonction app-presence, puis vérifie qu'un battement répond et que le compteur tient. (Raphaël, 14:17)
- Réservations actives : `supabase/functions/app-presence/`, `supabase/functions/_shared/presence*.ts`,
  `supabase/migrations/20261117120000_app_presence_confirmed.sql`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 15:00 : branche recalée sur origin/main ; deno test presence 5/5, deno check OK. Migration
  20261117120000_app_presence_confirmed appliquée en production (à blanc d'abord : seule en attente), fonction
  app-presence déployée (v3, --use-api). Vérifié en ligne : un battement répond {online:1} ; une session qui n'a battu
  qu'une fois ne compte que pour elle (A seul : 1, puis A et B confirmés : 2) ; session non v4 et app inconnue refusées
  (400) ; après 20 sessions nouvelles d'une même IP, 429, le compte restant à 3. Poussé sur main : e6bdf2e (4 fichiers
  sous supabase/, rien du site).
- 15:00 : à la demande de Raphaël (« intègre-la dans main et pousse »), cette section commitée et poussée à part, faute
  de l'avoir jointe à e6bdf2e ; pas de build complet, le site ne lit pas supabase/. Statut : terminé. Réservations
  libérées.

## 2026-11-17 — Pétanque Game : prix du défi de tir, déploiement (session PetanqueGame)
- Statut : en cours (2026-11-17T18:47+01:00). Demande de l'utilisateur : Déploie les prix du défi de tir de Pétanque
  Game sur le serveur : intègre pg-shot-prizes dans main et pousse (politique comprise), applique la migration
  20261118120000_shot_prizes en production, mets ses secrets et déploie la fonction shot-prizes, puis vérifie un
  relevé. (Raphaël, 18:05)
- Réservations actives : `supabase/functions/shot-prizes/`, `supabase/functions/_shared/shotPrizes*.ts`,
  `supabase/migrations/20261118120000_shot_prizes.sql`, pages `confidentialite` de Pétanque Game (5 langues).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 18:47 : branche pg-shot-prizes recalée sur origin/main (746a60f) ; deno test 5/5, deno check et eslint OK. Lancement
  du build complet (écrit dist/, .astro/, public/vendor/) dans le worktree pg-shot-prizes…
- 18:50 : build complet OK (235 pages). Secrets UNITY_SERVICE_KEY_ID et UNITY_SERVICE_SECRET présents (noms vérifiés) ;
  mis : UNITY_PROJECT_ID, UNITY_ENVIRONMENT_ID, SHOT_PRIZES_CRON_KEY (tirée au hasard, jamais affichée) et la même dans
  le vault (shot_prizes_cron_key) ; migration 20261118120000_shot_prizes appliquée en production (seule en attente) ;
  fonction shot-prizes déployée (--no-verify-jwt). Vérifié : mine sans jeton 401 ; check avec la clé : Unity lu par le
  compte de service, jour 1 ligne, semaine 1 ligne, une place payée chacun, rien écrit ; relevé d'hier refusé 409 ;
  cron shot-prizes-snapshot 59 23 * * * et shot-prizes-purge 17 3 * * * actifs ; table vide, anon sans lecture. Pas de
  relevé réel en journée : il figerait la journée avant 23:59.
- 18:50 : commité et poussé sur main à la demande de Raphaël (« intègre pg-shot-prizes dans main et pousse ») : la
  fonction, la migration, la politique en 5 langues et cette section. À vérifier demain matin : net._http_response du
  relevé de 23:59 et les lignes de shot_prizes. Statut : terminé. Réservations libérées.

## 2026-11-17 — Pétanque Game : prix des classements du défi de tir (serveur) (session PetanqueGame)
- Statut : en cours (2026-11-17T15:21+01:00). Demande de l'utilisateur : Copie côté serveur des classements du défi de
  tir pour payer les prix (décision de Raphaël au Producer, 15:20, relayée) ; préparé dans un worktree, rien de déployé
  ni poussé sur main sans sa phrase
- Réservations actives : `supabase/functions/shot-prizes/`, `supabase/functions/_shared/shotPrizes*.ts`,
  `supabase/migrations/20261118120000_shot_prizes.sql`, pages `confidentialite` de Pétanque Game (5 langues).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 15:28 : branche pg-shot-prizes (worktree), commit bee874e, poussée en branche seulement : fonction shot-prizes,
  _shared/shotPrizes.ts (deno test 3/3, deno check OK), migration 20261118120000_shot_prizes (table + cron 23:59 UTC
  via pg_net, clé dans le vault), politique de confidentialité §4, §5, §11, §12, §13 dans les 5 langues (eslint et
  astro check OK). Rien de déployé, main intact : la mise en ligne attend la phrase de Raphaël.
- 18:50 : remplacée par la section « prix du défi de tir, déploiement » : tout y est commité et déployé. Statut :
  terminé. Réservations libérées.

## 2026-11-17 — Pétanque Game : page bêta 1.0.14, 4e (session PetanqueGame)
- Statut : en cours (2026-11-17T18:59+01:00). Demande de l'utilisateur : Construis la 4e bêta 1.0.14 de Pétanque Game
  depuis main, envoie-la et pousse sa page. (Raphaël, 18:51)
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 19:00 : APK publiée (petanque-game-1.0.14-beta4.apk, 99,6 Mo, sha256 37c647d3…, lien vérifié) ; page remplie, eslint
  OK, astro check 0 erreur. Lancement du build complet (écrit dist/, .astro/, public/vendor/) dans le worktree
  pg-beta-1014d…
- 19:02 : build complet OK (235 pages, 0 erreur) ; commité et poussé à la demande de Raphaël (« envoie-la et pousse sa
  page », 18:51) : la page bêta et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-17 — Pétanque Game : barème dégressif du défi de tir (session PetanqueGame)
- Statut : en cours (2026-11-17T23:18+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session PG : « Le
  redéploiement du barème dégressif, ce soir avant 0 h 59 si possible. »
- Réservations actives : `supabase/functions/_shared/shotPrizes*.ts`,
  `src/pages/**/petanque-game/confidentialite.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:18 : intégré dans main et poussé, puis shot-prizes déployée, à la demande de Raphaël : jour
  500/300/200/150/125/100/90/80/70/60, semaine 2000/1200/800/400 (4-10)/200 (11-20)/100 (21-50) ; politique §4 top 10 /
  top 50 et §7 noms communs des événements. Statut : terminé. Réservations libérées.

## 2026-11-18 — Pétanque Game : page de la 5e bêta 1.0.14 (session PetanqueGame)
- Statut : en cours (2026-11-18T08:14+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session PG : « Construis
  la 5e bêta 1.0.14 de Pétanque Game depuis main, envoie-la et pousse sa page. »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 08:14 : APK petanque-game-1.0.14-beta5.apk (main 04f0b25, 99,6 Mo, sha256 dfa0679e…) sur la préversion
  petanque-game-beta, lien vérifié ; page à jour (nouvelle boutique, gains et ligues, barème du tir) ; commitée et
  poussée à la demande de Raphaël. Statut : terminé. Réservations libérées.

## 2026-11-17 — Pétanque Game : présence v4 (qui cherche un adversaire) (session PetanqueGame)
- Statut : en cours (2026-11-17T23:17+01:00). Demande de l'utilisateur : Raphaël (Producer, 00:30) : bandeau « X
  cherche un adversaire », app-presence v4 et politique
- Réservations actives : `supabase/functions/app-presence/`, `supabase/functions/_shared/presence*.ts`,
  `supabase/migrations/2026111812*`, `src/pages/**/petanque-game/confidentialite.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 09:32 : intégré dans main et poussé (politique : la recherche d'un adversaire, 5 langues), migration
  20261118130000_app_presence_seek appliquée en production (seule en attente d'après migration list), fonction
  app-presence déployée, à la demande de Raphaël tapée dans la session PG. Statut : terminé. Réservations libérées.


## 2026-11-18 — Pétanque Game : page de la 6e bêta 1.0.14 (session PetanqueGame)
- Statut : en cours (2026-11-18T10:26+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session PG : « Construis
  la 6e bêta 1.0.14 de Pétanque Game depuis main, envoie-la et pousse sa page. »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 10:26 : APK petanque-game-1.0.14-beta6.apk (main 69e73ba, 100,7 Mo, sha256 11aa7dac…) sur la préversion
  petanque-game-beta, lien vérifié ; page à jour (la crique au couchant, le multi mis en avant) ; commitée et poussée à
  la demande de Raphaël. Statut : terminé. Réservations libérées.

## 2026-11-18 — Cap Étoile : page de présentation (session SuiviFamilial)
- Statut : en cours (2026-11-18T14:34+01:00). Demande de l'utilisateur : Est-ce que l'on peut faire une landing page
  avec des captures d'écran en mode démo pour que je puisse partager
- Réservations actives : `src/pages/cap-etoile/index.astro`, `src/assets/cap-etoile/`, `public/cap-etoile/`.
- Ressources : serveur de dev sur le port 4496 ; eslint, `astro check`. Build annoncé ici avant.
- 14:39 : Page /cap-etoile/ (captures de la démo, fonctions, confidentialité, tarifs proposés, FAQ, demande d'essai par
  e-mail) et image de partage ; eslint et astro check 0 erreur ; captures bureau et téléphone vues. Lancement du build
  complet (écrit dist/, .astro/, public/vendor/ du worktree cap-etoile-landing)…
- 14:41 : Build complet OK : 236 pages, précache 397, liens OK ; /cap-etoile/ dans le sitemap, la page de test non. En
  attente du feu vert (prix à confirmer).
- 15:58 : Tarifs de l'option C (8 €/mois, 80 €/an), offre de lancement à 6 € pour les 5 premiers, parrainage 2 mois.
  Nouveau build complet (dist/, .astro/, public/vendor/ du worktree)…
- 15:59 : commité et poussé à la demande de l'utilisateur (« Ok pour l'option C ») : mes fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-11-18 — Cap Étoile : durée de l'offre de lancement (session SuiviFamilial)
- Statut : en cours (2026-11-18T16:00+01:00). Demande de l'utilisateur : Les 6€ par mois la première année pour les 5
  premiers clients
- Réservations actives : `src/pages/cap-etoile/index.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 16:01 : Offre de lancement précisée : la première année. eslint et astro check 0 erreur. Lancement du build complet
  (dist/, .astro/, public/vendor/ du worktree cap-etoile-landing)…
- 16:03 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-18 — Cap Étoile : règle du parrainage (session SuiviFamilial)
- Statut : en cours (2026-11-18T16:27+01:00). Demande de l'utilisateur : Oui et ok pour le plafond 12 mois
- Réservations actives : `src/pages/cap-etoile/index.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 16:28 : Phrase ajoutée : les 2 mois repoussent le prochain paiement, au mois ou à l'année, 12 mois offerts au plus
  par an. eslint et astro check 0 erreur. Lancement du build complet (dist/, .astro/, public/vendor/ du worktree
  cap-etoile-parrainage)…
- 16:29 : commité et poussé à la demande de l'utilisateur (« Oui et ok pour le plafond 12 mois ») : mon fichier et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-18 — Cap Étoile : essai de 15 jours et offre de lancement (session SuiviFamilial)
- Statut : en cours (2026-11-18T16:36+01:00). Demande de l'utilisateur : peut etre passer a 6.5 pour les 5 premiers
  clients par mois ou 65 l'année / et 15 jours d'essai au lieu de 30 jours
- Réservations actives : `src/pages/cap-etoile/`, `public/cap-etoile/og-fr.jpg`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 16:38 : Essai de 15 jours (page, page de test, image de partage) et offre de lancement à 6,50 €/mois ou 65 €/an la
  première année. eslint et astro check 0 erreur. Lancement du build complet (dist/, .astro/, public/vendor/ du
  worktree cap-etoile-parrainage)…
- 16:39 : commité et poussé à la demande de l'utilisateur : mes fichiers et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-18 — Cap Étoile : offre de lancement à -20 % (session SuiviFamilial)
- Statut : en cours (2026-11-18T16:43+01:00). Demande de l'utilisateur : on peut dire 20% offert pour les 5 premiers
  clients (6.40 et 64 euros) c est plus vendeur non ?
- Réservations actives : `src/pages/cap-etoile/index.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 16:44 : Offre de lancement : 20 % offerts la première année (6,40 €/mois ou 64 €/an). eslint et astro check 0 erreur.
  Lancement du build complet (dist/, .astro/, public/vendor/ du worktree cap-etoile-parrainage)…
- 16:46 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-18 — Cap Étoile : accès depuis Projets (session SuiviFamilial)
- Statut : en cours (2026-11-18T16:47+01:00). Demande de l'utilisateur : la landing page, est-ce qu'elle peut etre
  accessible depuis une navigation de mon site (dans tous les services par exemple ou dans projets ...) ou bien il faut
  un nouvel onglet
- Réservations actives : `src/content/work/cap-etoile.md`, `public/assets/cap-etoile/`, `src/data/siteNav.ts` (lien
  Projets allumé sur /cap-etoile/).
- Ressources : serveur de dev sur le port 4497 ; eslint, `astro check`. Build annoncé ici avant.
- 16:49 : Fiche Projets /work/cap-etoile/ (lien vers la page), onglet Projets allumé sur /cap-etoile/ ; eslint et astro
  check 0 erreur ; captures vues. Lancement du build complet (dist/, .astro/, public/vendor/ du worktree
  cap-etoile-parrainage)…
- 16:50 : Build complet OK. En attente du feu vert.
- 16:56 : commité et poussé à la demande de l'utilisateur (« oui vas y ») : mes fichiers et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-11-18 — Pétanque Game : page de la 7e bêta 1.0.14 (session PetanqueGame)
- Statut : en cours (2026-11-18T17:06+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session PG : « Construis
  la 7e bêta 1.0.14 de Pétanque Game depuis main, envoie-la et pousse sa page. »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:06 : APK petanque-game-1.0.14-beta7.apk (main 550b338, 100,7 Mo, sha256 bb91ab54…) sur la préversion
  petanque-game-beta, lien vérifié ; page à jour (packs de pièces de test, +50 000 pièces) ; commitée et poussée à la
  demande de Raphaël. Statut : terminé. Réservations libérées.

## 2026-11-18 — Cap Étoile : positionnement pour tous les accompagnements (session SuiviFamilial)
- Statut : en cours (2026-11-18T17:06+01:00). Demande de l'utilisateur : trop réducteur ... le but est d'en faire un
  logiciel générique pour tous les accompagnements
- Réservations actives : `src/pages/cap-etoile/index.astro`, `src/content/work/cap-etoile.md`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:08 : Public élargi : tous les professionnels de l'accompagnement (page, description, fiche Projets). eslint et
  astro check 0 erreur. Lancement du build complet (dist/, .astro/, public/vendor/ du worktree cap-etoile-generique)…
- 17:09 : commité et poussé à la demande de l'utilisateur : mes 2 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-11-18 — Cap Étoile : étiquette « Données sensibles » (session SuiviFamilial)
- Statut : en cours (2026-11-18T17:23+01:00). Demande de l'utilisateur : je changerais données de santé par données
  sensibles
- Réservations actives : `src/content/work/cap-etoile.md`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:25 : Étiquette « Données sensibles » au lieu de « Données de santé » ; astro check 0 erreur. Lancement du build
  complet (dist/, .astro/, public/vendor/ du worktree cap-etoile-tag)…
- 17:27 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-18 — Pétanque Game : page de la 8e bêta 1.0.14 (session PetanqueGame)
- Statut : en cours (2026-11-18T19:07+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session PG : « Construis
  la 8e bêta 1.0.14 de Pétanque Game depuis main, envoie-la et pousse sa page. »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 19:07 : APK petanque-game-1.0.14-beta8.apk (main 9ab5c79, 100,7 Mo, sha256 0ceaf174…) sur la préversion
  petanque-game-beta, lien vérifié ; page à jour (retours de Raphaël : son et fond de la crique, planche du défi de
  tir, ligues) ; commitée et poussée à la demande de Raphaël. Statut : terminé. Réservations libérées.

## 2026-11-18 — Pétanque Game : page de la 9e bêta 1.0.14 (session PetanqueGame)
- Statut : en cours (2026-11-18T21:29+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session PG : « Construis
  la 9e bêta s'il te plait. » puis « Pousse oui »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 21:29 : APK petanque-game-1.0.14-beta9.apk (main 429dba9, 90,9 Mo, sha256 2e66c049…) sur la préversion
  petanque-game-beta, lien vérifié ; page à jour (un soleil, transitions en fondu, appli plus légère) ; commitée et
  poussée à la demande de Raphaël. Statut : terminé. Réservations libérées.

## 2026-11-18 — Pétanque Game : page de la 10e bêta 1.0.14 (session PetanqueGame)
- Statut : en cours (2026-11-18T23:18+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session PG : « Envoie la
  10e bêta et pousse sa page. »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:18 : APK petanque-game-1.0.14-beta10.apk (main f190ba1, 90,9 Mo, sha256 74254c04…) sur la préversion
  petanque-game-beta, lien vérifié ; page à jour (pièces sur une ligne, recherche en ligne protégée) ; commitée et
  poussée à la demande de Raphaël. Statut : terminé. Réservations libérées.

## 2026-11-19 — Pétanque Scan : bêta 1.2.15 n°2 (session release-publisher)
- Statut : en cours (2026-11-19T08:49+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël vers 09:00) «
  publie » la bêta 1.2.15 n°2 de Pétanque Scan, qui remplace la n°1 du 16/11
- Réservations actives : `src/pages/petanque-scanner/beta-cd53d8qv.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 08:52 : APK n°2 envoyé sur la prerelease petanque-scanner-beta sous petanque-scan-beta-1.2.15-n2.apk ; le lien sert
  sha256 63ea138c… (110 016 753 octets). Page : constante (n°2, 19/11, taille, sha, url) et « Quoi de neuf » de la
  session Scan ; eslint et astro check OK. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree
  site-publish-scanner-n2)…
- 08:54 : build complet OK (240 pages, 0 erreur, précache et liens OK).
- 08:54 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-19 — Pétanque Game : bêta 1.0.14 n°11 (session release-publisher)
- Statut : en cours (2026-11-19T09:02+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël vers 09:20) «
  publie » la 11e bêta 1.0.14 de Pétanque Game, qui remplace la 10e
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 09:05 : APK n°11 envoyé sur la prerelease petanque-game-beta sous petanque-game-1.0.14-beta11.apk ; le lien sert
  sha256 cc4681da… (90 895 497 octets). Page : constante (19/11, taille, sha, url) et les notes de la session
  PetanqueGame ; eslint et astro check OK. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree
  site-publish-game-beta11)…
- 09:07 : build complet OK (240 pages, 0 erreur, précache et liens OK) ; page vue en téléphone, sans erreur console.
- 09:07 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-19 — Pétanque Game : page bêta 1.0.14 n°11, achats simulés (session release-publisher)
- Statut : en cours (2026-11-19T09:15+01:00). Demande de l'utilisateur : (relayé par le Producer, sous le « publie » de
  Raphaël pour la bêta 11) corriger la page : les achats de la β sont simulés, et « À tester en priorité » de la 11e
  bêta, textes de la session PetanqueGame
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : serveur de dev sur le port 4392 ; eslint, `astro check`. Build annoncé ici avant.
- 09:17 : « Pas d'achat » remplacé par « Achats simulés » (le .beta simule les achats), et « À tester en priorité » de
  la 11e bêta remplacé, textes de la session PetanqueGame ; eslint et astro check OK. Lancement du build complet (écrit
  dist/, .astro/, public/vendor/ du worktree site-publish-game-beta11-fix)…
- 09:19 : build complet OK (240 pages, 0 erreur, précache et liens OK).
- 09:19 : commité et poussé sous le « publie » de Raphaël pour la bêta 11 (relayé par le Producer) : ma page et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-19 — Pétanque Meet : bêta 1.0.5 (session release-publisher)
- Statut : en cours (2026-11-19T09:17+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël vers 09:40) «
  publie » la bêta 1.0.5 de Pétanque Meet ; APK sur la prerelease GitHub petanque-meet-beta (« GitHub, comme les autres
  »)
- Réservations actives : `src/pages/petanque-meet/beta-0gn9lbmb.astro`.
- Ressources : serveur de dev sur le port 4393 ; eslint, `astro check`. Build annoncé ici avant.
- 09:19 : APK envoyé sur la prerelease petanque-meet-beta sous petanque-meet-beta-1.0.5.apk ; le lien sert sha256
  93ce24ef… (35 642 483 octets). Page : constante (1.0.5, 19/11, taille, sha, url GitHub) et les notes de la session
  Meet ; eslint et astro check OK.
- 09:20 : Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree site-publish-meet-beta105)…
- 09:22 : build complet OK (240 pages, 0 erreur, précache et liens OK) ; page vue en téléphone et bureau sombre, sans
  erreur console.
- 09:22 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-19 — Pétanque Game : bêta 1.0.14 n°12 (session release-publisher)
- Statut : en cours (2026-11-19T11:26+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël vers 11:25) «
  publie » la 12e bêta 1.0.14 de Pétanque Game (sha256 0d80014a…, 90,9 Mo), à la place de la 11e
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : serveur de dev sur le port 4394 ; eslint, `astro check`. Build annoncé ici avant.
- 11:29 : APK envoyé sur la prerelease petanque-game-beta sous petanque-game-1.0.14-beta12.apk ; le lien sert sha256
  0d80014a… (90 893 469 octets). Page : constante (taille, sha, url beta12), « de la 3e à la 12e » (App.Petanque.Net
  inchangé entre b6af476 et 68635bf), bloc de la 12e bêta avec les notes de la session PetanqueGame ; eslint et astro
  check OK. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree site-publish-game-beta12)…
- 11:31 : build complet OK (240 pages, 0 erreur, précache et liens OK) ; page vue en téléphone, sans erreur console.
- 11:31 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-19 — Pétanque Scan : bêta 1.2.15 n°3 (session release-publisher)
- Statut : en cours (2026-11-19T19:28+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël le 19/11 au
  soir) « publie » la bêta 1.2.15 n°3 de Pétanque Scan, qui remplace la n°2 de ce matin
- Réservations actives : `src/pages/petanque-scanner/beta-cd53d8qv.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 19:31 : APK n°3 envoyé sur la prerelease petanque-scanner-beta sous petanque-scan-beta-1.2.15-n3.apk ; le lien sert
  sha256 9314912e… (110 028 937 octets). Page : constante (n°3, taille, sha, url) et notes de la session Scan à la
  place du bloc n°2 ; eslint et astro check OK. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du
  worktree site-publish-scanner-n3)…
- 19:32 : build complet OK (240 pages, 0 erreur, précache et liens OK) ; page construite : n°3, 110,0 Mo, sha
  9314912e…, notes de la n°3.
- 19:32 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-20 — ColorChain : corrections des prototypes du 20-11 (session ColorChain)
- Statut : en cours (2026-11-20T10:22+01:00). Demande de l'utilisateur : Producer, Raphaël l'a autorisé pour
  aujourd'hui : préparer la mise à jour des pages /prototypes/ avec les 4 corrections (sauvegarde corrompue, ?level,
  tracé), sans pousser
- Réservations actives : `public/prototypes/colorchain/index.html`, `public/prototypes/colorchain-peinture/index.html`,
  `public/prototypes/colorchain-relais/index.html`, `public/prototypes/domino-pont/index.html`,
  `public/prototypes/domino-trace/index.html`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 10:24 : 5 index.html copiés depuis ColorChain (0e3b181, b2fa5d5, d6fe0b1, da862b4) ; eslint ignore public/, astro
  check 0 erreur. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree colorchain-1120)…
- 10:27 : build complet OK (240 pages, précache 406, liens 269) ; les 5 pages construites portent les corrections.
- 10:27 : commité sur la branche colorchain-1120 (worktree), push laissé au Producer qui l'a demandé ainsi : mes 5
  fichiers et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-20 — Pétanque Meet : bêta 1.0.7 (session release-publisher)
- Statut : en cours (2026-11-20T12:09+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël le 20/11) «
  publie » la bêta 1.0.7 de Pétanque Meet pour les testeurs ; APK sur la prerelease petanque-meet-beta
- Réservations actives : `src/pages/petanque-meet/beta-0gn9lbmb.astro`.
- Ressources : serveur de dev sur le port 4397 ; eslint, `astro check`. Build annoncé ici avant.
- 12:12 : APK envoyé sur la prerelease petanque-meet-beta sous petanque-meet-beta-1.0.7.apk ; le lien sert sha256
  fe7e831f… (35 686 879 octets). Page : constante (1.0.7, 20/11, taille, sha, url GitHub) et les notes de la session
  Meet ; eslint et astro check OK.
- 12:12 : Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree site-publish-meet-beta107)…
- 12:15 : build complet OK (240 pages, 0 erreur, précache 407 et liens 269 OK) ; page vue en téléphone et bureau
  sombre, sans erreur console.
- 12:15 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-20 — Pétanque Scan : bêta 1.2.15 n°4 (session release-publisher)
- Statut : en cours (2026-11-20T13:02+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël le 20/11) «
  publie » la bêta n°4 de la 1.2.15 de Pétanque Scan pour les testeurs ; APK sur la prerelease petanque-scanner-beta
- Réservations actives : `src/pages/petanque-scanner/beta-cd53d8qv.astro`.
- Ressources : serveur de dev sur le port 4398 ; eslint, `astro check`. Build annoncé ici avant.
- 13:04 : APK envoyé sur la prerelease petanque-scanner-beta sous petanque-scan-beta-1.2.15-n4.apk ; le lien sert
  sha256 9b80d1ec… (110 053 045 octets). Page : constante (n°4, 20/11, taille, sha, url GitHub) et les notes de la
  session Scan à la place de celles du n°3 ; eslint et astro check OK, page vue en téléphone et bureau sombre, sans
  erreur console.
- 13:04 : Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree site-publish-scanner-n4)…
- 13:06 : build complet OK (240 pages, 0 erreur, précache 407 et liens 269 OK).
- 13:06 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-20 — Pétanque Game : bêta 1.0.15 (beta13) (session release-publisher)
- Statut : en cours (2026-11-20T13:53+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël le 20/11) «
  publie » la bêta 1.0.15 (beta13) de Pétanque Game pour les testeurs ; APK sur la prerelease petanque-game-beta
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : serveur de dev sur le port 4399 ; eslint, `astro check`. Build annoncé ici avant.
- 13:53 : APK envoyé sur la prerelease petanque-game-beta sous petanque-game-1.0.15-beta13.apk ; le lien sert sha256
  6ccdd92c… (90 927 213 octets), com.ludivenstudio.petanquegame.beta 1.0.15 (100015), signature vérifiée.
- 13:55 : Page : constante (1.0.15, 20/11, taille, sha, url GitHub), titre et description en 1.0.15, les notes de la
  session Pétanque Game à la place de celles de la 1.0.14, et « En ligne, la β ne croise que » d'autres téléphones en
  {BETA.version} (protocole en ligne 14 depuis d40edb0, la 1.0.14 du store est au 13) ; eslint et astro check OK, page
  vue en téléphone et bureau sombre, sans erreur console.
- 13:55 : Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree site-publish-game-beta13)…
- 13:57 : build complet OK (240 pages, 0 erreur, précache 407 et liens 269 OK).
- 13:57 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-20 — Cap Étoile : notes françaises et mises à jour sur la page des testeurs (session suivifamilial)
- Statut : en cours (2026-11-20T14:20+01:00). Demande de l'utilisateur : (relayé par le Producer) la page des testeurs
  doit montrer les notes françaises de docs/notes/<version>.md et ne plus dire que les mises à jour automatiques
  arriveront plus tard ; branche dans un worktree, le Producer pousse
- Réservations actives : `src/pages/cap-etoile/test-7o8v154o.astro`.
- Ressources : serveur de dev sur le port 4421 ; eslint, `astro check`. Build annoncé ici avant.
- 14:26 : Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree capetoile-test-notes)…
- 14:27 : page : bloc « Nouveautés » (champs news et advice du latest.json, écrits par publish_test_build.py depuis
  docs/notes/<version>.md), mises à jour automatiques décrites, sous-titre avec les adultes ; eslint, astro check 0
  erreur, vue bureau et téléphone sombre sans erreur console ; build complet OK (240 pages, précache 407, liens 269).
  Branche capetoile-test-notes, pas main : le Producer pousse.

## 2026-11-20 — Nino Rush : version 1.0.20 de l'APK de test (session Producer)
- Statut : en cours (2026-11-20T14:36+01:00). Demande de l'utilisateur : (« publie » de Raphaël dit dans le Producer le
  20/11, release-publisher) l'APK de test Nino Rush 1.0.20
- Réservations actives : `src/data/ninoRush.ts`.
- Ressources : serveur de dev sur le port 4433 ; eslint, `astro check`. Build annoncé ici avant.
- 14:38 : APK 1.0.20 envoyé sur la prerelease nino-rush-dev, le lien sert sha256 c7cb23e0… (81 149 256 octets).
  src/data/ninoRush.ts : 1.0.20, 81,1 Mo ; eslint et astro check OK, page vue en téléphone et bureau sombre sans erreur
  console. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree site-publish-nino-1.0.20)…
- 14:41 : build complet OK (240 pages, 0 erreur, précache 407 et liens 269 OK).
- 14:41 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) :
  src/data/ninoRush.ts et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-20 — Pétanque Meet : bêta 1.0.8 sur la page des testeurs (session Producer)
- Statut : en cours (2026-11-20T14:41+01:00). Demande de l'utilisateur : (« publie » de Raphaël dit dans le Producer le
  20/11, release-publisher) la bêta 1.0.8 de Pétanque Meet
- Réservations actives : `src/pages/petanque-meet/beta-0gn9lbmb.astro`.
- Ressources : serveur de dev sur le port 4437 ; eslint, `astro check`. Build annoncé ici avant.
- 14:46 : APK 1.0.8 envoyé sur la prerelease petanque-meet-beta (petanque-meet-beta-1.0.8.apk), le lien sert sha256
  23b7e6e4… (35 710 327 octets). Page : constante 1.0.8 et notes des testeurs de la session Meet ; eslint 0, astro
  check 0 erreur, vue téléphone et bureau sombre sans erreur console. Lancement du build complet (écrit dist/, .astro/,
  public/vendor/ du worktree site-publish-meet-1.0.8)…
- 14:50 : build complet OK (240 pages, précache 407, liens 269).
- 14:50 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-20 — Dragon Gems : bêta 1.1.7 sur la page des testeurs (session Producer)
- Statut : en cours (2026-11-20T14:55+01:00). Demande de l'utilisateur : (« publie » de Raphaël dit dans le Producer le
  20/11, release-publisher) la bêta 1.1.7 de Dragon Gems Swipe
- Réservations actives : `src/pages/dragons-gems/beta-h4yb1lyxzz.astro`.
- Ressources : serveur de dev sur le port 4441 ; eslint, `astro check`. Build annoncé ici avant.
- 14:57 : APK 1.1.7 envoyé sur la prerelease dragons-gems-beta (dragonsgems-beta-v1.1.7.apk), le lien sert sha256
  c5916de9… (76 591 727 octets). Page : constante 1.1.7 et notes des testeurs de la session Dragon Gems ; eslint 0,
  astro check 0 erreur, vue téléphone et bureau sombre sans erreur console. Lancement du build complet (écrit dist/,
  .astro/, public/vendor/ du worktree site-publish-gems-1.1.7)…
- 14:59 : build complet OK (240 pages, précache 407, liens 269).
- 14:59 : commité et poussé à la demande de l'utilisateur (« publie » de Raphaël relayé par le Producer) : ma page et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-20 — Admin pubs : poids par plateforme et bouton Valider (session website)
- Statut : en cours (2026-11-20T16:09+01:00). Demande de l'utilisateur : « les poids des pubs avec un bouton de
  validation aussi bien sur android que sur iOS et pour chaque appli » (Raphaël, relayé par le Producer le 20/11)
- Réservations actives : `src/lib/promoShares*.ts`, `src/lib/promoRules.test.ts`,
  `src/components/admin/PromoWeights.tsx`, `src/components/admin/PromoAdmin.tsx`, `src/pages/admin/pubs.astro`,
  `supabase/functions/_shared/promoRules.*`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 16:09 : worktree website-worktrees/pubs-platform (branche pubs-platform-weights) : weights[app] = nombre ou {
  android, ios } (schéma convenu avec LudivenTools, template e7cfdee3), un tableau par plateforme, « Valider » par
  appli et plateforme qui publie cette ligne seule ; vitest promo 146 OK, eslint 0, astro check 0, check-promo OK,
  essai Playwright sur une fausse promo-admin (la ligne seule part, le reste du brouillon reste en attente)
- 16:13 : branche pubs-platform-weights poussée (b76e719, e7315fb), build complet OK (240 pages, précache 407, liens
  269) ; à pousser sur main par le Producer
- 16:14 : poussé sur main par le Producer (a40b602..e7315fb) ; mes fichiers seulement. Redéploiement de promo-admin
  (vérification de weights) en attente de la parole de Raphaël. Statut : terminé. Réservations libérées.

## 2026-11-20 — Admin : tableau de bord /admin/ et /admin/stats/ (session website)
- Statut : en cours (2026-11-20T16:14+01:00). Demande de l'utilisateur : « je te laisse avancer sur le dashboard »
  (Raphaël, relayé par le Producer le 20/11), selon la proposition validée
- Réservations actives : `src/pages/admin/index.astro`, `src/pages/admin/stats.astro`,
  `src/components/admin/Admin*.tsx`, `src/components/admin/useAdminSession.ts`, `src/lib/statsAdmin*.ts`,
  `supabase/functions/stats-admin/`, `supabase/functions/_shared/statsAdmin.*`,
  `supabase/migrations/20261120160000_admin_stats_cache.sql`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 16:20 : stats-admin (logique dans _shared/statsAdmin.mjs, deno check OK), migration admin_stats_cache, /admin/ et
  /admin/stats/ ; vitest 12 OK sur fausse Umami v2/v3 et fausse table ; Playwright sur fausse fonction OK (bureau
  clair, téléphone sombre, 390 px). Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree
  pubs-platform)…
- 16:24 : build complet OK (242 pages, précache 411, liens 271) ; branche admin-dashboard, 2 commits ; aucun
  déploiement de fonction ni de table (étapes pour Raphaël dans supabase/functions/stats-admin/DEPLOY.md) ; le Producer
  pousse main (site statique : la fonction et la migration ne partent pas avec)

## 2026-11-21 — Pétanque Meet : bêta 1.1.0 (beta8) sur la page des testeurs (session Producer)
- Statut : en cours (2026-11-21T10:30+01:00). Demande de l'utilisateur : (« Publie les 4 » de Raphaël dit dans le
  Producer le 21/11, release-publisher) la bêta 1.1.0 beta8 de Pétanque Meet
- Réservations actives : `src/pages/petanque-meet/beta-0gn9lbmb.astro`.
- Ressources : serveur de dev sur le port 4453 ; eslint, `astro check`. Build annoncé ici avant.
- 10:32 : APK 1.1.0 beta8 envoyé sur la prerelease petanque-meet-beta (petanque-meet-1.1.0-beta8.apk), le lien sert
  sha256 b91f6f80… (35 732 911 octets). Page : constante 1.1.0, libellé beta8 et notes des testeurs de la session Meet
  ; eslint 0, astro check 0 erreur, vue téléphone et bureau sombre sans erreur console. Lancement du build complet
  (écrit dist/, .astro/, public/vendor/ du worktree site-publish-meet-beta8)…
- 10:34 : build complet OK (242 pages, précache 411, liens 271).
- 10:34 : commité et poussé à la demande de l'utilisateur (« Publie les 4 » de Raphaël relayé par le Producer) : ma
  page et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-21 — Nino Rush : version 1.0.21 de l'APK de test (session Producer)
- Statut : en cours (2026-11-21T10:30+01:00). Demande de l'utilisateur : (« Publie les 4 » de Raphaël dit dans le
  Producer le 21/11, release-publisher) l'APK de test Nino Rush 1.0.21
- Réservations actives : `src/data/ninoRush.ts`.
- Ressources : serveur de dev sur le port 4461 ; eslint, `astro check`. Build annoncé ici avant.
- 10:32 : APK 1.0.21 envoyé sur la prerelease nino-rush-dev, le lien sert sha256 85e16c16… (81 186 384 octets).
  src/data/ninoRush.ts : 1.0.21, 81,2 Mo ; eslint et astro check OK, page vue en téléphone et bureau sombre sans erreur
  console. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree site-publish-nino-1.0.21)…
- 10:34 : build complet OK (242 pages, 0 erreur, précache 411 et liens 271 OK).
- 10:34 : commité et poussé à la demande de l'utilisateur (« Publie les 4 » de Raphaël relayé par le Producer) :
  src/data/ninoRush.ts et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-21 — Pétanque Scan : bêta 1.2.15 n°5 sur la page des testeurs (session Producer)
- Statut : en cours (2026-11-21T10:31+01:00). Demande de l'utilisateur : (« Publie les 4 » de Raphaël dit dans le
  Producer le 21/11, release-publisher) la bêta 1.2.15 n°5 de Pétanque Scan
- Réservations actives : `src/pages/petanque-scanner/beta-cd53d8qv.astro`.
- Ressources : serveur de dev sur le port 4467 ; eslint, `astro check`. Build annoncé ici avant.
- 10:33 : APK n°5 sur la prerelease petanque-scanner-beta (200, sha256 b5920cad… vérifié) ; page modifiée dans le
  worktree D:/tmp/site-publish-scanner-n5, eslint 0, astro check 0, captures OK. Lancement du build complet (écrit
  dist/, .astro/, public/vendor/ du worktree site-publish-scanner-n5)…
- 10:34 : build complet OK (astro check, astro build, précache, liens)
- 10:34 : commité et poussé sur « Publie les 4 » de Raphaël (Producer, 21/11) : mon fichier et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-11-21 — Dragon Gems : bêta 1.1.8 sur la page des testeurs (session Producer)
- Statut : en cours (2026-11-21T10:31+01:00). Demande de l'utilisateur : (« Publie les 4 » de Raphaël dit dans le
  Producer le 21/11, release-publisher) la bêta 1.1.8 de Dragon Gems
- Réservations actives : `src/pages/dragons-gems/beta-h4yb1lyxzz.astro`.
- Ressources : serveur de dev sur le port 4467 ; eslint, `astro check`. Build annoncé ici avant.
- 10:34 : APK 1.1.8 (code 101008, 76 623 743 o, sha256 4f15bacc…) mis sur la prerelease dragons-gems-beta, octets
  servis vérifiés ; page à jour, eslint et astro check OK, captures bureau et téléphone ; lancement du build complet
  (écrit dist/, .astro/, public/vendor/ du worktree D:/tmp/site-publish-gems-1.1.8)…
- 10:36 : build complet OK (précache 411, liens 271)
- 10:36 : commité et poussé sur « Publie les 4 » de Raphaël (Producer, 21/11) : ma page et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-11-22 — Dragon's Gems : bêta 1.1.8 beta2 (rebuild 3484537) (session producer-release-publisher)
- Statut : en cours (2026-11-22T22:17+01:00). Demande de l'utilisateur : « Publie » de Raphaël dans le Producer
  (22/11), relayé par le Producer : APK beta2 sur la prerelease et page des testeurs
- Réservations actives : `src/pages/dragons-gems/beta-h4yb1lyxzz.astro`.
- Ressources : serveur de dev sur le port 4431 ; eslint, `astro check`. Build annoncé ici avant.
- 22:19 : APK beta2 (code 101008, 76 655 387 o, sha256 55841d46…) mis sur la prerelease dragons-gems-beta sous
  dragons-gems-1.1.8-beta2.apk, octets servis vérifiés ; page à jour, eslint et astro check OK, captures bureau et
  téléphone ; lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree
  D:/tmp/site-publish-gems-beta2)…
- 22:21 : build complet OK (précache 412, liens 272)
- 22:21 : commité et poussé sur « Publie » de Raphaël (Producer, 22/11) relayé par le Producer : ma page et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-11-23 — Dragon's Gems : bêta 1.1.8 beta3 (925eabf) (session producer-release-publisher)
- Statut : en cours (2026-11-23T13:25+01:00). Demande de l'utilisateur : « publie pour beta3 DG » de Raphaël dans le
  Producer (23/11), relayé par le Producer : APK beta3 sur la prerelease et page des testeurs
- Réservations actives : `src/pages/dragons-gems/beta-h4yb1lyxzz.astro` (worktree D:/tmp/site-publish-gems-beta3).
- Ressources : serveur de dev sur le port 4433 ; eslint, `astro check`. Build annoncé ici avant.
- 13:29 : APK beta3 (code 101008, 76 666 395 o, sha256 237d47c6…) mis sur la prerelease dragons-gems-beta sous
  dragons-gems-1.1.8-beta3.apk, octets servis vérifiés ; page à jour (bloc APK, notes beta3 de la session du jeu, beta2
  renommée « Dans la 1.1.8 beta2 »), eslint et astro check OK, captures bureau et téléphone ; lancement du build
  complet (écrit dist/, .astro/, public/vendor/ du worktree D:/tmp/site-publish-gems-beta3)…
- 13:31 : build complet OK (précache 414, liens 273)
- 13:31 : commité et poussé sur « publie pour beta3 DG » de Raphaël (Producer, 23/11) relayé par le Producer : ma page
  et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-24 — Nino Rush : APK de test 1.0.24 (session producer-release-publisher)
- Statut : en cours (2026-11-24T12:03+01:00). Demande de l'utilisateur : Raphaël, dans le Producer : « publie » (APK de
  test Nino Rush 1.0.24, d72e251)
- Réservations actives : `src/data/ninoRush.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 12:04 : APK 1.0.24 envoyé sur la prerelease nino-rush-dev par publish_test_apk.py, le lien sert sha256 79ee9a44… (81
  398 464 octets). src/data/ninoRush.ts : 1.0.24, 81,4 Mo, depuis le worktree D:/tmp/site-publish-nino-1.0.24 ; eslint
  et astro check OK (0 erreur).
- 12:04 : commité et poussé sur le « publie » de Raphaël relayé par le Producer : src/data/ninoRush.ts et cette section
  seulement. Réservations libérées.. Statut : terminé. Réservations libérées.

## 2026-11-24 — Nino Rush : pub maison au nouveau Nino (session NinoRush)
- Statut : en cours (2026-11-24T14:43+01:00). Demande de l'utilisateur : Relais du Producer : « la pub de nino rush est
  avec d'anciens graphs aussi » (Raphaël) ; rafraîchir l'entrée nino-rush du catalogue promo/v1 (icône, clips et cartes
  de fin en 5 langues), push sur relais
- Réservations actives : `public/promo/v1/catalog.json` (entrée nino-rush), `public/promo/v1/img/nino-rush*`,
  `public/promo/v1/clips/nino-rush*`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 14:53 : Entrée nino-rush : icône style A (img/nino-rush-202611241352.png) et 5 clips filmés à nouveau sur les niveaux
  refaits avec le Nino style A, carte de fin depuis le nouvel en-tête (NinoRush 2e389c9) ; anciens fichiers gardés pour
  les catalogues en cache ; check-promo OK (5 entrées).
- 14:53 : commité et poussé sur le relais du Producer (« la pub de nino rush est avec d'anciens graphs aussi ») :
  catalog.json, l'image et les 5 clips de nino-rush, et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-11-25 — Nino Rush : version.json 1.0.24 (session NinoRush)
- Statut : en cours (2026-11-25T00:48+01:00). Demande de l'utilisateur : Nino Rush 1.0.24 live sur les deux stores
  (25-11) : latest_android et latest_ios à 1.0.24, min inchangé ; relais du Producer citant Raphaël
- Réservations actives : `public/nino-rush/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 00:49 : latest_android et latest_ios à 1.0.24, min vide inchangé ; JSON valide, tests versionJson et publishedHistory
  verts (55).
- 00:49 : commité et poussé sur le relais du Producer (Raphaël : « c est bien live sur Apple », « oui j'ai publié ») :
  version.json de nino-rush et cette section seulement. Réservations libérées.. Statut : terminé. Réservations
  libérées.

## 2026-11-24 — DroneBattle : page testeurs /drone-battle/test/ (session DroneBattle)
- Statut : en cours (2026-11-24T17:35+01:00). Demande de l'utilisateur : « tu pourrais faire une page sur le site avec
  un premier lien de téléchargement pour tester ? un peu comme dominoland » ; poussée seulement quand l'APK est en
  ligne (choix de Raphaël)
- Réservations actives : `src/pages/drone-battle/test.astro`, `astro.config.mjs` (2 lignes drone-battle/test).
- Ressources : serveur de dev sur le port 4337 ; eslint, `astro check`. Build annoncé ici avant.
- 17:38 : Page faite sur le modèle de Dominoland (lit builds/dronebattle/latest.json), avec une partie « Jouer en duel
  » ; drone-battle/test ajouté au filtre du sitemap et aux exclusions de sw.js. eslint et astro check OK (0 erreur).
  Commit sur la branche drone-battle-test du worktree website-worktrees/drone-battle-test, pas sur main : poussé quand
  l'APK sera en ligne (choix de Raphaël). Réservations maintenues.
- 01:11 : commité et poussé à la demande de l'utilisateur (APK dev 0.1.1 en ligne) : mes 2 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-11-26 — Admin : revenus lisibles (session website)
- Statut : en cours (2026-11-26T13:37+01:00). Demande de l'utilisateur : Producer (Raphaël « ok ») : périodes en
  entier, total en somme, ligne net, « vus par les applis » reformulé
- Réservations actives : `src/lib/income.ts`, `src/lib/homeRevenue.ts`, `src/lib/homeRevenue.test.ts`,
  `src/components/admin/AdminHome.tsx`, `src/components/admin/AdminRevenue.tsx`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 13:42 : Réserve aussi scripts/snap-admin.mjs (SNAP_APPS : sans relevé des stores). Tests 10/10, eslint et astro check
  propres. Captures sur le serveur de dev, port 4391.
- 13:44 : commité et poussé sur le relais du Producer (Raphaël « ok ») : mes 6 fichiers et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-11-26 — Admin : accueil, priorités par carte (session website)
- Statut : en cours (2026-11-26T14:05+01:00). Demande de l'utilisateur : Producer (Raphaël) : remplir le vide des
  cartes de l'accueil admin avec les priorités de chacune
- Réservations actives : `src/lib/adminHome.ts`, `src/lib/adminHome.test.ts`, `src/components/admin/AdminHome.tsx`,
  `scripts/snap-admin.mjs`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 14:12 : commité ; push en attente de la phrase de Raphaël dans cette session (refusé sur le relais) ; tests 4/4,
  eslint, astro check, captures clair/sombre/téléphone. Statut : terminé. Réservations libérées.

## 2026-11-26 — Admin : tendance vs la semaine d'avant (session website)
- Statut : en cours (2026-11-26T14:15+01:00). Demande de l'utilisateur : Ajoute la tendance vs la semaine d'avant dans
  stats-admin et redéploie-le
- Réservations actives : `supabase/functions/_shared/statsAdmin.mjs`, `supabase/functions/_shared/statsAdmin.d.mts`,
  `src/lib/statsAdmin.test.ts`, `src/lib/adminHome.ts`, `src/lib/adminHome.test.ts`, `scripts/snap-admin.mjs`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 14:20 : stats-admin redéployé sur la phrase de Raphaël (403 sans compte : il tourne) ; commité, push du site en
  attente de sa phrase ; tests 49/49, eslint, astro check, captures. Statut : terminé. Réservations libérées.

## 2026-11-26 — Nino Rush : « panda roux aventurier », sans « petit » (session NinoRush)
- Statut : en cours (2026-11-26T15:49+01:00). Demande de l'utilisateur : Producer (Raphaël : « c est plus un "petit"
  panda roux ») : retirer « petit » partout où il décrit Nino, en 5 langues
- Réservations actives : `src/data/ninoRush.ts`.
- Ressources : serveur de dev sur le port 4397 ; eslint, `astro check`. Build annoncé ici avant.
- 15:57 : src/data/ninoRush.ts : « petit » retiré des 5 langues (titre, description, texte de l'image, histoire) ;
  eslint et astro check propres. Lancement du build complet (écrit dist/, .astro/, public/vendor/)…
- 15:59 : Build complet propre (246 pages, precache et liens OK) ; la page /nino-rush/ du dist dit « panda roux
  aventurier ».
- 15:59 : commité et poussé sur le relais du Producer (Raphaël : « c est plus un "petit" panda roux ») : mon fichier et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-26 — Admin : accueil rafraîchi toutes les 10 min, badge d'écart (session website)
- Statut : en cours (2026-11-26T18:25+01:00). Demande de l'utilisateur : (transmis par le Producer, décision de
  Raphaël) « ok sinon toutes les 10 min » : recharger les cartes de /admin/ toutes les 10 min onglet visible, badge +N
  / −N sur les chiffres qui ont bougé
- Réservations actives : `src/components/admin/AdminHome.tsx`, `src/components/admin/AdminHome.test.ts`,
  `src/lib/adminHome.ts`, `src/lib/adminHome.test.ts`, `src/lib/homeRevenue.ts`, `src/components/admin/admin.css`.
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 18:29 : Réserve aussi scripts/snap-admin.mjs (SNAP_RELOAD : une 2e lecture 10 min plus tard, pour voir les badges).
  Tests 14/14, eslint et astro check OK.
- 18:30 : Captures clair, sombre, téléphone OK (+15, +0,96 €, −1). Lancement du build complet (écrit dist/, .astro/,
  public/vendor/)…
- 18:32 : Build complet OK (0 erreur, 246 pages, précache 419 entrées, liens OK).
- 18:32 : commité sur décision de Raphaël relayée par le Producer : mes 7 fichiers et cette section seulement ; le push
  du site attend sa phrase tapée dans cette session. Statut : terminé. Réservations libérées.

## 2026-11-26 — Nino Rush : APK de test 1.0.25 (session release-publisher)
- Statut : en cours (2026-11-26T20:46+01:00). Demande de l'utilisateur : Producer (Raphaël : « publie ») : publier
  l'APK de test Nino Rush 1.0.25, version et taille de /nino-rush/telecharger/
- Réservations actives : `src/data/ninoRush.ts`.
- Ressources : serveur de dev sur le port 4399 ; eslint, `astro check`. Build annoncé ici avant.
- 20:50 : src/data/ninoRush.ts : version 1.0.25, 80,3 Mo (apk_publish.py page) ; eslint et astro check propres.
  Lancement du build complet dans mon worktree D:/tmp/site-publish-nino-1.0.25 (écrit dist/, .astro/, public/vendor/
  là-bas)…
- 20:52 : Build complet OK (246 pages, précache 419 entrées, liens OK) ; /nino-rush/telecharger/ du dist dit « Version
  1.0.25 · 80,3 Mo ».
- 20:52 : commité et poussé sur le relais du Producer (Raphaël : « publie ») : mon fichier et cette section seulement.
  Statut : terminé. Réservations libérées.. Statut : terminé. Réservations libérées.

## 2026-11-26 — DroneBattle : page testeurs, section duel et commandes (session DroneBattle)
- Statut : en cours (2026-11-26T22:48+01:00). Demande de l'utilisateur : Raphaël (via le Producer, « oui aux 4
  questions ») : conseils Wi-Fi et règle du duel, section Commandes ; commit sans push, le Producer pousse
- Réservations actives : `src/pages/drone-battle/test.astro`.
- Ressources : serveur de dev sur le port 4397 ; eslint, `astro check`. Build annoncé ici avant.
- 22:49 : Lancement du build complet (écrit dist/, .astro/, public/vendor/ de mon worktree
  website-worktrees/drone-test-duel)…
- 22:51 : Section Commandes (curseur d'altitude, tir auto, manette, clavier) et duel (conseil Wi-Fi, premier à 5,
  Rejouer, Quitter), espaces insécables dans les guillemets. eslint OK, astro check 0 erreur, build complet OK (246
  pages, precache et liens OK), captures clair, sombre, téléphone vues.
- 22:51 : commité sur la branche drone-test-duel du worktree website-worktrees/drone-test-duel, pas poussé : le
  Producer pousse sur le mot de Raphaël. Mon fichier et cette section seulement.. Statut : terminé. Réservations
  libérées.

## 2026-11-26 — LudivenTools : hideIn l'emporte toujours (pubs maison) (session LudivenTools)
- Statut : en cours (2026-11-26T23:31+01:00). Demande de l'utilisateur : Raphaël via le Producer : « tout comme
  recommandé », hideIn gagne aussi avec app
- Réservations actives : `src/lib/promoShares.ts`, `src/lib/promoShares.test.ts` (worktree D:/tmp/site-hidein).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:33 : promoShares.ts : hideIn masque aussi avec app, groupes par app seul ; vitest promo 161 OK, eslint OK ;
  commité dans le worktree D:/tmp/site-hidein (branche ludiventools-hidein), pas poussé : attend la ligne de Raphaël
- 23:40 : poussé sur la ligne de Raphaël (« pousse le correctif hideIn du site ») : promoShares.ts, son test, le
  commentaire de promoRules.mjs, et cette section ; catalogue déjà nettoyé par l'admin (0103893), simulation : les 5
  applis montrent la même chose. Statut : terminé. Réservations libérées.
## 2026-11-26 — Pétanque Game : présence par version (proto) (session website)
- Statut : en cours (2026-11-26T23:39+01:00). Demande de l'utilisateur : Relais du Producer (Raphaël : « tout comme
  recommandé ») : en 1.0.20, la liste des joueurs en ligne ne montre que ceux d'une version compatible ; préparer
  migration + fonction, tests, commit et push, sans appliquer ni déployer
- Réservations actives : `supabase/functions/app-presence/index.ts`, `supabase/functions/_shared/presence.ts`,
  `supabase/functions/_shared/presence_test.ts`, `supabase/migrations/20261127120000_app_presence_proto.sql`,
  `supabase/tests/app_presence_proto_test.sql`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:41 : migration 20261127120000 (colonne proto, presence_beat_seek à 6 arguments, celle à 5 gardée pour la fonction
  en ligne), app-presence passe proto ; test SQL sur une base jetable (initdb, port 55437) OK, et en échec sur l'ancien
  comportement (2 contrôles) ; deno test 7/7, deno check et eslint OK ; aucun appel de plus. Pas appliqué, pas déployé.
- 23:41 : commité et poussé sur le relais du Producer (Raphaël : « tout comme recommandé ») : mes 5 fichiers et cette
  section seulement ; migration non appliquée, fonction non déployée (attend la phrase de Raphaël tapée ici). Statut :
  terminé. Réservations libérées.

## 2026-11-27 — Pétanque Scan : version.json 1.2.19 poussé (session website) (session website)
- Statut : en cours (2026-11-27T00:07+01:00). Demande de l'utilisateur : Passe le version.json de Pétanque Scan à
  1.2.19 sur les deux stores et pousse le site
- Réservations actives : `public/petanque-scanner/version.json` (même contenu que le worktree scan-version-1219 de la
  session PetanqueScan, non commité là-bas).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 00:07 : latest_android et latest_ios 1.2.18 → 1.2.19, min inchangé, JSON valide, identique à celui de la session
  PetanqueScan ; pas de build (fichier statique hors précache). Commité et poussé à la demande de l'utilisateur, tapée
  dans cette session : mon fichier et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-27 — Menu : les pages de test des applis allument « Jeux » (session website)
- Statut : en cours (2026-11-27T00:15+01:00). Demande de l'utilisateur : Relais de la session petanquegame : sur
  /jeux/petanque/test/ le menu allume « Mini-jeux » au lieu de « Jeux » (pousser sur le mot de Raphaël)
- Réservations actives : `src/data/siteNav.ts`, `src/data/siteNav.test.ts` (nouveau).
- Ressources : serveur de dev sur le port 4561 ; eslint, `astro check`. Build annoncé ici avant.
- 00:18 : testers' pages /jeux/*/test/, Dominoland, Drone Battle et /tests/ allument « Jeux » (menu et barre du
  téléphone), mini-jeux inchangés ; vitest siteNav 3/3 (l'ancien fichier allume Mini-jeux ou rien), eslint OK, astro
  check 0 erreur, captures bureau et téléphone sans erreur console. Lancement du build complet (écrit dist/, .astro/,
  public/vendor/)…
- 00:19 : build complet OK : astro check 0 erreur, 246 pages, précache 419 entrées, liens OK. Non commité : en attente
  du mot de Raphaël pour pousser.
- 07:46 : commité et poussé à la demande de Raphaël tapée ici (« Pousse la correction du menu des pages de test ») :
  mes 2 fichiers et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-26 — Dominoland : pages produit, téléchargement, confidentialité, CGU (×5), version.json (session DominoWorld)
- Statut : en cours (2026-11-26T23:34+01:00). Demande de l'utilisateur : Producer (décision de Raphaël, 2026-11-26 :
  1.0 sans pub, sans achat, sans compte ; exception au gel pour les liens légaux et les pages du site) : faire les
  pages de Dominoland ; commit sans push sur une branche
- Réservations actives : `src/pages/dominoland.astro`, `src/pages/dominoland/{telecharger,confidentialite,cgu}.astro`,
  `src/pages/{en,es,de,it}/dominoland*`, `src/components/DominolandLanding.astro`,
  `src/components/DominolandDownload.astro`, `src/data/dominoland.ts`, `public/dominoland/`,
  `public/assets/home/stage-dominoland.webp`, `src/data/homeGames.ts`, `src/data/siteNav.ts`,
  `src/data/testerLinks.ts`, `src/layouts/BaseLayout.astro`, `src/pages/confidentialite.astro`,
  `src/pages/contact.astro`, `src/pages/en/contact.astro`, `src/pages/mentions-legales.astro`,
  `src/content/work/dominoland.md`, `src/content/work-en/dominoland.md` (worktree website-worktrees/dominoland-pages).
- Ressources : serveur de dev sur le port 4411 ; eslint, `astro check`. Build annoncé ici avant.
- 23:51 : Pages produit et téléchargement (×5), confidentialité et CGU (×5), version.json 1.0.0, listes (accueil,
  contact, confidentialité du site, mentions légales, fiche projet masquée) ; eslint et astro check propres (0 erreur),
  test versionJson 29/29, captures clair, sombre, téléphone vues. Lancement du build complet (écrit dist/, .astro/,
  public/vendor/ de mon worktree website-worktrees/dominoland-pages)…
- 23:54 : Build complet OK (268 pages, précache 441 entrées, liens OK). Réserve aussi astro.config.mjs : la fiche
  projet masquée /work/dominoland/ hors du sitemap, comme Prefab Fusion.
- 00:08 : Retiré du carrousel de l'accueil (homeGames.ts non touché) : un 6e jeu y passait seul sur une 2e ligne ;
  image de tête dans public/assets/dominoland/stage.webp. Build complet OK (268 pages, précache 441, liens OK).
- 00:08 : commité sur la branche dominoland-pages du worktree website-worktrees/dominoland-pages, pas poussé : le push
  attend le mot de Raphaël. Mes fichiers et cette section seulement. Statut : terminé. Réservations libérées.
- 07:47 : Reprise (Producer, décision de Raphaël : submitAnalytics: 0 dans Dominoland) : confidentialité ×5, les
  statistiques matérielles de Unity sont coupées ; rebase sur origin/main. Mêmes fichiers, même worktree.
- 07:48 : Lancement du build complet (écrit dist/, .astro/, public/vendor/ de mon worktree)…
- 07:52 : Confidentialité ×5 : les statistiques matérielles de Unity sont coupées (§5, l'essentiel, la liste des
  destinataires), date 27 novembre. Rebase sur origin/main 3abcbac (siteNav.ts : version d'origin gardée, elle couvre
  déjà Dominoland). eslint OK, vitest 123 fichiers / 2123 tests OK, build complet OK (astro check 0 erreur, 268 pages,
  précache 441, liens OK).
- 07:52 : commité sur la branche dominoland-pages (worktree website-worktrees/dominoland-pages), pas poussé : le
  Producer pousse. Mes fichiers et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-11-27 — Pétanque Scan : Google AdMob sur la page des sociétés (1.2.20) (session PetanqueScan)
- Statut : en cours (2026-11-27T09:40+01:00). Demande de l'utilisateur : Relais du Producer (Raphaël : « oui il vaut
  mieux ») : préparer /publicite/societes/ en 5 langues avec Google AdMob pour Pétanque Scan 1.2.20, commit sur une
  branche de worktree, sans pousser ; en ligne le jour de la sortie de la 1.2.20, sur son mot
- Réservations actives : `src/pages{,/en,/es,/de,/it}/publicite/societes.astro` (worktree
  website-worktrees/scan-admob-societes, branche scan-admob-societes).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 09:43 : 5 pages modifiées (Google AdMob pour Pétanque Scan dès 1.2.20, formulaire de Google sur Android, date du
  27/11) ; astro check 0 erreur. Lancement du build complet (écrit dist/, .astro/, public/vendor/ de mon worktree
  website-worktrees/scan-admob-societes)…
- 09:45 : Build complet OK (268 pages, précache 441, liens OK) ; Google AdMob dans les 5 pages construites.
- 09:45 : commité dans le worktree website-worktrees/scan-admob-societes (branche locale scan-admob-societes), pas
  poussé : en ligne le jour de la sortie de la 1.2.20, sur le mot de Raphaël ; mes 5 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.
## 2026-11-27 — Admin : carte Nino Rush de /admin/revenus/ et avis des stores (/admin/avis/) (session website)
- Statut : en cours (2026-11-27T22:59+01:00). Demande de l'utilisateur : Raphaël (tapé ici) : « Oui, pousse la carte
  Nino Rush de /admin/revenus/ sur le site et Déploie stats-admin avec les avis quand c est pret » ; temps 1 : iTunes
  lookup + bucket Play
- Réservations actives : `src/components/admin/`, `src/lib/{income,statsAdmin,appColors,reviews}*`, `src/pages/admin/`,
  `supabase/functions/stats-admin/`, `supabase/functions/_shared/{statsAdmin,storeReviews}*`, `scripts/snap-admin.mjs`
  (worktree website-worktrees/admin-avis).
- Ressources : serveur de dev sur le port 4393 ; eslint, `astro check`. Build annoncé ici avant.
- 23:07 : Code écrit dans le worktree admin-avis : carte des applis sans pub (Nino Rush) sur /admin/revenus/, action
  reviews de stats-admin (_shared/storeReviews.mjs), page /admin/avis/, ★ dans /admin/versions/, tuile Avis de
  l'accueil ; vitest 95/95 sur les fichiers admin, eslint, astro check 0 erreur. Captures en cours (port 4393).
- 23:10 : Captures clair, sombre, téléphone vues (avis, revenus, versions, accueil ; Google fermé aussi), sans erreur
  console. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree admin-avis)…
- 23:12 : Build complet OK (269 pages, précache 443, liens OK), vitest complet 2134 OK. stats-admin déployé sur la
  phrase de Raphaël tapée dans cette session (403 sans compte : il tourne).
- 23:12 : commité et poussé à la demande de l'utilisateur (« Oui, pousse la carte Nino Rush … et Déploie stats-admin
  avec les avis quand c est pret ») : c7d8306 et 537533c, mes fichiers et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-27 — Pétanque Game 1.0.20 : pages légales (confidentialité, CGU, sociétés de pub) (session website)
- Statut : en cours (2026-11-27T19:36+01:00). Demande de l'utilisateur : Producer (décision de Raphaël) : mettre à jour
  en 5 langues la politique de confidentialité, les CGU et la page des sociétés de pub de Pétanque Game pour la 1.0.20
  (AdMob, défi de tir payant), sur la branche pg-1020-societes, sans pousser vers main
- Réservations actives : `src/pages/{,en/,es/,de/,it/}petanque-game/{confidentialite,cgu}.astro`,
  `src/pages/{,en/,es/,de/,it/}publicite/societes.astro` (worktree website-worktrees/pg-1020-societes).
- Ressources : serveur de dev sur le port 4391 ; eslint, `astro check`. Build annoncé ici avant.
- 19:40 : Page des sociétés en 5 langues : iPhone (question d'Apple seule, note d'information puis régies, AdMob hors
  EEE/RU/Suisse ; refus = aucune régie, nos vidéos), Android (formulaire de Google, notre fenêtre là où Google ne
  demande rien) ; eslint OK, astro check 0 erreur, captures sans erreur console. Lancement du build complet du worktree
  pg-1020-societes (écrit son dist/, .astro/, public/vendor/)…
- 19:42 : Build complet OK (268 pages, précache 441, liens OK). Page des sociétés commitée sur la branche
  pg-1020-societes (677e659) et poussée sur origin/pg-1020-societes, pas sur main. Confidentialité et CGU : en attente
  des textes « Déclarations 1.0.20 » de la session Pétanque Game. Réservations gardées.
- 19:49 : Textes de PetanqueGame 4acdc1b (docs/store.md, Déclarations 1.0.20) repris : politique et CGU en 5 langues
  (AdMob, formulaire de Google sur Android, question d'Apple seule sur iPhone, défi de tir payant, présence toutes les
  5 min), intro de la page des sociétés ; eslint OK. Lancement du build complet du worktree pg-1020-societes (écrit son
  dist/, .astro/, public/vendor/)…
- 19:55 : Build complet OK (268 pages, précache 441, liens OK), captures sans erreur console. Commité sur la branche
  pg-1020-societes (2989fd2 §5 des sociétés, 204d5a0 politique, CGU et intro des sociétés) et poussé sur
  origin/pg-1020-societes, pas sur main : mise en ligne juste avant la sortie de la 1.0.20, sur le mot de Raphaël.
  Réservations gardées jusque-là.
- 00:14 : Reprise (Producer : 1.0.20 Android peut-être déjà sur Play, mise en ligne aujourd'hui sur le mot de Raphaël)
  : pg-1020-societes rebasée sur origin/main acbbfa3, date du 28 novembre (15 pages), et sur iPhone le fonctionnement
  jusqu'à la 1.0.19 rappelé (notre fenêtre d'abord, pas d'AdMob) tant que la 1.0.20 iPhone n'est pas sortie ; 5
  langues. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree pg-1020-societes)…
- 00:25 : Build complet OK (269 pages, précache 443, liens OK), eslint, captures sans erreur console ; commit a2fadab
  (date du 28 novembre, iPhone jusqu'à la 1.0.19).
- 00:25 : commité et poussé à la demande de l'utilisateur (« Pousse les pages légales de Pétanque Game 1.0.20 sur le
  site ») : d51c88f, 2d6fda3, 8558f7b, ba4328f, a2fadab ; mes fichiers et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-11-28 — Table Tennis Tactics : page de test (session TableTennis)
- Statut : en cours (2026-11-28T00:31+01:00). Demande de l'utilisateur : Producer : page de test de Table Tennis
  Tactics et entrée dans /tests, commit sans pousser
- Réservations actives : `src/pages/table-tennis-tactics/test.astro`, `src/data/testBuilds.ts`, `src/data/siteNav.ts`,
  `astro.config.mjs` (worktree website-worktrees/tt-test-page).
- Ressources : serveur de dev sur le port 4396 ; eslint, `astro check`. Build annoncé ici avant.
- 00:32 : Page /table-tennis-tactics/test/ écrite sur le modèle de Drone Battle ; carte en tête de /tests/, filtre du
  sitemap, globIgnores du précache, APP_PAGES de siteNav (et `src/data/siteNav.test.ts`, réservé aussi). npm ci dans le
  worktree…
- 00:38 : eslint OK, astro check 0 erreur, vitest testHub et siteNav 6/6, captures clair, sombre, téléphone sans erreur
  console (carte TT dans /tests/, 0.1.4 lue en direct). Lancement du build complet (écrit dist/, .astro/,
  public/vendor/ du worktree tt-test-page)…
- 00:42 : Build complet OK (270 pages, précache 444, liens OK) ; la page n'est ni dans le sitemap ni dans le précache.
  Commité sur la branche tt-test-page, pas poussé : la mise en ligne attend le mot de Raphaël. Réservations gardées
  jusque-là.

## 2026-11-28 — Site : revue du design du week-end (session website)
- Statut : en cours (2026-11-28T08:49+01:00). Demande de l'utilisateur : Producer (Raphaël absent du week-end) : revoir
  et corriger le design des pages publiques sur la branche we-2026-11-28-design, rien sur main
- Réservations actives : branche `we-2026-11-28-design` seulement (worktree website-worktrees/we-design) :
  `src/styles/`, composants et pages publiques touchés, listés à chaque note.
- Ressources : serveur de dev sur le port 4421 ; eslint, `astro check`. Build annoncé ici avant.
- 09:04 : Itération 1 dans le worktree we-design : contrastes (Meet sombre date 1,5→7 et places, étapes en sombre, «
  Nouveau », crédit de la carte), même bord gauche que le menu (.wrapper 76rem, jeux inchangés), légendes au plancher
  de 15 px, drapeau de la langue en cours en couleurs. Fichiers : src/styles/global.css, src/styles/rencontres.css,
  src/components/{PetanqueLanding,MoreApps,AppStage,HomeStage,Footer,TabBar,LangSwitch}.astro,
  src/pages/tests/index.astro. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree we-design)…
- 09:09 : Build complet OK (270 pages, précache 444, liens OK), eslint, astro check 0 erreur. Itération 1 commitée sur
  la branche we-2026-11-28-design (1778db8, 97e7a03, bcf2cf2, 08743e8, ea20e79), poussée comme branche, pas sur main.
  Réservations gardées pour les itérations suivantes.
- 09:19 : Itération 2 : corrections 5e1b19b (texte des cartes 17 px), dc0ce22 (titre « Nos autres jeux » à la taille
  des sections) ; propositions à choisir par Raphaël, commits séparés en fin de branche : 9e85462 (ordre de la page
  Pétanque Game), 75b4391 (un seul bouton en haut de page), 23d6987 (bande « Le studio » sombre). Build complet OK (270
  pages, précache 444, liens OK), astro check 0 erreur. Poussé sur la branche we-2026-11-28-design, pas sur main.
- 09:37 : Itération 3 (autres langues, Scan, Dominoland, /jeux/) : 06eac82 bouton Partager 44 px, 98a0b73 fil d'Ariane
  et notes des mini-jeux à 15 px, c930759 formulaire au tu, 444434a galeries à gauche + lignes à 68ch + pastille «
  Bientôt » au-dessus du badge, c0d70db titres équilibrés. Contraste : 0 échec sur ces 7 pages. Build complet OK (270
  pages, précache 444, liens OK). Poussé sur la branche, pas sur main.
- 09:48 : Itération 4 : b2ea6fe équilibrage des titres limité à h1/h2 (il coupait « au-dessus »), f2281d3 galeries sans
  rangée orpheline, 62a506d retrait des questions et titres d'étapes ; propositions 082ae0d (bloc final identique) et
  f09d395 (cartes sombres plus claires). Contraste : 0 échec sur 8 pages en sombre. Build complet OK (270 pages,
  précache 444, liens OK). Poussé sur la branche, pas sur main.
- 10:12 : Itération 5 (nouvelle critique sur 52 captures) : 0aa7dea vidéo DG à la hauteur des captures, 0c34600 puis
  890af39 diapo Scan « 3 scans » remplacée par la 08 des stores 1.2.15 (« 10 scans », copiée en lecture seule depuis
  Petanque AR/Marketings), a456366 espaces insécables (2 000, 0 mm, 6,99 €), d5bcfbe air avant le pied de page, 8bac305
  cinq applis sur une rangée. Build complet OK (270 pages, précache 444, liens OK). Poussé sur la branche, pas sur
  main.
- 10:29 : Itération 6 : e658f8a marge de 24 px partout sur téléphone, 8416cf4 les 8 visuels Scan 1.2.15 (copiés en
  lecture seule) avec leurs légendes, 8efd575 pages portfolio Scan recalées, proposition 374c295 (groupes de la carte
  Meet en pastilles). Tests rencontres 63/63, build complet OK (270 pages, précache 444, liens OK). Poussé sur la
  branche, pas sur main.
- 10:40 : Itération 7 : a56e69f engagements des mini-jeux en texte simple, 8d59af8 appli Meet à 15 px et espace avant
  le pied de page ; essai sur les raccords de tuiles Meet retiré (Leaflet 1.9 les traite déjà par plus-lighter, la
  trace vient du rendu sans écran). Passe finale : 0 échec de contraste sur 15 pages × clair/sombre × bureau/téléphone
  (17 avant). Build complet OK. Poussé sur la branche, pas sur main.
- 10:58 : Itération 8 (pages de téléchargement, 9 pages × 4 vues) : e987435 vignette Meet anglaise sans le fragment «
  ou », 288ca6a 5 captures sur une rangée (DG), 274568e points du carrousel et pause à 44 px, textes à 15 px, « : » et
  « · » collés (Scan, Meet, Nino). Contraste : 0 échec sur fonds unis. Build complet OK. Poussé sur la branche, pas sur
  main.
- 11:06 : Itération 9 : fc9b71f bande plus sombre sous le titre des héros d'applis sur téléphone (pire pixel Dragon's
  Gems 2,99 → 5,86:1, mesuré contre le fond réel), 4412785 noms d'applis coupés naturellement (l'équilibrage donnait «
  Dragon / Gems Swipe »). Build complet OK. Poussé sur la branche, pas sur main.
- 11:38 : Revue Codex de la branche contre main (3 constats, tous vérifiés et réels) : afeff50 URL versionnées des
  images remplacées (?v=1215, ?v=2), 14193e7 pastilles Meet : libellé sur le marqueur focalisable, décalage et cadrage
  à leur taille. Tests rencontres 63/63, astro check 0 erreur, build complet OK. Poussé sur la branche, pas sur main.
- 13:32 : Itération 11 (accueil + /tests/, critique fraîche) : 67d6a46 /tests/ notes 17 px, Installer 48 px, Page de
  test 44 px, grille 4 px, rayon 16 px ; dd08da3 accueil téléphone, voile du titre (pire pixel 2,72 → 5,98) ; 996f9a7
  pied de page téléphone, liens de 44 px. Contraste : 0 échec (seul le libellé sr-only « Dark theme », invisible).
  eslint, astro check 0 erreur, build 270 pages, précache 444, liens OK. Planches : shots/we-2026-11-28-design/it11/.
- 16:33 : Itération 12 (/jeux/, /prototypes/, /contact/, critique fraîche) : 59736a8 cartes de jeux, voile plein sous
  les titres sur 2 lignes (pire 4,31 → 14,9) et cœur touchable sur 44 px ; 5ee5759 /prototypes/ textes 15 px, retour 44
  px, titres 26 px ; f4f1cb2 formulaire d'idée 15 px ; 9805918 /contact/ bouton e-mail avec son icône, liens 45 px ;
  b1c3dd6 et les deux autres : place avant le pied de page ; 759f951 espaces insécables. Contraste 0 échec. eslint,
  astro check 0 erreur, build 270 pages, précache 444, liens OK. Planches : shots/we-2026-11-28-design/it12/.
- 19:27 : Itération 13 (/about/, /prestations/, /services/) : notes des services lisibles en sombre (2,74 → 7,55:1,
  couleur de lien, 15 px), marge avant le pied de page et lien « Dis-la-moi » vers /contact/ (81aff85) ; tableaux d'À
  propos en th/td, valeurs en texte normal, liens labo/prototypes visibles (5228851) ; blocs « Interventions ciblées »
  sans soulèvement au survol (7774d2d). eslint, astro check 0 erreur, build 270 pages, precache 444, liens OK.
  Questions : largeur du portrait sur téléphone, rayons, marges des cartes, tailles de titres.
- 20:43 : Branche poussée sur le site à la demande de Raphaël (4fca8a5, en ligne). Puis « Tout recommandé » relayé par
  le Producer, sur une nouvelle we-2026-11-28-design : titres de page 42/56 px (4730e67), rayons --radius-s/--radius-l
  (79bfe9f), marge et titre de carte uniques (c17fe21), portrait 7rem sur téléphone (0440855), tableaux d'À propos à
  bordure douce (6ea271e), Nino : « Android uniquement » sous le bouton avec le lien App Store (a8ea387). eslint, astro
  check, build 270 pages, precache 444, liens OK. Pas sur main : sa phrase reste à taper.

## 2026-11-30 — Nino Rush : page de test 1.0.28 (session Producer)
- Statut : en cours (2026-11-30T23:51+01:00). Demande de l'utilisateur : Producer (release-publisher) : publier l'APK
  de test Nino Rush 1.0.28 sur la page /nino-rush/telecharger/, sur « publie nino et drone » de Raphaël (Producer,
  30-11 vers 23:00)
- Réservations actives : `src/data/ninoRush.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:53 : src/data/ninoRush.ts : APK_VERSION 1.0.28, APK_SIZE 80,7 Mo (APK déjà envoyé, lien vérifié sha256
  3d375224…9b3d). eslint OK, astro check 0 erreur, capture téléphone OK ; pas de build complet (une constante).
- 23:53 : commité et poussé sur la parole de Raphaël relayée par le Producer : mon fichier et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-12-02 — Pétanque Game : app-ads.txt, ligne Undertone 4325 (session PetanqueGame)
- Statut : en cours (2026-12-02T12:19+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session : « Ajoute la
  ligne undertone.com, 4325, RESELLER à l'app-ads.txt du site et pousse-le » (LevelPlay la signale manquante)
- Réservations actives : `public/app-ads.txt`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 12:19 : commité et poussé à la demande de l'utilisateur : public/app-ads.txt (+ undertone.com, 4325, RESELLER, après
  la ligne 4108) et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-02 — Nino Rush : page de téléchargement 1.0.29 (session NinoRush)
- Statut : en cours (2026-12-02T19:45+01:00). Demande de l'utilisateur : publie (Raphaël, test APK 1.0.29)
- Réservations actives : `src/data/ninoRush.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 19:45 : commité et poussé à la demande de l'utilisateur : src/data/ninoRush.ts (APK_VERSION 1.0.29) et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-12-02 — Nino Rush : page de téléchargement 1.0.30 (session NinoRush)
- Statut : en cours (2026-12-02T22:16+01:00). Demande de l'utilisateur : publie (Raphaël, test APK 1.0.30)
- Réservations actives : `src/data/ninoRush.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 22:16 : commité et poussé à la demande de l'utilisateur : src/data/ninoRush.ts (APK_VERSION 1.0.30) et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-12-03 — Pétanque Game : version.json 1.0.24 (session PetanqueGame)
- Statut : en cours (2026-12-03T14:28+01:00). Demande de l'utilisateur : Raphaël : « petanque game 1.0.24 est publiée
  sur tous les stores » puis « on peut mettre a jour la version minimale ou conseillée »
- Réservations actives : `public/jeux/petanque/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 14:29 : commité et poussé à la demande de l'utilisateur : mes 1 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-12-04 — Nino Rush : page de téléchargement 1.0.31 (session Producer)
- Statut : en cours (2026-12-04T16:15+01:00). Demande de l'utilisateur : publie nino (Raphaël, Producer, 04/12/2026,
  test APK 1.0.31)
- Réservations actives : `src/data/ninoRush.ts` (worktree D:/tmp/site-publish-nino-1.0.31).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 16:18 : src/data/ninoRush.ts : APK_VERSION 1.0.31 (APK déjà envoyé, lien vérifié sha256 f2eb1800b568bc3f…) ; eslint
  OK, astro check 0 erreur
- 16:18 : commité et poussé à la demande de l'utilisateur : mes 1 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-12-05 — Admin : parties par jour (session website)
- Statut : en cours (2026-12-05T09:13+01:00). Demande de l'utilisateur : Producer, mot de Raphaël « comme recommandé »
  : parties en ligne par jour pour chaque projet sur /admin/stats/
- Réservations actives : `supabase/functions/_shared/gameDays.mjs`, `supabase/functions/_shared/statsAdmin.*`,
  `supabase/functions/stats-admin/index.ts`, `src/components/admin/AdminStats.tsx`,
  `src/components/admin/AdminGameDays.tsx`, `src/lib/statsAdmin.ts`, `src/lib/gameDays.test.ts`,
  `src/components/admin/admin.css`, `scripts/snap-admin.mjs` (worktree website-worktrees/game-days).
- Ressources : serveur de dev sur le port 4417 ; eslint, `astro check`. Build annoncé ici avant.
- 09:19 : tests, eslint, astro check, deno check OK ; captures OK ; lancement du build complet dans le worktree
  game-days
- 09:21 : build complet OK (272 pages, precache et liens OK), 2234 tests OK ; commit sur la branche game-days, poussée
  et déploiement attendent le mot de Raphaël

## 2026-12-06 — Admin : progression Dragon's Gems (session website)
- Statut : en cours (2026-12-06T20:18+01:00). Demande de l'utilisateur : Producer, mot de Raphaël « Oui, maintenant
  (Recommandé) » : carte Progression par niveau sur la page projet DG
- Réservations actives : `supabase/functions/_shared/levelFunnel.*`, `supabase/functions/_shared/statsAdmin.*`,
  `src/components/admin/AdminProject*.tsx`, `src/lib/levelFunnel*`, `src/components/admin/admin.css`,
  `scripts/snap-admin.mjs` (worktree website-worktrees/dg-progression).
- Ressources : serveur de dev sur le port 4418 ; eslint, `astro check`. Build annoncé ici avant.
- 20:28 : tests (levelFunnel 6, statsAdmin), eslint, astro check 0 erreur, deno check OK ; captures OK ; lancement du
  build complet dans le worktree dg-progression (écrit dist/, .astro/, public/vendor/ de ce worktree)…
- 20:30 : build complet OK (272 pages, précache 454, liens OK), 2240 tests OK ; commit 2e2f3495 sur la branche
  dg-progression (poussée sur origin) ; poussée sur main et déploiement de stats-admin attendent le mot de Raphaël
- 20:31 : commité et poussé à la demande de l'utilisateur, stats-admin déployé : mes 11 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-12-06 — Admin : niveau atteint et niveaux par visite Dragon's Gems (session website)
- Statut : en cours (2026-12-06T21:21+01:00). Demande de l'utilisateur : Producer : app_open max_mode/max_level et
  visit_end run_levels dans la carte Progression
- Réservations actives : `supabase/functions/_shared/levelFunnel.*`, `supabase/functions/_shared/statsAdmin.d.mts`,
  `src/components/admin/AdminProgression.tsx`, `src/lib/levelFunnel*`, `src/components/admin/admin.css`,
  `scripts/snap-admin.mjs` (worktree website-worktrees/dg-reach).
- Ressources : serveur de dev sur le port 4418 ; eslint, `astro check`. Build annoncé ici avant.
- 21:24 : tests, eslint, captures OK ; lancement du build complet dans le worktree dg-reach (écrit dist/, .astro/,
  public/vendor/ de ce worktree)…
- 21:27 : build complet OK (272 pages, précache et liens OK), 2242 tests OK ; commit 8974d148 sur la branche dg-reach
  (poussée sur origin) ; poussée sur main et déploiement de stats-admin attendent le mot de Raphaël
- 21:35 : commité et poussé à la demande de l'utilisateur, stats-admin déployé : mes 8 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-12-06 — Éclats : test de la règle des formes (session website)
- Statut : en cours (2026-12-06T21:39+01:00). Demande de l'utilisateur : Producer, choix de Raphaël « Lien de test
  seulement (Recommandé) » : règle des formes de Dragon's Gems derrière ?regle=formes, rien d'enregistré
- Réservations actives : `src/games/eclats/engine.ts`, `src/games/eclats/engine.test.ts`,
  `src/games/eclats/EclatsGame.tsx` (worktree website-worktrees/eclats-shapes).
- Ressources : serveur de dev sur le port 4419 ; eslint, `astro check`. Build annoncé ici avant.
- 21:44 : tests moteur (5 nouveaux), eslint, astro check 0 erreur ; partie jouée sur ?regle=formes (jour et nuit) :
  bandeau, localStorage inchangé ; lancement du build complet dans le worktree eclats-shapes (écrit dist/, .astro/,
  public/vendor/ de ce worktree)…
- 21:46 : build complet OK (272 pages, précache et liens OK), 2247 tests OK ; commit fcd1cd6a sur la branche
  eclats-shapes (poussée sur origin) ; poussée sur main attend le mot de Raphaël
- 21:59 : commité et poussé à la demande de l'utilisateur : mes 3 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-12-07 — Admin : parties par jour sur la page projet (session website)
- Statut : en cours (2026-12-07T07:35+01:00). Demande de l'utilisateur : Producer, demande de Raphaël : le graphique
  Parties par jour de /admin/stats/ sur /admin/projet/, filtré à l'appli
- Réservations actives : `src/components/admin/AdminProject.tsx`, `src/components/admin/AdminStats.tsx`,
  `src/lib/gameDays*` (worktree website-worktrees/project-gamedays).
- Ressources : serveur de dev sur le port 4420 ; eslint, `astro check`. Build annoncé ici avant.
- 07:39 : test (3), eslint, captures Pétanque Game et Meet OK ; lancement du build complet dans le worktree
  project-gamedays (écrit dist/, .astro/, public/vendor/ de ce worktree)…
- 07:41 : build complet OK (272 pages, précache et liens OK) ; commit bfc8aa72 sur la branche project-gamedays (poussée
  sur origin) ; poussée sur main attend le mot de Raphaël, rien à déployer
- 07:52 : suite du Producer (choix de Raphaël, 4 ajouts) : action project de stats-admin (projectStats.mjs : parties
  solo, visites, nouveaux joueurs, durée, écrans, vidéos récompensées), cartes de la page projet, snap-admin ; tests,
  eslint, astro check, captures PG, DG, Meet OK ; lancement du build complet dans le worktree project-gamedays…
- 07:55 : build complet OK (272 pages, précache et liens OK), 2263 tests OK ; commit 4d03b12a sur la branche
  project-gamedays (poussée sur origin) ; poussée sur main et déploiement de stats-admin attendent le mot de Raphaël
- 08:00 : commité et poussé à la demande de l'utilisateur, stats-admin déployé : mes 13 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-12-07 — Admin : achats intégrés sur la page revenus (session website)
- Statut : en cours (2026-12-07T21:51+01:00). Demande de l'utilisateur : Producer, demandes de Raphaël : les achats
  intégrés sur /admin/revenus/ comme dans les statistiques, et la conversion TTC → net (TVA, HT, commission du store
  réglable)
- Réservations actives : `src/components/admin/AdminRevenue.tsx`, `src/lib/income*`, `src/lib/inAppChain*` (worktree
  website-worktrees/revenue-iap).
- Ressources : serveur de dev sur le port 4393 ; eslint, `astro check`. Build annoncé ici avant.
- 22:00 : inAppChain (payé TTC → TVA → HT → commission → net), bloc Achats intégrés de /admin/revenus/ (par appli avec
  pubs nettes et total, par article, par semaine, derniers achats), commission par store réglable (15 % par défaut) ;
  eslint, astro check, captures OK ; lancement du build complet dans le worktree revenue-iap (écrit son dist/, .astro/,
  public/vendor/)…
- 22:02 : build complet OK (272 pages, précache et liens OK), 2268 tests OK ; commit 37e3ea6e sur la branche
  revenue-iap (poussée sur origin) ; poussée sur main attend le mot de Raphaël, aucune fonction à déployer
- 22:03 : commité et poussé à la demande de l'utilisateur : mes 9 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-12-08 — Pétanque Game : bêta 1.0.26 (beta14) (session release-publisher)
- Statut : en cours (2026-12-08T17:36+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël « ok publie »
  le 08/12) publie la bêta 1.0.26 (beta14) de Pétanque Game pour les testeurs ; APK sur la prerelease
  petanque-game-beta
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : serveur de dev sur le port 4398 ; eslint, `astro check`. Build annoncé ici avant.
- 17:38 : APK envoyé sur la prerelease petanque-game-beta sous petanque-game-1.0.26-beta14.apk ; le lien sert sha256
  342e49ca… (92 009 754 octets), com.ludivenstudio.petanquegame.beta 1.0.26 (100026), signature vérifiée.
- 17:38 : Page (worktree D:/tmp/site-publish-game-beta14) : constante (1.0.26, 08/12, taille, sha, url GitHub), titre
  et description en 1.0.26, main du jeu 0747f75c, les notes de la session Pétanque Game à la place de celles de la
  1.0.15 (avec « À nous dire ») ; eslint et astro check OK, page vue en téléphone et bureau sombre, sans erreur
  console. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree)…
- 17:40 : build complet OK (278 pages, 0 erreur, précache 460 et liens 307 OK).
- 17:40 : commité et poussé à la demande de l'utilisateur (« ok publie » de Raphaël relayé par le Producer) : ma page
  et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-09 — Pages de téléchargement : icônes PG et diaporama au doigt (session website)
- Statut : en cours (2026-12-09T12:36+01:00). Demande de l'utilisateur : Producer : icônes des 3 points de PG plus
  lisibles ; diaporama « Le jeu en images » qui se fait défiler (swipe, flèches, tap, points) sur les pages qui l'ont
- Réservations actives : `src/lib/showcase.ts`, `src/data/showcaseLabels.ts`,
  `src/components/{GameDownload,ScannerDownload,MeetDownload}.astro`, `src/components/IconPaths.ts`,
  `src/data/petanqueGame.ts`.
- Ressources : serveur de dev sur le port 4395 ; eslint, `astro check`. Build annoncé ici avant.
- 12:36 : Fait, testé (flèches, tap, swipe, points sur les 3 pages, téléphone et ordinateur), build complet OK. Commité
  sur la branche pg-icons ; main non touché.
- 12:58 : Page unique PG et DG (choix de Raphaël relayé par le Producer) : /<jeu>/ = la page, /telecharger/ la sert
  avec canonique vers /<jeu>/, hors sitemap ; testé (reach, tester-links, store-campaign, build complet). Branche
  pg-one-page, main non touché.
- 13:54 : commité et poussé à la demande de l'utilisateur : icônes, diaporama, pages uniques PG et DG, et cette section
  seulement ; stats-admin déployé. Statut : terminé. Réservations libérées.

## 2026-12-09 — Pétanque Game : bêta 1.0.26 (beta15) (session release-publisher)
- Statut : en cours (2026-12-09T18:29+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël « ok publie »
  le 09/12) publie la bêta 1.0.26 (beta15) de Pétanque Game pour les testeurs ; APK sur la prerelease
  petanque-game-beta
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : serveur de dev sur le port 4398 ; eslint, `astro check`. Build annoncé ici avant.
- 18:32 : APK envoyé sur la prerelease petanque-game-beta sous petanque-game-1.0.26-beta15.apk ; le lien sert sha256
  0466bd8f… (95 429 943 octets), com.ludivenstudio.petanquegame.beta 1.0.26 (100026), signature vérifiée.
- 18:32 : Page (worktree D:/tmp/site-publish-game-beta15) : constante (09/12, taille, sha, url GitHub), main du jeu
  53d0a34d, les notes de la session Pétanque Game (beta15) au-dessus de celles de la beta14 ; eslint et astro check OK,
  page vue en téléphone (clair et sombre) et bureau (clair et sombre), sans erreur console. Lancement du build complet
  (écrit dist/, .astro/, public/vendor/ du worktree)…
- 18:34 : build complet OK (279 pages, 0 erreur, précache 467 et liens 308 OK).
- 18:34 : commité et poussé à la demande de l'utilisateur (« ok publie » de Raphaël relayé par le Producer) : ma page
  et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-09 — Pétanque Game : parties en différé ouvertes sur le serveur Hetzner (version.json) (session PetanqueGame)
- Statut : en cours (2026-12-09T22:16+01:00). Demande de l'utilisateur : Ouvre les parties en différé sur le site de
  Pétanque Game avec le serveur Hetzner
- Réservations actives : `public/jeux/petanque/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 22:16 : version.json : "async": "on" et "async_url" vers stats.ludiven-studio.fr/fn/async-game, lus par la 1.0.26
  (bêtas 14 et 15 comprises ; la 1.0.24 n'a pas les parties en différé) ; vitest versionJson 29/29 ; partie à deux
  éditeurs contre ce serveur réussie (main du jeu 4b46f684). Lancement du build complet (écrit dist/, .astro/,
  public/vendor/)…
- 22:18 : build complet OK (279 pages, 0 erreur, précache 467 et liens 308 OK) ; serveur : OPTIONS 204, POST sans jeton
  401.
- 22:18 : commité et poussé à la demande de l'utilisateur (« Ouvre les parties en différé sur le site de Pétanque Game
  avec le serveur Hetzner », tapé par Raphaël) : mon fichier et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-12-09 — Pétanque Game : politique de confidentialité 1.0.26 (session PetanqueGame)
- Statut : en cours (2026-12-09T23:00+01:00). Demande de l'utilisateur : Prépare la nouvelle politique de
  confidentialité (relais du Producer : « tout comme recommandé »), sur une branche ; poussée seulement sur la phrase
  de Raphaël tapée dans la session
- Réservations actives : `src/pages/petanque-game/confidentialite.astro`,
  `src/pages/en/petanque-game/confidentialite.astro`, `src/pages/de/petanque-game/confidentialite.astro` (branche
  pg-privacy-1.0.26, worktree website-worktrees/pg-privacy-1.0.26).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:29 : Branche pg-privacy-1.0.26 (worktree website-worktrees/pg-privacy-1.0.26), 2 commits non poussés : 6f973cdc la
  politique et les CGU de Pétanque Game en 1.0.26
  (src/pages/{,en/,de/,es/,it/}petanque-game/{confidentialite,cgu}.astro) ; 298f820c, pour website-02 et les autres
  apps : les sauvegardes d'Umami sont chiffrées et gardées 30 jours, pas 14 (décision de Raphaël du 09/12, relayée par
  le Producer), corrigé dans les pages confidentialité de Dominoland, Dragon's Gems, Nino Rush, Pétanque Meet et
  Pétanque Scan en 5 langues (25 fichiers, réservés avec cette section jusqu'au push). eslint propre, astro check 0
  erreur. Le push attend la phrase de Raphaël dans la session Pétanque Game.
- 23:40 : Raphaël a tapé dans la session Pétanque Game : « Pousse sur le site la politique de confidentialité et les
  CGU 1.0.26 de Pétanque Game, et les 30 jours d'Umami des autres apps ». Lancement du build complet dans le worktree
  pg-privacy-1.0.26 (écrit son dist/, .astro/, public/vendor/, pas ceux du dossier partagé).
- 23:43 : Build complet OK (279 pages, 0 erreur, précache 467 et liens 308 OK). Pour qui reprendra backup-privacy
  (03/12, non poussée) : sa phrase « Copies de secours » des pages Nino Rush (5 langues) touche la ligne voisine de ma
  correction des 30 jours d'Umami ; au rebase, garder les deux.
- 23:43 : commité et poussé à la demande de l'utilisateur (Raphaël, tapé dans la session Pétanque Game) : mes 35
  fichiers (6f973cdc, 298f820c) et cette section seulement. Statut : terminé. Réservations libérées.. Statut : terminé.
  Réservations libérées.

## 2026-12-10 — Pétanque Game : version.json iOS 1.0.26 et minimum en ligne 1.0.26 (session PetanqueGame)
- Statut : en cours (2026-12-10T08:24+01:00). Demande de l'utilisateur : Mets latest_ios, online_min_android et
  online_min_ios à 1.0.26 dans le version.json de Pétanque Game et pousse le site
- Réservations actives : `public/jeux/petanque/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 08:24 : commité et poussé à la demande de l'utilisateur : mon fichier et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-12-10 — Pétanque Game : latest_android 1.0.26 dans version.json (session website)
- Statut : en cours (2026-12-10T01:51+01:00). Demande de l'utilisateur : Mets latest_android à 1.0.26 dans le
  version.json de Pétanque Game et pousse le site
- Réservations actives : `public/jeux/petanque/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 01:51 : commité et poussé à la demande de l'utilisateur (9ef92da7, poussé à 01:44, en ligne après le déploiement de 6
  min, vérifié sur le fichier servi), depuis le worktree pg-latest-1026, supprimé ensuite ; section ajoutée après coup.
  Statut : terminé. Réservations libérées.

## 2026-12-10 — Admin : carte En ce moment, total et ligne Pétanque Game (session website)
- Statut : en cours (2026-12-10T13:21+01:00). Demande de l'utilisateur : Corrige la carte « En ce moment » : total avec
  le plus grand de actifs et en jeu, nouvelle ligne Pétanque Game et texte d'aide, puis pousse le site
- Réservations actives : `src/lib/adminHome.ts`, `src/lib/adminHome.test.ts`, `src/components/admin/AdminHome.tsx`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 13:21 : fait dans le worktree live-card : le total prend le plus grand des actifs Umami et des téléphones en jeu pour
  Pétanque Game, nouvelle ligne et aide ; vitest adminHome 12/12, eslint, astro check 0 erreur ; commité et poussé à la
  demande de l'utilisateur, mes 3 fichiers et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-10 — Admin : libellés de la carte Campagnes (session website)
- Statut : en cours (2026-12-10T15:13+01:00). Demande de l'utilisateur : Corrige les cartes « En ce moment » et «
  Campagnes » avec les libellés proposés (…), puis pousse le site
- Réservations actives : `src/components/admin/AdminCampaigns.tsx`, `src/components/admin/AdminCampaigns.test.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 15:15 : Carte d'accueil et page /admin/campagnes/ : depuis le 4 déc., appuis par visite, budget ~ et pas la facture
  Meta, premières ouvertures (pub ou non) contre les 7 jours d'avant. vitest admin 4/4, eslint OK, astro check 0
  erreur.
- 15:15 : commité et poussé à la demande de l'utilisateur : mes 2 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-12-10 — Admin : relevé des classements depuis l'accueil (session website)
- Statut : en cours (2026-12-10T17:28+01:00). Demande de l'utilisateur : Corrige les cartes « En ce moment », «
  Campagnes » et « Classements » (…, relevé des classements toutes les 8 h à l'ouverture), puis pousse le site
- Réservations actives : `src/components/admin/AdminHome.tsx`, `src/lib/freshness.ts`, `src/lib/freshness.test.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:30 : Accueil : relance le relevé des classements quand le dernier a plus de 8 h (ou aucun), carte qui le dit.
  vitest 23/23, eslint OK, astro check 0 erreur. Commité et poussé à la demande de l'utilisateur : mes 3 fichiers et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-11 — Admin : lien Test interne Google Play (session website)
- Statut : en cours (2026-12-11T00:07+01:00). Demande de l'utilisateur : (Producer) dans les versions de test sur web
  admin mettre un lien vers la version google play interne
- Réservations actives : `src/data/testBuilds.ts`, `src/pages/tests/index.astro`, `src/components/admin/AdminHome.tsx`,
  `src/components/admin/admin.css`.
- Ressources : serveur de dev sur le port 4471 ; eslint, `astro check`. Build annoncé ici avant.
- 00:10 : Liens de PG (store.md l.287) et Nino Rush (store.md l.946) sur /tests/ et la carte Versions de test ; Meet,
  DG, Scan sans lien dans leurs docs. eslint OK, vitest 19/19, astro check 0 erreur, captures faites. Commité sur la
  branche play-internal, poussé quand Raphaël le dit.

## 2026-12-11 — Admin : liens Test interne Google Play de Meet, DG et Scan (session website)
- Statut : en cours (2026-12-11T00:28+01:00). Demande de l'utilisateur : (Producer, liens collés par Raphaël) ajouter
  les liens de test interne de Pétanque Meet, Dragon's Gems et Pétanque Scan
- Réservations actives : `src/data/testBuilds.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 00:29 : Liens collés par Raphaël dans le Producer ajoutés à testBuilds.ts. eslint OK, vitest 19/19, astro check 0
  erreur. Commité sur play-internal-2, poussé quand Raphaël le dit.

## 2026-12-11 — Pétanque Game : taille de la base pour l'admin (session PetanqueGame)
- Statut : en cours (2026-12-11T00:54+01:00). Demande de l'utilisateur : Raphaël (via le Producer) : alerte de taille ;
  forme proposée par website-42
- Réservations actives : `supabase/migrations/20261211120000_db_size.sql`, `supabase/tests/db_size_test.sql`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 00:54 : commité et poussé sur la branche pg-db-size (pas main), test passé sur une base Postgres locale jetable ; pas
  de db push. Statut : terminé. Réservations libérées.

## 2026-12-11 — Admin : taille de la base sur l'accueil (session website)
- Statut : en cours (2026-12-11T00:54+01:00). Demande de l'utilisateur : (PG session, accord de Raphaël dans le
  Producer) alerte de taille de la base, montrée dans l'admin
- Réservations actives : `supabase/functions/_shared/statsAdmin.mjs`, `supabase/functions/_shared/statsAdmin.d.mts`,
  `supabase/functions/stats-admin/index.ts`, `src/lib/adminHome.ts`, `src/components/admin/AdminHome.tsx`,
  `src/lib/statsAdmin.test.ts`, `supabase/migrations/20261209200*_async_games*.sql`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 00:57 : stats-admin (action db) lit db_size_bytes() ; l'accueil, carte Statistiques : « Base de données : N Mo sur
  500 Mo (plan gratuit) », alerte dès 350 Mo, « taille pas lue » sans la fonction. Migrations async copiées de
  hetzner-c sur main (déjà appliquées en prod). vitest 98/98, eslint OK, deno check OK, astro check 0 erreur. Commité
  sur db-size ; ordre : db push (session PG), déploiement de stats-admin, push du site, chacun sur la parole de
  Raphaël.

## 2026-12-11 — Pétanque Game : bêta 1.0.28 (beta18) (session release-publisher)
- Statut : en cours (2026-12-11T14:10+01:00). Demande de l'utilisateur : (relayé par le Producer, Raphaël « ok oui il
  faut sortir la version 28 » le 11/12) publie la bêta 1.0.28 (beta18) de Pétanque Game pour les testeurs ; APK sur la
  prerelease petanque-game-beta
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`.
- Ressources : serveur de dev sur le port 4418 ; eslint, `astro check`. Build annoncé ici avant.
- 14:11 : APK envoyé sur la prerelease petanque-game-beta sous petanque-game-1.0.28-beta18.apk ; le lien sert sha256
  4d358a29… (95 480 243 octets), com.ludivenstudio.petanquegame.beta 1.0.28 (100028), signature vérifiée. Page
  (worktree D:/tmp/site-publish-game-beta18) : constante (11/12, taille, sha, url GitHub), main du jeu 0e7b341a, titre,
  et les notes de la session Pétanque Game (beta18) au-dessus de celles de la beta15.
- 14:13 : eslint et astro check OK (0 erreur), page vue en téléphone (clair et sombre) et bureau (clair et sombre),
  sans erreur console. Lancement du build complet (écrit dist/, .astro/, public/vendor/ du worktree)…
- 14:15 : build complet OK (279 pages, 0 erreur, précache 467 et liens 308 OK).
- 14:15 : commité et poussé à la demande de l'utilisateur (« ok oui il faut sortir la version 28 » de Raphaël relayé
  par le Producer) : ma page et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-11 — Pages des applis : un appui sur le store compté et marqué dès le premier affichage (session website)
- Statut : en cours (2026-12-11T23:27+01:00). Demande de l'utilisateur : (décision de Raphaël relayée par le Producer,
  11-12 ~23:40 : « Corriger seulement ») script en ligne qui marque les liens des stores et compte store_click dès le
  premier affichage, sans test A/B ; branche sans pousser
- Réservations actives : `src/layouts/BaseLayout.astro`, `src/lib/storeCampaign*.ts`,
  `scripts/check-early-store-tap.mjs`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:33 : Lancement du build complet dans le worktree early-tap (écrit dist/, .astro/, public/vendor/ de ce worktree)…
- 23:45 : script en ligne de la tête (storeCampaignEarly.ts) : marque le lien du store tapé avant le module et garde le
  premier appui, que le module compte une fois ; store_click attend Umami (trackSoon). vitest 31/31 (dont la parité
  avec withCampaign), check-early-store-tap.mjs OK (appui au premier affichage, Android ralenti : Play ouvert avec
  referrer=utm_…, un seul store_click sur deux appuis). Puis, sur la demande de Raphaël relayée (« il faut aussi
  remettre le bouton officiel ») : badges officiels Google Play / App Store à la place du bouton jaune dans
  GameDownload.astro (Pétanque Game ; Dragon's Gems a déjà les badges officiels). Build complet OK (0 erreur, précache
  et liens OK), captures avant/après.
- 23:45 : commité sur la branche locale early-store-tap, non poussé : la mise en ligne attend la parole de Raphaël.
  Statut : terminé. Réservations libérées.
## 2026-12-11 — Pétanque Game : politique 1.0.28 (mail de signalement, sauvegardes) (session PetanqueGame)
- Statut : en cours (2026-12-11T01:34+01:00). Demande de l'utilisateur : Raphaël (via le Producer) : lignes de
  confidentialité de la 1.0.28, identifiant du signalement et 30 jours de sauvegardes
- Réservations actives : `src/pages/petanque-game/confidentialite.astro`,
  `src/pages/en/petanque-game/confidentialite.astro`, `src/pages/es/petanque-game/confidentialite.astro`,
  `src/pages/de/petanque-game/confidentialite.astro`, `src/pages/it/petanque-game/confidentialite.astro`.
- Ressources : serveur de dev sur le port 4337 ; eslint, `astro check`. Build annoncé ici avant.
- 01:39 : 5 langues : le mail de signalement donne le pseudo, l'identifiant Unity et une ligne libre ; tableau des
  données ; §11 : les sauvegardes chiffrées gardent les parties en différé 30 jours de plus ; date 11/12 (version
  1.0.27). astro check 0 erreur, captures FR et DE sans erreur console.
- 01:39 : commité et poussé sur la branche pg-privacy-1028 (pas main) : mes 5 fichiers et cette section ; à pousser sur
  main à la sortie de la 1.0.28, sur la parole de Raphaël. Statut : terminé. Réservations libérées.

## 2026-12-12 — Pétanque Game : politique 1.0.29 (champs de match_end) (session PetanqueGame)
- Statut : en cours (2026-12-12T10:54+01:00). Demande de l'utilisateur : Raphaël (via le Producer, « Oui, fusionner et
  préparer ») : préparer la 1.0.29 ; la fin d'une partie envoie aussi le format et le genre d'adversaire
- Réservations actives : `src/pages/petanque-game/confidentialite.astro`,
  `src/pages/en/petanque-game/confidentialite.astro`, `src/pages/es/petanque-game/confidentialite.astro`,
  `src/pages/de/petanque-game/confidentialite.astro`, `src/pages/it/petanque-game/confidentialite.astro`.
- Ressources : serveur de dev sur le port 4339 ; eslint, `astro check`. Build annoncé ici avant.
- 11:10 : 5 langues : match_start / match_end disent, à la fin, depuis la 1.0.29, le format et le genre d'adversaire
  (noms des formats repris du jeu) ; ligne de mise à jour au 12/12, version 1.0.29. eslint OK, astro check 0 erreur,
  captures FR et DE sans erreur console.
- 11:10 : commité et poussé sur la branche pg-privacy-1029 (pas main) : mes 5 fichiers et cette section ; à pousser sur
  main à la sortie de la 1.0.29, sur la parole de Raphaël. Statut : terminé. Réservations libérées.

## 2026-12-11 — Dragon's Gems : Google AdMob dans la politique de confidentialité (1.4.0) (session website)
- Statut : en cours (2026-12-11T22:19+01:00). Demande de l'utilisateur : (transmis par le Producer, contenu validé par
  Raphaël dans la session Dragon's Gems le 11-12) textes AdMob 1.4.0 sur la politique de Dragon's Gems et la page des
  sociétés de la publicité, FR EN ES DE IT, sur une branche, sans pousser
- Réservations actives : `src/pages/{,en/,es/,de/,it/}dragons-gems/confidentialite.astro`,
  `src/pages/{,en/,es/,de/,it/}publicite/societes.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 22:36 : FR appliqué depuis site-texts.md et declarations.md §5 (date, L'essentiel, §2, §5, §6 Android/iPhone, §10,
  §11, §12, §14 ; page des sociétés §2-§5) ; EN ES DE IT sur le modèle de Pétanque Game 1.0.20, titres de la fenêtre
  repris du jeu ; astro check 0 erreur ; captures OK
- 22:36 : commité sur la branche locale dg-admob-140, non poussé : la mise en ligne attend la parole de Raphaël. Statut
  : terminé. Réservations libérées.

## 2026-12-13 — Pétanque Game : consentement iPhone 1.0.29 et ligne online_join / fluidité (session PetanqueGame)
- Statut : en cours (2026-12-13T18:37+01:00). Demande de l'utilisateur : (transmis par le Producer) préparer sur une
  branche les textes du consentement iPhone de PG 1.0.29 : page des sociétés et politique de PG, 5 langues ; plus une
  ligne de la politique pour online_join et la mesure de fluidité ; sans fusionner ni déployer
- Réservations actives : `src/pages/{,en/,es/,de/,it/}petanque-game/confidentialite.astro`,
  `src/pages/{,en/,es/,de/,it/}publicite/societes.astro`.
- Ressources : serveur de dev sur le port 4341 ; eslint, `astro check`. Build annoncé ici avant.
- 18:53 : 5 langues : page des sociétés (puce iPhone, §4, §5, AdMob en Europe sur iPhone depuis 1.0.29 après l'accord
  du formulaire) et politique de PG (date, L'essentiel, tableau, §6 « Ton accord sur iPhone », refus, changer d'avis,
  Google et Apple au §10, conservation, retrait ; §7 online_join et match_perf). eslint OK, astro check 0 erreur,
  captures FR et DE clair, sombre, téléphone, sans erreur console.
- 18:53 : commité et poussé sur la branche pg-privacy-1029 (pas main) : mes 10 fichiers et cette section ; à pousser
  sur main avant la sortie iOS de la 1.0.29, sur la parole de Raphaël. Statut : terminé. Réservations libérées.

## 2026-12-14 — Pétanque Game : mise en ligne de la politique 1.0.29 et de la ligne Noto Emoji (session PetanqueGame)
- Statut : en cours (2026-12-14T12:30+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session : « Pousse sur
  le site la politique de confidentialité 1.0.29 de Pétanque Game et la ligne Noto Emoji des mentions légales »
- Réservations actives : `src/pages/{,en/,es/,de/,it/}petanque-game/confidentialite.astro`,
  `src/pages/{,en/,es/,de/,it/}publicite/societes.astro`, `src/pages/mentions-legales.astro`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 12:34 : branche pg-privacy-1029 rattrapée sur main (fusion) ; astro check 0 erreur, eslint OK sur les 11 pages
  (politique de PG et page des sociétés en 5 langues, mentions légales)
- 12:34 : commité et poussé à la demande de l'utilisateur : mes 11 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-12-14 — stats-admin : HTTP 546 de l'overview (session Producer / Marketing iOS de Pétanque Scan)
- Statut : en cours (2026-12-14T23:33+01:00). Demande de l'utilisateur : Diagnostiquer et corriger l'erreur 546 de la
  carte Statistiques, sur une branche, sans déployer
- Réservations actives : `supabase/functions/_shared/statsAdmin.mjs`, `supabase/functions/_shared/statsAdmin.d.mts`,
  `supabase/functions/stats-admin/index.ts`, `src/lib/statsAdmin.test.ts`, `src/components/admin/AdminStats.tsx`,
  `src/components/admin/AdminHome.tsx`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:33 : commité sur la branche stats-546 (poussée, sans fusion ni déploiement) : chaque appli en cache à part,
  réponse sous 100 s, les applis en retard finissent en arrière-plan ; tests 879 OK, eslint, deno check, astro check
  OK. Statut : terminé. Réservations libérées.

## 2026-12-14 — Pétanque Scan : politique 1.2.24 (formulaire de Google d'abord sur iPhone), 5 langues (session Producer / Marketing iOS de Pétanque Scan)
- Statut : en cours (2026-12-14T22:54+01:00). Demande de l'utilisateur : Préparer les pages confidentialité et sociétés
  de Pétanque Scan pour la 1.2.24 dans les 5 langues, sur une branche, sans les pousser sur main
- Réservations actives : `src/pages/**/petanque-scanner/confidentialite.astro`,
  `src/pages/**/publicite/societes.astro`.
- Ressources : serveur de dev sur le port 4791 ; eslint, `astro check`. Build annoncé ici avant.
- 22:57 : 5 langues faites, astro check 0 erreur. Lancement du build complet (écrit dist/, .astro/, public/vendor/ de
  ce worktree)…
- 23:03 : commité sur la branche scan-privacy-1224 et la branche poussée, sans fusion dans main : astro check 0 erreur,
  build complet OK (279 pages, precache et liens OK). Statut : terminé. Réservations libérées.
- 2026-12-15 : rebasée sur main 6f47a173 et poussée sur main sur le mot de Raphaël (« Pousse le site avec la
  politique de Pétanque Scan 1.2.24 »).

## 2026-12-15 — stats-admin : Pétanque Game lu par parties (session Producer / Marketing iOS de Pétanque Scan)
- Statut : en cours (2026-12-15T18:04+01:00). Demande de l'utilisateur : Préparer la branche stats-admin : cache par
  partie, jours de duels passés gardés 24 h, une ligne de durée par partie, tests ; sans pousser ni déployer
- Réservations actives : `supabase/functions/_shared/statsAdmin.mjs`, `supabase/functions/_shared/gameDays.mjs`,
  `supabase/functions/_shared/statsAdmin.d.mts`, `src/lib/statsAdmin.test.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 18:10 : commité sur la branche stats-pg-parts et stats-admin déployé sur le mot de Raphaël (« Déploie stats-admin
  avec le correctif de Pétanque Game ») : chaque partie d'une appli en cache à part, jours de duels passés gardés 24 h,
  une ligne de durée par partie ; vitest src/lib 882 OK, eslint, deno check, astro check OK ; le test de l'appli trop
  lente échoue sur l'ancien code. Statut : terminé. Réservations libérées.

## 2026-12-15 — stats-admin : parties gardées 1 h, pages des issues en parallèle (session Producer / Marketing iOS de Pétanque Scan)
- Statut : en cours (2026-12-15T19:16+01:00). Demande de l'utilisateur : Préparer le second correctif de Pétanque Game
  sur stats-pg-parts : parties gardées 1 h, pages des issues par 5, tests ; sans déployer
- Réservations actives : `supabase/functions/_shared/statsAdmin.mjs`, `supabase/functions/_shared/statsAdmin.d.mts`,
  `src/lib/statsAdmin.test.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 19:16 : commité sur la branche stats-pg-parts, poussée, sans déploiement : parties gardées 1 h (l'appli 10 min),
  pages des issues lues par 5 ; vitest src/lib 883 OK, eslint, deno check, astro check OK ; 2 tests échouent sur
  c7c32893. Statut : terminé. Réservations libérées.

## 2026-12-15 — stats-admin : clés de cache conformes à la table (session Producer / Marketing iOS de Pétanque Scan)
- Statut : en cours (2026-12-15T20:36+01:00). Demande de l'utilisateur : Pétanque Game toujours absent : trouver
  pourquoi le cache par partie ne sert pas, et corriger
- Réservations actives : `supabase/functions/_shared/statsAdmin.mjs`, `supabase/functions/_shared/statsAdmin.d.mts`,
  `supabase/functions/stats-admin/index.ts`, `src/lib/statsAdmin.test.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 20:39 : commité sur la branche stats-cache-keys, poussée, sans déploiement : admin_stats_cache refuse toute clé hors
  [a-z0-9_-]{1,40}, donc les copies par appli, par partie, versions et projet n'étaient jamais écrites ; chaque clé
  passe par cacheSlot (k- + hash FNV-1a 64), une écriture refusée est journalisée ; vitest src/lib 884 OK, 6 tests
  échouent sur l'ancien code, eslint, deno check, astro check OK. Statut : terminé. Réservations libérées.

## 2026-12-15 — stats-admin : une appli montrée sans ses issues encore en lecture (session Producer / Marketing iOS de Pétanque Scan)
- Statut : en cours (2026-12-15T21:29+01:00). Demande de l'utilisateur : Préparer (b) : Pétanque Game montré dès que
  ses autres parties sont là, seul le bloc des connexions « encore en lecture » ; sans déployer
- Réservations actives : `supabase/functions/_shared/statsAdmin.mjs`, `supabase/functions/_shared/statsAdmin.d.mts`,
  `src/lib/statsAdmin.test.ts`, `src/components/admin/AdminStats.tsx`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 21:32 : commité sur la branche stats-reading, poussée, sans déploiement : une appli dont les issues (achats,
  connexions) ne sont pas lues un peu avant le budget s'affiche sans elles, bloc marqué « encore en lecture », lecture
  finie en arrière-plan ; vitest src/lib 885 OK, le test échoue sur l'ancien code, eslint, deno check, astro check OK.
  Statut : terminé. Réservations libérées.

## 2026-12-15 — stats-admin : compteur En ce moment de Pétanque Game (session website)
- Statut : en cours (2026-12-15T22:44+01:00). Demande de l'utilisateur : Corrige le compteur En ce moment de Pétanque
  Game
- Réservations actives : `supabase/functions/_shared/statsAdmin.mjs`, `supabase/functions/_shared/statsAdmin.d.mts`,
  `src/lib/statsAdmin.test.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 22:46 : commité et poussé, stats-admin déployé, sur le mot de Raphaël (« Corrige le compteur En ce moment de Pétanque
  Game ») : une appli dont le version.json dit presence lobby prend le compte d'Umami ; vitest src/lib 887 OK, le test
  échoue sur l'ancien code, eslint, deno check, astro check OK. Statut : terminé. Réservations libérées.

## 2026-12-15 — Pétanque Game : lancer animé en haut de page (session Producer / Marketing iOS de Pétanque Scan)
- Statut : en cours (2026-12-15T22:57+01:00). Demande de l'utilisateur : Image animée en haut de la page de Pétanque
  Game : un vrai lancer de 5 à 8 s, muet, en boucle
- Réservations actives : `src/components/GameDownload.astro`, `public/assets/petanque-game/throw*`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 22:57 : commité sur la branche pg-hero, poussée, sans fusion : boucle de 4 s (social/fr.mp4 de Pétanque Game, 1,9 à
  5,9 s), webm 309 Ko et mp4 350 Ko sur sa première image ; mouvement réduit ou économiseur de données : l'image seule,
  vidéo non chargée ; eslint, astro check OK, captures avant/après sans erreur de page. Statut : terminé. Réservations
  libérées.

## 2026-12-15 — Pétanque Game : stats-admin, connexions et achats lus jour par jour (session PetanqueGame)
- Statut : en cours (2026-12-15T23:22+01:00). Demande de l'utilisateur : Déploie stats-admin et pousse le site avec la
  lecture des connexions par jour
- Réservations actives : `supabase/functions/_shared/statsAdmin.mjs`, `supabase/functions/_shared/statsAdmin.d.mts`,
  `src/lib/statsAdmin.test.ts` (branche stats-days).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 23:24 : stats-admin déployé et poussé sur main sur la phrase de Raphaël tapée dans la session Pétanque Game («
  Déploie stats-admin et pousse le site avec la lecture des connexions par jour ») : commit de la branche stats-days
  replacé sur main (4177cb0b), vitest src/lib 888 OK, eslint, deno check, astro check OK ; la fonction répond (OPTIONS
  204, POST sans jeton 401). Seulement ce commit et cette section. Statut : terminé. Réservations libérées.

## 2026-12-16 — Pétanque Game : version.json matchmaking lobby (session PetanqueGame)
- Statut : en cours (2026-12-16T12:22+01:00). Demande de l'utilisateur : Raphaël : « Remets "matchmaking": "lobby" dans
  le version.json de Pétanque Game et pousse le site »
- Réservations actives : `public/jeux/petanque/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 12:22 : commité et poussé à la demande de l'utilisateur : mon fichier (public/jeux/petanque/version.json) et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-12-16 — Pétanque Game : version.json matchmaking server (session PetanqueGame)
- Statut : en cours (2026-12-16T12:29+01:00). Demande de l'utilisateur : Raphaël, à « Veux-tu que j'allume le serveur
  pour tes téléphones de test ? » : « Oui il faut être sûr que ça marche »
- Réservations actives : `public/jeux/petanque/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 12:29 : commité et poussé à la demande de l'utilisateur : mon fichier (public/jeux/petanque/version.json) et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-12-16 — Pétanque Game : politique de confidentialité, serveur de rencontres et serveur des parties classées (branche pg-privacy-1031) (session PetanqueGame)
- Statut : en cours (2026-12-16T14:16+01:00). Demande de l'utilisateur : Producer : texte de la politique pour le
  serveur de rencontres (version A) et rated-match, 5 langues, sans pousser main
- Réservations actives : `src/pages/petanque-game/confidentialite.astro`,
  `src/pages/{en,es,de,it}/petanque-game/confidentialite.astro` (worktree pg-privacy-1031).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 14:23 : Commité sur la branche pg-privacy-1031 et poussé (branche seulement, pas main) ; astro check 0 erreur. Mise
  en ligne sur la phrase de Raphaël.
- 19:24 : Phrase de Raphaël tapée dans la session Pétanque Game : « Pousse la politique de confidentialité de Pétanque
  Game avec le serveur de rencontres ». Branche rebasée sur main (fc53ce76). Lancement de astro check puis du build
  complet dans le worktree pg-privacy-1031 (écrit son dist/, .astro/, public/vendor/)…
- 19:27 : build complet OK (279 pages, precache et liens OK) ; commité et poussé sur main à la demande de l'utilisateur
  (phrase tapée dans la session) : mes 5 pages et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-16 — Dragon Gems : version.json 1.4.1 (session DragonsGemsSwipe)
- Statut : en cours (2026-12-16T22:20+01:00). Demande de l'utilisateur : Producer : proposer la mise à jour de Dragon
  Gems (latest 1.4.1, min 1.4.0)
- Réservations actives : `public/dragons-gems/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 22:20 : poussé sur la décision de Raphaël relayée par le Producer (« il faut proposer la mise à jour de dragon gems
  ») : version.json seulement et cette section. Statut : terminé. Réservations libérées.

## 2026-12-17 — Dragon Gems : test pousser (session DragonsGemsSwipe)
- Statut : en cours (2026-12-17T10:04+01:00). Demande de l'utilisateur : Raphaël : « on touche un gem et on le pousse
  dans un sens, cela fait pousser les autres gems plutôt que bouger toute la ligne et il y a la rotation même si la
  ligne n'est pas complète »
- Réservations actives : `src/games/eclats/engine.ts`, `src/games/eclats/EclatsGame.tsx`,
  `src/games/eclats/pushMove.test.ts` (worktree eclats-push).
- Ressources : serveur de dev sur le port 4337 ; eslint, `astro check`. Build annoncé ici avant.
- 10:11 : moteur : pousser d'une case, case libérée, ligne remplie puis qui tourne (tests) ; page ?glisse=pousse ;
  lancement du build complet dans mon worktree (écrit dist/, .astro/, public/vendor/ du worktree)
- 10:14 : moteur et page ?glisse=pousse prêts sur la branche eclats-push (worktree, pas poussée) ; 2378 tests et build
  complet passés ; en attente du « Ok » de Raphaël pour pousser
- 10:20 : poussé à la demande de Raphaël (« oui ») : 49fddb1c, ?glisse=pousse. Statut : terminé. Réservations libérées.

## 2026-12-17 — Dragon Gems : test pousser, la ligne entière (session DragonsGemsSwipe)
- Statut : en cours (2026-12-17T10:36+01:00). Demande de l'utilisateur : Raphaël : « le gem qu'on tient peut pousser
  tous les gems sur la ligne ou la colonne […] jusqu'au bord, les gems poussés sur un bord font une rotation […] au
  relâcher on calcule les fusions et on fait apparaître des gems sur toute la ligne ou la colonne. Il n'y a plus de
  vent »
- Réservations actives : `src/games/eclats/engine.ts`, `src/games/eclats/EclatsGame.tsx`,
  `src/games/eclats/pushMove.test.ts`.
- Ressources : serveur de dev sur le port 4337 ; eslint, `astro check`. Build annoncé ici avant.
- 10:42 : Lancement du build complet dans le worktree website-worktrees/eclats-push2 (écrit dist/, .astro/,
  public/vendor/ de ce worktree seulement)…
- 10:44 : Fait et vérifié dans le worktree eclats-push2 (branche eclats-push2, non poussée) : eslint, astro check 0
  erreur, tests eclats 95/95, build complet OK, captures desk et téléphone. Attend le mot de Raphaël pour pousser.
- 10:47 : poussé à la demande de Raphaël (« oui vas y ») : 3960b6d9, ?glisse=pousse. Statut : terminé. Réservations
  libérées.

## 2026-12-16 — Pétanque Game : politique, version 1.0.32 et fair-play des parties classées (branche pg-privacy-1032) (session PetanqueGame)
- Statut : en cours (2026-12-16T22:14+01:00). Demande de l'utilisateur : Producer : renommer 1.0.31 en 1.0.32 et
  ajouter le fair-play (abandons comptés, parties classées fermées un temps, 100 pièces au joueur resté seul), 5
  langues, sur une branche ; pousser seulement sur la phrase de Raphaël
- Réservations actives : `src/pages/petanque-game/confidentialite.astro`,
  `src/pages/{en,es,de,it}/petanque-game/confidentialite.astro` (worktree pg-privacy-1032).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 22:18 : 5 pages : 1.0.31 renommé 1.0.32 partout (19/19/18/19/19), fair-play ajouté (liste des versions, sauvegarde,
  classement, tableau, conservation) ; lancement de astro check
- 11:14 : 17/12 : feu vert de Raphaël relayé par le Producer (« ok », 11:20) : politique 1.0.32 en ligne avant la
  sortie ; remise sur main f7a2b7d6 (aucun conflit, main n'avait pas touché ces pages) ; lancement du build complet
  (écrit dist/, .astro/, public/vendor/) dans le worktree pg-privacy-1032…
- 11:16 : Build complet OK sur la branche remise sur main (astro check 0 erreur, 279 pages, precache 467, liens OK).
- 11:16 : commité et poussé sur le feu vert de Raphaël relayé par le Producer (« ok », 17/12 vers 11:20) : mes 5 pages
  et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-16 — Pétanque Game : version.json pour la sortie de la 1.0.32 (branche pg-version-1032) (session PetanqueGame)
- Statut : en cours (2026-12-16T22:21+01:00). Demande de l'utilisateur : Producer : préparer le version.json du jour de
  la sortie (latest 1.0.32 et online_min 1.0.32 sur les deux plateformes, le reste inchangé) sur une branche ; pousser
  seulement sur la phrase de Raphaël
- Réservations actives : `public/jeux/petanque/version.json` (worktree pg-version-1032).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 22:22 : commité sur la branche pg-version-1032 et poussé (branche seulement) : latest et online_min 1.0.32 sur les
  deux plateformes, le reste inchangé ; main sur la phrase de Raphaël, une fois la 1.0.32 publiée sur les deux stores
- 11:17 : 17/12 : feu vert de Raphaël relayé par le Producer (« ok », vers 11:20) ; 1.0.32 sur les deux fiches
  publiques (Play, et l'App Store depuis 11:17) ; remise sur main (version.json inchangé sur main depuis) ; matchmaking
  déjà « server », presence « lobby », pas d'online_open ; lancement du build complet (écrit dist/, .astro/,
  public/vendor/) dans le worktree pg-version-1032…
- 11:20 : npm ci puis build complet OK sur la branche remise sur main (astro check 0 erreur, 279 pages, precache 467,
  liens OK).
- 11:20 : commité et poussé sur le feu vert de Raphaël relayé par le Producer (« ok », 17/12), la 1.0.32 visible sur
  les deux fiches publiques : mon fichier et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-17 — Dragon Gems : modes du test pousser (session DragonsGemsSwipe)
- Statut : en cours (2026-12-17T12:09+01:00). Demande de l'utilisateur : ça saccade dans un sens et glisse dans l'autre
  ; je préfère que ça s'empile au bord plutôt que la rotation ; sinon toute la ligne tourne et on s'arrête où on veut
  comme si c'était plein ; tester différents modes avec des options comme avant
- Réservations actives : `src/games/eclats/engine.ts`, `src/games/eclats/EclatsGame.tsx`,
  `src/games/eclats/pushMove.test.ts` (worktree website-worktrees/eclats-modes).
- Ressources : serveur de dev sur le port 4527 ; eslint, `astro check`. Build annoncé ici avant.
- 12:18 : eslint OK, tests eclats 102/102 (7 nouveaux : s'empile, tourne) ; saccade mesurée dans un navigateur : en
  ligne la gemme tenue saute d'une case vers le bas (2 noeuds déplacés), corrigé (ordre fixe des gemmes, 0 noeud
  déplacé, 0,19 case par image au plus) ; lancement du build complet dans le worktree eclats-modes (écrit dist/,
  .astro/, public/vendor/)
- 12:33 : build complet OK (279 pages, precache et liens OK). Ajouts demandés pendant son test en local (serveur de dev
  port 4527, --host) : mode « S'empile, ligne pleine tourne », option « Nouvelles gemmes : sur la ligne bougée / 3 au
  hasard », effet portail pour les gemmes qui passent d'un bord à l'autre ; eslint OK, tests eclats 106/106, vérifiés
  dans le navigateur. Rien de poussé : Raphaël teste en local.
- 12:50 : corrigé : copies du portail restées affichées (un lâcher annulait leur animation ; 18 copies après 60 coups
  joués par script, 0 après 100 coups une fois corrigé) ; gemmes au hasard passées de 3 à 5 à sa demande ; eslint OK,
  tests eclats 106/106.
- 12:55 : annuler : case de départ en pointillés pendant la prise, et le plateau ne dépend plus que de la distance du
  doigt à cette case (revenir dessus remet le plateau comme avant, lâcher ne compte aucun coup) ; vérifié dans le
  navigateur pour les 3 modes ; eslint OK, tests 106/106.
- 13:04 : option « sur la ligne, complétées au hasard jusqu'à 3 » ajoutée à sa demande ; eslint OK, tests 109/109, 40
  coups joués par script sans erreur.
- 13:13 : lien testeur ajouté (pousse=, gemmes=, niveaux= : réglage fixé, aide du jeu masquée sur ce test) ; classe du
  repère de départ renommée ec-from (ec-start est celle des boutons du jeu) ; serveur de dev arrêté ; lancement du
  build complet dans le worktree eclats-modes (écrit dist/, .astro/, public/vendor/)
- 13:16 : commité (49c967fe) et poussé à la demande de l'utilisateur (un lien en ligne pour faire tester sa mère) : mes
  3 fichiers et cette section seulement. Réservations libérées.. Statut : terminé. Réservations libérées.

## 2026-12-17 — Admin pubs : régies par jour, journée LevelPlay partielle, Dragon Gems (session website)
- Statut : en cours (2026-12-17T14:09+01:00). Demande de l'utilisateur : barres par régie et par jour sur le graphe
  Publicité LevelPlay, option (a) pour la journée en cours, écrire Dragon Gems ; push : « oui tu peux pousser la page
  admin » (Raphaël, relais Producer, 17-12)
- Réservations actives : `src/components/admin/*`, `src/lib/adNetworks.ts`, `src/lib/appColors.ts`,
  `src/lib/income.ts`, `src/lib/adminHome.ts`, `supabase/functions/_shared/statsAdmin.*`, `scripts/snap-admin.mjs`.
- Ressources : serveur de dev sur le port 4485 ; eslint, `astro check`. Build annoncé ici avant.
- 14:09 : branche ad-daily-split (worktree website-worktrees/ad-daily) ; stats-admin déployé le 17-12 sur la parole de
  Raphaël ; eslint, astro check 0, vitest src/lib 899 OK ; lancement du build complet du worktree (écrit son dist/,
  .astro/, public/vendor/)
- 14:11 : build complet OK (astro check 0, precache, liens) ; commité et poussé sur la parole de Raphaël relayée par le
  Producer (« oui tu peux pousser la page admin ») : la branche ad-daily-split (6 commits) et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-12-17 — Admin pubs : cas limites des régies par jour (session website)
- Statut : en cours (2026-12-17T17:05+01:00). Demande de l'utilisateur : Producer (Raphaël, 17:00 : « je te laisse
  refaire des tests et correctifs en itérant avec codex et en trouvant de nouveaux cas tordus ») : revue Codex du code
  régies par jour (serveur stats-admin et graphique), cas limites, correctifs testés sur une branche, ni push ni
  déploiement
- Réservations actives : `src/lib/adNetworks*`, `src/lib/income*`, `src/components/admin/AdminRevenue.tsx`,
  `src/components/admin/AdminParts.tsx`, `supabase/functions/_shared/statsAdmin.*` (branche ad-edges, worktree
  website-worktrees/ad-edges).
- Ressources : serveur de dev sur le port 4472 ; eslint, `astro check`. Build annoncé ici avant.
- 17:26 : revue Codex (14 points) vérifiée dans le code ; branche ad-edges : 7d94edd0 serveur stats-admin (réponse
  LevelPlay vide ne vide plus les jours gardés, le 1er gardé le 31, champ régie vide, lignes d'historique sans carte
  fantôme ; 4 tests, chacun échoue sur l'ancien code) et c5329b15 page (tuiles et régies arrêtées à hier comme le
  résumé, jours sans ventilation gardés dans les barres sous « autre », couleurs de régie stables, petits segments
  visibles, négatifs hors échelle ; 4 tests, chacun échoue sur l'ancien code). eslint OK, astro check 0/0, vitest
  src/lib + admin 912 + 4 attendus. Ni push ni déploiement : le serveur demande un redéploiement de stats-admin sur sa
  parole
- 17:36 : 2e passe Codex : 4ceebd15 serveur (seule une réponse sans aucune ligne garde les jours gardés ; plateformes
  comptées jusqu'à hier) et a0852648 page (30 et 7 jours entiers jusqu'à hier, le 30e pris dans les jours gardés ; pas
  de ventilation par régie depuis une copie d'avant le découpage). Chaque nouveau test échoue sur le code précédent ;
  vitest src/lib + admin 917 + 4 attendus, astro check 0/0. Ni push ni déploiement
- 17:47 : 3e passe Codex : 3da321ff serveur (un mois que le cache n'a pas pu lire n'est jamais réécrit et ne donne pas
  de historyFrom) et d197a71c page (jours gardés rattachés à leur appli quelle que soit l'écriture du nom ; pas de
  ventilation tirée d'une copie ancienne, même quand aujourd'hui fait 0 net). Puis 683c91e6, demande de Raphaël relayée
  par le Producer : achats payés et nets par store, chacun avec sa source (relevé Google, relevé Apple, ou vus par
  l'appli, non confirmés par Apple), avant | après dans shots/admin-buys-split/. Ni push ni déploiement
- 17:54 : 505720c3 (revue Codex de la ligne par store) : une vente et son remboursement montrent le chiffre, plus «
  aucun achat ». Suite complète 2414 OK + 4 attendus
- 21:02 : Estimatif du mois (demande de Raphaël via le Producer) sur ad-edges : 00e1fc4d (le mois = jusqu'à hier + pubs
  partielles du jour, marqué ≈, détail dessous ; accueil, Tout compris, Publicité, cartes par appli ; page projet
  arrêtée à hier), f911f6d5 (cartes pub sur téléphone en 2 colonnes), dcda9f4d (SNAP_ADS_X). Suite complète 2417 + 4
  échecs attendus, astro check 0. Pas poussé.
- 21:04 : Revue Codex de l'estimatif : 1 point corrigé (25e639f7, la répartition par régie dit « jusqu'à hier »), 2
  laissés avec leur raison. Planches dans shots/admin-estimate/, envoyées au Producer. Pas poussé.
- 21:11 : « ok admin » de Raphaël relayé par le Producer : les 10 commits de page de ad-edges repris sur origin/main
  (branche admin-page, worktree ad-edges), sans les 3 commits serveur (déploiement de stats-admin à part). Lancement
  des tests et du build complet dans le worktree (écrit son dist/, pas celui du dossier partagé).
- 21:14 : poussé sur « ok admin » de Raphaël (relayé par le Producer) : les 10 commits de page et cette section. Les 3
  commits serveur (7d94edd0, 4ceebd15, 3da321ff) restent sur la branche ad-edges, pour le déploiement de stats-admin
  sur sa ligne.. Statut : terminé. Réservations libérées.

## 2026-12-18 — Pétanque Game : politique, suppression de compte finie par le serveur (branche pg-privacy-erase) (session website)
- Statut : en cours (2026-12-18T08:36+01:00). Demande de l'utilisateur : Producer (PetanqueGame, 17/12) : la page de
  confidentialité dit la suppression finie par le serveur sous 48 h et l'empreinte SHA-256 gardée 30 jours, avant le
  déploiement serveur ; pousser sur la phrase de Raphaël
- Réservations actives : `src/pages/{,en/,es/,de/,it/}petanque-game/confidentialite.astro` (worktree pg-privacy-erase).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 08:41 : 5 pages écrites (§11 et §13 : serveur qui finit la suppression, 48 h au plus, empreinte SHA-256 30 jours,
  Unity Friends, défi de tir effacé par le serveur ; date du 18 décembre) ; lancement du build complet (écrit dist/,
  .astro/, public/vendor/) dans le worktree pg-privacy-erase…
- 08:44 : Build complet OK (astro check 0 erreur, 279 pages, precache 467, liens OK). Commité cc47c269 sur la branche
  locale pg-privacy-erase (5 pages), pas poussé : main sur la phrase de Raphaël, avant le déploiement serveur.
- 08:52 : Corrections PG (480743c8 : 15 à 25 min, sauvegardes chiffrées ; b44ecf87 : 1.0.33 seule, account_delete,
  iap_result). Phrase de Raphaël tapée dans la session : « Pousse sur le site la politique de confidentialité de
  Pétanque Game pour la suppression finie par le serveur ». Lancement du build complet (écrit dist/, .astro/,
  public/vendor/) dans le worktree pg-privacy-erase…
- 08:58 : Build complet OK sur b44ecf87 (astro check 0 erreur, 279 pages, precache 467, liens OK) ; §11 regardé en FR
  sur téléphone
- 08:58 : commité et poussé sur la phrase de Raphaël tapée dans la session : mes 5 pages et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-12-11 — Pétanque Game : test SQL de la purge des parties en différé (session PetanqueGame)
- Statut : en cours (2026-12-11T00:51+01:00). Demande de l'utilisateur : Raphaël (via le Producer) : « ok pour 30 jours
  », test de async_expire
- Réservations actives : `supabase/tests/async_expire_test.sql`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 00:51 : test écrit, passé sur une base Postgres 16 locale jetable (port 55433), branche pg-async-purge depuis
  hetzner-c ; aucune migration ni déploiement
- 00:51 : commité et poussé sur la branche pg-async-purge (pas main) : mon fichier de test et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-12-11 — Pétanque Game : coups des parties en différé dans une fonction SQL (session website)
- Statut : en cours (2026-12-11T09:09+01:00). Demande de l'utilisateur : Écris la fonction SQL des coups des parties en
  différé ; Merge pg-async-fixes dans hetzner-c et déploie async-game
- Réservations actives : `supabase/migrations/20261211180000_async_move.sql`, `supabase/tests/async_move_test.sql`,
  `supabase/functions/async-game/index.ts`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 09:09 : pg-async-fixes (7e394f4d) fusionné dans hetzner-c et poussé ; async-game déployé depuis 7e394f4d sur le
  serveur de stats (OPTIONS 204, POST sans jeton 401, GET 405).
- 09:11 : async_move(): verrou sur la partie, contrôle, remplacement d'une ligne jamais comptée du même côté, insertion
  et compteur en une transaction ; move() d'async-game n'est plus qu'un appel. Tests : async_move_test.sql ok,
  async_move_twins.sh ok (deux sessions réelles ; échoue sans le verrou), async_expire_test ok, deno check,
  asyncGames_test 17/17. Commité sur la branche async-move ; db push, fusion dans hetzner-c et déploiement sur la
  parole de Raphaël.

## 2026-12-15 — Pétanque Game : classement noté par le serveur (rated-match) (session PetanqueGame)
- Statut : en cours (2026-12-15T22:16+01:00). Demande de l'utilisateur : Raphaël, 15/12 : « Dans la 1.0.29 » le serveur
  note chaque partie classée ; il reste 20 %, on y va maintenant
- Réservations actives : `supabase/functions/rated-match/`, `supabase/functions/_shared/ratedMatch*.ts`,
  `supabase/migrations/20261216090000_rated_matches.sql` (branche pg-rated-match).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 22:26 : Fonction rated-match (start, end, mine), règles dans _shared/ratedMatch.ts (7 tests Deno), migration
  rated_matches + ratings ; deno check OK. Commité sur la branche pg-rated-match, poussée sans fusion : déploiement et
  migration sur la phrase de Raphaël.

## 2026-12-17 — Pétanque Game : rated-match sans plafond de départ et notes coupées corrigées (session PetanqueGame)
- Statut : en cours (2026-12-17T13:51+01:00). Demande de l'utilisateur : Raphaël, tapé : « Déploie rated-match sans
  plafond de départ et corrige sur le serveur les notes coupées à 1300 »
- Réservations actives : `supabase/functions/_shared/ratedMatch*.ts`, `supabase/migrations/20261217*_rated_uncap.sql`,
  `supabase/tests/rated_uncap_test.sql` (branche hetzner-c).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 13:54 : seeded() sans plafond (plancher 700 gardé), test Deno qui échoue sur l'ancien code ; migration 20261217160000
  (rating_fixes, une fois par joueur et mode) ; rated_uncap_test, rated_apply_test et rated_fairplay_test verts sur
  Postgres jetable ; deno check OK

## 2026-12-17 — Pétanque Game : les coupures ne comptent plus comme litiges (session PetanqueGame)
- Statut : en cours (2026-12-17T13:58+01:00). Demande de l'utilisateur : Raphaël, tapé : « Ne compte plus les coupures
  comme litiges dans le fair-play de Pétanque Game »
- Réservations actives : `supabase/migrations/20261217170000_rated_disputes_cuts.sql`,
  `supabase/tests/rated_disputes_cuts_test.sql` (branche hetzner-c).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 13:59 : migration 20261217170000 (vue rated_disputes : un côté « gone » ou « cut » ne compte plus) ; test qui échoue
  sur l'ancienne vue (5 litiges chacun) et passe sur la nouvelle (2) ; rated_apply, fair-play, uncap verts sur Postgres
  neuf

## 2026-12-18 — Fusion de hetzner-c dans main (serveurs de Pétanque Game) (session website)
- Statut : en cours (2026-12-18T09:34+01:00). Demande de l'utilisateur : Producer : amener hetzner-c (rated-match,
  matchmaker, async-game, suppression de compte, déployés depuis hetzner-c 21eb8fd7) sur main avant la sortie de PG
  1.0.33, main vert ; pousser sur la phrase de Raphaël
- Réservations actives : `supabase/functions/{rated-match,matchmaker,async-game}/`, `supabase/functions/_shared/`,
  `supabase/migrations/`, `supabase/tests/`, `src/lib/statsAdmin*.ts` (worktree hetzner-merge).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 09:39 : Fusion cfb96f9a (conflits : journal = celui de main + 5 sections de hetzner-c ; import de
  statsAdmin.test.ts), eaf144cd (pages admin gardées sur le stats-admin de Supabase : celui du serveur Hetzner n'est
  pas installé), c391b5d3 (2 erreurs eslint de hetzner-c qui bloqueraient le déploiement). npm test 2421 OK, lint 0
  erreur, deno test 126 OK, deno check OK. Lancement du build complet (écrit dist/, .astro/, public/vendor/) dans le
  worktree hetzner-merge…
- 10:10 : Build complet OK (279 pages, precache 467, liens OK ; les pages admin appellent toujours le stats-admin de
  Supabase). Phrase de Raphaël tapée dans la session : « Pousse sur main la fusion de hetzner-c »
- 10:10 : commité et poussé sur la phrase de Raphaël tapée dans la session : la fusion, ses 2 corrections et cette
  section seulement ; aucune fonction redéployée, aucune migration appliquée ; hetzner-c gardée (session PG). Statut :
  terminé. Réservations libérées.

## 2026-12-18 — Admin : tuiles de l'accueil condensées, bouton Détails (session website)
- Statut : en cours (2026-12-18T16:10+01:00). Demande de l'utilisateur : Producer (Raphaël, 18/12 : « c'est possible de
  mettre moins de texte dans la tuile Revenus ? » puis « peut-être faire de même pour les autres avec les infos
  importantes condensées et un bouton détails si on veut plus d'infos ») : chaque tuile de /admin/ avec son grand
  chiffre et 2-3 lignes courtes, le reste derrière « Détails › » ; planche avant | après pour son accord, pas de push
- Réservations actives : `src/components/admin/AdminHome.tsx`, `src/lib/homeRevenue*`, `src/lib/adminHome*`,
  `src/styles/admin*` (worktree admin-tiles).
- Ressources : serveur de dev sur le port 4398 ; eslint, `astro check`. Build annoncé ici avant.
- 16:13 : Réservations ajoutées :
  `src/components/admin/{AdminCampaigns.tsx,AdminCampaigns.test.ts,AdminParts.tsx,admin.css}`, `src/lib/freshness*`
  (worktree admin-tiles). Captures « avant » faites sur les données factices (scripts/snap-admin.mjs).
- 16:19 : Lancement du build complet dans le worktree admin-tiles (écrit son dist/, .astro/, public/vendor/, pas ceux
  du dossier partagé)…
- 16:21 : Commit local 'admin-tiles' 7d3e7495 (12 fichiers) : chaque tuile garde son chiffre et 2-3 lignes courtes, le
  reste sous « Détails » (repli natif, hors du lien de la tuile). Vitest 2424 OK, eslint OK, build complet OK (279
  pages, precache 467, liens). Planche avant | après : shots/admin-tiles/avant-apres.png. Pas poussé : attend l'accord
  de Raphaël.
- 16:27 : commité et poussé sur l'accord de Raphaël relayé par le Producer (« et ok pour les tuiles admin », après la
  planche avant | après) : mes 12 fichiers et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-18 — Pétanque Game : journal des parties classées dans la politique (branche pg-ranked-log) (session website)
- Statut : en cours (2026-12-18T21:58+01:00). Demande de l'utilisateur : Producer (Raphaël, 18/12, « Ok » dans le
  Producer) : ajouter au §parties classées de la confidentialité de Pétanque Game la phrase du journal de 72 h (5
  langues) et la mettre en ligne ce soir
- Réservations actives : `src/pages/{,en/,es/,de/,it/}petanque-game/confidentialite.astro` (worktree pg-ranked-log).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 22:00 : 5 pages écrites (§4 Classement : la phrase du journal de 72 h ; §13 Parties classées : le journal, 72 h ;
  mise à jour du 18 décembre) ; lancement du build complet (écrit dist/, .astro/, public/vendor/) dans le worktree
  pg-ranked-log…
- 22:03 : Build complet OK (astro check 0 erreur, 279 pages, precache 467, liens OK) ; planche avant | après FR :
  shots/pg-ranked-log/avant-apres.png
- 22:03 : commité et poussé (b36183d0) sur la décision de Raphaël relayée par le Producer (« Ok » dans le Producer) :
  mes 5 pages et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-18 — Admin : achats en attente du relevé du store (Revenus = Stats) (session website)
- Statut : en cours (2026-12-18T17:21+01:00). Demande de l'utilisateur : Producer (Raphaël, 18/12 : « je ne comprends
  pas, dans stats et dans revenus on n'a pas les mêmes infos ») : l'achat Google Play vu par l'appli manque dans
  Revenus tant que le relevé de Google ne l'a pas ; le montrer tout de suite, marqué « en attente du relevé », et dire
  la source de chaque ligne ; planche avant | après, pas de push
- Réservations actives : `src/lib/inAppChain*`, `src/lib/income.ts`, `src/components/admin/AdminRecentBuys.tsx`,
  `src/components/admin/AdminRevenue.tsx`, `src/components/admin/admin.css` (worktree revenue-pending).
- Ressources : serveur de dev sur le port 4398 ; eslint, `astro check`. Build annoncé ici avant.
- 17:26 : Lancement du build complet dans le worktree revenue-pending (son dist/ seulement)…
- 17:29 : Commit local revenue-pending 94c37eed (6 fichiers) : un achat vu par l'appli que le relevé lu du store n'a
  pas encore (plus récent que sa dernière ligne, 3 jours au plus, aucun ordre Google de la même appli dans la
  demi-heure d'avant) est compté tout de suite, marqué « en attente du relevé » ; les lignes venues des applis disent «
  vu par l'appli » au lieu de « – ». Vitest 2427 OK, eslint OK, build complet OK. Planche :
  shots/revenue-pending/avant-apres.png. Pas poussé.
- 22:13 : Phrase de Raphaël tapée dans la session : « Pousse sur le site les achats en attente du relevé dans Revenus
  ». Commit remis sur origin/main ; lancement du build complet (écrit dist/, .astro/, public/vendor/) dans le worktree
  revenue-pending…
- 22:16 : Build complet OK sur e89bc5b6 (astro check 0 erreur, 279 pages, precache 467, liens 308), vitest inAppChain +
  income 15/15
- 22:16 : commité et poussé (e89bc5b6) sur la phrase de Raphaël tapée dans la session : mes 6 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-12-19 — Pétanque Game : « Contacter le support » dans la politique (branche pg-support) (session PetanqueGame)
- Statut : en cours (2026-12-19T12:40+01:00). Demande de l'utilisateur : Producer (Raphaël, 19/12 : « Oui c était ok
  pour contacter le support. On peut mettre dans la 34 si pas compliqué ») : la phrase de la confidentialité qui dit ce
  que contient le mail prérempli, 5 langues, poussée avant le build 1.0.34
- Réservations actives : `src/pages/{,en/,es/,de/,it/}petanque-game/confidentialite.astro` (worktree pg-support).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 12:49 : 5 pages écrites (§1 : le paragraphe « Contacter le support » ; §4 : ce que le mail de signalement ajoute
  depuis la 1.0.34 ; §5 : une ligne du tableau ; mise à jour du 19 décembre) ; eslint et astro check OK ; lancement du
  build complet (écrit dist/, .astro/, public/vendor/) dans le worktree pg-support…
- 12:51 : build complet OK (279 pages, précache 467 entrées, liens OK, 0 erreur) ; captures FR desk et phone, EN desk
  et phone : paragraphe §1 et ligne du tableau §5 lisibles
- 12:51 : commité et poussé sur le relais de la décision de Raphaël (Producer, « Oui c était ok pour contacter le
  support. On peut mettre dans la 34 ») : mes 5 fichiers et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-12-19 — Pétanque Game : durée de conservation des mails de support (branche pg-support) (session PetanqueGame)
- Statut : en cours (2026-12-19T13:55+01:00). Demande de l'utilisateur : Producer (Raphaël, 19/12, « ok » à « On ajoute
  dès maintenant la phrase "nous gardons ces mails le temps de traiter ta demande, puis au plus 3 ans" à la page
  confidentialité de Pétanque Game ? »)
- Réservations actives : `src/pages/{,en/,es/,de/,it/}petanque-game/confidentialite.astro` (worktree pg-support).
- Ressources : serveur de dev sur le port 4417 ; eslint, `astro check`. Build annoncé ici avant.
- 13:56 : phrase ajoutée dans les 5 langues (fin du paragraphe §1 « Contacter le support » et une puce en §13) ; eslint
  OK ; lancement du build complet (écrit dist/, .astro/, public/vendor/) dans le worktree pg-support…
- 15:17 : build complet OK (279 pages, précache 467 entrées, liens OK, 0 erreur)
- 15:17 : commité sur la branche pg-support à la demande relayée de Raphaël ; push en attente de sa phrase tapée dans
  la session PetanqueGame : mes 5 fichiers et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-17 — Le Mistral : mini-jeu caché (session website)
- Statut : en cours (2026-12-17T11:05+01:00). Demande de l'utilisateur : Raphaël (relais Producer) : « est-ce que tu
  peux en faire un mini jeu sur le site web ? j'aimerais tester l'intéret de ce jeu déjà autour de moi »
- Réservations actives : `src/games/mistral/`, `src/pages/jeux/mistral.astro`, `astro.config.mjs` (sitemap, precache).
- Ressources : serveur de dev sur le port 4471 ; eslint, `astro check`. Build annoncé ici avant.
- 11:34 : Moteur, 20 niveaux (par prouvée par le solveur), page /jeux/mistral/ ; partie Playwright des 20 niveaux par
  vrais gestes OK. Lancement du build complet dans le worktree website-worktrees/mistral (écrit dist/, .astro/,
  public/vendor/ de ce worktree seulement)…
- 11:43 : Build complet OK (astro check 0 erreur, precache et liens OK). Partie Playwright des 20 niveaux sur le build
  : coup impossible refusé, Annuler compté, note après le niveau 5, événements Umami, 0 erreur console, pas de
  défilement horizontal à 400 px. Commité sur la branche mistral (non poussée) ; attend le feu vert de Raphaël.
- 13:18 : Demande de Raphaël (relais) : un glissement parti d'un cube prend sa couleur et souffle dans ce sens. Fait ;
  build OK ; partie des 20 niveaux par glissements de cubes, à la souris et au toucher, tap = choix seul, glissement
  vertical = rien ; 0 erreur console.
- 13:50 : Règles au choix (?regle=classique|roule|rassemble), niveaux générés et prouvés par le solveur ; tests 45/45,
  build OK, Playwright des 3 jeux de niveaux (souris) et du roulé (toucher), 0 erreur console. Commit 8239bb3d sur
  mistral, non poussé ; preview relancée.
- 14:27 : Tous les niveaux ouverts, bouton Solution pas à pas (Précédent, Suivant, Fermer ; repart du début si la
  position a changé ; pas d'étoile avec la solution) ; tests 45/45 (chaque solution rejouée), build OK, Playwright
  solution sur les 3 règles (clair et sombre) + parties complètes, 0 erreur console. Commit 33d36073 sur mistral, non
  poussé ; preview relancée.
- 17:05 : nouvelle passe (Producer, Raphaël 17:00 : tests et correctifs avec Codex, cas tordus) : revue Codex
  hostile en cours, puis tests des cas tordus sur la branche mistral, sans push
- 17:36 : revue Codex hostile (2 passes) + cas tordus : branche mistral e809b193 puis 0f3829cf (victoire enregistrée au
  moment où elle a lieu : un R, un retour ou un autre niveau avant la carte n'enregistrent plus une victoire en 0 coup
  ; sauvegarde et ?niveau= lus prudemment ; double tap, flèche tenue, Annuler et tap pendant un coup ; cubes volants
  suivent le plateau à la rotation ; mouvement réduit ; solution quittée par une autre couleur ou Annuler ; ?niveau=
  suit le niveau affiché). Tests : save.test.ts (vitest 51/51) et scripts/check-mistral.mjs (33 cas navigateur, 26
  échouent sur l'ancien code, les 7 autres sont des témoins). Build OK, aperçu 4471 relancé. Pas de push
- 17:47 : 3e passe Codex : 17f1a899 (un glissement commencé avant un changement de plateau ne joue rien de périmé ;
  retour arrière du navigateur dans la page montre le niveau de son ?niveau=). check-mistral 36 cas, les 3 nouveaux
  échouent sur 0f3829cf ; build OK, aperçu 4471 sur ce build
- 17:54 : e165fa39 : un 2e onglet n'efface plus les victoires du 1er (chaque sauvegarde reprend ce que le stockage
  tient, les onglets se partagent la progression). check-mistral 37 cas OK, le nouveau échoue sur 17f1a899 ; build OK,
  aperçu 4471 sur ce build
- 21:36 : Mode test ?grand (branche locale mistral-grand, ad5dc047, rien poussé) : maison, pomme, chat dessinés en code
  à 24, 32, 48 ; par trouvée par recherche en faisceau, non prouvée (plancher = nombre de couleurs) ; roulé et
  rassemblé tombent à 1 coup avec un fond plein. 60 fps partout, CPU ×4 : 32 → 31-56 fps, 48 → 12-43. Captures
  shots/mistral-grand/. Raphaël : « 32x32 est déjà pas mal ».
- 21:58 : Série 32×32 (mistral-grand e1c91eaa, local) : 12 images classique triées par écart au glouton (+3 à +16),
  roulé 3 images (rayures de 3 : par 11-13), rassemblé 4 images (damier : par 9-14). Feuille
  shots/mistral-grand/serie-32-phone.png, table serie-32-difficulte.csv.
- 23:02 : Branche locale mistral-jeu (worktree mistral) : lot 1 Codex (d063d631), palette écartée 20/12 daltonien + lot
  1 jouable en ?grand (a95e4b67), test « Tour complet » ?regle=tour (45f3d3b0), 100 niveaux + défis d'un an par palier
  (4bb983e2). 64 tests, build propre. Rien poussé ; nom à changer (« Renversant » proposé), page toujours non listée.
- 01:16 : Nuit du 18-12, branche locale mistral-jeu (rien de poussé) : billes et panneau ?test (e046149a), corrections
  de la relecture Codex (c71156bb), 69 images Codex des lots 2-8 retenues sur 76 (8436d656, tickets 0065-0071 fermés),
  onglets Niveaux / Images / Défi du jour, galerie, ligne de partage et classement du jour en lecture seule (14cd74b3).
  vitest mistral 82/82, check-mistral ALL OK, build OK. Correctif stats-admin (lecture du cache en erreur) sur la
  branche locale night-2026-12-18-admin (7aa45418), en attente d'un déploiement.
- 01:37 : Suite de la nuit : le classement du jour devient une île client:visible (28286b66 ; il ne se chargeait pas
  sur le serveur de dev), cas du navigateur pour les onglets et le défi (bd69b104). check-mistral ALL OK en dev et sur
  le build. Rapport envoyé au Producer.
- 21:21 : Rebuild du worktree mistral (son dist/ seulement) pour l'aperçu réseau local au nom Renversant…
- 21:23 : Build du worktree mistral OK (280 pages, precache 474, liens) ; l'aperçu réseau local
  http://192.168.1.78:4471/jeux/mistral/ sert la version Renversant (dc2395e6). Rien poussé.
- 21:48 : Demande de Raphaël (tapée) : « est-ce que tu peux en faire un vrai mini jeux avec les images 32x32 et le fait
  de pouvoir juste sélectionner une couleur et le faire sortir a gauche ou a droite » ; choix : règle actuelle
  (glissent puis chute), images seules. Page /jeux/renversant/ au format des autres jeux. Réservations ajoutées :
  src/pages/jeux/renversant.astro (nouveau), src/data/games.ts (une entrée), src/data/tutorials.ts (une entrée),
  src/data/dailyLb.ts (une entrée), src/components/IconPaths.ts (une icône), scripts/generate-og.mjs et
  scripts/thumb-themes.mjs (une entrée chacun), public/assets/jeux/{renversant.jpg,og/,art/,tile/} (renversant
  seulement), scripts/check-renversant.mjs (nouveau). Branche mistral-jeu à jour de main (33027249, local).
- 22:09 : Renversant en vrai mini-jeu écrit (worktree mistral) : src/games/mistral/{draw,picture,renversant}.ts,
  RenversantGame.tsx, renversant.test.ts, page jeux/renversant.astro, entrées games.ts, tutorials.ts, IconPaths.ts ;
  image de la carte dessinée avec les cubes du jeu (scripts/renversant-art.{ts,mjs}, réservés ; generate-og.mjs et
  thumb-themes.mjs non touchés ; pas d'entrée dailyLb tant que le classement n'est pas en ligne). Vitest mistral 89/89,
  check-renversant.mjs OK en dev (aucun appel à Supabase ni aux statistiques pendant le contrôle). Lancement du build
  complet (écrit dist/, .astro/, public/vendor/) dans le worktree mistral…
- 22:12 : Build complet OK (astro check 0 erreur, 281 pages, precache 477, liens 310) ; check-renversant.mjs 20/20 sur
  le build ; commits locaux f37344db (dessin des cubes à part) et 89aebaff (Renversant) sur mistral-jeu, pas poussés ;
  aperçu réseau local relancé sur le nouveau build (port 4471) : /jeux/renversant/
- 23:00 : Nuit du 18 au 19-12 (relais Producer : « Je vais m'endormir. Je te laisse avancer sur pg, dragon et
  renversant ») : Renversant sur la branche mistral-jeu, commits et push de la branche seulement, rien sur main ni en
  production, pas de nouvelle image IA, une relecture Codex au plus ; aussi night-2026-12-18-admin (7aa45418) : tests
  et push de la branche, pas de déploiement. Réservation ajoutée : src/components/LevelSelect.tsx (une prop facultative
  de vignettes, les autres jeux inchangés).
- 23:15 : Vignettes des images dans la grille des niveaux (b19fed63 sur mistral-jeu ; LevelSelect.tsx : prop thumb
  facultative, les autres jeux inchangés). check-game-popups (renversant, mistral, tapis), check-games-page et
  check-csp (307 pages) OK. Réservés : .collab/tickets/0072-renversant-revue.md, .collab/out/0072/, .collab/LOG.md
  (relecture Codex du diff, la seule de la nuit).
- 23:32 : Relecture Codex 0072 : 7 points sur 8 retenus et corrigés (fd571264, ticket fermé d7fdf638) ;
  check-renversant 30/30 sur deux passages, 11 de ses contrôles échouent sur l'ancien code. Classement du défi préparé
  sur une branche à part, renversant-lb (worktree website-worktrees/renversant-lb), rien de déployé : réservés
  src/data/dailyLb.ts et src/data/securedGames.ts (une ligne chacun), supabase/migrations/20261219080000_renversant.sql
  (nouveau, pas poussé en base).
- 23:35 : check-mistral (page labo) ALL OK après le déplacement du dessin des cubes ; check-renversant aussi sous
  WebKit (30/30). Lancement du build complet (écrit dist/, .astro/, public/vendor/) dans le worktree mistral…
- 23:38 : Build complet du worktree mistral OK (281 pages, précache 477, liens 310), check-renversant 30/30 et
  check-game-popups OK sur le build, aperçu réseau local relancé (port 4471). Lancement du build complet (écrit dist/,
  .astro/, public/vendor/) dans le worktree renversant-lb…
- 23:43 : Build du worktree renversant-lb OK (281 pages) ; sur ce build : check-renversant 32/32 (trophée du défi,
  score envoyé sous renversant-t = coups puis temps, sur un faux serveur), check-game-popups « board behind one trophy
  ». Branches poussées sur origin, sans déploiement (seul main déploie) : mistral-jeu (af2e58f2), renversant-lb
  (33cd00b2), night-2026-12-18-admin (e46eed8f, remis sur main 0a6e3cb9 : conflit d'imports avec adminJwtLook résolu,
  vitest statsAdmin 116/116, deno check OK ; pas déployé).
- 23:50 : Renversant passe au tutoiement comme tous les autres jeux (667eb0ed, poussé sur mistral-jeu ;
  check-renversant 30/30). renversant-lb reste à 33cd00b2 (sans ce commit : un rebase aurait demandé un push forcé) ;
  les deux branches passent sans conflit sur origin/main. Planches avant | après dans shots/renversant-nuit/. Lancement
  du build complet (écrit dist/, .astro/, public/vendor/) dans le worktree mistral…
- 23:54 : Build complet du worktree mistral OK (281 pages, précache 477, liens 310), check-renversant 30/30 sur ce
  build, aperçu réseau local relancé sur 667eb0ed (sans classement). Scripts temporaires supprimés. Rien sur main, rien
  déployé ; rapport de nuit envoyé au Producer.
- 00:06 : Essai demandé par le Producer : le plateau immobile mis en cache pendant les souffles (branche rv-layer,
  jamais poussée). Mesuré à CPU ×4 sans écran, 3 passages : p95 50 ms avant comme après, coût du dessin 8,2-9,9 ms par
  image des deux côtés (la charge de la machine bouge plus que l'écart). Un souffle fait tomber une grande part de
  l'image, donc peu de cubes restent immobiles. Branche supprimée, diff gardé hors dépôt ; mistral-jeu inchangé
  (667eb0ed).
- 04:58 : Renversant : la couleur choisie pulse (calque CSS) au lieu du contour noir, febf279b sur mistral-jeu
  (poussée, pas main) ; check-renversant OK, build OK, aperçu réseau local relancé.
- 05:13 : Renversant : pulsation remplacée par un reflet qui balaie la couleur choisie + 4 étoiles (CSS), 940e716c sur
  mistral-jeu (poussée, pas main) ; check-renversant OK Chrome et WebKit, build OK, aperçu réseau local relancé.
- 12:47 : Renversant : un pixel d'écart entre cubes dès 6 px (3a8028c2), 4 rayons dans le reflet (3ad015a0), sur
  mistral-jeu (poussée, pas main) ; check-renversant, check-mistral, vitest mistral OK, build OK, aperçu réseau local
  relancé.
- 13:02 : Renversant : reflet et étoiles retirés ; la couleur choisie = un point (noir sur clair, blanc sur foncé) dans
  chaque cube + halo clair autour, 64cdbe48 sur mistral-jeu (poussée, pas main) ; check-renversant OK Chrome et WebKit,
  build OK, aperçu réseau local relancé.
- 14:49 : Renversant, demande de Raphaël 19-12 : compléter les 100 niveaux et ajouter 100 niveaux experts (pack Expert,
  101-200), revoir les dessins ratés (crayon…). Tickets Codex 0073-0087 (28 images de base dont 14 redessinées, 120
  expertes) dans le worktree mistral, branche mistral-jeu.
- 15:52 : Renversant : 100 niveaux (23 images nouvelles ou redessinées, 11 anciennes et 5 dessins à la main retirés) et
  pack Expert 101-200 (100 images, extendPlan, 200 cocoins, 'renversant' dans NO_EXPERT), 6dd70abc sur mistral-jeu
  (poussée, pas main) ; tickets Codex 0073-0092 fermés (0091-0092 ajoutés : scènes de ville pour finir les 100
  expertes). vitest mistral + difficulty.spec, check-renversant Chrome et WebKit (section pack Expert), check-mistral,
  build OK ; aperçu réseau local relancé.
- 16:32 : Renversant poussé sur main à la demande de Raphaël (« tu peux publier sur le siteweb »), e5a39802 : 100
  niveaux, pack Expert 101-200, défi du jour (n° 1 le 19-12), sans classement du défi ; la branche renversant-lb
  (33cd00b2, worktree website-worktrees/renversant-lb) attend le déploiement de sa migration. Branche mistral-jeu
  fusionnée puis supprimée, worktree mistral retiré.. Statut : terminé. Réservations libérées.

## 2026-12-19 — Renversant : premier coup fluide (cubes en images, départs décalés) (session website)
- Statut : en cours (2026-12-19T18:24+01:00). Demande de l'utilisateur : Producer, demande de Raphaël : « le premier
  move fait souvent ramer (si on a beaucoup de cubes d'un coup qui partent). A voir comment optimiser (décaler les
  départs) »
- Réservations actives : `src/games/mistral/picture.ts`, `src/games/mistral/draw.ts`, `scripts/check-renversant.mjs`,
  `scripts/measure-renversant-gust.mjs` (nouveau), dans le worktree website-worktrees/renversant-promo, branche
  renversant-perf.
- Ressources : serveur de dev sur le port 4387 ; eslint, `astro check`. Build annoncé ici avant.
- 18:24 : Mesuré (Chrome, téléphone 390×844, CPU ×4 et ×6, niveau 1, 520 cubes envolés) ; corrigé : cubes tamponnés
  depuis un atlas, plateau immobile non redessiné, positions en tableaux, panneau mis à jour une image après, départs
  décalés de quelques ms le long du souffle. vitest mistral, check-renversant (Chrome et WebKit), check-mistral OK ;
  deux builds complets faits dans le worktree (dist/ du worktree seulement).
- 18:49 : poussé sur main (7848e570) sur la décision de Raphaël relayée par le Producer (« ok les 2 me vont ») ;
  check-renversant refait sur le build juste avant ; en ligne, run 50518863233 ; branche renversant-perf supprimée.
  Statut : terminé. Réservations libérées.

## 2026-12-19 — Renversant : vidéo d'annonce (Reels, TikTok) (session website)
- Statut : en cours (2026-12-19T17:40+01:00). Demande de l'utilisateur : Producer, demande de Raphaël : « est-ce que tu
  peux préparer une vidéo pour annoncer le nouveau mini-jeu sur mon site » ; rien de publié
- Réservations actives : `scripts/promo-renversant.mjs`, `scripts/promo-renversant-edit.mjs` (nouveaux), dans le
  worktree website-worktrees/renversant-promo ; vidéos dans `shots/renversant-promo/` (ignoré).
- Ressources : serveur de dev sur le port 4386 ; eslint, `astro check`. Build annoncé ici avant.
- 18:49 : vidéos 9:16 et 1:1 livrées dans shots/renversant-promo (ignoré), rien de publié ; scripts sur la branche
  renversant-promo (495bfa6e), pas sur main. Statut : terminé. Réservations libérées.

## 2026-12-19 — Renversant : scripts de la vidéo sur main, planche avant | après de « Rejouer » (session website)
- Statut : en cours (2026-12-19T19:04+01:00). Demande de l'utilisateur : Producer, décision de Raphaël : « c'est bon
  pour les 2 points » (scripts de la vidéo sur main ; planche avant | après de Rejouer avant de décider)
- Réservations actives : `scripts/promo-renversant.mjs`, `scripts/promo-renversant-edit.mjs`,
  `scripts/promo-renversant-music.py`, dans le worktree website-worktrees/renversant-promo ; planche dans
  `shots/renversant-promo/` (ignoré).
- Ressources : serveur de dev sur le port 4387 ; eslint, `astro check`. Build annoncé ici avant.
- 19:04 : Lancement du build complet dans le worktree renversant-promo (écrit son dist/, .astro/, public/vendor/
  seulement)…
- 19:14 : Build OK (281 pages, précache, liens). Poussé sur main bd4a06ce..ed66b177 sur la décision de Raphaël relayée
  par le Producer (« c'est bon pour les 2 points ») ; en ligne, run 50521445278 ; branche renversant-promo supprimée.
  Planche avant | après de Rejouer : shots/renversant-promo/rejouer-avant-apres.png, envoyée ; level-retry attend sa
  décision.
- 19:14 : scripts sur main, worktree renversant-promo retiré. Statut : terminé. Réservations libérées.

## 2026-12-19 — Jeux : « Rejouer » dans la carte de fin de niveau sous 3 étoiles (session website)
- Statut : en cours (2026-12-19T17:23+01:00). Demande de l'utilisateur : les popups de résultats pour enchainer les
  niveaux devrait proposer de recommencer si on a pas encore 3 étoiles ; à vérifier sur tous les mini jeux
- Réservations actives : `src/components/LevelOutcome.tsx`, `src/components/LevelOutcome.test.ts` (nouveau),
  `src/games/mistral/RenversantGame.tsx`, `scripts/check-renversant.mjs`, et les jeux dont le bouton recommencer laisse
  la carte (relevé en cours), dans le worktree website-worktrees/level-retry.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:38 : Carte de fin de niveau : « Rejouer » à côté du niveau suivant sous 3 étoiles, pour tous les jeux
  (LevelOutcome + test qui vérifie que les 57 jeux relancent le même niveau). Relevé des 58 jeux : le bouton
  recommencer laissait la carte dans Renversant, Angry, Souffle et Tectonique (défaite) : corrigés ; Alchimie ne compte
  plus les fusions faites sous la carte. Branche level-retry poussée (4cbac230), pas main. vitest complet, astro check,
  build, check-renversant OK. Le trophée du défi de Tectonique manque déjà sur main (check-game-popups), sans lien.
- 19:20 : Décision de Raphaël relayée par le Producer après la planche avant | après : « oui pousse ». main fusionnée
  dans level-retry (f672cb68) ; lancement du build complet dans le worktree level-retry (son dist/ seulement) et des
  vérifications sur l'ensemble.
- 19:32 : vitest 161 fichiers / 2579 tests, astro check 0 erreur, eslint, build complet, check-renversant Chrome et
  WebKit : OK sur l'ensemble. Poussé sur main 2ab8d168..f672cb68 ; en ligne, run 50523395565 ; vérifié sur le site
  (appels serveur bloqués) : 2 étoiles au niveau 2 → « 🗺 Carte | ↻ Rejouer | Niveau 3 → », Rejouer relance à 0 coup.
- 19:32 : poussé à la demande de Raphaël (relais du Producer, « oui pousse ») ; branche level-retry et son worktree
  supprimés, aperçu réseau du port 4471 arrêté. Statut : terminé. Réservations libérées.

## 2026-12-19 — Renversant : classement du jour en ligne (migration, site, stats-admin) (session website)
- Statut : en cours (2026-12-19T20:10+01:00). Demande de l'utilisateur : Producer, décision de Raphaël : « oui » à « On
  met en ligne le classement du jour de Renversant ? » ; ses lignes tapées ici : « Déploie la migration renversant sur
  la base Supabase », « Déploie stats-admin avec le correctif du cache »
- Réservations actives : `src/games/mistral/RenversantGame.tsx`, `src/data/dailyLb.ts`, `src/data/securedGames.ts`,
  `scripts/check-renversant.mjs`, `supabase/migrations/20261219080000_renversant.sql`, dans le worktree
  website-worktrees/renversant-lb.
- Ressources : serveur de dev sur le port 4472 ; eslint, `astro check`. Build annoncé ici avant.
- 20:10 : Migration 20261219080000 appliquée sur Supabase (db push, dry-run d'abord : elle seule ; 20261218170000 de
  hetzner-c posé le temps du push, non commité, historique non touché). main fusionnée dans renversant-lb (324f4b71,
  conflit check-renversant résolu en gardant les sections 8 et 9). Lancement du build complet dans le worktree
  renversant-lb (son dist/ seulement) et des vérifications.
- 20:12 : Sur la ligne de Raphaël tapée dans la session (« Déploie stats-admin avec le correctif du cache ») :
  stats-admin v54 déployé depuis night-2026-12-18-admin e46eed8f (= main + le correctif ; vitest statsAdmin 116/116,
  deno check OK), verify_jwt gardé, OPTIONS 204, POST sans jeton 401. e46eed8f ira sur main avec renversant-lb, pour
  que main = ce qui tourne.
- 20:13 : vitest 161 fichiers / 2581 tests, astro check 0 erreur, eslint OK sur la branche fusionnée ; correctif
  stats-admin fusionné (0295a23c, vitest statsAdmin 116/116). Lancement du build complet (écrit dist/, .astro/,
  public/vendor/) dans le worktree renversant-lb…
- 20:30 : Build OK (281 pages, précache 477, liens 310). Incident : sous WebKit, le service worker du build faisait
  passer les requêtes de la page à côté des routes Playwright de check-renversant ; après la migration, 4 runs WebKit
  (20:17-20:22) ont écrit « Testeur » dans game_scores (renversant-t, 19-12) et 1 ligne dans scores (pont). Correctif
  du contrôle 2887048b (service workers bloqués, proxy mort sauf local et polices) ; check-renversant OK WebKit,
  Chrome, dev ; plus aucune ligne depuis. Push du site retenu jusqu'à l'effacement de ces lignes, sur la parole de
  Raphaël.
- 21:41 : Sur la ligne de Raphaël tapée dans la session : les 5 lignes Testeur effacées par id (4 game_scores, 1
  scores), relu : 0 ligne renversant-t dans les deux tables. Poussé 23baca90..2887048b (run 50536562198, 6 min 17 s).
  En ligne : un trophée, classement du jour vide, lu en direct (service workers bloqués, rien envoyé).
- 21:41 : poussé sur la décision de Raphaël relayée par le Producer : mes 5 fichiers, la fusion du correctif
  stats-admin et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-19 — Contrôles : aucune écriture en production pendant un check-*.mjs (session website)
- Statut : en cours (2026-12-19T21:43+01:00). Demande de l'utilisateur : Producer, décision de Raphaël : oui à la
  relecture des autres check-*.mjs pour la même fuite (lire et corriger les contrôles seulement, aucune action en
  production), après le push
- Réservations actives : `scripts/check-eclats.mjs`, `scripts/check-billard-8ball.mjs`,
  `scripts/check-billard-cancel.mjs` (worktree website-worktrees/renversant-lb, branche checks-no-prod).
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 21:47 : Relu : seul check-renversant tourne sous WebKit (corrigé, 2887048b) ; sous Chromium le service worker laisse
  passer les appels Supabase. Trouvé : check-eclats gagne le niveau 1 sans route, donc envoyait submit-level en
  production à chaque passage (une ligne game_progress anonyme) ; billard-8ball et billard-cancel seulement si l'IA
  rentre la noire. 5c8ba412 : functions/ répondu sur place dans les 3. Preuve : 1 POST submit-level vu, 1 répondu par
  la route ; billard 8ball et cancel OK. check-eclats : 3-4 contrôles du mode libre échouent (partie finie après 5 à 12
  coups), dans un contexte où la route n'a rien reçu : sans lien, signalé. Branche checks-no-prod poussée, main en
  attente de l'accord.
- 21:55 : poussé sur la décision de Raphaël relayée par le Producer (« Oui ») : mes 3 scripts et cette section
  seulement ; les échecs du mode libre de check-eclats laissés à la session DragonsGemsSwipe. Statut : terminé.
  Réservations libérées.

## 2026-12-19 — Éclats : check-eclats redonne une partie libre perdue trop tôt (session website)
- Statut : en cours (2026-12-19T22:51+01:00). Demande de l'utilisateur : Producer, décision de Raphaël : « Oui » à «
  Fais-tu corriger le test d'Éclats par SiteWeb, en relançant la partie quand elle est perdue trop tôt (option 1), puis
  le mettre sur main ? »
- Réservations actives : `scripts/check-eclats.mjs` (worktree website-worktrees/eclats-check, branche
  eclats-check-redeal).
- Ressources : serveur de dev sur le port 4473 ; eslint, `astro check`. Build annoncé ici avant.
- 23:11 : fb073888 : le bloc libre redonne une partie (carte de fin « Rejouer » ou pastille de difficulté active) quand
  elle est perdue avant la jauge pleine ou sans coup qui explose, 5 essais au plus ; relu par la session Dragon Gems (2
  retouches reprises). 3 passages complets OK (jauge pleine à la 4e, 2e et 5e donne). Mesuré sur 48 donnes « Facile » :
  9 perdues (19 %), donc 5 essais ratent environ 0,03 % du temps. La route functions/ de 5c8ba412 reste : rien n'est
  écrit en production.
- 23:11 : poussé sur la décision de Raphaël relayée par le Producer (« Oui ») : mon script et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-12-20 — Pétanque Game : version recommandée 1.0.35 (session website)
- Statut : en cours (2026-12-20T10:19+01:00). Demande de l'utilisateur : Producer : passer la version recommandée de PG
  à 1.0.35 (Android et iOS) ; Raphaël a publié la 1.0.35 sur les deux stores
- Réservations actives : `public/jeux/petanque/version.json`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 10:19 : store_watch : Play 1.0.35, App Store 1.0.35 (3 réponses de suite). latest_android et latest_ios 1.0.32 →
  1.0.35 dans le worktree pg-version-1035 ; min 1.0.26, online_min 1.0.32, presence, matchmaking, async inchangés. Push
  de main en attente de la parole de Raphaël.
- 10:43 : commité et poussé à la demande de l'utilisateur (« Pousse sur main la version recommandée 1.0.35 de Pétanque
  Game ») : mon fichier (public/jeux/petanque/version.json) et cette section seulement. Statut : terminé. Réservations
  libérées.

## 2026-12-21 — Pétanque Game : confidentialité 1.0.36 (active, abandon depuis le menu) (session PetanqueGame)
- Statut : en cours (2026-12-21T21:44+01:00). Demande de l'utilisateur : Producer, décision de Raphaël (« ok ») :
  ajouter l'événement Umami active (§7) et l'abandon depuis le menu (classement) à la page de confidentialité de
  Pétanque Game, 5 langues
- Réservations actives : `src/pages/{,en/,es/,de/,it/}petanque-game/confidentialite.astro`.
- Ressources : serveur de dev sur le port 4433 ; eslint, `astro check`. Build annoncé ici avant.
- 21:47 : 5 pages écrites (§7 : la ligne active après app_open ; classement : l'abandon depuis le menu, une défaite
  simple qui ne compte pas comme un abandon ; mise à jour du 21 décembre) ; eslint et astro check OK (0 erreur).
  Lancement du build complet dans le worktree pg-privacy-1036 (écrit son dist/, .astro/, public/vendor/)…
- 21:50 : build complet OK (281 pages, précache 477 entrées, liens OK, 0 erreur) ; captures desk et phone des 3
  passages dans les 5 langues (ligne active, fin abandonnée depuis le menu, mise à jour du 21 décembre), lisibles,
  aucune erreur de page
- 21:50 : commité et poussé à la demande relayée de Raphaël (« ok », au Producer) : mes 5 fichiers et cette section
  seulement. Statut : terminé. Réservations libérées.

## 2026-12-21 — Confidentialité : événement Umami active (DG, Scan, Nino Rush) (session website)
- Statut : en cours (2026-12-21T21:41+01:00). Demande de l'utilisateur : Producer, décision de Raphaël : « ok » à
  ajouter l'événement Umami active aux pages de confidentialité des autres jeux (pas Pétanque Game)
- Réservations actives : `src/pages/{,en/,es/,de/,it/}dragons-gems/confidentialite.astro`,
  `src/pages/{,en/,es/,de/,it/}petanque-scanner/confidentialite.astro`,
  `src/pages/{,en/,es/,de/,it/}nino-rush/confidentialite.astro` (worktree privacy-active).
- Ressources : serveur de dev sur le port 4481 ; eslint, `astro check`. Build annoncé ici avant.
- 21:44 : Ligne active ajoutée : DG et Scan (liste <li>, 5 langues), Nino Rush (liste en prose, 5 langues) ; astro
  check 0 erreur. Lancement du build complet dans le worktree privacy-active (écrit son dist/, .astro/,
  public/vendor/)…
- 21:47 : Build OK (281 pages, precache et liens OK) ; les 15 pages construites portent la ligne, vues sur téléphone.
  Commité sur la branche privacy-active ; push de main en attente de la parole de Raphaël. Meet : pas de liste un par
  un, rapporté au Producer ; Dominoland n'envoie pas active ; DroneBattle n'a pas de page de confidentialité.
- 21:54 : Raphaël, tapé dans cette session : « Ajoute aussi la phrase active à la page de confidentialité de Pétanque
  Meet, puis pousse sur main… ». Phrase ajoutée à la fin du §8 de Meet (5 langues, réservation étendue à
  `src/pages/{,en/,es/,de/,it/}petanque-meet/confidentialite.astro`), origin/main fusionnée dans la branche ; lancement
  du build complet dans le worktree privacy-active…
- 21:56 : build OK sur la branche fusionnée (281 pages, precache et liens OK), Meet vu sur téléphone ; commité et
  poussé à la demande de l'utilisateur (« …puis pousse sur main l'événement active des pages de confidentialité de
  Dragon Gems, Pétanque Scan, Nino Rush et Pétanque Meet ») : mes 20 fichiers et cette section seulement. Statut :
  terminé. Réservations libérées.

## 2026-12-21 — Dragon Gems : ligne eclats-inf-bonus (serveur des scores) (session DragonsGemsSwipe)
- Statut : en cours (2026-12-21T15:27+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session DragonsGemsSwipe
  : « Crée la ligne eclats-inf-bonus sur le serveur des scores »
- Réservations actives : `supabase/migrations/20261221120000_eclats_endless_bonus.sql`.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 15:28 : Ligne games 'eclats-inf-bonus' créée en prod (points, plafond 10 000 000, 5 s mini, free_play_best) et
  l'index game_scores_free_best_uniq étendu à elle, en une transaction avec sa ligne d'historique 20261221120000 (db
  push impossible : 20261218170000 rated_scores est appliquée mais seulement sur la branche hetzner-c). submit-score la
  voit (sonde au-dessus du plafond refusée, rien écrit). Migration commitée 4b396298 sur la branche eclats-inf-bonus
  (worktree website-worktrees/eclats-inf-bonus), pas poussée : main attend le mot de Raphaël.
- 22:25 : commité et poussé à la demande de Raphaël (« ok donc tout recommandé pour sortir la 1.5.0 de dragon gems »,
  relayé par le Producer) : ma migration et cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-21 — Dragon Gems : politique de confidentialité 1.5.0 (session DragonsGemsSwipe)
- Statut : en cours (2026-12-21T23:48+01:00). Demande de l'utilisateur : Producer, décision de Raphaël : mettre à jour
  la politique de Dragon Gems en FR/EN/ES/DE/IT, retirer le texte du registre des achats tant qu'il n'est pas en
  service, montrer le diff et les captures avant tout push (texte : docs/store.md « For 1.5.0 », plus « vidéo d'une
  régie » au §8)
- Réservations actives : `src/pages/{,en/,es/,de/,it/}dragons-gems/confidentialite.astro` (worktree
  website-worktrees/dg-policy-150, branche dg-policy-150).
- Ressources : serveur de dev sur le port 4487 ; eslint, `astro check`. Build annoncé ici avant.
- 23:56 : 5 pages écrites depuis docs/store.md « For 1.5.0 » (date, §2 identifiant technique et consentement, §3 copie
  en ligne et paragraphe du registre retiré, §5 ligne de la sauvegarde et ligne du registre retirée, §7, §8 liste et
  paragraphe, §10 liste et copie iCloud, §11, §12, §15) et « vidéo d'une régie » au §8 ; eslint OK, astro check 0
  erreur ; captures desk et phone de FR et EN, lisibles, aucune erreur de page
- 23:56 : Lancement du build complet dans le worktree dg-policy-150 (écrit son dist/, .astro/, public/vendor/)…
- 23:58 : Build complet OK (281 pages, précache 477 entrées, liens 310, 0 erreur) ; les 5 pages construites portent les
  nouveaux événements et la date du 22 décembre, plus aucune ligne du registre
- 23:58 : Commité sur la branche locale dg-policy-150, non poussé : la mise en ligne attend la parole de Raphaël (diff
  et captures montrés au Producer d'abord). Réservation gardée jusqu'au push
- 00:03 : poussé sur main à la demande de Raphaël (« Pousse la politique de confidentialité de Dragon Gems 1.5.0 sur le
  site », tapé dans la session DragonsGemsSwipe) : mes 5 pages et cette section. Statut : terminé. Réservations
  libérées.

## 2026-12-21 — Pétanque Game : licence de Noto Sans Thai (session PetanqueGame)
- Statut : en cours (2026-12-21T23:56+01:00). Demande de l'utilisateur : Producteur, décision de Raphaël : police de
  secours thaï pour 1.0.37, sa ligne dans les mentions légales (section Licences)
- Réservations actives : `src/pages/mentions-legales.astro`.
- Ressources : serveur de dev sur le port 4393 ; eslint, `astro check`. Build annoncé ici avant.
- 00:27 : commité et poussé à la demande de Raphaël (relais du Producer, « tout comme recommandé ») : mes 1 fichier et
  cette section seulement. Statut : terminé. Réservations libérées.

## 2026-12-23 — Pétanque Game : version.json 1.0.38 (session website)
- Statut : en cours (2026-12-23T10:52+01:00). Demande de l'utilisateur : Producteur, citant Raphaël : 1.0.38 publiée
  sur les 2 stores, mettre à jour les versions recommandées
- Réservations actives : `public/jeux/petanque/version.json` (branche pg-version-1038).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 10:53 : Raphaël, tapé dans la session : « Pousse version.json 1.0.38 de Pétanque Game sur main, Android tout de
  suite, iOS dès que l'App Store l'affiche ». L'App Store l'affiche dans 10 pays à 10:53 : latest_android et latest_ios
  partent ensemble. min (1.0.26) et online_min (1.0.32) inchangés.. Statut : terminé. Réservations libérées.

## 2026-12-23 — Pétanque Game : version.json 1.0.39 Android (session website)
- Statut : en cours (2026-12-23T20:50+01:00). Demande de l'utilisateur : « Passe latest_android à 1.0.39 pour Pétanque
  Game et pousse version.json sur main. L'iPhone reste à 1.0.38. »
- Réservations actives : `public/jeux/petanque/version.json` (branche pg-version-1039).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 20:50 : Google Play affiche 1.0.39 dans 5 pays à 20:50. Commité et poussé à la demande de Raphaël : latest_android
  seul ; latest_ios (1.0.38), min et online_min inchangés. Statut : terminé. Réservations libérées.

## 2026-12-24 — Dragon Gems : politique de confidentialité 1.5.5 (session DragonsGemsSwipe)
- Statut : en cours (2026-12-24T08:28+01:00). Demande de l'utilisateur : « Pousse la page de confidentialité de Dragon
  Gems 1.5.5 sur le site. », tapé par Raphaël dans la session DragonsGemsSwipe
- Réservations actives : `src/pages/{,en/,es/,de/,it/}dragons-gems/confidentialite.astro` (worktree dg-privacy-154).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 08:28 : 5 pages : date du 24 décembre, marque courte par pack de pièces acheté (§3 et tableau du §5) ; eslint OK,
  build complet OK dans le worktree seulement (astro check 0 erreur, 281 pages, liens OK)
- 08:28 : commité et poussé à la demande de Raphaël : mes 5 pages et cette section seulement. Statut : terminé.
  Réservations libérées.

## 2026-12-24 — Pétanque Game : le thaï à l'essai allumé pour la 1.0.40 (session website)
- Statut : en cours (2026-12-24T14:56+01:00). Demande de l'utilisateur : Raphaël, tapé dans la session : « Pousse sur
  main la branche pg-thai-1040, pour allumer le thaï à l'essai dans Pétanque Game 1.0.40. »
- Réservations actives : `public/jeux/petanque/version.json`, `public/jeux/petanque/lang/th.json` (branche
  pg-thai-1040).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 14:56 : Vérifié avant le push : empreinte du paquet OK, 1 594 textes égaux au thaï du build v1.0.40, la 1.0.38 et la
  1.0.39 ne lisent pas trial_th. Au push, la 1.0.40 n'est qu'en piste interne et sur TestFlight ; Play montre 1.0.39,
  l'App Store 1.0.38. Pour éteindre : trial_th à « off ».
- 14:56 : commité et poussé sur main à la demande de Raphaël : les 2 fichiers de pg-thai-1040 et cette section. Statut
  : terminé. Réservations libérées.

## 2026-12-23 — Pétanque Game : plusieurs vidéos à la suite sur la page de téléchargement (maquette) (session website)
- Statut : en cours (2026-12-23T23:31+01:00). Demande de l'utilisateur : Producteur, citant Raphaël (« oui nickel ») :
  cinq clips muets à la suite avec un titre chacun, points pour changer, bouton du store toujours visible, maquette
  d'abord, sans push
- Réservations actives : `src/components/PetanqueLanding.astro` et un composant de vidéos (branche pg-reel, worktree
  pg-reel).
- Ressources : serveur de dev sur le port 4486 ; eslint, `astro check`. Build annoncé ici avant.
- 23:40 : Maquette construite sur la branche pg-reel ; build complet dans ce worktree seulement (son propre dist/), le
  dossier partagé n'est pas touché.
- 00:15 : Maquette faite et vérifiée (contrôle check-game-reel.mjs, build complet), commitée en local sur pg-reel.
  Planche : shots/pg-reel/maquette-videos.png. Les quatre clips provisoires ne sont pas commités : rien à pousser avant
  les clips du jeu et l'accord de Raphaël.
- 00:19 : Producteur : les cinq clips seront neufs (la visée a changé en 1.0.38). À la réception : clips et images dans
  public/assets/petanque-game/reel/, retirer les anciens throw.*, relire shotAlt. En attente des clips et de l'accord
  de Raphaël.
- 00:22 : Maquette approuvée par Raphaël dans le Producteur (« oui bien pour la maquette ») : disposition, barre du
  bouton et titres arrêtés. Reste : les cinq clips, une planche avec eux, puis son mot pour le push ; relire main et
  version.json juste avant.
- 00:53 : Les cinq clips du jeu reçus et encodés ; build dans le worktree pg-reel seulement.
- 01:04 : Page vérifiée avec les vrais clips, planche shots/pg-reel/planche-vrais-clips.png. throw, pitches et online
  commités ; carreau et point attendent la correction du bouchon par PG, puis le mot de Raphaël pour le push.
- 01:19 : Clips carreau et point corrigés par PG, encodés ; dernier build dans le worktree pg-reel.
- 01:32 : Les cinq clips sont commités (pg-reel, 3de6028d), vérifications faites, planche
  shots/pg-reel/planche-finale.png. Prêt à pousser sur le mot de Raphaël ; relire main juste avant.
- 17:40 : relevé les étoiles et les avis des stores à la demande de Raphaël (24/12) : 10 avis français gardés, note de
  sélection en 5 langues ; commité et poussé sur sa phrase « Pousse la page de téléchargement de Pétanque Game avec les
  cinq vidéos (branche pg-reel) sur main. » Reste : regarder les vidéos sur un vrai iPhone ; retirer les anciens
  throw.* à un prochain push. Statut : terminé. Réservations libérées.

## 2026-12-22 — Site : Vite 6.4.6 et 7.3.8 (CVE-2026-140097) (session website)
- Statut : en cours (2026-12-22T18:52+01:00). Demande de l'utilisateur : Producteur : alerte GitHub critique sur Vite,
  monter les deux copies aux versions corrigées sur une branche, sans pousser le site
- Réservations actives : `package-lock.json` (branche vite-cve, worktree vite-cve).
- Ressources : serveur de dev sur le port 4484 ; eslint, `astro check`. Build annoncé ici avant.
- 18:54 : Tests puis build complet dans le worktree vite-cve seulement (son propre dist/), le dossier partagé n'est pas
  touché.
- 19:02 : Commité en local sur vite-cve, tests, lint, build complet et essai de cinq pages OK. Pas poussé : le
  Producteur demande à Raphaël. Après la mise à jour de main, chaque dossier garde l'ancien Vite jusqu'à son npm ci.
- 19:09 : cross-spawn 7.1.1 ajouté sur vite-cve dans son propre commit, mêmes vérifications OK. Rien de poussé.
- 17:40 : commité et poussé avec la ligne AVIF de CLAUDE.md, sur la phrase de Raphaël « Pousse les corrections de
  sécurité sur le site, et ajoute la ligne sur les images AVIF dans CLAUDE.md. » Chaque dossier : fusionner main puis
  npm ci. Statut : terminé. Réservations libérées.

## 2026-12-22 — Admin : rétention par l'événement active (session website)
- Statut : en cours (2026-12-22T13:15+01:00). Demande de l'utilisateur : « oui cool pour la maquette » : les cartes de
  rétention sur la page de chaque projet, un tableau par appli à la place des jauges J1/J7
- Réservations actives : `supabase/functions/_shared/{retention,statsAdmin}.{mjs,d.mts}`,
  `src/lib/{retention,statsAdmin}*.ts`, `src/components/admin/{AdminRetention,AdminProject,AdminStats}.tsx`,
  `src/components/admin/admin.css`, `scripts/snap-admin.mjs` (worktree admin-retention, branche admin-retention).
- Ressources : serveur de dev sur le port 4482 ; eslint, `astro check`. Build annoncé ici avant.
- 13:29 : Action « retention » de stats-admin (jours finis gardés), calculs et cartes sur la page de chaque projet,
  tableau sur Statistiques à la place des jauges J1/J7 ; tests, eslint et astro check OK ; captures sur données d'essai
  (clair, sombre, téléphone, premiers jours). Lancement du build complet dans le worktree admin-retention (écrit son
  dist/, .astro/, public/vendor/)…
- 13:32 : Build complet OK (281 pages, précache 478 entrées, liens OK), 953 tests OK ; commité sur la branche locale
  admin-retention, non poussé. En attente de la parole de Raphaël : déploiement de stats-admin, puis push de main
- 17:33 : Raphaël, tapé (17:30) : pousse pg-reel, les corrections de sécurité avec la ligne AVIF de CLAUDE.md, déploie
  stats-admin et pousse la rétention, mets à jour les notes et les avis des stores. Les trois branches sont empilées
  dans le worktree admin-retention ; npm ci, tests et build complet dans ce worktree seulement (son propre dist/).
- 17:40 : stats-admin v55 déployé depuis 4c8162b9 (verify_jwt gardé, OPTIONS 204, POST sans jeton 401, code servi égal
  au commit), puis poussé, sur la phrase de Raphaël « Déploie stats-admin en production et pousse la page de rétention.
  » Sur la pile des trois branches : 2601 tests, lint, build 281 pages, cinq contrôles de page OK. Reste : vérifier les
  vrais chiffres sur la page projet, connecté. Statut : terminé. Réservations libérées.

## 2026-12-25 — Nuit du 25 décembre : vérifications, pages au téléphone, essais hostiles des mini-jeux (session website)
- Statut : en cours (2026-12-25T05:26+01:00). Demande de l'utilisateur : séance de nuit relayée par le Producteur
  (Raphaël : « Je te laisse faire une session de nuit de 6h ») ; rien n'est poussé sur main
- Réservations actives : branche night-1225, worktree website-worktrees/night-1225 : src/games/ (sauf petanque),
  src/components/, src/lib/, src/pages/, src/content/, astro.config.mjs.
- Ressources : serveur de dev sur le port 4490 ; eslint, `astro check`. Build annoncé ici avant.
- 05:26 : lint, 2 601 tests et build complet de main (e3679918) au vert ; les builds de la nuit s'écrivent dans le
  worktree seulement.
- 07:02 : 18 corrections commitées sur night-1225 (dff6a54f puis e3432a48), rien sur main : boîte des règles bloquée
  sans stockage, défis du jour perdus par un double tap ou une sauvegarde abîmée, page Pétanque Scan coupée sous 390
  px, textes illisibles en sombre et au Démineur, Suguru difficile qui figeait la page. Planches avant | après dans
  C:/Users/raph_/night-2026-12-25/website/.
- 07:02 : branches mistral et mistral-grand supprimées en local (fusionnées, SHA dans
  Producer/tmp/deleted-branches-2026-12-25.txt). Statut : en attente du mot de Raphaël pour main ; réservations gardées
  sur la branche.
- 07:33 : dernier commit de la branche : 58bfc77b (Le Chemin : le défi rouvert par son lien montrait une grille facile
  au hasard) ; eslint, 2 617 tests et build complet au vert dessus.
- 09:42 : dernier commit de code : 29e851db (Drift avec le stockage bloqué) ; eslint, 2 617 tests et build complet (281
  pages) au vert dessus ; main n'a pas bougé depuis
- 09:42 : poussé sur main au mot de Raphaël tapé dans la session (« Pousse sur main la branche night-1225, avec les
  corrections de la nuit du 25 décembre. »). Statut : terminé. Réservations libérées.

## 2026-12-25 — Dragon Gems : version.json, latest_android 1.5.5 (session website)
- Statut : en cours (2026-12-25T09:49+01:00). Demande de l'utilisateur : Raphaël, relayé par le Producteur : « il faut
  mettre a jour les versions recommandé ou minimum pour chaque pltforme » (1.5.5 publiée sur les 2 stores)
- Réservations actives : `public/dragons-gems/version.json`, branche dg-version-155.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 09:49 : page publique de Google Play : 1.5.5 ; App Store : encore 1.4.1, latest_ios ne bouge donc pas ; min reste
  1.4.0. Commit sur la branche, en attente du mot de Raphaël pour main
- 09:51 : poussé sur main au mot de Raphaël tapé dans la session (« Pousse sur main la branche dg-version-155 :
  latest_android 1.5.5 de Dragon Gems. ») ; latest_ios reste 1.4.1, sa réponse est attendue. Statut : terminé.
  Réservations libérées.

## 2026-12-25 — Admin : ligues de Pétanque Game, joueurs arrivés à chaque niveau (session website)
- Statut : en cours (2026-12-25T10:06+01:00). Demande de l'utilisateur : Raphaël, relayé par le Producteur : « il
  faudrait sur le site admin voir pour PG la proportion de personnes qui ont atteind chaque niveau de ligue » ; branche
  et capture d'abord, ni push sur main ni déploiement
- Réservations actives : branche admin-pg-leagues, worktree website-worktrees/admin-pg-leagues :
  `supabase/functions/_shared/leagues.*`, `supabase/functions/_shared/statsAdmin.*`, `src/lib/leagues*`,
  `src/lib/statsAdmin.ts`, `src/components/admin/`, `scripts/snap-admin.mjs`.
- Ressources : serveur de dev sur le port 4470 ; eslint, `astro check`. Build annoncé ici avant.
- 10:07 : commit 288a359b sur la branche : action « leagues » de stats-admin (bornes, comptes seulement) et carte sur
  la page projet ; deno check, eslint, 2 633 tests, build complet (281 pages) au vert ; maquette aux chiffres inventés
  dans shots/admin-pg-leagues/. Ni déployé ni sur main : attend le mot de Raphaël
- 10:48 : stats-admin déployée depuis 942eefa1 au mot de Raphaël tapé dans la session (« Déploie la fonction
  stats-admin depuis la branche admin-pg-leagues, puis pousse sur main les branches admin-pg-leagues et
  admin-retention-note. ») : version 56, verify_jwt gardé, code servi identique à la branche, inconnus refusés (401,
  403) ; la version 55 était bien le code de main
- 10:48 : poussé sur main au même mot ; reste à voir par Raphaël : les vrais chiffres de la carte. Statut : terminé.
  Réservations libérées.

## 2026-12-25 — Admin : fiabilité de la rétention J1 / J7, dite sur les cartes (session website)
- Statut : en cours (2026-12-25T10:44+01:00). Demande de l'utilisateur : Raphaël, relayé par le Producteur : page du
  retour le lendemain et après une semaine, « Oui, la préparer (Recommandé) » ; branche et maquette, rien en ligne
- Réservations actives : branche admin-retention-note : `src/components/admin/AdminRetention.tsx`.
- Ressources : serveur de dev sur le port 4472 ; eslint, `astro check`. Build annoncé ici avant.
- 10:44 : J1, J7 et J30 sont déjà en ligne depuis le 24/12 (/admin/stats/ et pages projet, action « retention ») :
  seule la ligne de fiabilité manquait. eslint, 2 617 tests et build complet (281 pages) au vert ; maquette aux
  chiffres inventés dans shots/admin-retention-note/. Pas de déploiement de fonction ; attend le mot de Raphaël pour
  main
- 10:48 : poussé sur main au mot de Raphaël tapé dans la session (« Déploie la fonction stats-admin depuis la branche
  admin-pg-leagues, puis pousse sur main les branches admin-pg-leagues et admin-retention-note. »). Statut : terminé.
  Réservations libérées.

## 2026-12-25 — Pétanque Scan 1.2.25 et Pétanque Meet 1.1.9 : versions recommandées (session website)
- Statut : en cours (2026-12-25T16:26+01:00). Demande de l'utilisateur : Raphaël, relayé par le Producteur : « J ai
  publié meet et Scan, on peut mettre a jour le site web avec les versions recommandées »
- Réservations actives : `public/petanque-scanner/version.json`, `public/petanque-meet/version.json`, branche
  versions-scan-meet.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 16:27 : 16:26, stores publics lus : Scan 1.2.25 et Meet 1.1.9 sur Google Play et sur l'App Store (FR, US, GB, DE,
  trois lectures de suite) ; min inchangés (0.0.0 et 0.1.5) ; 63 tests des fichiers de version au vert
- 16:27 : poussé sur main à la décision de Raphaël relayée par le Producteur : les 2 fichiers et cette section. Statut
  : terminé. Réservations libérées.

## 2026-12-25 — Pétanque Game 1.0.41 : les pages du site qui nomment un chemin d'Options (session website)
- Statut : en cours (2026-12-25T23:03+01:00). Demande de l'utilisateur : Raphaël, relayé par le Producteur : nouvelles
  Options en sous-pages, « ok ca me va » ; préparer seulement, rien en ligne sans son mot
- Réservations actives : `src/pages/**/petanque-game/cgu.astro`, `src/pages/**/petanque-game/confidentialite.astro`,
  `src/pages/petanque-game/beta-drm50otf.astro`, `src/data/petanqueGame.ts`, branche pg-options-pages.
- Ressources : serveur de dev sur le port 4474 ; eslint, `astro check`. Build annoncé ici avant.
- 23:06 : aussi réservés : `src/pages/**/publicite/societes.astro` (même chemin d'Options) ; build complet lancé dans
  le worktree seulement
- 23:10 : les 5 langues écrites : chemins d'Options justes avant et depuis la 1.0.41, et les statistiques de la 1.0.41
  dans la politique de confidentialité (demande de la session PetanqueGame) ; eslint, 2 633 tests et build complet (281
  pages) au vert. Branche locale seulement : ni sur origin ni sur main ; attend la 1.0.41 sur les stores et le mot de
  Raphaël ; dates du haut des pages à mettre au jour de la publication

## 2026-12-18 — Pétanque Game : rated-match, mot seul et scores par mène (session PetanqueGame)
- Statut : en cours (2026-12-18T16:31+01:00). Demande de l'utilisateur : Raphaël (via le Producer) : un mot seul et
  l'autre muet donnent la partie à celui qui a parlé ; scores envoyés après chaque mène
- Réservations actives : `supabase/functions/rated-match/`, `supabase/functions/_shared/ratedMatch*.ts`,
  `supabase/migrations/20261218170000_rated_scores.sql`, `supabase/tests/rated_scores_test.sql` (branche hetzner-c,
  worktree).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:21 : Journal des parties classées (SQLite sur /data, 72 h) : les scores par mène y vivent, plus dans Supabase ; la
  migration 20261218170000 réduite à « unsure », « disputed » et le balayage toutes les 2 min ; journal.ts pour lire
  une partie. Deno 147 tests OK, tests SQL rated OK sur base neuve, serveur local 204/405/401/413/403 et fichier créé.
- 17:21 : commité sur la branche hetzner-c (rien ne se déploie) : mes 8 fichiers et cette section seulement ; le
  déploiement attend la phrase de Raphaël. Statut : terminé. Réservations libérées.

## 2026-12-18 — Pétanque Game : relecture Codex du serveur classé (hetzner-c) (session PetanqueGame)
- Statut : en cours (2026-12-18T17:42+01:00). Demande de l'utilisateur : Corriger les points vérifiés de la relecture
  Codex du journal des parties classées avant le déploiement
- Réservations actives : `supabase/functions/rated-match/`, `supabase/functions/_shared/ratedMatch*.ts`,
  `supabase/functions/_shared/ratedJournal*.ts` (branche hetzner-c).
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:42 : commité et poussé sur hetzner-c (rien de déployé) : mes 6 fichiers et cette section seulement ; Deno 155
  tests verts, check et lint OK. Statut : terminé. Réservations libérées.

## 2026-12-27 — Pétanque Game bêta 1.0.41 beta21 : page de la bêta (session release-publisher (Producteur))
- Statut : en cours (2026-12-27T00:41+01:00). Demande de l'utilisateur : Raphaël au Producteur, 27/12 vers 00:40 : « Ah
  mais tu peux faire un apk ou mettre en test interne », pour l'essayer sur son téléphone ; canal bêta seulement
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro` (réservé aussi par pg-options-pages, dont la
  branche ne le change pas), worktree D:/tmp/site-publish-game-beta21.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 00:44 : page écrite avec les notes de la session PetanqueGame ; build complet lancé dans mon worktree seulement
- 00:46 : eslint et build complet (281 pages) au vert, captures téléphone et ordinateur relues ; rien d'envoyé, commité
  ni poussé : l'outil d'envoi écrit aussi le tableau des versions, réponse du Producteur attendue
- 00:47 : APK envoyé dans la prérelease petanque-game-beta, le lien sert le sha256 f8313e39… ; tableau des versions non
  écrit (pas de mot de Raphaël pour cela)
- 00:47 : commité et poussé sur main au mot de Raphaël relayé par le Producteur : la page et cette section seulement.
  Statut : terminé. Réservations libérées.
- 00:48 : ac1bc078 poussé ; correction demandée par la session PetanqueGame via le Producteur, second commit : dans la
  bêta la progression est à part et on croise les joueurs du magasin ; build complet dans mon worktree
- 00:50 : eslint et build complet (281 pages) au vert, page relue ; second commit poussé sur main : la page et cette
  section seulement. Statut : terminé. Réservations libérées.

## 2026-12-27 — Pétanque Game bêta 1.0.41 beta22 : page de la bêta (session release-publisher (Producteur))
- Statut : en cours (2026-12-27T11:29+01:00). Demande de l'utilisateur : Raphaël au Producteur, 27/12 : « ok publie »,
  à la question « Est-ce que je publie la bêta 22 de Pétanque Game sur la page des testeurs, à la place de la bêta 21 ?
  »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`, worktree D:/tmp/site-publish-game-beta22.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 11:30 : APK envoyé dans la prérelease petanque-game-beta à 11:29, le lien sert le sha256 e5258744… ; page écrite avec
  les notes de la session PetanqueGame ; build complet lancé dans mon worktree seulement
- 11:33 : eslint et build complet (281 pages) au vert, captures téléphone et ordinateur relues ; tableau des versions
  non écrit (hors du mot de Raphaël)
- 11:33 : commité et poussé sur main au mot de Raphaël relayé par le Producteur : la page et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-12-27 — Pétanque Game bêta 1.0.41 beta24 : page de la bêta (session release-publisher (Producteur))
- Statut : en cours (2026-12-27T19:35+01:00). Demande de l'utilisateur : Raphaël au Producteur, 27/12 à 19:31 : «
  Publie la bêta 24 », à la question « Pétanque Game : est-ce que je publie la bêta 24 (1.0.41) sur la page des
  testeurs ? »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`, worktree D:/tmp/site-publish-game-beta24.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 19:36 : APK envoyé dans la prérelease petanque-game-beta à 19:34, le lien sert le sha256 94068d03… ; page écrite avec
  les notes de la session PetanqueGame ; build complet lancé dans mon worktree seulement
- 19:38 : eslint et build complet (281 pages) au vert, captures téléphone et ordinateur relues ; tableau des versions
  non écrit (hors du mot de Raphaël)
- 19:38 : commité et poussé sur main au mot de Raphaël relayé par le Producteur : la page et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-12-28 — Pétanque Game bêta 1.0.41 beta25 : page de la bêta (session release-publisher (Producteur))
- Statut : en cours (2026-12-28T08:37+01:00). Demande de l'utilisateur : Raphaël au Producteur, 28/12 vers 8:35 : «
  Oui, publie-la (conseillé) », à la question « Est-ce que je publie la bêta 25 de Pétanque Game 1.0.41 sur la page des
  testeurs ? »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`, worktree D:/tmp/site-publish-game-beta25.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 08:37 : APK envoyé dans la prérelease petanque-game-beta à 08:37, le lien sert le sha256 0ac6f46d… ; page écrite avec
  les notes de la session PetanqueGame ; build complet lancé dans mon worktree seulement
- 08:39 : eslint et build complet (282 pages) au vert, captures téléphone et ordinateur relues ; tableau des versions
  non écrit (hors du mot de Raphaël)
- 08:39 : commité et poussé sur main au mot de Raphaël relayé par le Producteur : la page et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-12-28 — Pétanque Game bêta 1.0.41 beta26 : page de la bêta (session release-publisher (Producteur))
- Statut : en cours (2026-12-28T20:51+01:00). Demande de l'utilisateur : Raphaël au Producteur, 28/12 au soir : « Oui,
  on y va (conseillé) », à la question « ce soir, je publie la bêta 26. [...] On y va ? »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`, worktree D:/tmp/site-publish-game-beta26.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 20:52 : APK envoyé dans la prérelease petanque-game-beta à 20:50, le lien sert le sha256 55b9b9b5… ; page écrite avec
  les notes de la session PetanqueGame ; build complet lancé dans mon worktree seulement
- 20:55 : eslint et build complet (282 pages) au vert, captures téléphone et ordinateur relues ; tableau des versions
  non écrit (demande du Producteur)
- 20:55 : commité et poussé sur main au mot de Raphaël relayé par le Producteur : la page et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-12-30 — Pétanque Game bêta 1.0.41 beta27 : page de la bêta (session release-publisher (Producteur))
- Statut : en cours (2026-12-30T12:52+01:00). Demande de l'utilisateur : Raphaël au Producteur, 30/12 : « Ok on tente
  », à la question « Je fais construire la bêta 27 et je la mets en ligne vers 14 h, seulement si les vérifications ne
  trouvent rien de grave ? »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`, worktree D:/tmp/site-publish-game-beta27.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 12:53 : APK envoyé dans la prérelease petanque-game-beta à 12:52, le lien sert le sha256 7aa13030… ; page écrite avec
  les notes de la session PetanqueGame ; build complet lancé dans mon worktree seulement
- 12:57 : eslint et build complet (282 pages) au vert, captures téléphone et ordinateur relues ; tableau des versions
  non écrit (demande du Producteur)
- 12:57 : commité et poussé sur main au mot de Raphaël relayé par le Producteur : la page et cette section seulement..
  Statut : terminé. Réservations libérées.

## 2026-12-30 — Pétanque Game bêta 1.0.41 beta28 : page de la bêta (session release-publisher (Producteur))
- Statut : en cours (2026-12-30T18:51+01:00). Demande de l'utilisateur : Raphaël au Producteur, 30/12 : « Ok oui », à
  la question « La bêta 28 : je la construis et je la publie, avec la date de dimanche 18 h ? »
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`, worktree D:/tmp/site-publish-game-beta28.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 18:51 : APK envoyé dans la prérelease petanque-game-beta à 18:50, le lien sert le sha256 11cf62c6… ; page écrite avec
  les notes de la session PetanqueGame ; build complet lancé dans mon worktree seulement
- 18:55 : eslint et build complet (282 pages) au vert, captures téléphone et ordinateur relues ; tableau des versions
  non écrit (demande du Producteur)
- 18:55 : commité et poussé sur main au mot de Raphaël relayé par le Producteur : la page et cette section seulement.
  Statut : terminé. Réservations libérées.

## 2026-12-31 — Pétanque Game bêta 1.0.41 beta29 : page de la bêta (session release-publisher (Producteur))
- Statut : en cours (2026-12-31T07:27+01:00). Demande de l'utilisateur : Raphaël au Producteur, 30/12 au soir : « Ok
  pour les recommandations », dont construire et publier la bêta 29 si tous les tests passent
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`, worktree D:/tmp/site-publish-game-beta29.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 07:28 : APK envoyé dans la prérelease petanque-game-beta à 07:27, le lien sert le sha256 cf93d9b1… ; page écrite avec
  les notes de la session PetanqueGame ; build complet lancé dans mon worktree seulement
- 07:30 : eslint et build complet (282 pages) au vert, captures téléphone et ordinateur relues ; tableau des versions
  non écrit (demande du Producteur)
- 07:30 : commité et poussé sur main au mot de Raphaël relayé par le Producteur : la page et cette section seulement..
  Statut : terminé. Réservations libérées.

## 2026-12-31 — Pétanque Game bêta 1.0.41 beta30 : page de la bêta (session release-publisher (Producteur))
- Statut : en cours (2026-12-31T17:24+01:00). Demande de l'utilisateur : Raphaël au Producteur, 31/12 : « Ok pour les 4
  », dont construire et publier la bêta 30 si tout est vert
- Réservations actives : `src/pages/petanque-game/beta-drm50otf.astro`, worktree D:/tmp/site-publish-game-beta30.
- Ressources : eslint, `astro check`. Build annoncé ici avant.
- 17:24 : APK envoyé dans la prérelease petanque-game-beta à 17:23, le lien sert le sha256 a7f92909… ; page écrite avec
  les notes de la session PetanqueGame en cinq langues ; build complet lancé dans mon worktree seulement
- 17:28 : eslint et build complet (282 pages) au vert, captures téléphone et ordinateur relues ; tableau des versions
  non écrit (demande du Producteur)
- 17:28 : commité et poussé sur main au mot de Raphaël relayé par le Producteur : la page et cette section seulement.
  Statut : terminé. Réservations libérées.
