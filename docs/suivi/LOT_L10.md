# Lot L10 — préparation de préproduction

> 8 octobre 2026, Africa/Lagos. Branche `feat/l10-preproduction-readiness`.
> Base main `a3f80a159683a217eeac6b961249b31df97e8aee`, PR #189 fusionnée à 09:32:49 UTC /10:32:49 Africa/Lagos. CI main [37757404974](https://github.com/malcomx2022/digisante-mobile/actions/runs/37757404974) réussie sur ce SHA exact, build-and-test/e2e réussis et deploy ignoré.
> Statut : **OUTILLAGE CANDIDAT VALIDÉ LOCALEMENT — L10 réel ouvert**. Porteur : préparer l’outillage, accès à fournir ultérieurement. Aucun VPS/domaine/compte fournisseur ou réception/crons/sauvegarde cible attestés. PR/CI finale à vérifier ; aucun merge/deploy automatique.

> **État courant (22/12/2026) — lire d'abord.** L'en-tête ci-dessus date du 8 octobre et n'est plus à jour ; les
> sections suivent l'ordre chronologique et chacune décrit l'état **à sa date**. Aujourd'hui : candidate déclarée
> **`b5ecb995c32b7308ffbea57ad78d0900c6ba2e43`** (CI `main` 50777576611), **déployée en préproduction le 22/12**
> (run 50944784039, 40/40 migrations, vérifications conformes), maintenance conservée ; registre L10 vide
> (**0/100 cas**). Production toujours en `ec6b0dc` sous maintenance. Détail : section « Candidate `b5ecb99` déclarée ».

## Reprise Claude Code

Lire CLAUDE/playbook/prompts puis `CONTRAT_Preproduction_L10.md`, `REVUE_L10_2026-10.md`, `SECRETS_Preproduction_L10.md` et `preproduction/L10/README.md`. Workflow préprod manuel sur SHA main qualifié, fingerprint/déclaration maintenance et accès dédiés ; Infomaniak distinct, PG16/Redis **natifs**, Nginx HTTPS/PM2. Production requiert DEPLOY_ENABLED **et** DEPLOY_MAINTENANCE_READY, désactivés hors fenêtre. Préserver les règles L1–L8 et les 34 migrations ; code paiement inchangé.

Arrêt vérifié des anciens workers avant SHA/install/build/migrate, readiness JSON et erreurs tracées ; pas rolling reload ni ancien code garanti. Smoke indépendant sans Redis FLUSHDB/seed/migrate, NODE_ENV=production et un fournisseur. FedaPay sandbox strict avant réseau. Sondes/configuration par défaut sans tâches métier ; `--run-jobs` préprod est mutateur. Crontab dédiée propage DB_NAME pour backup/diagnostics. Backup complet avec snapshot commun dump/manifest DB, fichiers séparés, manifeste publié en dernier ; healthwatch léger ne vérifie pas SHA/restauration.

## Preuves locales

- Code/outillage principal : `02a7ee4884cec197745672a8c1a68f63bc38685b` ; correction TLS finale : `0c90e4ef2d56d7d51fb467de4567667cbc2d4ac1`. Commits suivants documentaires uniquement ; comparer le head/les jobs de PR pour preuve CI finale. Auto-revue dans REVUE_L10, pas revue indépendante.
- `node --test --test-isolation=none 'scripts/**/*.test.mjs'` : **65 cas réussis**, zéro échec/skip (44 existants +21 L10). Qualification SHA/jobs CI, isolation/selection smoke avant DB, garde sandbox avant fetch, arrêt/build/migration/erreurs déploiement, vrai chiffrement/gzip/tar et pipelines en panne, trio/altération/verrou backup, absence tâches par défaut/opt-in, TLS invalide, healthwatch archives partielles/futur/HTML200, artefacts frais/gate déclaratif invalide. `pnpm test:scripts` également réussie : **65 cas** répartis sur 11 fichiers ; ne pas confondre fichiers et cas.
- `pnpm lint` / `pnpm typecheck` workspace réussis ; YAML deux workflows et `bash -n` tous les scripts réussis. Pas de nouvelles dépendances/migrations/runtime métier ; ordinary API/web/E2E non rejoués localement, **605 API +121 web +24 E2E de base établis par CI main**, CI finale PR les exécute séparément. Aucun smoke/fournisseur réel exécuté.
- PG16 réel local isolé, **données/clé synthétiques** : insertion concurrente après export, base courante 2/dump restauré 1/manifeste 1 ; déchiffrement/restauration fixture DB, tête audit et fichier identiques. Conteneur/key/fichiers temporaires supprimés, services dev existants inchangés. Pas une preuve native VPS ou restore opérateur L11.
- `pnpm preprod:check` : **94 cas** et sources concordants. Source SHA256 `d3ac2b0c27b2eaf9b3c9f9799f1f5c8afd8c642b8481ff73da83a4b386e8fce1`. Registre livré vide, aucune CI/candidate/cible/approbation remplie ; `--check` sans réécriture, préparation ne remplace jamais evidence.json.
- `pnpm preprod:gate --expected-sha a3f80a159683a217eeac6b961249b31df97e8aee` : **code 1 attendu, 95 points ouverts**. Aucune pièce réellement recueillie. Les fixtures de gate cohérent existent uniquement en mémoire, sans signature/identité authentifiée. N/A seulement T11 avec décision référencée, pas de dérogation produite.
- `pnpm validation:check` : six artefacts L9 inchangés, source SHA256 `4a8a1596f460665a8f4c877a4b4031916ccb0a5a5ba5fcf52f263e000d2cbeea`. Références retours natifs/cliniques toujours différées et L9 humain ouvert ; aucune correction de règle clinique arbitraire.
- `pnpm metrics:check` : **16 compteurs /30 mentions** concordants. Application : **182 REST +1 WS/28 modules, 67 pages, 53 modèles, 31 enums, 34 migrations, 726 API+web**, inchangés.
- Plan Markdown/DOCX régénéré et validé : ZIP/XML/relations/A4/tableaux et contenu concordants ; lib docx 9.5.1 installée uniquement dans outillage temporaire hors dépôt, aucune dépendance runtime ajoutée. Contrôle structurel, pas rendu Word/signature. `git diff --check` réussi.

## Étapes opérateur ouvertes

Recevoir domaine/référence SSH/empreinte vérifiée/comptes et destinataires autorisés sans secrets dans chat. Préparer le VPS distinct, qualifier le **SHA main après fusion** (différent du head PR), constater maintenance/arrêt anciens workers et config native, dérouler les 94 cas et référencer les pièces privées. Firebase Android/iPhone installé, Daily deux appareils, Twilio MTN/Moov, Resend DNS/réception, FedaPay sandbox webhooks et finance/L6. SOS public : aucune recette vers urgence réelle ; T11 conditionnel autorisé ou décision N/A humaine.

Observer crons/effets, première sauvegarde **cible** DB+fichiers+manifest/SHA256 et copie/clé hors VPS. Snapshot DB et fichiers séparés, restauration indépendante/rollback/conservation/pentest/GO restent L11 ; L9 humain/posologie encore ouvert. Ne pas cocher un PV historique ni déclarer fournisseurs/production sur la seule CI verte. Aucun tiers contacté, aucune variable GitHub activée ou déploiement réalisé dans cette préparation.


## Addendum 13/10/2026 — dérogation cible : VPS IONOS partagé + digisantemobile.app (porteur)

L'historique ci-dessus est inchangé. Dérogation validée par le porteur le 13/10/2026 :

- **Cible** : VPS IONOS partagé `srv1.immipro.app` (31.70.148.167, Myvps1, 2-4-120, Ubuntu 26.04.1 LTS, Espagne),
  déjà hôte d'ImmiPro prod et de BeninLink prod/recette. Remplace le VPS Infomaniak distinct du contrat initial.
- **Domaines** : préprod `preprod.digisantemobile.app`, prod `digisantemobile.app` + `www.digisantemobile.app`.
- **Ports sans conflit** (audit lecture seule 13/10 : 3000 ImmiPro, 3001 Grafana pris) : préprod web **3100** / api **3101**,
  prod web **3200** / api **3201**. PG 5432 partagé, bases + rôles séparés (`digisante_preprod` / `digisante`).
  Valkey 6379 partagé, auth, index dédiés **/5 préprod**, **/6 prod**, jamais FLUSHDB/FLUSHALL.
- **Chemins séparés par environnement** : `/var/www/digisante-preprod` / `/var/www/digisante`,
  `/var/log/digisante-preprod` / `/var/log/digisante`, `/etc/digisante-preprod` / `/etc/digisante`,
  `/var/backups/digisante-preprod` / `/var/backups/digisante`.
- **Utilisateurs** : `digisante-preprod` / `digisante` (membres `sshusers`, pas `docker`, pas sudo).
  PM2 absent au 13/10 (à installer) ; noms PM2 `digisante-preprod-api/web` et `digisante-api/web`.
  Node 24.21.0 OK ; pnpm **9.12.0** épinglé (corepack 12.11.2 présent ne doit pas servir).
- **Déviations** : PG **18.6** au lieu de PG16, **Valkey** au lieu de Redis, Ubuntu **26.04** au lieu de 22.04,
  hôte **partagé** au lieu de distinct. Conséquence : le cas I2 « VPS distinct » est **non conforme en l'état** ;
  la dérogation est consignée et doit être arbitrée en L11 — un gate L10 vert ne la couvre pas.
- **Prérequis avant tout déploiement sur l'hôte partagé** : B3 (scripts root hors `APP_DIR` possédé par l'app)
  + B4 (sauvegarde lit `KYC_STORAGE_DIR` via `parseEnv` du `.env`, chemin absolu exigé).
  `provision.sh` (écrit pour Ubuntu 22.04 / PG16 / Redis) doit être **adapté**, jamais appliqué à l'aveugle.
- **Docs mises à jour** : `CLAUDE.md`, `README.md`, `CONTRAT_Preproduction_L10.md`, `SECRETS_Preproduction_L10.md`,
  `ecosystem.config.cjs`, `infra/deploy/README.md` (cette PR, docs + ecosystem uniquement).
  Rectificatif (13/10/2026) : `CLAUDE.md` ne faisait pas partie de #192 fusionnée ; la dérogation y a été portée par #194.
- **Outillage par environnement (complément 13/10/2026, revue de la PR)** : `DIGISANTE_ENV` (preproduction |
  production) est **obligatoire, sans défaut**, pour `ecosystem.config.cjs` et chaque script d'exploitation
  (profil `digisante_profile`, copie identique, test de non-dérive). Il fixe noms PM2, ports et URL locale de
  l'API (jamais 3000/3001 : un jeton de service ne part plus vers Grafana), checkout, utilisateur, journaux, copie
  root, `/etc`, `/var/lib`, sauvegardes, base, `/etc/cron.d/digisante[-preprod]`. Corrigé au passage : l'API lit
  `API_PORT` (pas `PORT`) — sans cela elle aurait écouté sur le 3001 du `.env` ; API et web écoutent sur
  127.0.0.1. `deploy.sh` n'arrête que les processus de l'environnement déployé ; crontabs au format `/etc/cron.d`
  (jamais `crontab <fichier>` sur l'hôte partagé), vhosts Nginx et logrotate dédiés par environnement, zones Nginx
  préfixées sans directive globale. Preuves : `scripts/infra/environments.test.mjs` + tests d'exploitation.
  Revue adverse (13/10/2026) : **bloquant corrigé** — en cluster, PM2 transmet `node_args` sans cwd, donc
  `--env-file=.env` relatif était cherché dans le répertoire du démon (`/` après `pm2 resurrect`) : API jamais
  démarrée (`errored`, 15 redémarrages, reproduit avec PM2 5.4.3 réel) ; `cwd` et `--env-file` sont désormais
  absolus (même vérification réelle : 2 workers en ligne, port 3101, 127.0.0.1, `.env` chargé). Groupe de
  concurrence `deploy-ionos-srv1` commun aux deux workflows (un seul `pnpm build` à la fois sur l'hôte de 4 Go).
  Documents d'exploitation alignés (checklist, SUIVI_B3, RUNBOOK, bascule FedaPay, SECRETS_Production).
  Résiduels I2 consignés dans `infra/deploy/README.md` (port libre squatté, Valkey sans ACL ni pub/sub séparé,
  fuseau de l'hôte, zones Nginx communes) : arbitrage L11, non corrigés par le code.
  ⚠️ Ce changement d'outillage **invalide la qualification** de la candidate précédente : nouvelle préparation
  + requalification sur le SHA `main` obtenu après sa fusion.
- **Non changé par cet addendum** : aucune logique métier, aucune migration, aucun secret, aucun déploiement,
  aucune recette réelle. Après fusion de la PR docs, requalifier la candidate (nouveau SHA) et re-générer
  `preprod:prepare` / `metrics:check` (fraîcheur des empreintes) avant de dérouler L10 sur la cible IONOS.

## Requalification après les correctifs du 13/10/2026

Contrôles locaux sur le SHA `main` exact (worktree détaché, PostgreSQL et Redis locaux, `NODE_ENV=test`), sans cible
distante ; E2E par la CI `main`. Aucune preuve enregistrée : `evidence.json` reste vide (`records: 0`, `candidate: null`).

| Candidate | Origine | Qualification CI (`CANDIDATE_SHA=<sha> pnpm preprod:qualify`) | Contrôles locaux | Gates |
|---|---|---|---|---|
| `c2b5cb6b466a442925217e1915cb7b460d0855f7` | `main` après #194 | run 38420588731 : `build-and-test` + `e2e` réussis | `lint`, `typecheck`, `test` (633 API + 126 web), `build` verts ; `test:scripts` 93/94 dans un répertoire de travail sous un parent 0700 (le test « installateur refusé hors root » lance le script sous `nobody`, qui ne traverse pas ce parent : environnement, pas code), 94/94 au même SHA depuis un worktree traversable ; `preprod:prepare` sans écart, `preprod:check` 100 cas (source `b85b4937…`), `metrics:check`, `validation:check`, validations DOCX, `bash -n` verts | `preprod:gate` code 1 : 101 points ouverts ; `validation:gate` code 1 : 15 points ouverts |
| `c9b719182fbf080201d5f167507c02e626cc7bdf` | `main` après #195, #196, #197 | run 38429757097 : `build-and-test` + `e2e` réussis | `lint`, `typecheck`, `test` (634 API + 126 web), `build` verts ; `test:scripts` 113/113 ; `preprod:prepare` sans écart, `preprod:check` 100 cas (source `9f8b5b41…`), `metrics:check`, `validation:check`, i18n EN, validations DOCX, `bash -n` verts | `preprod:gate --expected-sha c9b7191…` code 1 : 101 points ouverts ; `validation:gate` code 1 : 15 points ouverts |
| `ffa4372bdbe6d5d8650b752b171a6e9122b82b8d` | `main` après #198 | run 38431250603 : `build-and-test` + `e2e` réussis | `lint`, `typecheck`, `test` (634 API + 126 web), `build` verts ; `test:scripts` 118/118 ; `preprod:prepare` sans écart, `preprod:check` 100 cas (source `d3aa93d6…`), `metrics:check`, `validation:check`, i18n EN, validations DOCX, `bash -n` verts | `preprod:gate --expected-sha ffa4372…` code 1 : 101 points ouverts ; `validation:gate` code 1 : 15 points ouverts |

- `c2b5cb6` est **invalidée** par #195 (instantané L10 modifié : `ecosystem`, scripts, crontabs, workflows).
- `c9b7191` est **invalidée** par #198 (B3 : scripts, crontabs et instantané L10 modifiés).
- **`ffa4372` était la candidate qualifiée au 13/10/2026** (invalidée depuis : voir « Requalification après #205 » ci-dessous). Les commits de documentation hors instantané (dont celui-ci)
  ne changent pas l'empreinte ; toute modification de code, configuration ou recette impose `preprod:prepare` et
  une nouvelle requalification du SHA `main` obtenu.
- État B1–B5 et tests rouges sur l'ancien code : `docs/REVUE_Independante_L0-L10_2026-10.md` §8.
- **Non prouvé** : aucun déploiement, aucune écriture sur le VPS, aucune variable GitHub activée, aucun appel
  fournisseur réel (S8–S10 FedaPay, D19–D21 Daily ouverts), aucune installation sur l'hôte IONOS. Gates
  déclaratifs rouges attendus ; L9 humain et L11 (recette 7 rôles, restauration par un tiers, rollback, pentest,
  PV GO/NO-GO) restent ouverts.

## Préparation de la recette S8 FedaPay (13/10/2026)

- **Outil** : sonde opt-in `SMOKE_FEDAPAY_S8=1` (`scripts/preproduction/fedapay-s8.mjs`, lancée par
  `apps/api/src/services/fedapay-s8.smoke.test.ts`), distincte du préflight GET et exclusive (un seul opt-in par
  commande). Elle crée une transaction bac à sable de 100 XOF jamais payée, demande son lien et le juge avec le
  contrôle de production ; sortie limitée à l'hôte, à la forme du chemin, aux codes HTTP et à l'identifiant masqué.
- **Mode opératoire** : `RECETTE_FedaPay_Sandbox.md`, « S8 — mode opératoire » (pré-requis, commande, décision par
  code, preuve à consigner). Le cas `FEDAPAY-S8` du dossier L10 renvoie désormais à la sonde, à lancer **avant** S1.
- **Ordre** : S8 est le premier cas fournisseur, juste après le préflight vert ; un correctif §5 de la liste blanche
  (nouveau SHA) rend caduques les preuves de l'ancien SHA. Après un PASS, l'hôte observé est reporté ici et dans la
  ligne B1 de la revue indépendante §8 : B1 reste ouvert pour les hôtes live et l'hôte bac à sable non observé.
- **Preuves locales** : tests sans réseau (`scripts/preproduction/fedapay-s8.test.mjs`, `apps/api/src/services/fedapay-s8.test.ts`) —
  verdicts, absence de jeton/lien/clé/identifiant complet en sortie (hôte du lien et du `payment_url`), garde avant
  réseau (clé à caractère invalide ou blanc de tête), délai de 15 s effectif, montant/API figés, exclusivité de
  l'opt-in, décisions identiques dans la recette ; câblage de production partagé avec la recette réelle
  (`apps/api/src/test/fedapay-s8-options.ts`) et vérifié en CI.
- **Non fait** : aucune exécution contre FedaPay (pas de clé bac à sable dans cette session). `FEDAPAY-S8` reste
  ouvert ; l'instantané L10 change (nouvelle sonde, recette) : préparation + requalification du SHA `main` après fusion.

## Requalification après #205 (14/10/2026)

Contrôles sur le SHA `main` exact `626c6fdb8de2dffb7dde7a400391b11fff81cbff` (fusion de #205 sur `23b49eb`), worktree
détaché, PostgreSQL 16 et Redis locaux, bases PostgreSQL neuves (Redis …/1 purgé par la suite de tests ; Redis …/2
de l'E2E **non purgé** lors de ce rejeu), `NODE_ENV=test` ; aucune cible distante. Aucune preuve enregistrée :
`evidence.json` reste vide (`records: 0`, `candidate: null`). Contre-vérification par deux relectures automatisées
distinctes (CI et local), lancées depuis la même session (auto-contrôle, pas revue indépendante), sans écart constaté
alors ; trois imprécisions relevées ensuite lors de la contre-vérification de `ab75c4d` sont corrigées ici et
ci-dessous.

| Candidate | Origine | Qualification CI | Contrôles locaux | Gates |
|---|---|---|---|---|
| `626c6fdb8de2dffb7dde7a400391b11fff81cbff` | `main` après #199 à #205 (IONOS, revue complémentaire, campagne L9) | run 38647967804 (`push`, `main`, tentative 1) : `build-and-test` + `e2e` réussis, `deploy` ignoré ; `CANDIDATE_SHA=626c6fd… pnpm preprod:qualify` exécuté le 14/10 après #206 : « CI qualifiée : SHA 626c6fd…, run 38647967804, build-and-test + e2e réussis ; aucun déploiement déduit. », code 0 (première qualification faite en appliquant la même logique aux données lues par le connecteur, `gh` ayant été jugé à tort indisponible) | rejeu des étapes de `ci.yml` : install gelé, `prisma generate`, `migrate deploy` (34 migrations), `lint`, `typecheck`, `test:scripts` 206/206, i18n EN 1098/1098, `validation:check` (snapshot L9 `3e061d52…` inchangé), `validation:campaign:check`, `preprod:check` 100 cas (source `f150e70c…`, `preprod:prepare` sans écart), validations DOCX (plan et dossier L9), `bash -n`, `test` (689 API / 91 fichiers + 142 web / 16 fichiers), `build`, build E2E proxifié puis `test:e2e` 35/35 (relancé avec le Chromium préinstallé après un premier lancement en échec faute du binaire épinglé, base E2E non recréée entre les deux ; Redis …/2 non purgé) ; hors `ci.yml` : `metrics:check` | `preprod:gate --expected-sha 626c6fd…` code 1 : 101 points ouverts ; `validation:gate` code 1 : 15 points ouverts |

- **`626c6fd` était la candidate qualifiée avant #206** (instantané inchangé depuis : voir « Requalification après
  #206 » ci-dessous). `ffa4372` est invalidée : entre les deux, l'instantané L10
  passe de 47 à 52 sources (5 ajoutées, 22 modifiées : sonde S8 #200, provisioning IONOS #201/#205, revue #203,
  `package.json`/CI #204) et le cas `FEDAPAY-S8` change. Les SHA `main` intermédiaires (#199 à #204) ont chacun une
  CI `main` réussie, mais n'ont pas été requalifiés un par un : `626c6fd` les inclut tous.
- L'arbre de `626c6fd` est identique à celui de la tête de PR `2587991` (CI de PR #205 réussie, run 38647377634).
- **Limites de l'environnement local** (sans effet sur la CI, qui fait foi pour le moteur Node) : Node 22 local au lieu
  de 24 (avertissement `engines`) ; E2E lancés avec le Chromium préinstallé de la machine
  (`PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium pnpm test:e2e`, prévu par `playwright.config.ts`), le
  binaire de la révision épinglée y étant absent ; `test:scripts` exige un checkout traversable par `nobody` (le test
  « installateur refusé hors root » échoue sinon, comme déjà noté pour `c2b5cb6`). Gates lancés par
  `node scripts/preproduction/check-l10-gate.mjs --expected-sha <SHA>` et `node scripts/validation/check-l9-gate.mjs`.
- **Non prouvé** : aucun déploiement, aucune écriture sur l'hôte IONOS, aucune variable GitHub activée, aucun appel
  fournisseur réel (S8–S10 FedaPay, D19–D21 Daily ouverts). Avant `--apply` : vérifications de l'hôte
  (`infra/deploy/README.md` §1.b) ; avant GO production : décisions du porteur consignées dans les résiduels du
  README (rôle PostgreSQL d'exécution non propriétaire de l'audit, isolement Valkey, capacité de l'hôte). Gates
  déclaratifs rouges attendus ; L9 humain et L11 (recette 7 rôles, restauration par un tiers, rollback, pentest,
  PV GO/NO-GO) restent ouverts.

## Requalification après #206 (14/10/2026)

Contrôles sur le SHA `main` exact `ab75c4d67ccc14f8c2f608af1558ac3b5b8eecdf` (fusion de #206 sur `626c6fd`), même
environnement que ci-dessus (worktree détaché, PostgreSQL 16 et Redis locaux, bases PostgreSQL neuves, `NODE_ENV=test`,
E2E rejoué avec Redis …/2 purgé) ; aucune cible distante. Aucune preuve enregistrée : `evidence.json` reste vide
(`records: 0`, `candidate: null`).

| Candidate | Origine | Qualification CI | Contrôles locaux | Gates |
|---|---|---|---|---|
| `ab75c4d67ccc14f8c2f608af1558ac3b5b8eecdf` | `main` après #206 (fiche de requalification seule) | run 38650759155 (`push`, `main`, tentative 1) : `build-and-test` + `e2e` réussis, `deploy` ignoré ; `CANDIDATE_SHA=ab75c4d… pnpm preprod:qualify` : « CI qualifiée : SHA ab75c4d…, run 38650759155, build-and-test + e2e réussis ; aucun déploiement déduit. », code 0 ; contrôle négatif sur la tête de PR `27fdde9` : « Aucune CI main réussie sur le SHA candidat exact », code 1 | rejeu des étapes de `ci.yml` : install gelé, `prisma generate`, `migrate deploy` (34 migrations), `lint`, `typecheck`, `test:scripts` 206/206, i18n EN 1098/1098, `validation:check` (snapshot L9 `3e061d52…` inchangé), `validation:campaign:check`, `preprod:check` 100 cas (source `f150e70c…`, `preprod:prepare` sans écart), validations DOCX (plan et dossier L9), `bash -n`, `test` (689 API / 91 fichiers + 142 web / 16 fichiers), `build`, build E2E proxifié puis `test:e2e` 35/35 (premier rejeu, Redis …/2 non purgé), puis job `e2e` rejoué dans un worktree détaché neuf au même SHA, avec base PostgreSQL recréée et Redis …/2 purgé (132 clés avant, 0 après), à l'image des services neufs du job `e2e` de la CI : `test:e2e` 35/35, aucun échec (reprises désactivées hors CI, `retries: 0`) ; hors `ci.yml` : `metrics:check` | `preprod:gate --expected-sha ab75c4d…` code 1 : 101 points ouverts ; `validation:gate` code 1 : 15 points ouverts |

- **`ab75c4d` était la candidate qualifiée jusqu'à la fusion de #207** (tête de `main` à cette date). Entre `626c6fd` et `ab75c4d`, seul
  `docs/suivi/LOT_L10.md` change ; ce fichier est hors instantané L10 : empreinte source `f150e70c…` et snapshot L9
  `3e061d52…` identiques. `626c6fd` n'est donc pas invalidée, mais le contrat (`CONTRAT_Preproduction_L10.md` §2)
  qualifie le SHA `main` **à déployer**, et le déploiement production part de la tête de `main`.
- L'arbre de `ab75c4d` est identique à celui de la tête de PR `27fdde9` (CI de PR #206 réussie, run 38650299132).
- Contre-vérification par trois relectures automatisées distinctes (CI, journaux locaux, fiche), lancées depuis la
  même session (auto-contrôle, pas revue indépendante) : run, jobs, absence d'autre tentative, arbre, comptes,
  instantanés et gates confirmés. Trois corrections appliquées aux deux sections :
  `gh api` fonctionne via le proxy de la session (`gh auth status` signale pourtant un `GH_TOKEN` invalide), d'où la
  qualification réelle ci-dessus ; `metrics:check` ne fait pas partie de `ci.yml` ; Redis …/2 n'était pas purgé lors
  du premier rejeu E2E (rejoué à neuf pour `ab75c4d`, dont le code est identique à celui de `626c6fd`).
- La fusion de cette fiche (#207, à partir de `173f79b`) a créé le SHA `main` de documentation seule
  `f771e6ecbb290c2d504ccc7728a3445b413a6b99`. Seul `docs/suivi/LOT_L10.md` diffère de `ab75c4d` (instantané L10
  identique) ; les contrôles locaux de `ab75c4d` valent donc pour son code. `CANDIDATE_SHA=f771e6e… pnpm
  preprod:qualify` : « CI qualifiée : SHA f771e6e…, run 38652778709, build-and-test + e2e réussis ; aucun déploiement
  déduit. », code 0 (run unique, tentative 1, `deploy` ignoré). **`f771e6e` est la candidate qualifiée à ce jour.**
- Les corrections ci-dessus ont d'abord été poussées sur la branche de #207 après sa fusion (commit `0e559df`, absent
  de `main`). Elles sont reprises, avec la qualification de `f771e6e`, sur la branche `docs/l10-requal-corrections`
  et dans une PR distincte. Sa fusion créera à son tour un SHA de documentation seule, soumis à la même règle :
  `preprod:qualify` sur ce SHA exact avant de le déclarer candidate ou de le déployer.
- Limites de l'environnement local, commandes des gates et éléments **non prouvés** : inchangés par rapport à
  « Requalification après #205 » ci-dessus (Node 22 local, Chromium préinstallé pour les E2E, checkout traversable
  par `nobody` ; aucun déploiement, aucune écriture sur l'hôte IONOS, aucune variable GitHub activée, aucun appel
  fournisseur réel ; décisions du porteur avant GO production ; L9 humain et L11 ouverts).

## Requalification après #209/#210/#211 (15/10/2026)

Contrôles L10 sur le SHA `main` exact `bc16c4ccd467f02a67597471f66ca12786ef3677` (fusion de #211 sur `20f1ec1`), worktree
détaché sur le VPS IONOS (répertoire temporaire, checkout de déploiement non touché), web préprod arrêté le temps des
tests puis redémarré (200 sur 3100) ; aucune cible distante, aucune preuve enregistrée : `evidence.json` reste vide
(`records: 0`, `candidate: null`).

| Candidate | Origine | Qualification CI | Contrôles locaux | Gates |
|---|---|---|---|---|
| `bc16c4ccd467f02a67597471f66ca12786ef3677` | `main` après #209/#210/#211 (démarrage API sous PM2 : entrée `dist/main.js`, `.env` chargé par l'API, exit 1 sur échec de démarrage, garde deploy.sh ports 3100/3101, procédures manuelles alignées) | Run `main` sur `bc16c4c` à confirmer via `CANDIDATE_SHA=bc16c4c… pnpm preprod:qualify` avant fusion de cette fiche (`gh` absent sur le VPS ; CI des PR #209/#210/#211 rapportée verte, à contre-vérifier) | `pnpm install --frozen-lockfile`, `prisma generate`, `test:scripts` 202/208 (6 skipped, 0 fail), `lint`, `typecheck`, `preprod:check` 100 cas (source `d6bfcba2…`), `validation:check` (6 artefacts, 1098 clés UI, 27 phrases, snapshot L9 `3e061d52…` inchangé), `metrics:check` (16 compteurs, 30 mentions), `preprod:prepare` 100 cas (source `d6bfcba2…`, sans écart) | `preprod:gate --expected-sha bc16c4c…` code 1 : 101 points ouverts |

- Les contrôles L10 qualifient `bc16c4c` ; la qualification CI `main` sur `bc16c4c` reste à confirmer via `preprod:qualify` avant fusion de cette fiche. Entre `f771e6e` et `bc16c4c`, le code change (#209/#210/#211) : l'empreinte source L10 passe de `f150e70c…` à `d6bfcba2…` ; les contrôles L10 ont donc été rejoués sur `bc16c4c` lui-même (et non réutilisés depuis `f771e6e`). Le snapshot L9 `3e061d52…` est inchangé.
- La première tentative de requalification a échoué sur `test:scripts` (3 tests `deploy-order`) parce que le web préprod écoutait sur 3100 : la garde #210 de `deploy.sh` (refus de migrer si 3100/3101 occupés) a bloqué les tests, comme prévu. Rejoué avec le web préprod arrêté (ports libres) : 202/208, 0 échec. Le web a été redémarré après (200 sur 3100).
- Limites de l'environnement : VPS IONOS (Node 24, pnpm 9.12.0), checkout temporaire, web préprod arrêté le temps des tests ; aucun déploiement, aucune écriture sur le checkout de déploiement, aucune variable GitHub activée, aucun appel fournisseur réel. Le rejeu complet des étapes de `ci.yml` (`test`, `build`, `test:e2e`) n'a pas été refait localement ; la CI `main` sur `bc16c4c` fait foi pour le moteur, à confirmer via `preprod:qualify` avant fusion.
- **Non prouvé** : aucun déploiement, aucune variable GitHub activée, aucun appel fournisseur réel (S8–S10 FedaPay, D19–D21 Daily ouverts). Gates déclaratifs rouges attendus ; L9 humain et L11 (recette 7 rôles, restauration par un tiers, rollback, pentest, PV GO/NO-GO) restent ouverts.
- **Clôture a posteriori (28/11/2026, revue de la fiche)** : la qualification laissée « à confirmer » ci-dessus a été
  faite : `CANDIDATE_SHA=bc16c4c… pnpm preprod:qualify` → « CI qualifiée : SHA bc16c4c…, run 38768317524,
  build-and-test + e2e réussis ; aucun déploiement déduit. », code 0 (run unique, tentative 1). Sans effet aujourd'hui :
  `bc16c4c` a été remplacée par les candidates suivantes.

## Candidat `ace0c689` déclaré (22/10/2026)

Correctifs post-recette L10 (PR #213, fiche `docs/REVUE_Correctifs_post-L10_2026-10-21.md`) fusionnés sur `main` `ace0c689686204348e33c56e95cbc387d3b438b2` ; CI `main` run 39687976461 (`build-and-test` + `e2e` success, `deploy` skipped).

| Candidate | Déploiement préprod | Registre | Gate |
|---|---|---|---|
| `ace0c689686204348e33c56e95cbc387d3b438b2` | Rapporté par l'opérateur (GO explicite du porteur à 23:57 WAT) : `deploy_history.log` `2026-10-21T23:59:17+01:00 ec6b0dc… -> ace0c689… status=SUCCESS stage=complete`, 34 migrations (aucune nouvelle), `/api/v1/ready` ready, PM2 api ×2 + web online, crons actifs ; **maintenance conservée** (`deny all`) jusqu'à recette complète et nouveau PV GO/NO-GO | `evidence.json` : bloc candidat `ace0c689` + CI 39687976461, `records: []` ; registre précédent archivé tel quel dans `docs/preproduction/archive/L10-ec6b0dc-2026-10-21/` (50 records : 49 PASS, 1 N/A T11 ; SHA-256 `716c7ed0…`) | `preprod:gate --expected-sha ace0c689…` : 100 points ouverts (preuves absentes), bloc candidat accepté |

- Les 50 preuves de `ec6b0dc` restent rattachées à ce SHA (gate clos en l'état) ; aucune n'est reportée sur `ace0c689`. Chaque cas rejoué devient un nouveau record sur `ace0c689`, instantané L10 `d6bfcba2…` (inchangé par #213).
- Rejeu prioritaire convenu avec l'opérateur : RESEND-R6 (campagne EMAIL DRAFT → SENT), `/admin/support` (I1), domaine Daily depuis le formulaire (I2), « Renouveler un mois PRO » (C2).
- Déploiement constaté sur la base du retour opérateur : non observable depuis l'extérieur (maintenance). Aucune levée de maintenance sans décision explicite du porteur.

## Candidate `8ed7e540` déclarée (8 novembre 2026)

Décision du porteur du 08/11/2026 : déployer en préproduction `main` après fusion de la PR #228, et abandonner la recette de `ace0c689`. La candidate porte :
- les PR #232 et #233 : bloquants, écarts majeurs, conformité APDP, dépendances, risques résiduels ;
- la PR #228 : rôle PostgreSQL d'exécution, utilisateur ACL Valkey, zones Nginx, fuseau, port squatté, R1, A8, D-10.

Elle est fusionnée sur `main` `8ed7e540d2c5fe8724b7d9628ab1e1f4169368f8`, CI `main` run 42442126623.

| Candidate | Déploiement préprod | Registre | Gate |
|---|---|---|---|
| `8ed7e540d2c5fe8724b7d9628ab1e1f4169368f8` | **Non déployée.** Procédure : `docs/suivi/PLAN_Deploiement_Preprod_2026-11-08.md` (copie root, `provision-ionos.sh --only pg,valkey,nginx,cron`, `.env`, workflow manuel) | `evidence.json` : bloc candidat + CI 42442126623, `records: []` ; registre précédent archivé tel quel dans `docs/preproduction/archive/L10-ace0c689-2026-11-08/` (15 records PASS ; SHA-256 `d4d3aedc…`) | `preprod:gate --expected-sha 8ed7e540d2c5fe8724b7d9628ab1e1f4169368f8` : 100 points ouverts (preuves absentes), bloc candidat accepté ; instantané L10 `e782821d…` |

- Les 15 preuves de `ace0c689` restent rattachées à ce SHA (gate clos en l'état). Aucune n'est reportée : les **100 cas** se rejouent sur `8ed7e540`.
- Gestes de recette induits par la candidate (plan §5) :
  - ré-acceptation des CGU par les comptes de recette ;
  - nouveau dossier KYC des pharmacies de recette (badge `verifiedAt` remis à NULL par la migration) ;
  - verrous OTP par couple numéro + IP.
- Maintenance préprod maintenue ; aucune levée sans décision explicite du porteur.

- **Constat sur l'hôte du 12/11/2026** (lecture seule, `REVUE_Restant_Finalisation_2026-11-07.md` §14) : la production
  est déployée en `ec6b0dc` sous maintenance (copie root, vhost, PM2, crons, sauvegardes), contrairement au §6.1 de la
  revue du 07/11. Le déploiement de `8ed7e540` en préproduction exige donc d'aligner aussi la copie root de la
  production (`PLAN_Deploiement_Preprod_2026-11-08.md`, P7 et point 4 b, PR #243). Préparatifs P1 (fichier ACL Valkey)
  et P2 (`pg_hba`, sans objet) constatés conformes, P4 présent ; P3 et P6 restent au porteur.

## Candidate `e959db1` déclarée (17 novembre 2026)

`8ed7e540` n'a jamais été déployée et n'a reçu aucune preuve. Elle est **périmée** : l'instantané L10 a changé depuis
(`5e697e2` installation de Chromium en CI, `395a849` entrées cron de la purge D-8). Constat sur l'hôte le 17/11/2026 :
préproduction toujours en `ace0c68`, production en `ec6b0dc`, toutes deux sous maintenance ; seule la copie root de la
préproduction a été mise à jour (`1f0389e`, 16/11).

La nouvelle candidate est la tête de `main` après #260 : `e959db1cf297c1f29787f5643c7c872be012386e`, CI `main` run
43887123511. Elle reprend tout le contenu de `8ed7e540`, plus les textes FON/YOR relus, la purge D-8 (inactive sans durée)
et l'outillage CI ; aucune migration nouvelle.

| Candidate | Déploiement préprod | Registre | Gate |
|---|---|---|---|
| `e959db1cf297c1f29787f5643c7c872be012386e` | **Non déployée à la déclaration** ; déployée le 17/11 (PV ci-dessous). Procédure inchangée : `docs/suivi/PLAN_Deploiement_Preprod_2026-11-08.md` (SHA mis à jour) | `evidence.json` : bloc candidat + CI 43887123511, `records: []` (rien à archiver : aucun record sur `8ed7e540`) | `CANDIDATE_SHA=e959db1… pnpm preprod:qualify` : « CI qualifiée : SHA e959db1…, run 43887123511, build-and-test + e2e réussis ; aucun déploiement déduit. », code 0 ; `preprod:check` vert, instantané L10 `4c1e9558…` ; `preprod:gate --expected-sha e959db1…` code 1 : bloc candidat accepté, **100 points ouverts** |

- **Gel du code** : toute fusion de code, configuration ou recette sur `main` avant la fin de la recette L10 périme de
  nouveau la candidate. Seuls les commits de documentation hors instantané sont neutres.
- **Exception prévue** : les 3 clés `subscriptions.method_*` FON/YOR manquantes (gate L9). Leur intégration changera
  `messages.ts` (hors instantané L10) mais imposera un redéploiement et une nouvelle déclaration de candidate.
  Décision du porteur : soit les intégrer avant la fenêtre de déploiement, soit redéployer après. *(Remplacé : depuis
  #264, 20 clés par langue — ces 3 et 17 nouvelles — campagne L9-2026-11-19 ; voir la section `0c2a401`.)*
- Gestes de recette induits : ceux de `8ed7e540` (CGU, KYC des pharmacies, verrous OTP), plus l'observation d'une
  exécution de la purge D-8 sans suppression.
- Copie root de la production à aligner sur ce SHA pendant la fenêtre (P7, point 4 b du plan).

- **19/11/2026 — PV préprod `e959db1` signé** (`docs/suivi/PV_GO_NOGO_Preprod_e959db1.md`, pièce privée
  `PV-PREPROD-e959db1`) : **A = GO** (déploiement technique, 12/12 tâches planifiées observées), **B = NO-GO** (levée de
  la maintenance ; 0/100 cas, gestes de recette non faits). D-2, D-9 et D-13 reconfirmées, les autres décisions restent
  ouvertes. Le même jour, #262 (fusionnée, `main` `30dd038`) puis la PR #264 (dernier lot de code) changent `main` :
  `e959db1` n'est plus la candidate à recetter ; une nouvelle candidate sera déclarée après la fusion de #264.

## Candidate `0c2a401` déclarée (19 novembre 2026)

`e959db1` a été déployée en préproduction le 17/11 (PV signé le 19/11 : A = GO, B = NO-GO, 0/100 cas). Elle est
**périmée** le même jour par deux fusions sur `main` :
- **#262** : `verify_deploy.sh` contrôle les migrations en lecture `postgres` (clôture de l'incident I-3 du PV) ;
  l'instantané L10 passe à `fa6875c4…` ;
- **#264**, dernier lot de code avant recette : export PDF du DMP (`/print/dmp`), assurance « Déclarée (non vérifiée) »,
  libellés admin traduits ; web et i18n seulement.

La nouvelle candidate est la tête de `main` après #264 : `0c2a4017e55d3dd97872fe159629c5b17c3e33bf`, CI `main` run
44531088223. Aucune migration, aucun changement de rôle PG, d'ACL Valkey, de Nginx, de crontab ni de `.env` depuis
`e959db1`.

| Candidate | Déploiement préprod | Registre | Gate |
|---|---|---|---|
| `0c2a4017e55d3dd97872fe159629c5b17c3e33bf` | **Non déployée à la déclaration** ; déployée le 19/11 (ci-dessous). Procédure allégée : `PLAN_Deploiement_Preprod_2026-11-08.md` §3 bis (copies root préprod et prod, workflow, `--verify`, `verify_deploy.sh` ligne migrations PASS) | `evidence.json` : bloc candidat + CI 44531088223, `records: []` (rien à archiver : aucun record sur `e959db1`) | `CANDIDATE_SHA=0c2a401… pnpm preprod:qualify` code 0 ; `preprod:check` vert, instantané L10 `fa6875c4…` ; `preprod:gate --expected-sha 0c2a401…` code 1 : bloc candidat accepté, **100 points ouverts** |

- **Gel du code** : toute fusion de code, de configuration ou de recette sur `main` avant la fin de la recette L10 périme
  de nouveau la candidate. Les 20 clés FON/YOR de la campagne L9-2026-11-19 changeront `messages.ts` : leur intégration
  imposera un redéploiement et une nouvelle déclaration (décision du porteur : avant ou après la recette).
- Gestes de recette induits : ceux de `e959db1` (CGU, KYC des pharmacies, verrous OTP, purge D-8 sans suppression), plus
  l'export PDF du DMP et le libellé d'assurance déclarée.

- **19/11/2026 — `0c2a401` déployée en préproduction** (plan §3 bis, retours opérateur ; maintenance conservée) :

  | Étape | Constat |
  |---|---|
  | Maintenance | 403 Nginx depuis une IP hors liste blanche (navigateur, 28/11) |
  | Arrêt PM2 prod, crons préprod suspendus | 16:07:33 WAT |
  | Sauvegarde avant | trio `20261119_160741` : `check-backup.mjs` code 0, magasin 1/1 fichier ; copie R2 `immipro-backups/digisante-preprod-fenetre-L10/avant-20261119_160741/` (copie faite le 28/11), SHA256 relus depuis R2 = manifeste |
  | Copies root | préproduction et production à `0c2a4017…` (20 fichiers chacune, 16:08), manifestes `environment=` conformes |
  | Provisioning, `.env` | aucun (état du 17/11) |
  | Déploiement | workflow « Préproduction L10 (manuelle) », run 44552140635 (n° 5), succès ; `deploy_history` `2026-11-19T16:15:46+01:00 e959db1… -> 0c2a4017… status=SUCCESS stage=complete tooling=70436240…` ; aucune migration |
  | `verify_deploy.sh` | migrations PASS (36/36, lecture `postgres`) : **I-3 clos** ; après reprise des crons, **0 échec** |
  | Sauvegarde après | trio `20261119_162347` : code 0, magasin 1/1 ; copie R2 `…/apres-20261119_162347/`, SHA256 relus = manifeste |
  | Reprise | PM2 prod relancé 16:21 ; crons effectifs à **16:26** (voir incident) |
  | Contrôles web (depuis le VPS, IP autorisée) | `/showcase` 404 ; nonce CSP différent à chaque requête |
  | Nuits suivantes | sauvegardes de 01:30 quotidiennes jusqu'au 28/11 ; purge D-8 du 28/11 03:20 HTTP 200, catégories désactivées, 0 suppression ; dispatch HTTP 200 ; aucune ligne `ÉCHEC` dans les journaux cron conservés (28/11) |

  - **Incident cron (16:07 → 16:26)** : `/root/cron-suspendu-digisante-preprod` existait comme **dossier** (sauvegardes du
    17/11) ; le `mv` de suspension y a rangé le fichier, le `mv` de reprise a déplacé tout le dossier dans `/etc/cron.d`,
    que cron ignore. Fichier réinstallé à 16:26 (`root:root 0644`), `verify_deploy.sh` à 0 échec ensuite. Pas de tâche de
    nuit concernée. Procédure du plan §3 point 2 corrigée (copie horodatée par `install`, reprise par `install`).
  - Variable `PREPROD_DEPLOY_ENABLED` revenue à `false` (confirmé par l'opérateur le 28/11).
  - **Restent ouverts** : `/print/dmp` en navigateur depuis une IP de recette ; puis gestes de recette et **100 cas**
    (registre vide).

- **28/11/2026 — gestes de recette : état des lieux** (requêtes de lecture sur `digisante_preprod`, sans nom ni numéro) :
  - **4 comptes de recette**, un par rôle : PATIENT, MEDECIN, DIASPORA, ADMIN, tous `ACTIVE` ; **0** n'a accepté les
    CGU `2026-11-07-projet` (l'admin n'y est pas soumis). Ré-acceptation à faire sur les 3 autres comptes.
  - **Aucune pharmacie, aucun laboratoire, aucun ASC.** Aucun des 100 cas L10 ne fait intervenir ces rôles (contrôle des
    scénarios de l'instantané) : le **KYC pharmacie sort des gestes L10** et passe à la recette 7 rôles (L11), sur des
    comptes neufs.
  - **Lacune d'interface relevée** (à traiter avant production, pas en préproduction) : une officine dont le dernier
    dossier KYC est `APPROVED` d'avant la migration `20261107120000_pharmacy_verification` a `verifiedAt` NULL, mais
    `/pharmacie/kyc` l'affiche « Approuvé » en lecture seule, sans moyen d'ouvrir un nouveau dossier (`KycDossier` ne
    crée un dossier que sur 404). L'API le permet (`POST /kyc` crée un dossier ouvert), l'écran non. À contrôler en L11 sur
    la base `digisante` (même requête) ; correction = changement de code, donc nouvelle candidate.
  - **Médecin de recette** : période PRO échue le 21/11 (paiement du rejeu C2), donc FREE — **SUBSCRIPTION-A1 et A11
    deviennent jouables** ; état à constater dans `/pro/stats` avant tout nouveau paiement (il n'existe pas de page `/pro/subscription`).
  - Restaient à faire à cet état des lieux : CGU (3 comptes), sur le patient urgences accessibles avant acceptation puis
    `/print/dmp` et assurance « Déclarée (non vérifiée) » ; verrou OTP numéro + IP et déverrouillage par `/admin/support`
    (`OTP_RESET`).

- **28/11/2026 (soir) — CGU ré-acceptées sur les 3 comptes de recette** (lecture de `users` et `audit_logs` sur
  `digisante_preprod`, sans nom ni numéro) :

  | Rôle | `termsVersion` | `termsAcceptedAt` (WAT) | Audit `TERMS_ACCEPTED` |
  |---|---|---|---|
  | PATIENT | `2026-11-07-projet` | 28/11 17:42 | 1 ligne, `meta.version` conforme |
  | MEDECIN | `2026-11-07-projet` | 28/11 18:19 | 1 ligne, `meta.version` conforme |
  | DIASPORA | `2026-11-07-projet` | 28/11 19:13 | 1 ligne, `meta.version` conforme |
  | ADMIN | aucune (non soumis) | — | — |

  - Urgences accessibles **avant** acceptation sur le compte patient (`/patient/sos`, `/patient/emergency`,
    `/patient/triage`) : **déclaré par l'opérateur**, constat en navigateur, sans pièce jointe au registre.
  - **Catalogue d'assureurs vide** (constat du 28/11, lecture seule) : `insurances` comptait **0 ligne** en préproduction
    **et en production** ; le catalogue n'est créé que par `prisma/seed.ts` (jeu de développement), aucune migration ni
    écran d'administration ne l'alimente. Sans lui, `/patient/insurance` ne propose aucun assureur et le libellé
    « Déclarée (non vérifiée) » ne peut pas être constaté. Le patient de recette n'avait par ailleurs **aucune entrée
    DMP** : une auto-mesure (`/patient/vitals`) est à créer avant `/print/dmp`.
  - **28/11 23:23 WAT — 5 assureurs insérés en préproduction** par l'opérateur (décision du porteur, option « insertion
    en base », aucun code modifié, candidate inchangée) : ARCH-AMU, CNSS, MSS, NSIA, AAB, mêmes codes, noms et types de
    couverture que le seed à `0c2a401` ; insertion seule, transaction validée sur le contrôle « exactement 5 lignes »,
    relue ensuite (5 lignes, 0 couverture déclarée). Cache de la liste : 5 minutes.
  - **À traiter avant l'ouverture de la production (L11)** : le catalogue y est toujours vide. Soit la même insertion à
    la fenêtre de production, soit une migration de données (changement de code, donc nouvelle candidate).
  - **28/11 23:29 → 23:33 WAT — export DMP et assurance joués sur le compte patient** (lecture de `medical_records`,
    `patient_insurances` et `audit_logs`, sans nom ni numéro) :
    - 1 entrée `VITAL_SIGNS` « Auto-mesure », `authorRole` PATIENT, créée à 23:30 ; 5 lignes `DMP_ACCESS` du patient entre
      23:29 et 23:31 (lectures du dossier, dont celle de `/print/dmp`).
    - 1 couverture déclarée à 23:33 sur l'assureur `AAB`, numéro d'adhérent présent, échéance 02/06/2027, statut stocké
      `ACTIVE` (c'est l'écran qui l'affiche « Déclarée (non vérifiée) »).
    - Contenu de `/print/dmp`, PDF sans bouton ni lien de retour, et libellé « Déclarée (non vérifiée) » : **déclarés par
      l'opérateur**, constat en navigateur, sans pièce jointe au registre. La base ne prouve que les écritures.
    - Observation : la déclaration d'une couverture n'écrit aucune ligne d'audit (comportement du code à `0c2a401`).
  - **28/11 20:01 → 20:09 WAT — verrou OTP et déverrouillage support joués sur le compte patient** (lecture de
    `audit_logs`, sans numéro ni IP ; règles lues dans le code à `0c2a401` : 5 échecs par couple numéro + IP, verrou
    30 minutes, plafond 20 échecs par heure et par numéro) :

    | Heure (WAT) | Audit | Détail |
    |---|---|---|
    | 20:01:20 → 20:02:18 | 5 × `AUTH_FAIL` | `attempts` 1 à 5, une seule IP |
    | 20:02:18 | `AUTH_LOCKOUT` | `scope` = `PHONE_IP` |
    | 20:09:34 | `OTP_RESET` | acteur ADMIN (profil SUPER_ADMIN actif), cible le compte patient, même IP |

    - Reconnexion du patient après le déverrouillage : **déclarée par l'opérateur** (une connexion réussie n'écrit pas
      d'audit ; lectures `DMP_ACCESS` du patient à partir de 23:29). Messages affichés à l'écran : non consignés.
    - **Non joué** : l'isolement par IP (connexion du même numéro depuis une autre IP pendant le verrou). Il demande un
      second réseau dont l'IP figure dans la liste blanche de maintenance ; décision du porteur du 28/11 : geste
      considéré comme fait sans ce contrôle. Le cas est couvert par un test automatisé (`auth.test.ts`, « verrou par IP : 5
      échecs d'un attaquant ne privent pas la victime de son code »), pas par un constat sur la cible.
  - **Message affiché pendant le verrou OTP** (constat opérateur du 29/11, confirmé dans le code à `0c2a401`) : l'API
    répond 429 `TOO_MANY_REQUESTS` « Compte temporairement verrouillé… », mais l'écran `/login` n'interprète que 409 et
    422 (`apiErrorMessage` local de `app/login/page.tsx`) et affiche le générique « Une erreur est survenue.
    Réessayez. ». Le verrou fonctionne ; l'utilisateur n'apprend ni qu'il est verrouillé ni qu'il doit attendre
    30 minutes. **Anomalie d'interface** à corriger avant production : le correctif ajoute une clé i18n
    (`messages.ts`, source verrouillée par la campagne L9-2026-11-19) et change le code web, donc nouvelle candidate et
    nouvelle campagne L9 ; à grouper avec la lacune KYC pharmacie et les 20 clés FON/YOR (décision du porteur).
  - **29/11/2026 — médecin de recette FREE** (constat opérateur, revérifié le 29/11 à 07:24 WAT) : aucune commande
    d'abonnement active, la dernière confirmée a pris fin le 21/11 à 23:58 (UTC, fin de la période PRO du rejeu C2).
    `/pro/stats` affiche le badge FREE et « Période payée expirée · droits FREE » (`subscriptions.status_expired`),
    capture du 28/11 à 19:04 conservée par l'opérateur, hors registre. SUBSCRIPTION-A1 et A11 sont jouables en l'état.
  - **Restent à faire** : **100 cas** (registre vide), en commençant par l'infrastructure (I3 à I9) puis
    SUBSCRIPTION-A1 et A11 tant que le médecin est FREE.

## Candidate `bf828cf` déclarée (29 novembre 2026)

`0c2a401` (déployée le 19/11, registre vide, gestes de recette joués ci-dessus) est **périmée** par la fusion de **#271**
(lot de correction « b » de la revue fonctionnelle du 29/11, `docs/REVUE_Fonctionnelle_Routes_2026-11.md` §6) : code API
et web, **2 migrations additives** (36 → 38), campagne L9-2026-11-29 ouverte (instantané `a6bd7a2f…`). Aucun fichier
d'infrastructure, d'outillage de préproduction ni de workflow ne change : instantané L10 `fa6875c4…` inchangé.

| Candidate | Déploiement préprod | Registre | Gate |
|---|---|---|---|
| `bf828cf0f188b2386b81a52ccb80cccc942bc592` | **Non déployée à la déclaration** ; déployée le 04/12 (ci-dessous). Procédure : `PLAN_Deploiement_Preprod_2026-11-08.md` §3 ter (sauvegarde obligatoire avant migration, copie root préprod recommandée, workflow, `verify_deploy.sh` ligne migrations 38/38) | `evidence.json` : bloc candidat + CI 46252210807, `records: []` (rien à archiver : aucun record sur `0c2a401`) | `CANDIDATE_SHA=bf828cf… pnpm preprod:qualify` code 0 ; `preprod:check` vert, instantané L10 `fa6875c4…` ; `preprod:gate --expected-sha bf828cf…` code 1 : bloc candidat accepté, **100 points ouverts** |

- **Ce que la base garde** : les gestes faits sur `0c2a401` portent sur des données qui survivent au déploiement
  (acceptation des CGU — `TERMS_VERSION` inchangée —, 5 assureurs, couverture déclarée, entrée DMP). Ils ne sont pas
  des cas du registre ; les constats d'écran sont à refaire seulement là où le code a changé (ci-dessous).
- **Anomalies de recette corrigées par #271** (à reconstater sur `bf828cf`) :
  - message du verrou OTP : `/login` affiche désormais le verrou (429) et le code incorrect (401) ;
  - KYC : un dossier `APPROVED` qui ne vaut plus habilitation peut être rouvert depuis l'écran (`accountVerified`), ce qui
    couvre la lacune pharmacie relevée le 28/11 (à contrôler en L11, aucune pharmacie en préproduction).
- **Gestes de recette induits** (hors registre, sans l'élargir) :
  - SOS sans position (géolocalisation refusée) : alerte créée, SMS du contact sans coordonnées ;
  - médecin FREE : la téléconsultation n'est ni proposée ni réservable chez lui, la consultation au cabinet l'est ;
  - annulation d'un rendez-vous par le médecin depuis `/pro/agenda` ;
  - paiement Mobile Money échoué puis nouveau paiement du même rendez-vous (selon S1/S9) ;
  - laboratoire, valeurs critiques et prescription d'analyse : aucun compte laboratoire en préproduction → recette
    7 rôles (L11).
- **Non vérifié** : le commentaire de la migration `20261129110000_lab_result_encrypted` renvoie à un script de
  rescellement des résultats historiques en clair, **qui n'existe pas**. Sans laboratoire, la préproduction n'a pas de
  ligne concernée (à relever avant migration, plan §3 ter point 3) ; la production est à contrôler en L11 avant toute
  décision.
- **Restent ouverts** : précisions de l'opérateur sur l'affichage de la couverture AAB et l'isolement OTP par IP
  (relevé du 28/11) ; **100 cas** (I3 à I9 d'abord, puis SUBSCRIPTION-A1 et A11 tant que le
  médecin est FREE) ; relecture native de la campagne L9-2026-11-29 (34 clés par langue, 0 critique).

- **04/12/2026 — `bf828cf` déployée en préproduction** (plan §3 ter ; maintenance conservée) :

  | Étape | Constat |
  |---|---|
  | Maintenance | snippet `digisante-preprod-maintenance.conf` (liste blanche + `deny all`) inclus dans le vhost ; 403 depuis une IP hors liste constaté à 16:25 (ci-dessous) |
  | Crons préprod suspendus | 15:56:20 WAT, copie `/root/cron.digisante-preprod.20261204_155620` (`install`, procédure §3 point 2) |
  | Relevé avant migration | `lab_results` = 0, `sos_alerts` = 4, 36 migrations terminées |
  | Sauvegarde avant | trio `20261204_155624` : `check-backup.mjs` code 0, magasin 1/1 fichier ; copie R2 `immipro-backups/digisante-preprod-fenetre-L10/avant-20261204_155624/`, SHA256 relus depuis R2 = manifeste |
  | Copie root préprod | `bf828cf0…` (20 fichiers, 15:57), manifeste `environment=preproduction` ; installateur identique à celui du 19/11. Copie root prod non refaite (non nécessaire, §3 ter) |
  | Provisioning, `.env` | aucun |
  | Déploiement | PM2 prod arrêté 16:05:55 ; workflow « Préproduction L10 (manuelle) », run 47361040085, succès ; `deploy_history` `2026-12-04T16:09:53+01:00 0c2a4017… -> bf828cf0… status=SUCCESS stage=complete tooling=46293951…` ; migrations `20261129100000_sos_optional_location` et `20261129110000_lab_result_encrypted` appliquées |
  | `verify_deploy.sh` | migrations PASS (**38/38**), ready DB + Redis, rôle `digisante_preprod_app`, ACL Valkey, ports, scripts root au SHA déployé ; seuls échecs avant reprise : les 13 contrôles cron (attendus) ; après reprise : **PASS, 0 avertissement** |
  | `provision-ionos.sh --verify` | 16:23 WAT, lancé par l'opérateur : « vérification : tout est conforme », **0 FAIL** (sondes ACL, rôles PG, logrotate, `backup.key`, magasin B4 1/1) |
  | Contrôles web (depuis le VPS, IP autorisée) | `/showcase` 404 ; nonce CSP différent à chaque requête ; `/api/v1/ready` `db: up, redis: up` |
  | Sauvegarde après | trio `20261204_161127` : code 0, magasin 1/1, `_prisma_migrations` = 38 ; copie R2 `…/apres-20261204_161127/`, SHA256 relus = manifeste |
  | Reprise | PM2 prod relancé 16:10:26 (arrêt ≈ 4 min 30, API et web prod OK) ; crons préprod réinstallés 16:11:34 (`root:root 0644`, identiques à la copie) ; exécutions constatées : dispatch 16:12 et 16:14, rappels 16:15, HTTP 200 |
  | Fermeture | `PREPROD_DEPLOY_ENABLED=false` (16:11) |

  - **Dépôt devenu privé** : le `fetch` HTTPS des miroirs root (plan §3 point 4 b, README §1.a) échoue ; la mise à jour
    s'est faite en `git@github.com:` avec la clé de déploiement root (`/etc/digisante-preprod/ops.env`). Miroir de la
    production : `/etc/digisante/ops.env` créé le 04/12 à 16:26 (root 0600, identique à la préproduction), `fetch` SSH
    vérifié (`7043624..4629395`, `bf828cf` présent) ; copie root prod inchangée (`0c2a401`). Plan §3 point 4 b mis à jour.
  - `install_root_scripts.sh` signale `/var/log/digisante-preprod-cron non fiable` (`/var/log` en 0775 root:syslog sur
    l'hôte) : journal de l'installateur sur la sortie standard seulement, sans effet sur l'installation.
  - **Maintenance** : 403 constaté depuis une IP hors liste (`137.255.117.3`, 16:25:34 WAT, journal
    `digisante-preprod-access.log` : `/`, `/sw.js`, `/favicon.ico`).
  - **Restent ouverts** : reconstat des anomalies corrigées par #271 et
    gestes de recette induits (ci-dessus) ; **100 cas** (I3 à I9 d'abord, puis SUBSCRIPTION-A1 et A11) ; relecture
    native de la campagne L9-2026-11-29.

- **04/12/2026 — recette L10 sur `bf828cf`, cas d'infrastructure** (opérateur Gislain ; pièces privées hors dépôt,
  références `L10-bf828cf-<cas>`). Registre : **5 PASS (I3, I4, I5, I8, I9), 95 points ouverts** au gate.

  | Cas | Résultat | Constats principaux |
  |---|---|---|
  | I3 | PASS | Node 24.21.0, pnpm 9.12.0 = `packageManager`, lockfile gelé ; maintenance (403 hors liste à 16:25) ; PM2 arrêté avant checkout (run 47361040085) ; HEAD = `bf828cf0…` sans modification ; migrations 38/38 |
  | I4 | PASS | Certificat Let's Encrypt valide au 12/01/2027, HTTP→HTTPS 301, `certbot renew --dry-run` réussi, cron 03:45/15:45 ; HSTS `max-age=86400` (préprod ; durée longue attendue en production) ; `ready` DB+Redis ; WS 101, 0 `token=` dans les journaux Nginx |
  | I5 | PASS | `.env` API/web 0600, `/etc/digisante-preprod` 0700 root, `--verify` 43 PASS ; magasin KYC+DMP chiffré 0700, 1/1 fichier ; `backup.key` et `HEALTH_ENCRYPTION_KEY` hors VPS (attestation opérateur) ; audit 125 entrées, 0 lien rompu, 125/125 hash recalculés, `audit_head` inchangé par le déploiement, rôle runtime INSERT/SELECT |
  | I8 | PASS | Trio `20261204_161127` sur `bf828cf` (`check-backup.mjs` code 0, 1/1 fichier, 38 migrations), fichiers 0400 root ; copie R2 relue (`rclone hashsum sha256 --download` = manifeste) ; sauvegarde nocturne restic → R2 couvrant base, magasin et `/etc/digisante-preprod`. Restauration réelle = L11 |
  | I9 | PASS | 5 fournisseurs en base, secrets chiffrés, test admin OK du 22/10 ; 13 variables fournisseurs du `.env` vides (base seule source) ; Firebase public + VAPID présents dans le build du 04/12 ; `NEXT_PUBLIC_API_URL` vide ; `devCode` seulement en `NODE_ENV=test`, `production` partout |
  | I6 | ouvert | Crons réinstallés et tâches */2, */5, */15 observées sans doublon, mais **aucune donnée éligible** (0 rappel, 0 RDV futur, 0 grossesse, 0 sujet PEV) : fixtures synthétiques à créer par l'opérateur ; quotidiennes 03:10/03:20/06:30/06:40 à observer le 05/12 |
  | I7 | PASS (05/12) | Healthwatch 10 sondes OK ; **`ALERT_CMD` préprod était vide** : ajouté le 04/12 (même destinataire que la prod, objet « [DigiSanté] alerte préproduction »), test 17:10 remis au relais (`status=sent`) et **reçu** par l'opérateur ; reconcile réel du 05/12 02:30 sur `bf828cf` : HTTP 200, 4 examinés, 0 résolu, 0 échec, **identique** à la référence du 04/12 ⇒ idempotent ; healthwatch 03:40 : 10 sondes OK, aucune alerte |

  - **05/12/2026** : I7 consigné PASS (registre : **6 PASS, 94 points ouverts**). Nuit du 05/12 sans échec :
    sauvegarde 01:30, reconcile 02:30, `sync/receipts/prune` 03:10, `retention/purge` 03:20 en HTTP 200.
    I6 reste ouvert (rappels 06:30/06:40 et RDV confirmé à observer).
  - **Défaut de documentation (non bloquant, outillage sous instantané)** : la requête d'extraction de
    `scripts/audit/verify-chain.mjs` (`"createdAt" at time zone 'UTC'`) décale d'une heure une colonne
    `timestamp(3)` sans fuseau quand la session PostgreSQL n'est pas en UTC (hôte : Africa/Porto-Novo) ⇒ 125 faux
    écarts. Sans conversion, chaîne intègre. À corriger après la recette (change l'instantané L10).
  - **Durcissement possible** : `lib/filestore.ts` écrit les `.bin` en 0644 (umask) dans un répertoire 0700 ; mode
    `0o600` à envisager hors recette.

  - **06/12/2026 — candidate `bf828cf` périmée par le lot de correction de la revue de code** (décision du porteur,
    « TOUT », `docs/REVUE_Code_2026-12-06.md`) : code applicatif modifié (dont paiements §5) et **migration 39**
    (`appointments.fee`). Les 6 PASS consignés sur `bf828cf` restent liés à ce SHA ; après fusion, déclarer la nouvelle
    candidate (`preprod:qualify`), la redéployer (39/39 migrations, sauvegarde avant/après) et rejouer les cas
    d'infrastructure. Instantané L10 inchangé (`fa6875c4…`) : les deux défauts d'outillage ci-dessus restent à traiter
    hors recette.

## Candidate `e00f734` déclarée (6 décembre 2026)

`bf828cf` (déployée le 04/12, 6 PASS) est **périmée** par la fusion de **#276** (lot de correction de la revue de code du
06/12, `docs/REVUE_Code_2026-12-06.md`) : code API et web, paiements §5, **1 migration additive** (38 → 39),
campagne L9-2026-12-06 ouverte (instantané `fb9da2d1…`). Aucun fichier d'infrastructure, d'outillage de préproduction
ni de workflow ne change : instantané L10 `fa6875c4…` inchangé.

| Candidate | Déploiement préprod | Registre | Gate |
|---|---|---|---|
| `e00f73437409057279a9b0e60540f7e399a8afa1` | **Non déployée à la déclaration** ; déployée le 06/12 (ci-dessous). Procédure : `PLAN_Deploiement_Preprod_2026-11-08.md` §3 quater (sauvegarde obligatoire avant migration, copie root préprod recommandée, workflow, `verify_deploy.sh` ligne migrations 39/39) | `evidence.json` : bloc candidat + CI 47634363549, `records: []` ; les 6 records de `bf828cf` archivés octet pour octet dans `docs/preproduction/archive/L10-bf828cf-2026-12-06/` (SHA-256 `2323abf1…`) | `CANDIDATE_SHA=e00f734… pnpm preprod:qualify` code 0 ; `preprod:check` vert, instantané L10 `fa6875c4…` ; `preprod:gate --expected-sha e00f734…` code 1 : bloc candidat accepté, **100 points ouverts** |

- **À rejouer après redéploiement** : I3 à I9 (infrastructure inchangée : mêmes constats attendus, migrations 39/39,
  trio de sauvegarde sur `e00f734`) ; I6 reste à constater avec des données éligibles (rappel de traitement, RDV
  confirmé, grossesse, sujet PEV).
- **Gestes de recette induits** (hors registre, sans l'élargir) :
  - tarif figé : réserver, changer le tarif du médecin, payer ⇒ ancien tarif ;
  - remboursement admin d'une recharge déjà dépensée : refus « Solde insuffisant », puis case « accepter un solde
    négatif » ; aucun champ de motif ;
  - envoi à un proche : double appui ou nouvel essai après coupure ⇒ un seul débit ;
  - messagerie : un accusé de lecture en échec ne bloque plus le message suivant ;
  - anomalies finance : abonnement payé sans droit PRO visible s'il en existe.
- **Restent ouverts** : I6 ; SUBSCRIPTION-A1 ; précisions de l'opérateur sur la couverture AAB et l'isolement OTP par IP ;
  relecture native de la campagne L9-2026-12-06 (35 clés par langue, 0 critique) ; les deux défauts d'outillage du 05/12.

- **06/12/2026 — `e00f734` déployée en préproduction** (plan §3 quater ; maintenance conservée ; étapes lancées par
  l'opérateur depuis le VPS, journal hors dépôt) :

  | Étape | Constat |
  |---|---|
  | Maintenance | 403 depuis une adresse hors liste constaté à 11:25:26 WAT (contrôle par `127.0.0.1`) |
  | Crons préprod suspendus | 11:25:26 WAT, copie `/root/cron-suspendu-digisante-preprod/digisante-preprod.20261206_112526` |
  | Relevé avant migration | `appointments` = 9 (lecture `postgres`) |
  | Sauvegarde avant | trio `20261206_112915` : `check-backup.mjs` code 0, magasin 1/1 fichier ; copie R2 `immipro-backups/digisante-preprod-fenetre-e00f734/avant-20261206_112915/`, SHA-256 relus depuis R2 (`rclone hashsum sha256 --download`) = fichiers locaux |
  | Copie root préprod | `e00f7343…` (20 fichiers, 11:29:50), manifeste `environment=preproduction`, miroir mis à jour en `git@github.com:` (`ops.env`). Copie root prod non refaite (non nécessaire, §3 quater) |
  | Provisioning, `.env` | aucun |
  | Déploiement | PM2 prod arrêté 11:25:27 ; workflow « Préproduction L10 (manuelle) », run 47638860201, succès ; `deploy_history` `2026-12-06T11:34:31+01:00 bf828cf0… -> e00f7343… status=SUCCESS stage=complete tooling=e8feccaf…` ; migration `20261206100000_appointment_fee` appliquée |
  | `verify_deploy.sh` | crons suspendus (11:50) : migrations PASS (**39/39**), seuls échecs = les 13 contrôles cron (attendus) ; rejoué après reprise (11:52) : code 0, **34 PASS, 0 FAIL, 0 avertissement** |
  | `provision-ionos.sh --verify` | 11:50, crons suspendus : 2 FAIL, tous deux sur la crontab absente (attendu) ; non rejoué après reprise (crontab réinstallée identique à la copie) |
  | Contrôles web (depuis le VPS, IP autorisée) | `/showcase` 404 ; nonce CSP différent à chaque requête ; `/api/v1/ready` `db: up, redis: up` ; PM2 préprod : 2 API + 1 web, 0 redémarrage |
  | Sauvegarde après | trio `20261206_115129` : code 0, magasin 1/1 ; `appointments` = 9 (inchangé) ; copie R2 `…/apres-20261206_115129/`, SHA-256 relus = locaux |
  | Reprise | crons préprod réinstallés 11:51:32 (`install -o root -g root -m 0644`, identiques à la copie) ; dispatch 11:52 HTTP 200 ; PM2 prod relancé 11:51:33 (arrêt ≈ 26 min), `ready` prod 200 |
  | Fermeture | `PREPROD_DEPLOY_ENABLED=false` (11:51:34) |

  - **Suite** : observer chaque tâche cron sur `e00f734` (nuit du 06 au 07/12) ; rejouer I3 à I9 ; gestes de recette
    induits ci-dessus. Constat pour I6 sur `bf828cf` : la tâche vaccination de 06:30 a renvoyé `generated: 0` les 05 et
    06/12 malgré la fixture enfant, la tâche maternité `generated: 1` les deux jours. Expliqué : toutes les doses de
    l'enfant de test ont plus de 30 jours de retard ; elles sont exclues par la borne E1 (`OVERDUE_REMINDER_DAYS`,
    revue du 29/11), donc 0 est le résultat attendu. Nouvelle fixture créée pour I6.

- **08/12/2026 — candidate périmée** : la revue des écrans (`docs/REVUE_Ecrans_2026-12-08.md`, PR #279, non fusionnée)
  modifie le web et l'API (un endpoint ajouté, aucune migration) et ouvre la campagne `L9-2026-12-08`, remplacée le jour même par `L9-2026-12-08B` (abandon d'un paiement en attente, §5 autorisé, second endpoint ajouté). Après fusion :
  nouvelle candidate à déclarer et à redéployer ; les preuves relevées sur `e00f734` ne valent pas pour elle.

## Candidate `c52526a` déclarée (9 décembre 2026)

`e00f734` (déployée le 06/12, aucun cas consigné) est **périmée** par la fusion de **#279** le 08/12 (revue des écrans,
`docs/REVUE_Ecrans_2026-12-08.md`) : code web et API, **2 endpoints ajoutés** (`PUT /pharmacy/location`,
`POST /payments/:id/abandon`, ce dernier en zone §5 sur autorisation du porteur), **aucune migration** (39 inchangées),
campagne L9-2026-12-08B ouverte (instantané `8f162397…`). Aucun fichier sous `infra/`, `scripts/infra/`,
`scripts/deploy/`, `scripts/preproduction/`, `.github/` ni `apps/api/prisma/`, ni `ecosystem.config.cjs`, ni aucun
`.env*.example` ne change entre `e00f734` et `c52526a` (contrôlé par `git diff --stat`) : instantané L10 `fa6875c4…`
inchangé.

| Candidate | Déploiement préprod | Registre | Gate |
|---|---|---|---|
| `c52526a1720968412f3135a15b2d57332f428796` | **Non déployée.** Procédure : `PLAN_Deploiement_Preprod_2026-11-08.md` §3 quinquies (aucune migration ; sauvegarde avant conservée, copie root préprod recommandée, workflow, `verify_deploy.sh` ligne migrations 39/39) | `evidence.json` : bloc candidat + CI 48169799877, `records: []`. Le registre de `e00f734` était vide : rien à archiver | `CANDIDATE_SHA=c52526a… pnpm preprod:qualify` code 0 (run 48169799877, `build-and-test` + `e2e`) ; `preprod:check` vert, instantané L10 `fa6875c4…` ; `preprod:gate --expected-sha c52526a…` code 1 : bloc candidat accepté, **100 points ouverts** |

- **À rejouer après redéploiement** : I3 à I9 (infrastructure inchangée : mêmes constats attendus, migrations 39/39,
  trio de sauvegarde sur `c52526a`) ; I6 avec la fixture créée le 06/12.
- **Gestes de recette induits** (hors registre, sans l'élargir) :
  - abandon d'un paiement en attente : sur `/patient/appointments`, « abandonner » un paiement Mobile Money non terminé
    ⇒ le RDV redevient payable ; un paiement déjà approuvé chez FedaPay est confirmé, jamais abandonné ; FedaPay
    injoignable ⇒ refus, rien ne change. À rejouer en bac à sable réel (seul un fournisseur simulé l'a exercé) ;
  - position d'une pharmacie : l'enregistrer depuis l'espace pharmacie, puis vérifier le tri par distance côté patient ;
  - SOS : aucun numéro factice affiché si `NEXT_PUBLIC_SOS_NUMBER` est vide (valeur à décider pour la préproduction,
    variable lue **au build**) ;
  - triage : aucun résultat tant qu'une question reste sans réponse, sauf signe rouge coché ;
  - partage DMP : le jeton n'apparaît plus dans l'URL de `/pro/patient` après ouverture du lien ;
  - messagerie : un fil long s'ouvre sur les messages les plus récents ;
  - gestes du 06/12 (tarif figé, remboursement d'une recharge dépensée, envoi à un proche, anomalies) : toujours à faire.
- **Restent ouverts** : I6 ; SUBSCRIPTION-A1 ; précisions de l'opérateur sur la couverture AAB et l'isolement OTP par IP ;
  relecture native de la campagne L9-2026-12-08B (80 clés FON, 63 clés YOR, 3 critiques par langue) ; les deux défauts
  d'outillage du 05/12.

- **09/12/2026 — candidate `c52526a` périmée à la fusion du troisième lot de la revue des écrans**
  (`docs/REVUE_Ecrans_2026-12-08.md` §9) : code API et web modifié (un endpoint de lecture ajouté, audit de la position
  d'une pharmacie, liens des notifications), **aucune migration**, aucun fichier d'infrastructure. `c52526a` n'a pas été
  déployée : après fusion, déclarer la nouvelle tête de `main` et suivre le §3 quinquies du plan avec son SHA.

## Candidate `913706e` déclarée (9 décembre 2026)

`c52526a` (déclarée le 09/12, **jamais déployée**, aucun cas consigné) est **périmée** par la fusion de **#280** le même
jour (troisième lot de la revue des écrans, `docs/REVUE_Ecrans_2026-12-08.md` §9) : code API et web, **1 endpoint de
lecture ajouté** (`GET /admin/finance/doctors`), audit `PHARMACY_LOCATION_SET`, liens des notifications ; **aucune
migration** (39 inchangées), logique de paiement §5 inchangée, campagne L9-2026-12-08B inchangée. Aucun fichier sous
`infra/`, `scripts/infra/`, `scripts/deploy/`, `scripts/preproduction/`, `.github/` ni `apps/api/prisma/`, ni
`ecosystem.config.cjs`, ni aucun `.env*.example` ne change entre `c52526a` et `913706e`, ni depuis `e00f734` en service
(contrôlé par `git diff --stat`) : instantané L10 `fa6875c4…` inchangé.

| Candidate | Déploiement préprod | Registre | Gate |
|---|---|---|---|
| `913706ee36e1bbedcac299583becf6d37a0f2207` | **Non déployée à la déclaration** ; déployée le 09/12 (ci-dessous). Procédure : `PLAN_Deploiement_Preprod_2026-11-08.md` §3 quinquies, depuis `e00f734` (aucune migration) | `evidence.json` : bloc candidat + CI 48240651041, `records: []`. Le registre de `c52526a` était vide : rien à archiver | `CANDIDATE_SHA=913706e… pnpm preprod:qualify` code 0 (run 48240651041, `build-and-test` + `e2e`) ; `preprod:check` vert, instantané L10 `fa6875c4…` ; `preprod:gate --expected-sha 913706e…` code 1 : bloc candidat accepté, **100 points ouverts** |

- **À rejouer après redéploiement** et **gestes de recette induits** : ceux de la section « Candidate `c52526a` déclarée »
  restent valables. S'y ajoutent, pour ce lot :
  - reversement : chercher un médecin par son nom dans les opérations financières, le sélectionner, lister ses
    paiements éligibles ;
  - notifications : toucher un rappel de RDV, un avis de délivrance et un résultat d'analyse ouvre l'écran concerné ;
  - position d'une pharmacie : une ligne `PHARMACY_LOCATION_SET` apparaît au journal d'audit, sans coordonnées.
- **Restent ouverts** : inchangés (I6, SUBSCRIPTION-A1, précisions de l'opérateur, relecture native de la campagne
  L9-2026-12-08B, défauts d'outillage du 05/12).

- **09/12/2026 — `913706e` déployée en préproduction** (plan §3 quinquies ; maintenance conservée ; étapes lancées par
  l'opérateur depuis le VPS, heures de Porto-Novo). Constats tirés des sorties transmises par l'opérateur et de l'API
  GitHub ; ce qui n'a pas été transmis est marqué « non consigné » et reste à compléter :

  | Étape | Constat |
  |---|---|
  | Maintenance | active (NOTE de `--verify` : `snippets/digisante-preprod-maintenance.conf` présent). Contrôle 403 depuis une adresse hors liste : non consigné |
  | Crons préprod suspendus | 08:34:48, copie `/root/cron.digisante-preprod.20261209_083448` (0600, 7439 octets) |
  | Sauvegarde avant | **non consignée** (manifeste, `check-backup.mjs`, copie R2 à indiquer par l'opérateur) |
  | Copie root préprod | `913706ee…` : 20 fichiers `root:root` conformes au manifeste, même SHA que le déploiement (`verify_deploy.sh`). Copie root prod non refaite (non nécessaire) |
  | Provisioning | aucun |
  | `.env` | API inchangée. Valeur de `NEXT_PUBLIC_SOS_NUMBER` au build : **non consignée** |
  | Déploiement | deux lancements refusés à la qualification (runs 48253952460 et 48254129353, 08:40 et 08:41) : champ `sha` saisi avec le préfixe `sha=`, arrêt avant toute connexion à l'hôte. Relance avec le SHA seul : run 48254646678, 08:45:04 → 08:48:39, **succès**. Un doublon lancé à 08:45:26 (run 48254706448) a été annulé, sans effet. Arrêt de PM2 production pendant le build : non consigné |
  | `verify_deploy.sh` | crons suspendus : migrations PASS (**39/39**), PM2 2 API + 1 web, `ready` DB + Redis, WebSocket 101, 0 `token=` au journal WS, ports 3100/3101 tenus par `digisante-preprod` seul ; seuls échecs = les 13 contrôles cron (attendus). Rejoué après reprise : **0 FAIL, 0 avertissement** |
  | `provision-ionos.sh --verify` | premier passage, crons suspendus et mot de passe Valkey saisi vide : 3 FAIL (2 sur la crontab absente, 1 « `VALKEY_PASSWORD` absent »). Rejoué après reprise avec le mot de passe : **« tout est conforme »**, dont index 5 marqué préproduction, `noeviction`, utilisateur ACL `digisante-preprod` limité à son préfixe (`ACL DRYRUN`), rôle `digisante_preprod_app` non propriétaire, crontab = modèle de la copie root, B3, B4 (1 référence, aucun fichier manquant) |
  | Contrôles web | `/showcase` 404 et nonce CSP : non consignés |
  | Sauvegarde après | trio `20261209_102309` publié à 10:23:10 (base 52K, fichiers 180K, manifeste `digisante_manifest_20261209_102309.txt`). `check-backup.mjs` et copie R2 : **non consignés** |
  | Reprise | crons réinstallés 10:25:28 (`install -o root -g root -m 0644` depuis la copie de 08:34:48 ; suspension ≈ 1 h 51). Relance de PM2 production : non consignée |
  | Fermeture | `PREPROD_DEPLOY_ENABLED=false` : **non consignée** |

  - **Écart de procédure** : la procédure remise à l'opérateur écrivait `sha=913706ee…` pour le champ du workflow ; le
    champ attend le SHA seul. Le contrôle de qualification a refusé la saisie sans effet sur l'hôte.
  - **Suite** : compléter les lignes « non consigné » ; observer une exécution réelle de chaque tâche cron sur `913706e`
    (tâches quotidiennes le 10/12 au matin) ; jouer les gestes de recette listés ci-dessus ; rejouer l'abandon d'un
    paiement en attente en bac à sable FedaPay réel. Aucun cas du registre n'est consigné par ce déploiement.

- **21/12/2026 — candidate `913706e` périmée** par les fusions de #283 à #286 (défauts relevés le 10/12,
  `docs/REVUE_Defauts_2026-12-10.md`) puis de #287 (revue complète, `docs/REVUE_Complete_2026-12-21.md`) : code API et
  web modifié, **1 migration**. Aucun cas n'avait été consigné sur `913706e` (registre vide).

## Candidate `b5ecb99` déclarée (21 décembre 2026)

Décision du porteur du 21/12/2026 : fusionner #287 et déclarer la nouvelle candidate. `913706e` (déployée le 09/12,
registre vide) est **périmée**. La nouvelle candidate est la tête de `main` après #287 :
`b5ecb995c32b7308ffbea57ad78d0900c6ba2e43`. Elle porte, depuis `913706e` :

- #283 à #286 : notifications stockées dans la langue du destinataire, reprise de session, orientations et signalements
  vers un médecin vérifié et actif, doubles envois (409/404), actions à effet unique (clôture SOS, observance, clôture de
  téléconsultation, avis labo), fin de grossesse, transitions du CMS éducation, ordonnance atomique ;
- #287 : valeurs de résultat de laboratoire contrôlées, correction d'un article (`PATCH /education/:id`), catalogue des
  assureurs (`/admin/insurers`), bouton « dossier partagé » du médecin, corrections d'écrans, 5 textes FON retirés.

**1 migration additive** (39 → 40) : `20261221092205_insurance_disabled_at` (colonne `insurances.disabledAt`
facultative, aucune ligne modifiée). Logique de paiement §5 inchangée. Campagne L9 active : `L9-2026-12-21`. Aucun
fichier sous `infra/`, `scripts/infra/`, `scripts/deploy/`, `scripts/preproduction/`, `.github/`, ni
`ecosystem.config.cjs`, ni aucun `.env*.example` ne change entre `913706e` et `b5ecb99` (contrôlé par
`git diff --stat` ; sous `apps/api/prisma/` : la migration, `schema.prisma` et `seed.ts`) : instantané L10 `fa6875c4…`
inchangé. Commandes Redis ajoutées dans l'API : `SET … EX NX` et `DEL` (verrou de clôture de téléconsultation), déjà
dans la liste `valkey-acl`.

| Candidate | Déploiement préprod | Registre | Gate |
|---|---|---|---|
| `b5ecb995c32b7308ffbea57ad78d0900c6ba2e43` | **Non déployée à la déclaration** ; déployée le 22/12 (ci-dessous). Procédure : `PLAN_Deploiement_Preprod_2026-11-08.md` §3 sexies, depuis `913706e` (sauvegarde obligatoire avant migration, `verify_deploy.sh` ligne migrations 40/40) | `evidence.json` : bloc candidat + CI 50777576611, `records: []`. Le registre de `913706e` était vide : rien à archiver | `CANDIDATE_SHA=b5ecb99… pnpm preprod:qualify` code 0 (run 50777576611, `build-and-test` + `e2e`) ; `preprod:check` vert, instantané L10 `fa6875c4…` ; `preprod:gate --expected-sha b5ecb99…` code 1 : bloc candidat accepté, **100 points ouverts** |

- **À rejouer après redéploiement** : les gestes de recette des sections « Candidate `c52526a` déclarée » et
  « Candidate `913706e` déclarée » restent valables (aucun n'a été consigné).
- **Gestes de recette induits par ce lot** :
  - assureurs : avec un compte `admin:manage`, ajouter un assureur, le désactiver (il disparaît du choix patient, une
    couverture déjà déclarée reste listée), le réactiver ; lignes `INSURANCE_*` au journal d'audit, sans méta ;
  - éducation : corriger un article publié (il repasse en relecture médicale et n'est plus publié), tenter une
    correction pendant une relecture (refus), corriger un brouillon (reste brouillon). Les articles du seed
    (`seed-content-N`) ne sont pas modifiables par cette route : utiliser un article créé depuis l'écran ;
  - laboratoire : saisir un résultat (valeurs numériques ou texte court), vérifier l'affichage patient et médecin, et
    la détection d'une valeur critique ;
  - médecin : sur `/pro/patient` sans jeton, le dossier ne se charge pas d'office ; « Ouvrir le dossier partagé avec
    moi » l'ouvre si un partage actif existe, message explicite sinon ;
  - notifications : un compte en anglais reçoit avis de délivrance, résultat de laboratoire et orientation en anglais ;
  - doubles appuis : clôture SOS, prise d'observance et fin de téléconsultation n'ont qu'un effet ;
  - écrans : état vide sous l'en-tête (RDV patient), barre de navigation admin en bas sur mobile.
- **Restent ouverts** : inchangés (I6, SUBSCRIPTION-A1, lignes « non consigné » du 09/12, relecture native de la
  campagne `L9-2026-12-21`, `NEXT_PUBLIC_SOS_NUMBER` à fournir, défauts d'outillage du 05/12). Aucune preuve de
  `913706e` ne se transfère : les 100 cas se jouent sur `b5ecb99`.

- **22/12/2026 — `b5ecb99` déployée en préproduction** (plan §3 sexies ; maintenance conservée ; étapes lancées par
  l'opérateur depuis le VPS, journal hors dépôt, heures de Porto-Novo) :

  | Étape | Constat |
  |---|---|
  | Maintenance | 403 depuis une adresse hors liste constaté à 02:24:13 (contrôle par `127.0.0.1`), puis de nouveau à 02:40 |
  | Crons préprod suspendus | 02:24:13, copie `/root/cron-suspendu-digisante-preprod/digisante-preprod.20261222_022413` |
  | Relevé avant migration | `appointments` = 9, `insurances` = 5, 39 migrations (lecture `postgres`) |
  | Sauvegarde avant | trio `20261222_022448` : `check-backup.mjs` conforme, magasin 1/1 fichier ; copie R2 `immipro-backups/digisante-preprod-fenetre-b5ecb99/avant-20261222_022448/`, SHA-256 identiques aux fichiers locaux |
  | Copie root préprod | `b5ecb995…` (20 fichiers, 02:26:28), manifeste `environment=preproduction`. Copie root prod non refaite (non nécessaire) |
  | Provisioning, `.env` | aucun changement ; `NEXT_PUBLIC_SOS_NUMBER` vide au build (`""`, aucun numéro affiché sur l'écran SOS) |
  | Déploiement | PM2 prod arrêté 02:24:14 ; workflow « Préproduction L10 (manuelle) », run 50944784039, succès ; `deploy_history` `2026-12-22T02:31:50+01:00 913706ee… -> b5ecb995… status=SUCCESS stage=complete tooling=38afe261…` ; migration `20261221092205_insurance_disabled_at` appliquée à 02:31:41 |
  | `verify_deploy.sh` | crons suspendus (02:34) : migrations PASS (**40/40**), seuls échecs = les 13 contrôles cron (attendus) ; rejoué après reprise (02:39) : **34 PASS, 0 FAIL, 0 avertissement** |
  | `provision-ionos.sh --verify` | crons suspendus (02:34) : 4 FAIL, 2 sur la crontab absente (attendus) et 2 sur Valkey (marqueur de l'index 5, utilisateur ACL). Rejoué après reprise (02:39) avec le mot de passe `default` ressaisi : **0 FAIL**, contrôles Valkey compris, sans aucune modification de Valkey entre les deux passages : les 2 échecs sont attribués à une erreur de saisie |
  | Contrôles web (depuis le VPS, IP autorisée) | `/showcase` 404 ; nonce CSP différent à chaque requête ; `/api/v1/ready` `db: up, redis: up` ; PM2 préprod : 2 API + 1 web, 0 redémarrage |
  | Contrôle base | colonne `insurances.disabledAt` présente, `NULL` pour les 5 assureurs |
  | Sauvegarde après | trio `20261222_023840` : `check-backup.mjs` conforme, magasin 1/1 ; `appointments` = 9, `insurances` = 5 (inchangés), 40 migrations ; copie R2 `…/apres-20261222_023840/`, SHA-256 identiques aux fichiers locaux |
  | Reprise | crons préprod réinstallés 02:38:44, identiques à la copie ; passages de 02:40 en HTTP 200 (dispatch, rappels de traitement) ; PM2 prod relancé 02:38:44 (arrêt ≈ 14 min 30), `ready` prod `db: up, redis: up` |
  | Fermeture | `PREPROD_DEPLOY_ENABLED=false` (02:38:45) |

  - **Effet de la fenêtre** : la réconciliation FedaPay de 02:30 n'a eu lieu ni en production (API arrêtée, échec
    journalisé, jeton non envoyé) ni en préproduction (crons suspendus). À contrôler au passage du 23/12.
  - **Suite** : observer une exécution réelle de chaque tâche cron sur `b5ecb99` (tâches quotidiennes comprises) ;
    rejouer I3 à I9 ; jouer les gestes de recette listés ci-dessus. Aucun cas du registre n'est consigné par ce
    déploiement.

- **22/12/2026 — fiches d'exécution des 100 cas** : `docs/suivi/FICHES_Recette_L10_b5ecb99.md` (plan, aucune preuve ; scénarios
  repris mot pour mot de `recette.csv`, ordre, prérequis, sondes et preuves à relever par groupe). Registre inchangé :
  0/100.

- **24/12/2026 — I1 consigné PASS sur `b5ecb99`** : CI `main` run 50777576611 (run 673, `build-and-test` et `e2e` réussis,
  `deploy` ignoré), fin du run le 21/12 à 10:17:33 UTC ; `preprod:qualify` rejoué le 24/12, code 0. Registre : **1/100** ;
  `preprod:gate --expected-sha b5ecb99…` : 99 points ouverts.

- **26/12/2026 — préflight FedaPay non vert sur `b5ecb99`, écart accepté par le porteur avant S8** (sortie transmise
  par l'opérateur, serveur 06:26:45) : `source=db · activé=true · clés présentes=publicKey,secretKey,webhookSecret` ;
  3 contrôles sur 4 réussis (clés résolues, clé reconnue bac à sable, URL de webhook conforme) ; le contrôle
  « clé acceptée par l'API sandbox » échoue en **HTTP 400** (ni 401 ni 403).
  - **Lecture** : la sonde appelle `GET /v1/transactions?per_page=1` (`scripts/preproduction/smoke-guard.mjs`) ; la
    référence FedaPay consultée le 26/12 ne décrit que `GET /v1/transactions/search`, sans pagination. Cause probable :
    requête de la sonde périmée. **Non confirmé** : le corps de l'erreur n'est pas affiché et le journal d'API du
    tableau de bord FedaPay n'a pas été transmis. Aucun préflight réussi n'est consigné pour les campagnes précédentes.
  - **Écart** : la recette exige un préflight vert juste avant S8. Décision du porteur du 26/12/2026 : lancer S8 malgré
    ce résultat, la candidate restant `b5ecb99`. S8 crée sa transaction par un autre appel et signale lui-même une clé
    ou un compte refusé (`CREATION_HTTP`).
  - **Suite** : résultat de S8 à consigner ; corriger la requête du préflight dans un lot ultérieur (fichier de
    l'instantané L10 : nouveau SHA, donc nouvelle candidate). Aucun cas du registre n'est consigné par ce préflight.

- **26/12/2026 — FEDAPAY-S8 PASS sur `b5ecb99`** (sortie transmise par l'opérateur, serveur 06:33:33, référence
  `ds-recette-s8-20261226053336-1811`, transaction `••••8705`) : verdict `PASS`, code `HOTE_AUTORISE` ; création
  HTTP 200 (forme `v1/transaction`, `payment_url` sur le même hôte), lien HTTP 200 ; hôte observé
  **`sandbox-process.fedapay.com`**, chemin = jeton (JWT, `sub` = transaction, validité ≈ 24 h), aucun identifiant ni
  paramètre de requête, forme brute sans anomalie. La clé et le compte bac à sable sont donc acceptés : le 400 du
  préflight tient à la requête de lecture de la sonde, pas à la clé.
  - Registre : **2/100** (I1, FEDAPAY-S8) ; `preprod:gate --expected-sha b5ecb99…` : 98 points ouverts.
  - **Restent à faire par l'opérateur pour S8** : supprimer la transaction de recette dans le tableau de bord
    (« Collectes ») ou la laisser expirer, sans jamais la payer ; relever la réponse du webhook `transaction.created`
    (200 `ignored` attendu) ; constater en S1 que la page de paiement s'ouvre sur le même hôte (un hôte différent
    vaudrait FAIL de S8). **Non consignés à ce jour.**
  - B1 : bac à sable constaté ; hôtes live et `sandbox-checkout.fedapay.com` non observés, B1 reste ouvert
    (`REVUE_Independante_L0-L10_2026-10.md` §8).

- **26/12/2026 — I4 consigné PASS sur `b5ecb99`** (opérateur Gislain, sorties transmises) : `verify_deploy.sh` depuis
  la copie root, tout PASS à 06:02:53 UTC (sonde WebSocket horodatée par Nginx) — certificat valide 76 j, `health`,
  `ready` (base et Redis up), WebSocket 101, 0 `token=` dans le journal WS, HSTS `max-age=86400` ; `certbot renew
  --dry-run --cert-name preprod.digisantemobile.app` réussi à 06:08:57 UTC ; `provision-ionos.sh --verify` : « tout est
  conforme » (maintenance toujours active, NOTE). Registre : **3/100** (I1, FEDAPAY-S8, I4).
  - **Constats de la même séance, cas non consignés** : I3 — Node 24.21.0, pnpm 9.12.0, HEAD `b5ecb99` sans
    modification, migrations 40/40, PM2 2 API + 1 web ; manquent la ligne de `deploy_history.log` (fichier courant vide
    après rotation quotidienne, ligne à relire dans l'archive) et le 403 depuis une adresse hors liste. I5 — droits,
    rôle PG d'exécution, ACL Valkey, B3 et B4 (1 référence, aucun fichier manquant) conformes ; manquent la chaîne
    d'audit, les permissions des deux `.env` et l'attestation des clés hors VPS. I8 et I9 non joués.
  - Valkey : `appendonly=no`, instantanés RDB actifs (`save 900 1 300 10 60 10000`) ; perte possible des écritures
    depuis le dernier instantané en cas d'arrêt brutal, limite de l'instance partagée à arbitrer en L11.
  - `deploy_history.log` : rotation quotidienne sur 14 jours (`logrotate`) ; la ligne d'un déploiement est à recopier
    dans la note privée avant son expiration.

- **26/12/2026 — I8 consigné PASS sur `b5ecb99`** (opérateur Gislain, sorties et constats transmis) : trio
  `20261226_074435` (06:44:35 UTC) pris par `pg_dump_encrypted.sh` depuis la copie root — base 37 648 octets, fichiers
  184 160 octets, manifeste 1 596 octets, tous 0400 root ; `check-backup.mjs` code 0, magasin 1 fichier archivé pour
  1 référencé. Copie R2 `immipro-backups/digisante-preprod-fenetre-b5ecb99/apres-20261226_074435/`, 3/3 fichiers,
  SHA-256 relus depuis R2 = fichiers locaux (`7dbb667a…`, `cda2b1d8…`, `4a4926a6…`). Registre : **4/100**.
  - **Déclaré par l'opérateur, non constaté par une sortie** : `backup.key` conservée hors VPS ; sauvegarde restic
    nocturne couvrant toujours `/etc/digisante-preprod` (date du dernier instantané non transmise).
  - Limite : intégrité des fichiers seulement, restauration non attestée (L11).

- **26/12/2026 — I3, I5 et I9 consignés PASS sur `b5ecb99`** (opérateur Gislain, constats transmis). Registre :
  **7/100** (I1, I3, I4, I5, I8, I9, FEDAPAY-S8).
  - **I3** (07:24 UTC) : Node 24.21.0, pnpm 9.12.0 ; HEAD `b5ecb99` sans modification ; `deploy_history` (archive, le
    fichier courant étant vidé par la rotation) `2026-12-22T02:31:50+01:00 913706ee… -> b5ecb995… status=SUCCESS
    stage=complete tooling=38afe26…` ; migrations 40/40, PM2 2 API + 1 web, ports tenus par le compte de
    l'environnement ; maintenance active, 403 servi à 06:47:04 UTC à une adresse extérieure avant son ajout à la liste.
  - **I9** (07:48 UTC) : 13 variables fournisseur du `.env` de l'API vides ; cinq intégrations activées, aucun blob
    `plain:`, `lastTestOk` vrai pour les cinq après tests relancés le jour même (07:44–07:45, horodatage stocké en
    UTC) ; `NEXT_PUBLIC_API_URL` vide, 5 variables Firebase publiques + VAPID au build ; aucun code affiché sur
    `/login` (constat visuel). Le test d'une intégration vérifie la présence des clés, pas un appel fournisseur : les
    recettes par fournisseur restent à jouer.
  - **I5** (07:23 UTC) : permissions des deux `.env` (600, compte applicatif), `--verify` conforme, magasin B4,
    chaîne d'audit de 130 entrées intègre et entièrement recalculable. Conservation hors VPS de `backup.key` et de
    `HEALTH_ENCRYPTION_KEY` : **déclarée par l'opérateur**, sans sortie à l'appui.
  - **Défaut relevé par l'opérateur, confirmé dans le dépôt** : la requête d'extraction de la chaîne d'audit
    (`to_char("createdAt" at time zone 'UTC', …)`) décale `ts` d'une heure quand la session PostgreSQL est à
    Porto-Novo, `createdAt` étant stocké sans fuseau en UTC : tous les hash paraissent faux. Touchés : l'en-tête de
    `scripts/audit/verify-chain.mjs` et `infra/deploy/scripts/verify_restore.sh` (l'exercice de restauration L11
    échouerait à tort sur cet hôte). La vérification du 26/12 a été faite sans `at time zone`. Correction à porter
    dans le lot de la prochaine candidate (`verify_restore.sh` est dans l'instantané L10), avec celle du préflight
    FedaPay.

- **26/12/2026 — I7 consigné PASS sur `b5ecb99`** (opérateur Gislain, sorties et constats transmis). Registre :
  **8/100** (I1, I3, I4, I5, I7, I8, I9, FEDAPAY-S8).
  - Réconciliation : passage cron réel de 02:30 Porto-Novo, HTTP 200, `{"scanned":4,"resolved":0,"failed":0}` ; relance
    manuelle à 08:34 UTC, mêmes compteurs (idempotent).
  - Healthwatch : toutes les sondes OK, aucune alerte ; `ALERT_CMD` renseignée ; alerte de test envoyée à 09:15 UTC,
    reçue à 09:16 UTC par le destinataire autorisé, objet de la préproduction (réception : constat de l'opérateur).
  - **Observation pour L11** : la réconciliation examine les mêmes 4 paiements de test sans les résoudre depuis le
    04/12 (FedaPay ne leur donne pas de statut terminal). Le code les réinterroge tant qu'ils ne sont pas terminaux ;
    aucun mécanisme ne clôt d'office un paiement resté en attente, seul l'abandon par le payeur (08/12) le fait pour
    une consultation. Croissance de la file à arbitrer avant la production (§5 : toute règle d'expiration exige une
    revue explicite).
  - I6 reste ouvert : fixtures à préparer, tâches quotidiennes à observer après 06:40 le 27/12.

- **26/12/2026 — FEDAPAY-S1 consigné PASS sur `b5ecb99`, avec écart de configuration de l'hôte** (opérateur Gislain,
  relevé transmis). Registre : **9/100**.
  - **Constat préalable** : sous maintenance (liste d'adresses), les webhooks FedaPay recevaient **403** — 11
    livraisons de 11:20 à 11:36 UTC, toutes refusées ; aucune livraison relevée à 05:33 UTC pour le
    `transaction.created` de la sonde S8. C'est le comportement décrit par `infra/deploy/README.md` §3 (« les webhooks
    reçoivent 403/503 pendant la fenêtre »), mais il rend impossible le critère « COMPLETED par webhook » de S1, S2,
    S7, S9 et des recettes abonnement/finances tant que la maintenance est posée.
  - **Modification locale, hors dépôt** (16:19 UTC, accord du porteur) : `location = /api/v1/payments/webhook`
    exemptée de la maintenance dans le vhost de préproduction (même relais et même limitation de débit ; sauvegarde du
    vhost, `nginx -t` et rechargement OK). Contrôle depuis une adresse hors liste : POST webhook sans signature → 401,
    `GET /` → 403. Production non touchée. **Conséquences** : le vhost installé n'est plus identique à la copie root
    (`provision-ionos.sh --verify` le signalera en FAIL) ; les preuves prises après 16:19 UTC le sont sur cet hôte
    modifié ; l'exemption n'existe pas dans le dépôt et le même blocage se produira en production sous maintenance.
  - **S1** (16:41:38 UTC) : recharge 10 EUR par carte de test ; `payments` : `WALLET_TOPUP`, `VISA_MC`, 6560.00 XOF,
    `COMPLETED`, identifiant fournisseur présent ; `wallet_transactions` : un seul `TOPUP` de 6560.00 ; audit
    `PAYMENT_CONFIRMED` `source=webhook` ; livraisons webhook en 200 à 16:39:16, 16:41:06 et 16:41:38 UTC ; aucune
    réconciliation manuelle entre-temps ; solde affiché après 26 240 XOF. **Non relevés** : solde avant (19 680 XOF
    déduit), hôte de la page de paiement.
  - **Forme du webhook `transaction.approved`** (relevé pour S9, sans valeurs) : champs racine `name`, `object`,
    `object_id`, `account`, `entity` ; `entity.id` numérique, `entity.status` chaîne, `entity.transaction_key` nul.
    Le traitement a abouti avec cette forme. S9 reste ouvert (`declined`/`canceled`, rejeu).
  - **Suites de S8 toujours ouvertes** : hôte de la page de paiement à observer au prochain paiement (non vu en S1) ;
    suppression ou expiration de la transaction de recette à confirmer ; réponse à `transaction.created` non établie.
  - **À porter dans le lot de la prochaine candidate** (fichiers de l'instantané L10) : passage du webhook FedaPay
    sous maintenance (vhost préproduction et production, décision du porteur), en plus de la requête du préflight et
    de la requête d'extraction de la chaîne d'audit.

- **26/12/2026 — décision du porteur sur l'exemption du webhook** : la modification locale du vhost de préproduction
  est **conservée jusqu'à la fin de la campagne** sur `b5ecb99` ; elle sera portée dans le dépôt avec le lot de la
  prochaine candidate (avec la requête du préflight FedaPay et la requête d'extraction de la chaîne d'audit). D'ici
  là : ne pas restaurer la sauvegarde du vhost ni relancer l'étape `nginx` de `provision-ionos.sh` ; le FAIL de
  `--verify` sur le vhost est attendu ; chaque preuve prise depuis 16:19 UTC le 26/12 mentionne l'hôte modifié.
- **26/12/2026 — FEDAPAY-S2 consigné PASS sur `b5ecb99`** (opérateur Gislain, relevé transmis). Registre : **10/100**.
  - Rendez-vous confirmé du 28/12 (fixture I6) : `fee` 5000.00, `consultFee` 5000.00 ; bouton « Payer · 5 000 FCFA »,
    aucun champ de montant.
  - `payments` : `CONSULTATION`, `MTN_MOMO`, 5000.00 XOF, `COMPLETED`, identifiant fournisseur présent, lié au
    rendez-vous, créé à 17:25:29 UTC ; audit `PAYMENT_CONFIRMED` `source=webhook` à 17:26:33 UTC ; webhooks en 200 à
    17:25:29 et 17:26:33 UTC ; aucune réconciliation manuelle ; `finance_entries` : `CAPTURE` 7 → 8 ; écran
    « Paiement confirmé », bouton « Payer » retiré, reçu non fiscal disponible.
  - **Suite de S8 close pour l'hôte** : page de paiement observée sur `sandbox-process.fedapay.com`, le même que la
    sonde. Restent pour S8 : suppression ou expiration de la transaction de recette, réponse à `transaction.created`.
  - Précision sur I7 : le journal healthwatch a été relevé à 08:33 UTC et l'alerte de test envoyée par invocation directe d'`ALERT_CMD`,
    sans panne provoquée (précisions de l'opérateur du 26/12).

- **26/12/2026 — FEDAPAY-S6 consigné PASS sur `b5ecb99` ; FEDAPAY-S7 non consigné** (opérateur Gislain, relevé
  transmis). Registre : **11/100**. Preuves prises sur l'hôte au vhost modifié.
  - **État de départ** (~17:45 UTC) : portefeuilles PATIENT 0.00, DIASPORA 26240.00 ; `wallet_transactions` TOPUP 7,
    DEBIT 2, REFUND 2 ; audits `PAYMENT_CONFIRMED` 17, `PAYMENT_REFUND` 4.
  - **S6** (~20:13 UTC) : `/admin/finance`, remboursement de la recharge de S1, solde négatif non autorisé ; paiement
    `REFUNDED` ; solde diaspora 26 240 → 19 680 ; REFUND 2 → 3 (une ligne de 6 560) ; `PAYMENT_REFUND` 4 → 5 ;
    `PAYMENT_CONFIRMED` inchangé ; second essai : bouton absent, « Remboursement interne enregistré ».
  - **Demande de remboursement externe de 6 560 XOF vue dans les opérations financières** : le code la crée
    lui-même lors du remboursement interne d'un paiement réglé par l'opérateur (`refundFinanceWithin`, identifiant
    `refund:<paiement>`, unique par paiement) ; c'est l'obligation de remboursement auprès de FedaPay, non annulable
    (« rapprocher et clôturer »). L'opérateur la pensait créée par erreur avant le remboursement ; l'ordre réel et
    l'état affiché (« En exécution ») restent à relire. Elle servira aux recettes finances.
  - **S7 ouvert** : le tableau de bord bac à sable n'a pas permis le renvoi (aucun bouton sur l'événement, journal du
    webhook vide, page « Renvoyer les webhooks » figée). Une livraison en 200 à 18:00:35 UTC, déclencheur non établi,
    sans effet (solde, TOPUP et `PAYMENT_CONFIRMED` inchangés). Le critère demande plusieurs renvois rapprochés et la
    réponse `idempotent: true` : non établis. Le cas reste jouable sur le paiement de S1 même remboursé : un paiement
    terminal (`REFUNDED` compris) répond en rejeu idempotent, sans crédit.

- **26/12/2026 — FEDAPAY-S3 consigné PASS sur `b5ecb99`** (opérateur Gislain, relevé transmis). Registre : **12/100**.
  Preuve prise sur l'hôte au vhost modifié.
  - Préalables : rendez-vous du 28/12 11:00 confirmé, tarif figé 5 000 ; envoi diaspora → patient de 5 000 XOF après
    S6 (PATIENT 0 → 5 000, DIASPORA 19 680 → 14 680, une ligne `TRANSFER` et une ligne `TRANSFER_IN`).
  - Paiement méthode Wallet, aucune redirection : `payments` `CONSULTATION`, `WALLET`, 5000.00, `COMPLETED`, sans
    identifiant fournisseur, 21:40:03 UTC ; PATIENT 5 000 → 0, DIASPORA inchangé ; `DEBIT` 2 → 3 (une ligne de 5 000) ;
    `PAYMENT_CONFIRMED` 17 → 18 ; aucun webhook à cette heure.
  - Restent ouverts côté FedaPay : S4, S5, S7, S9, S10 et deux suites de S8.
