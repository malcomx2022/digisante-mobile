# Déploiement en préproduction de la nouvelle candidate — plan (8 novembre 2026)

**Plan, pas une preuve.** Rien de ce document n'a été exécuté sur l'hôte. Claude Code n'a aucun accès au VPS
`srv1.immipro.app` : chaque étape est à faire par l'opérateur, et chaque preuve à reporter dans `docs/suivi/LOT_L10.md`.

## 0. Candidate et décisions

| Point | Décision / état |
|---|---|
| Version à déployer | **`main` après fusion de la PR #228** (décision du porteur du 08/11/2026) : la recette L10 se fait une seule fois sur la configuration visée pour la production. **Mise à jour du 17/11/2026** : la candidate devient la tête de `main` après #260 (voir ligne suivante). |
| SHA candidat | **`b5ecb995c32b7308ffbea57ad78d0900c6ba2e43`** = `main` après #287 (21/12/2026, revue complète) ; CI `main` run 50777576611, qualifiée par `preprod:qualify` le 21/12/2026 (code 0). Elle remplace `913706e` (`main` après #280, déployée le 09/12, registre vide), **périmée** par #283 à #287 (code web et API, 1 migration additive 39 → 40). Historique : `913706e` remplaçait `c52526a` (jamais déployée), périmée par #280 ; `c52526a` remplaçait `e00f734`, périmée par #279 ; `e00f734` remplaçait `bf828cf` (6 PASS archivés), périmée par #276 ; `bf828cf` remplaçait `0c2a401`, périmée par #271 ; `0c2a401` remplaçait `e959db1`, périmée par #262 et #264 ; `e959db1` remplaçait `8ed7e540` (fusion de #228), périmée par `5e697e2` et `395a849`. |
| Qualification | CI `main` réussie sur ce SHA exact, jobs `build-and-test` **et** `e2e` (`pnpm preprod:qualify` avec `CANDIDATE_SHA`, ou étape de garde du workflow `preproduction.yml`). |
| Version en service | `913706e` (déployée le 09/12/2026, run 48254646678, SUCCESS, constats dans `LOT_L10.md`), **sous maintenance**, registre vide, **périmée** depuis #283 ; `b5ecb99` n'est pas déployée. Avant elle, `e00f734` (06/12, run 47638860201), `bf828cf` (04/12, 6 PASS archivés), `0c2a401` (19/11), `e959db1` (17/11) et `ace0c689` (recette abandonnée le 08/11). Aucune preuve ne se transfère (§6). |
| Prérequis bloquant | CI de la PR #228 verte, puis fusion par le porteur. |

## 1. Ce qui change depuis `ace0c689`

**Code (PR #232 et #233, déjà sur `main`)**

- **2 migrations additives** :
  - `20261107120000_pharmacy_verification` : `Pharmacy.verifiedAt` NULL pour toutes les officines. **Aucune pharmacie de
    recette ne peut plus scanner ni délivrer** tant qu'un nouveau dossier KYC (`NATIONAL_ID` + `PRACTICE_LICENSE`, toutes
    pièces vérifiées) n'a pas été approuvé.
  - `20261107140000_gdpr_terms_and_erasure` : version des CGU et demandes d'effacement. Chaque compte de recette existant verra
    l'écran de ré-acceptation des CGU (`TermsGate`, jamais bloquant sur SOS, fiche d'urgence ou triage).
- **Sécurité** :
  - CSP à nonce et rendu dynamique de toutes les pages ;
  - verrou OTP par couple numéro + IP ;
  - reçus de synchronisation v2 (les reçus v1 restent lisibles) ;
  - Next 15.5, zod 4, dépendances à 0 vulnérabilité.
- **Fonctionnel** :
  - clôture/absence des RDV, créneaux libres, centres de notifications, miroir push FCM générique ;
  - campagnes par lots, posologie conservatrice, compte rendu de téléconsultation vers le DMP ;
  - pages légales en **projet**.

**Code ajouté entre `8ed7e540` et `e959db1` (17/11/2026)** — aucune migration :

- **i18n** : textes FON/YOR relus par des natifs (SOS, paiement, laboratoire, non critiques, phrasier avec la correction
  `-C1`). Trois clés `subscriptions.method_*` manquent encore par langue (repli sur le français, gate L9 ouvert).
- **Purge de conservation D-8** : route interne `/api/v1/retention/purge` et entrée cron quotidienne à 03:20 (Porto-Novo).
  **Sans durée `RETENTION_*_DAYS` dans le `.env`, elle ne supprime rien** : ne pas en ajouter avant la décision D-8.
- **Outillage** : lint web par la CLI ESLint, installation de Chromium en CI sans apt.

**Code ajouté entre `e959db1` et `0c2a401` (19/11/2026)** — aucune migration, aucun changement de base, de rôle, d'ACL
Valkey, de Nginx ni de crontab :

- **#262** : `verify_deploy.sh` contrôle les migrations en lecture `postgres` sur la base canonique (dossiers
  `prisma/migrations/*/migration.sql` du code déployé comparés aux migrations terminées), au lieu de `prisma migrate status`
  sous le rôle d'exécution (faux FAIL I-3 du PV `e959db1`). Seul fichier d'infrastructure modifié ; il change l'instantané
  L10 (`fa6875c4…`) et impose de réinstaller les **deux** copies root.
- **#264** (web et i18n seulement) : page imprimable `/print/dmp` (export PDF du DMP par « Enregistrer en PDF » du
  navigateur), assurance affichée « Déclarée (non vérifiée) », statuts et rôles de l'admin traduits. 17 nouvelles clés
  FR/EN ; FON/YOR en repli français (20 clés par langue à relire, campagne L9-2026-11-19, 0 critique).
- Documentation : PV `e959db1` signé, campagne L9-2026-11-19.

**Infrastructure (PR #228)**

- **Base** : l'API tourne sous le rôle PostgreSQL d'exécution `digisante_preprod_app`, non propriétaire. Les migrations
  passent sous le propriétaire, dont l'URL est transmise par le secret GitHub `PREPROD_DB_MIGRATION_URL` et n'est jamais
  écrite sur l'hôte.
- **Valkey** : connexion sous l'utilisateur ACL `digisante-preprod`, préfixe `digisante-preprod:`, sans commande
  d'administration.
- **Nginx et crons** : zones Nginx propres à la préproduction, fuseau Porto-Novo garanti pour les tâches quotidiennes, garde
  du port squatté pour le jeton de service et la readiness.
- **Copie root** : nouvelle copie, avec `provision-ionos.sh`, `verify_deploy.sh`, `healthwatch.sh`, `internal_job.sh`,
  `fedapay_reconcile.sh`, les crontabs, le vhost et `rate-limit.conf` modifiés.
- **`.env` de l'API** : `DATABASE_URL` (rôle d'exécution), `REDIS_URL` (utilisateur ACL) et la nouvelle variable
  `REDIS_KEY_PREFIX="digisante-preprod:"`. `NEXT_PUBLIC_SHOWCASE` reste vide, ce qui donne une 404 sur `/showcase`.

## 2. À préparer avant la fenêtre

| # | Qui | Action | Preuve attendue |
|---|---|---|---|
| P1 | Administrateur de l'hôte | Fichier ACL Valkey déclaré (`CONFIG GET aclfile` non vide) et chargé selon la procédure de l'hôte. Sans lui, `ACL SAVE` échoue. | Sortie de `CONFIG GET aclfile` (chemin seulement) |
| P2 | Administrateur de l'hôte | Si `pg_hba.conf` nomme les rôles : ajouter à la main `host digisante_preprod digisante_preprod_app 127.0.0.1/32 scram-sha-256` (et `::1/128`) **avant** toute règle `trust` plus large, puis `SELECT pg_reload_conf()`. | Ligne ajoutée (sans secret) |
| P3 | Porteur | Générer dans le coffre deux secrets **distincts** de ceux de la production et de tout autre projet : `PG_RUNTIME_PASSWORD` et `VALKEY_APP_PASSWORD` (`openssl rand -hex 24`). | Entrées du coffre (noms seulement) |
| P4 | Porteur | Secret GitHub `PREPROD_DB_MIGRATION_URL` = `postgresql://digisante_preprod:<PG_APP_PASSWORD>@127.0.0.1:5432/digisante_preprod?schema=public` (le propriétaire existant ; son mot de passe ne change pas). | Secret présent (Settings → Secrets) |
| P5 | Opérateur | Capacité : mémoire, swap et disque libres (le build passe pendant le déploiement, à côté d'ImmiPro et de BeninLink). | Relevé `free -m`, `df -h` |
| P6 | Porteur | Fenêtre convenue avec les autres applications de l'hôte ; IP de recette connue. | — |
| P7 | Opérateur | Copie root de la **production** à aligner sur le SHA candidat pendant la fenêtre (§3, point 4 b). Elle est installée sur l'hôte (`/usr/local/lib/digisante`, `environment=production`, `ec6b0dc…`) et le vhost `digisante` est actif : sans cet alignement, `--apply --only nginx` refuse de mettre à jour le fichier commun `conf.d/digisante-rate-limit.conf`. | `root-scripts.manifest` de la production : SHA candidat |

### 2.1 Constats sur l'hôte (12 novembre 2026, lecture seule)

| # | Constat | Suite |
|---|---|---|
| P1 | ✅ `aclfile /etc/valkey/users.acl` déclaré dans `valkey.conf` le 08/11 (copie `valkey.conf.avant-acl-20261108` conservée), Valkey redémarré le 08/11 à 06:38 ; `CONFIG GET aclfile` répond `/etc/valkey/users.acl`. Seul l'utilisateur `default` existe : `digisante-preprod` sera créé par `--only valkey`. Valkey **9.0.4** : sans effet sur la préproduction, mais la checklist production exige ≥ 9.1 pour les ACL `db=`. | Aucune avant la fenêtre |
| P2 | ✅ Sans objet : `pg_hba.conf` (PostgreSQL 18.6, `scram-sha-256`) ne nomme aucun rôle (`host all all 127.0.0.1/32` et `::1/128` en `scram-sha-256`), aucune règle `trust` en `host`, aucune erreur de chargement. Le rôle `digisante_preprod_app` n'existe pas encore (créé par `--only pg`). | Aucune |
| P5 | ⚠️ Disque 86 Go libres ; RAM 3,8 Go dont **1,77 Go disponibles** ; swap **2,3 Go utilisés sur 4 Go** (surtout ClamAV d'ImmiPro et MySQL de BeninLink) ; 2 vCPU, charge 0,5 ; aucun OOM sur 30 jours. `deploy.sh` ne borne pas la mémoire du build Next 15. | Pendant la fenêtre, arrêter la production DigiSanté sous maintenance (`sudo -u digisante pm2 stop all`, environ 200 Mo), puis la relancer après le point 8 |
| — | La **production n'est pas absente** de l'hôte, contrairement à ce que supposait ce plan : checkout `/var/www/digisante` détaché en `ec6b0dc`, PM2 `digisante-api` ×2 et `digisante-web` en ligne (ports 3200/3201 tenus par `digisante`), `/etc/cron.d/digisante` actif depuis le 15/10, maintenance `snippets/digisante-maintenance.conf` posée, copie root `ec6b0dc`. `/var/log/digisante*/deploy_history.log` sont vides. | P7 ; statut de cette production à trancher par le porteur (hors de ce plan) |

## 3. Fenêtre de déploiement (ordre strict)

`SUFFIX=-preprod`, `DIGISANTE_ENV=preproduction`, `ROOT_LIB=/usr/local/lib/digisante-preprod`, `P=$ROOT_LIB/infra/deploy/scripts/provision-ionos.sh`.

1. **Maintenance** : le fichier `snippets/digisante-preprod-maintenance.conf` est déjà posé (IP de recette + IP de l'hôte).
   La revérifier : `curl -sI https://preprod.digisantemobile.app/` depuis une autre IP doit répondre 403 ou 503.
2. **Crons mutateurs suspendus** (contrat L10 §2) : sauvegarder puis neutraliser `/etc/cron.d/digisante-preprod`, et
   consigner l'heure. Toujours vers un **fichier** au nom horodaté, jamais vers un nom qui peut être un dossier (incident
   du 19/11 : `/root/cron-suspendu-digisante-preprod` existait comme dossier, le `mv` aller y a rangé le fichier et le
   `mv` retour a posé le dossier entier dans `/etc/cron.d`, ignoré par cron pendant 19 min) :
   ```bash
   T=$(date +%Y%m%d_%H%M%S)
   sudo install -o root -g root -m 0600 /etc/cron.d/digisante-preprod /root/cron.digisante-preprod.$T
   sudo rm /etc/cron.d/digisante-preprod && date
   ```
   Reprise (point 10) : `sudo install -o root -g root -m 0644 /root/cron.digisante-preprod.$T /etc/cron.d/digisante-preprod`,
   puis `sudo ls -l /etc/cron.d/digisante-preprod` (une seule ligne `-rw-r--r-- root root`) et `verify_deploy.sh`.
3. **Sauvegarde préalable** : `sudo DIGISANTE_ENV=preproduction $ROOT_LIB/infra/deploy/scripts/pg_dump_encrypted.sh`, puis
   `pnpm backup:check <manifeste>` (trio complet, `files_missing=0`). Copie du trio **hors VPS**.
   C'est le seul retour arrière possible, car les migrations sont à sens unique.
4. **Copie root au SHA candidat** (README §1.a) : mettre à jour le miroir `/var/lib/digisante-preprod/ops.git`, extraire et
   relire `install_root_scripts.sh` de `0c2a4017e55d3dd97872fe159629c5b17c3e33bf`, puis
   `sudo DIGISANTE_ENV=preproduction bash /root/install_root_scripts-preprod.sh 0c2a4017e55d3dd97872fe159629c5b17c3e33bf`.
   Contrôler que `root-scripts.manifest` porte bien `environment=preproduction` et ce SHA.

   **4 b. Copie root de la production au même SHA (P7).** Même procédure, avec le miroir de la production
   (`/var/lib/digisante/ops.git`). Depuis le 04/12/2026 le dépôt est **privé** : `/etc/digisante/ops.env` (root, 0600)
   porte `OPS_REPO_URL=git@github.com:malcomx2022/digisante-mobile.git`, clé de déploiement root
   `/root/.ssh/id_ed25519_digisante_ops` (même configuration que la préproduction) :
   ```bash
   SHA=0c2a4017e55d3dd97872fe159629c5b17c3e33bf
   sudo git --git-dir=/var/lib/digisante/ops.git fetch --no-tags \
        git@github.com:malcomx2022/digisante-mobile.git '+refs/heads/main:refs/remotes/origin/main'
   sudo sh -c "umask 077; git --git-dir=/var/lib/digisante/ops.git show $SHA:infra/deploy/scripts/install_root_scripts.sh > /root/install_root_scripts.sh"
   sudo less /root/install_root_scripts.sh
   sudo DIGISANTE_ENV=production bash /root/install_root_scripts.sh "$SHA"
   sudo head -2 /usr/local/lib/digisante/root-scripts.manifest   # sha=0c2a4017…, environment=production
   ```
   Seuls les fichiers de `/usr/local/lib/digisante` changent : ni la crontab, ni `/etc/cron.d/digisante`, ni le code, PM2,
   la base ou Nginx de la production. Changements constatés entre `ec6b0dc` et `e959db1` (inchangés jusqu'à `0c2a401`, hors `verify_deploy.sh` lancé à la main) dans les fichiers lancés par le
   cron de production :
   - `internal_job.sh`, `fedapay_reconcile.sh`, `healthwatch.sh` : contrôle `port_owned_by` (ports 3200/3201 tenus par
     `digisante`, vérifié le 12/11) ;
   - `rate-limit.conf` : ajout des zones `digisante_rl_preprod_*`, zones de production inchangées (le vhost `digisante`
     reste valide) ;
   - `healthwatch.sh` (depuis `395a849`) : surveille aussi `retention.log`. Le cron de production n'étant pas réappliqué,
     ce journal n'existe pas en production ; `healthwatch.sh` ignore un journal absent (`[[ -f ]] || continue`), donc
     sans alerte.

   `provision-ionos.sh` et `verify_deploy.sh` ne servent qu'à la main ; `crontab.example` n'est pas réappliqué.
5. **Provisioning en dry-run d'abord**, shell root, secrets par `read -rs` (jamais en argument) :
   ```bash
   read -rs VALKEY_PASSWORD; read -rs VALKEY_APP_PASSWORD; read -rs PG_RUNTIME_PASSWORD
   export VALKEY_PASSWORD VALKEY_APP_PASSWORD PG_RUNTIME_PASSWORD DIGISANTE_ENV=preproduction
   bash "$P" --only pg,valkey,nginx,cron          # dry-run : plan relu intégralement
   bash "$P" --apply --only pg,valkey             # rôle digisante_preprod_app + utilisateur ACL (ACL SAVE)
   bash "$P" --apply --only nginx,cron            # zones Nginx préprod, vhost, /etc/cron.d (nginx -t puis reload)
   ```
   Les crons réinstallés restent **suspendus** jusqu'au point 10 : suspendre de nouveau après `--only cron`.
   Le fichier Nginx commun `conf.d/digisante-rate-limit.conf` n'est réécrit que si le vhost de la production est inactif
   ou si sa copie root porte la même source (`provision-ionos.sh`, garde des fichiers communs). La production est active
   sur l'hôte : le point 4 b est donc **obligatoire**, et le dry-run doit annoncer « mis à jour pour les deux
   environnements (copies root alignées) ». Un `FAIL` sur ce fichier ⇒ revenir au point 4 b, ne jamais l'éditer à la main.
6. **`.env` de l'API** (compte `digisante-preprod`, 0600) :
   - `DATABASE_URL=postgresql://digisante_preprod_app:<PG_RUNTIME_PASSWORD>@127.0.0.1:5432/digisante_preprod?schema=public` ;
   - `REDIS_URL=redis://digisante-preprod:<VALKEY_APP_PASSWORD>@127.0.0.1:6379/5` ;
   - `REDIS_KEY_PREFIX="digisante-preprod:"`.
   Ne rien ajouter d'autre : aucune variable fournisseur (D-14), jamais l'URL du propriétaire.
   `deploy.sh` refuse un `.env` qui contient l'URL du propriétaire.
7. **Déploiement** :
   - **Recommandé** : workflow « Préproduction L10 (manuelle) » avec `sha=0c2a4017e55d3dd97872fe159629c5b17c3e33bf` et `maintenance_confirmed=true`,
     après avoir posé la variable `PREPROD_DEPLOY_ENABLED=true` le temps de la fenêtre. Le workflow qualifie la CI, vérifie
     l'empreinte de l'hôte et transmet l'URL du propriétaire par l'entrée standard SSH.
   - **Variante manuelle** : README §3, `deploy.sh` de `origin/main` extrait hors du checkout, sous `digisante-preprod`,
     `MIGRATION_DATABASE_URL` par `read -rs`.
   - Attendu : `deploy_history.log` `e959db1cf297c1f29787f5643c7c872be012386e -> 0c2a4017e55d3dd97872fe159629c5b17c3e33bf status=SUCCESS stage=complete`. Les stades `migrate` et
     `grants` passent sous le propriétaire, et l'API démarre sous `digisante_preprod_app`.
8. **Vérifications** :
   - `bash "$P" --verify` (avec `VALKEY_PASSWORD`) : **0 FAIL**, y compris les sondes `ACL DRYRUN` et les deux rôles PG ;
   - `sudo DIGISANTE_ENV=preproduction DOMAIN=preprod.digisantemobile.app $ROOT_LIB/infra/deploy/scripts/verify_deploy.sh`
     **sans** `--run-jobs` : tout PASS, ports 3100/3101 tenus par `digisante-preprod` seul ;
   - `/api/v1/ready` : `db: up, redis: up` ; `pm2 status` : `digisante-preprod-api` ×2 et `digisante-preprod-web` online ;
   - en-tête CSP d'une page : `script-src 'self' 'nonce-…' 'strict-dynamic'`, nonce différent à chaque requête ;
   - `/showcase` : 404.
9. **Sauvegarde post-déploiement** : nouveau trio, `backup:check`, copie hors VPS.
10. **Reprise des crons** et consignation de l'heure. Observer ensuite au moins une exécution réelle de chaque tâche
    (contrat L10 §4) : une ligne installée ne prouve pas l'exécution.
11. Remettre `PREPROD_DEPLOY_ENABLED` à `false`. La **maintenance reste posée** jusqu'au nouveau PV GO/NO-GO préprod.

## 3 bis. Redéploiement allégé de `0c2a401` sur la préproduction en `e959db1` (19/11/2026)

La fenêtre du 17/11 a déjà fait, une fois pour toutes : rôle `digisante_preprod_app`, utilisateur ACL `digisante-preprod`,
`.env` de l'API, zones Nginx préprod, `/etc/cron.d/digisante-preprod`, secret `PREPROD_DB_MIGRATION_URL` corrigé (I-1).
Aucun de ces éléments ne change entre `e959db1` et `0c2a401`. Les points du §3 se réduisent donc à :

| §3 | Pour `0c2a401` |
|---|---|
| 1. Maintenance | Revérifier (403/503 depuis une IP hors liste). |
| 2. Crons suspendus | **Oui** (contrat L10 §2), heure consignée. |
| 3. Sauvegarde avant | **Oui**, trio + `backup:check` + copie hors VPS (R2). |
| 4 et 4 b. Copies root | **Oui, les deux** (préprod et prod) au nouveau SHA : `verify_deploy.sh` a changé. |
| 5. Provisioning | **Rien à appliquer** (aucun `--apply`). L'état posé le 17/11 se constate au point 8 par `--verify`. Un dry-run `--only pg,valkey,nginx,cron` reste possible pour relire les gardes ; toute garde en FAIL arrête la fenêtre. |
| 6. `.env` | Inchangé. Ne pas le rouvrir. |
| 7. Déploiement | Workflow « Préproduction L10 (manuelle) », `sha=0c2a4017e55d3dd97872fe159629c5b17c3e33bf`, `PREPROD_DEPLOY_ENABLED=true` le temps de la fenêtre. Attendu : `e959db1… -> 0c2a4017… status=SUCCESS stage=complete`, **0 migration** appliquée (36/36 déjà en place). |
| 8. Vérifications | `--verify` 0 FAIL ; `verify_deploy.sh` sans `--run-jobs` : tout PASS, **y compris la ligne migrations** (36 terminées, 0 en attente / en échec / inconnue) — c'est la preuve de clôture d'I-3. En plus : `/print/dmp` répond (page protégée, rendue côté client) et `/showcase` 404. |
| 9. Sauvegarde après | **Oui.** |
| 10. Reprise des crons | **Oui**, puis observer une exécution de chaque tâche, dont la purge D-8 de 03:20 (HTTP 200, 0 suppression). |
| 11. Fermeture | `PREPROD_DEPLOY_ENABLED=false` ; maintenance **laissée**. |

Mémoire (P5) : comme le 17/11, arrêter la production DigiSanté (`sudo -u digisante pm2 stop all`) pendant le build, puis
la relancer.

Retour arrière : sans migration, revenir à `e959db1` se fait par `deploy.sh` vers `e959db1` avec
`DEPLOY_ALLOW_ROLLBACK=1`, sans restauration de base. Les copies root peuvent rester au nouveau SHA (`verify_deploy.sh`
ne sert qu'à la main).

## 3 ter. Redéploiement de `bf828cf` sur la préproduction en `0c2a401` (29/11/2026)

Même allègement que le §3 bis, avec une différence : **2 migrations additives** cette fois. Aucun fichier sous `infra/`,
`scripts/infra/`, `scripts/preproduction/` ni `.github/` ne change entre `0c2a401` et `bf828cf` (contrôlé par
`git diff --stat`) : rôle PG, ACL Valkey, Nginx, crontab, `.env` et copies root restent ceux du 19/11.

Migrations appliquées par `migrate deploy` (36 → 38, sous le propriétaire, puis bloc `runtime-grants.sql`) :
- `20261129100000_sos_optional_location` : `sos_alerts.latitude` / `longitude` deviennent facultatives ;
- `20261129110000_lab_result_encrypted` : `lab_results.values` facultative, colonnes `encryptedValues` et
  `encryptedInterpretation` ajoutées. Aucune ligne modifiée. ⚠️ Le commentaire SQL évoque un « script dédié » de
  rescellement : **il n'existe pas**. Les lignes historiques en clair restent lisibles par le code. La préproduction n'a
  aucun laboratoire, donc normalement aucune ligne : le vérifier (point 3 ci-dessous).

| §3 | Pour `bf828cf` |
|---|---|
| 1. Maintenance | Revérifier (403 depuis une IP hors liste). |
| 2. Crons suspendus | **Oui**, par copie horodatée (`install`, procédure corrigée du §3 point 2), heure consignée. |
| 3. Sauvegarde avant | **Oui, obligatoire** : trio + `check-backup.mjs` code 0 + copie R2. C'est le seul retour arrière après migration. Relever aussi, en lecture `postgres` : `SELECT count(*) FROM lab_results;` (attendu 0) et `SELECT count(*) FROM sos_alerts;`. |
| 4. Copie root préprod | **Recommandée** au nouveau SHA (sinon `verify_deploy.sh` signale un WARN « installés au SHA 0c2a401 », 0 fichier différent). |
| 4 b. Copie root prod | **Pas nécessaire** : aucun script lancé par le cron de production ne change. Si elle est faite, même procédure qu'au §3. |
| 5. Provisioning | **Rien à appliquer.** Constat au point 8 par `--verify`. |
| 6. `.env` | Inchangé. |
| 7. Déploiement | Workflow « Préproduction L10 (manuelle) », `sha=bf828cf0f188b2386b81a52ccb80cccc942bc592`, `maintenance_confirmed=true`, `PREPROD_DEPLOY_ENABLED=true` le temps de la fenêtre. Attendu : `0c2a4017… -> bf828cf0… status=SUCCESS stage=complete`, stades `migrate` et `grants` passés. |
| 8. Vérifications | `--verify` 0 FAIL ; `verify_deploy.sh` sans `--run-jobs` : ligne migrations **38 terminées**, 0 en attente / en échec / inconnue. `/showcase` 404, nonce CSP renouvelé. |
| 9. Sauvegarde après | **Oui**, trio + `check-backup.mjs` + copie R2. |
| 10. Reprise des crons | **Oui** par `install -o root -g root -m 0644`, puis `ls -l /etc/cron.d/digisante-preprod` (fichier ordinaire) et observation d'une exécution de chaque tâche. |
| 11. Fermeture | `PREPROD_DEPLOY_ENABLED=false` ; maintenance **laissée**. |

Mémoire (P5) : arrêter la production DigiSanté pendant le build (`sudo -u digisante pm2 stop all`), puis la relancer.

**Exécuté le 04/12/2026** (run 47361040085, `0c2a4017… -> bf828cf0… status=SUCCESS stage=complete`, 38/38, `--verify` 0 FAIL) : constats
dans `LOT_L10.md`, section « 04/12/2026 — `bf828cf` déployée ». Le dépôt étant devenu **privé**, le `fetch` HTTPS des
miroirs root échoue : utiliser `git@github.com:malcomx2022/digisante-mobile.git` (clé de déploiement root, `ops.env`).

Retour arrière : les deux migrations ne font qu'assouplir des contraintes et ajouter des colonnes ; `0c2a401` les ignore
tant qu'aucune alerte SOS sans position ni aucun résultat scellé n'existe. Après une telle écriture, revenir à `0c2a401`
casserait la lecture de ces lignes : **restaurer le trio d'avant** plutôt que `DEPLOY_ALLOW_ROLLBACK=1`.

## 3 quater. Redéploiement de `e00f734` sur la préproduction en `bf828cf` (06/12/2026)

Même procédure que le §3 ter, avec **1 migration additive**. Aucun fichier sous `infra/`, `scripts/infra/`,
`scripts/preproduction/` ni `.github/` ne change entre `bf828cf` et `e00f734` (contrôlé par `git diff --stat`) : rôle PG,
ACL Valkey, Nginx, crontab, `.env` et copies root restent ceux du 04/12. Instantané L10 `fa6875c4…` inchangé.

Migration appliquée par `migrate deploy` (38 → 39, sous le propriétaire, puis bloc `runtime-grants.sql`) :
- `20261206100000_appointment_fee` : colonne `appointments.fee` facultative (tarif figé à la réservation). Aucune ligne
  modifiée : les RDV existants gardent `NULL` et se paient au tarif courant du médecin, comme avant.

| §3 | Pour `e00f734` |
|---|---|
| 1. Maintenance | Revérifier (403 depuis une IP hors liste). |
| 2. Crons suspendus | **Oui**, copie horodatée, heure consignée. |
| 3. Sauvegarde avant | **Oui, obligatoire** : trio + `check-backup.mjs` code 0 + copie R2 (`rclone hashsum sha256 --download`). Relever en lecture `postgres` : `SELECT count(*) FROM appointments;`. |
| 4. Copie root préprod | **Recommandée** au nouveau SHA (sinon WARN « installés au SHA bf828cf », 0 fichier différent). Miroir root par `git@github.com:…` (dépôt privé). |
| 4 b. Copie root prod | **Pas nécessaire.** |
| 5. Provisioning | **Rien à appliquer.** Constat au point 8 par `--verify`. |
| 6. `.env` | Inchangé. |
| 7. Déploiement | Workflow « Préproduction L10 (manuelle) », `sha=e00f73437409057279a9b0e60540f7e399a8afa1`, `maintenance_confirmed=true`, `PREPROD_DEPLOY_ENABLED=true` le temps de la fenêtre. Attendu : `bf828cf0… -> e00f7343… status=SUCCESS stage=complete`, stades `migrate` et `grants` passés. |
| 8. Vérifications | `--verify` 0 FAIL ; `verify_deploy.sh` sans `--run-jobs` : ligne migrations **39 terminées**, 0 en attente / en échec / inconnue. `/showcase` 404, nonce CSP renouvelé. |
| 9. Sauvegarde après | **Oui**, trio + `check-backup.mjs` (39 migrations) + copie R2. |
| 10. Reprise des crons | **Oui**, `install -o root -g root -m 0644`, puis observation d'une exécution de chaque tâche. |
| 11. Fermeture | `PREPROD_DEPLOY_ENABLED=false` ; maintenance **laissée**. |

Mémoire (P5) : arrêter la production DigiSanté pendant le build (`sudo -u digisante pm2 stop all`), puis la relancer.

Retour arrière : la colonne est facultative et ignorée par `bf828cf` ; un retour par `DEPLOY_ALLOW_ROLLBACK=1` reste
possible même après des réservations (le tarif figé serait simplement ignoré). Restaurer le trio d'avant reste la voie
sûre en cas de doute.

## 3 quinquies. Redéploiement de `913706e` sur la préproduction en `e00f734` (09/12/2026)

**Mise à jour du 09/12** : écrite pour `c52526a`, cette section vaut pour `913706e` (`main` après #280), qui la remplace
sans changement d'infrastructure ni de schéma. Les SHA ci-dessous sont ceux de `913706e`.

Même procédure que le §3 quater, **sans migration**. Aucun fichier sous `infra/`, `scripts/infra/`, `scripts/deploy/`,
`scripts/preproduction/`, `.github/` ni `apps/api/prisma/` ne change entre `e00f734` et `913706e` (contrôlé par
`git diff --stat`) : rôle PG, ACL Valkey, Nginx, crontab, `.env` et copies root restent ceux du 06/12. Instantané L10
`fa6875c4…` inchangé. Aucune commande Redis nouvelle dans l'API.

| §3 | Pour `913706e` |
|---|---|
| 1. Maintenance | Revérifier (403 depuis une IP hors liste). |
| 2. Crons suspendus | **Oui**, copie horodatée, heure consignée. |
| 3. Sauvegarde avant | **Oui** (pas de migration, mais point de retour avant un changement de code de paiement) : trio + `check-backup.mjs` code 0 + copie R2 (`rclone hashsum sha256 --download`). |
| 4. Copie root préprod | **Recommandée** au nouveau SHA (sinon WARN « installés au SHA e00f734 », 0 fichier différent). |
| 4 b. Copie root prod | **Pas nécessaire.** |
| 5. Provisioning | **Rien à appliquer.** Constat au point 8 par `--verify`. |
| 6. `.env` | Inchangé côté API. Côté web : décider la valeur de `NEXT_PUBLIC_SOS_NUMBER` **avant** le build (vide ⇒ aucun numéro affiché sur l'écran SOS). |
| 7. Déploiement | Workflow « Préproduction L10 (manuelle) », champ `sha` = `913706ee36e1bbedcac299583becf6d37a0f2207` (le SHA seul, sans préfixe `sha=`), `maintenance_confirmed=true`, `PREPROD_DEPLOY_ENABLED=true` le temps de la fenêtre. Attendu : `e00f7343… -> 913706ee… status=SUCCESS stage=complete` ; stade `migrate` sans migration à appliquer, `grants` passé. |
| 8. Vérifications | `--verify` 0 FAIL ; `verify_deploy.sh` sans `--run-jobs` : ligne migrations **39 terminées**, 0 en attente / en échec / inconnue. `/showcase` 404, nonce CSP renouvelé. |
| 9. Sauvegarde après | **Oui**, trio + `check-backup.mjs` (39 migrations) + copie R2. |
| 10. Reprise des crons | **Oui**, `install -o root -g root -m 0644`, puis observation d'une exécution de chaque tâche. |
| 11. Fermeture | `PREPROD_DEPLOY_ENABLED=false` ; maintenance **laissée**. |

Mémoire (P5) : arrêter la production DigiSanté pendant le build (`sudo -u digisante pm2 stop all`), puis la relancer.

Retour arrière : aucun changement de schéma ; `DEPLOY_ALLOW_ROLLBACK=1` vers `e00f734` est possible. Un paiement abandonné
reste `CANCELLED` avec son audit `PAYMENT_ABANDONED`, état que `e00f734` sait déjà lire.

## 3 sexies. Redéploiement de `b5ecb99` sur la préproduction en `913706e` (21/12/2026)

Même procédure que le §3 quater, avec **1 migration additive**. Aucun fichier sous `infra/`, `scripts/infra/`,
`scripts/deploy/`, `scripts/preproduction/` ni `.github/` ne change entre `913706e` et `b5ecb99` (contrôlé par
`git diff --stat`) : rôle PG, ACL Valkey, Nginx, crontab, `.env` de l'API et copies root restent ceux du 09/12.
Instantané L10 `fa6875c4…` inchangé. Commandes Redis ajoutées (`SET … EX NX`, `DEL`) déjà dans la liste `valkey-acl`.

Migration appliquée par `migrate deploy` (39 → 40, sous le propriétaire, puis bloc `runtime-grants.sql`) :
- `20261221092205_insurance_disabled_at` : colonne `insurances.disabledAt` facultative. Aucune ligne modifiée : les
  assureurs existants restent actifs (`NULL`).

| §3 | Pour `b5ecb99` |
|---|---|
| 1. Maintenance | Revérifier (403 depuis une IP hors liste). |
| 2. Crons suspendus | **Oui**, copie horodatée, heure consignée. |
| 3. Sauvegarde avant | **Oui, obligatoire** : trio + `check-backup.mjs` code 0 + copie R2 (`rclone hashsum sha256 --download`). Relever en lecture `postgres` : `SELECT count(*) FROM insurances;`. |
| 4. Copie root préprod | **Recommandée** au nouveau SHA (sinon WARN « installés au SHA 913706e », 0 fichier différent). |
| 4 b. Copie root prod | **Pas nécessaire.** |
| 5. Provisioning | **Rien à appliquer.** Constat au point 8 par `--verify`. |
| 6. `.env` | Inchangé côté API. Côté web : décider la valeur de `NEXT_PUBLIC_SOS_NUMBER` **avant** le build (vide ⇒ aucun numéro affiché sur l'écran SOS). |
| 7. Déploiement | Workflow « Préproduction L10 (manuelle) », champ `sha` = `b5ecb995c32b7308ffbea57ad78d0900c6ba2e43` (le SHA seul, sans préfixe `sha=`), `maintenance_confirmed=true`, `PREPROD_DEPLOY_ENABLED=true` le temps de la fenêtre. Attendu : `913706ee… -> b5ecb995… status=SUCCESS stage=complete`, stades `migrate` et `grants` passés. |
| 8. Vérifications | `--verify` 0 FAIL ; `verify_deploy.sh` sans `--run-jobs` : ligne migrations **40 terminées**, 0 en attente / en échec / inconnue. `/showcase` 404, nonce CSP renouvelé. Même compte d'assureurs qu'au point 3. |
| 9. Sauvegarde après | **Oui**, trio + `check-backup.mjs` (40 migrations) + copie R2. |
| 10. Reprise des crons | **Oui**, `install -o root -g root -m 0644`, puis observation d'une exécution de chaque tâche. |
| 11. Fermeture | `PREPROD_DEPLOY_ENABLED=false` ; maintenance **laissée**. |

Mémoire (P5) : arrêter la production DigiSanté pendant le build (`sudo -u digisante pm2 stop all`), puis la relancer.

Le compte administrateur de recette doit porter le scope `admin:manage` pour ouvrir `/admin/insurers` (le seed n'est
pas rejoué en préproduction : vérifier le profil depuis `/admin/admins`).

Retour arrière : la colonne est facultative et ignorée par `913706e` ; un retour par `DEPLOY_ALLOW_ROLLBACK=1` reste
possible (un assureur désactivé redeviendrait proposé). Restaurer le trio d'avant reste la voie sûre en cas de doute.

## 4. Retour arrière

- **Échec avant migration** : `deploy.sh` s'arrête sans rollback automatique. Corriger et relancer sur le même SHA.
- **Échec après migration** : le code `ace0c689` ne connaît ni les deux nouvelles tables/colonnes ni le rôle d'exécution.
  Revenir en arrière demande :
  1. de restaurer **base et fichiers** du point 3 (README d'exploitation : restauration sous le rôle propriétaire, puis droits
     réappliqués) ;
  2. de remettre l'ancien `.env` (`DATABASE_URL` propriétaire, `REDIS_URL` sans utilisateur ACL, sans `REDIS_KEY_PREFIX`) ;
  3. de lancer un `deploy.sh` vers `ace0c689` avec `DEPLOY_ALLOW_ROLLBACK=1`.
  Le rôle `digisante_preprod_app` et l'utilisateur ACL peuvent rester en place.
- **Copie root de la production (point 4 b)** : elle peut rester sur le SHA candidat. Le nouveau `rate-limit.conf` est
  un sur-ensemble de l'ancien et les nouveaux contrôles de port ne visent que les ports de la production.

## 5. Gestes de recette consécutifs aux changements

1. **Comptes de recette** : chacun accepte la version courante des CGU (`TermsGate`). Admins exclus.
2. **Pharmacies de recette** : soumettre puis faire approuver un dossier KYC complet pour reposer le badge `verifiedAt`.
   Sans ce badge, les cas de délivrance échouent.
3. **OTP** : les anciens verrous et compteurs (`otp:lock:<n°>`, `otp:attempts:<n°>`) ne sont plus lus et expirent en
   30 min. Un numéro bloqué se débloque depuis la console support (nouvelle époque).
4. **Textes légaux** : bandeau « Projet de texte » attendu. Ils ne sont pas validés juridiquement.

## 6. Registre L10 de la nouvelle candidate

Fait le 08/11/2026 après la fusion de #228 :

1. ✅ **fait le 08/11/2026** : registre de `ace0c689` archivé tel quel dans
   `docs/preproduction/archive/L10-ace0c689-2026-11-08/` (15 records PASS, instantané `d6bfcba2…`, SHA-256
   `d4d3aedc…`), comme pour `ec6b0dc` ;
2. ✅ bloc candidat `8ed7e540d2c5fe8724b7d9628ab1e1f4169368f8` déclaré (CI `main` run 42442126623) avec un registre vide ; instantané L10
   `e782821d…` à jour (`preprod:check` vert) ;
3. ✅ `pnpm preprod:gate --expected-sha 8ed7e540d2c5fe8724b7d9628ab1e1f4169368f8` : bloc candidat accepté, **100 points ouverts**.

4. ✅ **17/11/2026** : `8ed7e540` périmée (instantané L10 modifié par `5e697e2` et `395a849`). Bloc candidat remplacé par
   `e959db1cf297c1f29787f5643c7c872be012386e` (CI `main` run 43887123511, `preprod:qualify` code 0) ; registre toujours vide, aucune
   preuve n'ayant été enregistrée sur `8ed7e540` ; instantané L10 `4c1e9558…` (`preprod:check` vert) ;
   `preprod:gate --expected-sha e959db1…` : bloc candidat accepté, **100 points ouverts**.

5. ✅ **19/11/2026** : `e959db1` déployée le 17/11 (PV signé le 19/11 : A = GO, B = NO-GO) puis périmée par #262 et #264.
   Registre vide, rien à archiver. Bloc candidat remplacé par `0c2a4017e55d3dd97872fe159629c5b17c3e33bf` (CI `main` run
   44531088223, `preprod:qualify` code 0) ; instantané L10 `fa6875c4…` (`preprod:check` vert) ;
   `preprod:gate --expected-sha 0c2a401…` : bloc candidat accepté, **100 points ouverts**.

6. ✅ **29/11/2026** : `0c2a401` déployée le 19/11, gestes de recette joués (CGU, assureurs insérés, export DMP, verrou
   OTP) puis périmée par #271. Registre vide, rien à archiver. Bloc candidat remplacé par
   `bf828cf0f188b2386b81a52ccb80cccc942bc592` (CI `main` run 46252210807, `preprod:qualify` code 0) ; instantané L10
   `fa6875c4…` inchangé (`preprod:check` vert) ; `preprod:gate --expected-sha bf828cf…` : bloc candidat accepté,
   **100 points ouverts**.

Aucune preuve de `ace0c689`, de `e959db1` ni de `0c2a401` ne se transfère : les **100 cas** se rejouent sur la nouvelle candidate.

Points à observer en plus des 100 cas, sans élargir le registre sans décision du porteur :
- **CSP à nonce** sur Android ancien, iPhone et WebView, Daily et FCM compris, ainsi que le shell hors ligne ;
- **OTP** : verrou par IP derrière un NAT d'opérateur, et déverrouillage par la console support ;
- **APDP** : effacement de bout en bout sur un compte synthétique ;
- **Droits** : refus de `TRUNCATE`/`UPDATE` d'audit sous le rôle d'exécution, aucune erreur `NOPERM` dans les journaux de
  l'API.;
- **Purge D-8** : au moins une exécution à 03:20 consignée dans `retention.log`, HTTP 200 et **aucune suppression**
  (aucune durée configurée).
