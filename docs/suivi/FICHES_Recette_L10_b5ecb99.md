# Fiches d'exécution — recette L10 sur `b5ecb99` (22 décembre 2026)

**Plan d'exécution, pas une preuve.** Rien de ce document n'a été joué. Il est dérivé de
`docs/preproduction/L10/recette.csv` (100 cas, instantané L10 `fa6875c4…`) : les scénarios sont repris **mot pour mot** des
recettes, auxquelles il renvoie pour le détail. Il ne remplace ni le contrat `CONTRAT_Preproduction_L10.md` ni les
recettes fournisseur.

- Candidate : `b5ecb995c32b7308ffbea57ad78d0900c6ba2e43`, en préproduction depuis le 22/12/2026, sous maintenance.
- Registre : `docs/preproduction/L10/evidence.json`, 0 cas sur 100.
- Gestes de recette hors registre : section « Candidate `b5ecb99` déclarée » de `LOT_L10.md`.

## Règles communes

1. **Un cas = une observation réelle**, datée, par un opérateur identifié. Une sonde verte ou un test automatisé ne
   vaut pas réception d'un SMS, d'un push, d'un e-mail ni appel à deux appareils.
2. **Comptes, appareils et destinataires synthétiques ou autorisés** seulement. Aucun message vers un service
   d'urgence réel ni vers un tiers.
3. **Preuves hors dépôt.** Les captures, journaux et pièces restent dans un espace privé ; le registre ne reçoit qu'une
   référence opaque. Jamais de téléphone complet, code OTP, JWT, token FCM, clé, lien de salle ou de paiement, ni
   donnée médicale.
4. **Un échec reste un échec** : le consigner FAIL avec l'anomalie, ne pas le rejouer jusqu'au vert sans le noter.
5. **Toute modification de code, de configuration suivie ou de recette** change le SHA ou l'empreinte et périme les
   preuves concernées.
6. **Une sonde par commande**, sur le checkout exact de la préproduction, jamais `pnpm test` sur la cible.

## Ordre général

1. I1, puis le préflight FedaPay et **FEDAPAY-S8** (premier cas fournisseur : rien d'autre n'est consigné avant son
   résultat et la décision sur l'hôte).
2. Infrastructure du jour : I3, I4, I5, I8, I9.
3. Fournisseurs en parallèle, chacun avec son équipe : FedaPay, Twilio, Resend, Firebase.
4. Abonnement (dépend de FedaPay), puis Daily (dépend d'un médecin PRO), puis Finances (dépend des paiements).
5. I7 après un passage réel de 02:30 ; I6 après 24 h d'observation.

| Groupe | Cas | Dépend de | Matériel |
|---|---|---|---|
| Infrastructure | 9 | — | accès root au VPS |
| FedaPay | 10 | I9 | tableau de bord bac à sable |
| Twilio | 12 | I9 | 2 téléphones (MTN, Moov) |
| Resend | 6 | I9 | 2 boîtes de recette |
| Firebase | 17 | I9, variables web au build | 1 Android, 1 iPhone avec PWA installée |
| Abonnement | 17 | FedaPay S8, S1 | comptes médecin synthétiques |
| Daily | 21 | médecin PRO | 2 appareils et 1 tiers |
| Finances | 8 | paiements réels en bac à sable | responsable finance, 2 admins |

## Ce qu'il faut me transmettre pour chaque cas

Je remplis `evidence.json` à partir de ces cinq éléments, puis je lance `pnpm preprod:gate` :

```text
case_id      : <identifiant exact, ex. TWILIO-T1>
result       : PASS ou FAIL (N/A seulement pour TWILIO-T11, avec reason et scopeDecisionRef)
executed_at  : <date et heure UTC, ex. 2026-12-22T14:05:00.000Z>
operator     : <identité réelle de la personne qui a observé>
evidence_ref : <référence opaque de la pièce privée, ex. L10-b5ecb99-TW-001>
```

Le SHA candidat (`b5ecb995c32b7308ffbea57ad78d0900c6ba2e43`) et l'empreinte de l'instantané sont ajoutés automatiquement.


## Infrastructure (I1 à I9) — 9 cas

Recette source : `docs/CONTRAT_Preproduction_L10.md`.

**Qui** : opérateur avec accès root au VPS ; I1 depuis le dépôt ; I2 relève du porteur.

**Commandes communes** (sur le VPS) :

```bash
sudo DIGISANTE_ENV=preproduction DOMAIN=preprod.digisantemobile.app bash /usr/local/lib/digisante-preprod/infra/deploy/scripts/verify_deploy.sh
```

```bash
read -rs VALKEY_PASSWORD; export VALKEY_PASSWORD DIGISANTE_ENV=preproduction
```

```bash
bash /usr/local/lib/digisante-preprod/infra/deploy/scripts/provision-ionos.sh --verify
```

Ne jamais lancer `verify_deploy.sh --run-jobs` sans décision : les six tâches sont mutantes et peuvent envoyer des messages.

**Ordre** : I1, puis I3, I4, I5, I8, I9 le même jour ; I7 après le passage de 02:30 ; I6 sur 24 h.

### I1

- **Scénario** : CI main réussie et deux jobs exacts sur la candidate, qualification GitHub
- **Qui** : Moi (Claude Code) ou l'opérateur, depuis le dépôt.
- **Action** : `CANDIDATE_SHA=b5ecb995c32b7308ffbea57ad78d0900c6ba2e43 pnpm preprod:qualify`.
- **Attendu** : Code 0 ; run CI `main` 50777576611, jobs `build-and-test` et `e2e` réussis sur ce SHA exact.
- **Preuve à relever** : Identifiant du run et sortie de la commande. Déjà constaté le 21/12 : il reste à le consigner avec un opérateur et une référence de preuve.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### I2

- **Scénario** : VPS Infomaniak distinct, PG16 natif *_preprod et Redis local dédiés ; comptes synthétiques
- **Qui** : Porteur (décision), pas l'opérateur.
- **Action** : Aucune action sur l'hôte. Le scénario exige un VPS distinct ; la préproduction est sur l'hôte IONOS partagé (dérogation du 13/10/2026).
- **Attendu** : **Non conforme en l'état.** Ce cas ne peut pas être consigné PASS. Le registre n'admet N/A que pour TWILIO-T11 : le contrôle `preprod:gate` restera donc ouvert sur I2 jusqu'à l'arbitrage L11.
- **Preuve à relever** : Référence de la décision du porteur sur la dérogation. Ne rien écrire dans `evidence.json` pour I2 sans décision explicite sur la manière de le traiter.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### I3

- **Scénario** : Node24/pnpm verrouillé, maintenance, anciens workers arrêtés, SHA exact et migrations à jour
- **Qui** : Opérateur, sur le VPS.
- **Action** : `verify_deploy.sh` sans `--run-jobs` (commande en tête de section) ; `sudo -u digisante-preprod bash -lc 'node -v; corepack pnpm -v'` ; dernière ligne de `deploy_history.log` ; contrôle 403 depuis une adresse hors liste.
- **Attendu** : Node 24, pnpm du `packageManager` ; maintenance active ; `913706ee… -> b5ecb995… status=SUCCESS stage=complete` ; migrations **40 terminées**, 0 en attente, en échec ou inconnue ; PM2 2 API + 1 web au SHA déployé.
- **Preuve à relever** : Sortie de `verify_deploy.sh` (lignes migrations, PM2, SHA), ligne de `deploy_history.log`, heure du contrôle 403.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### I4

- **Scénario** : Nginx HTTPS/TLS renouvellement et HSTS vérifiés, ready DB/Redis, upgrade WS sans query dans logs
- **Qui** : Opérateur, sur le VPS.
- **Action** : `verify_deploy.sh` ; `sudo certbot renew --dry-run --cert-name <certificat préprod>` ; `curl -sI https://preprod.digisantemobile.app/` depuis une adresse autorisée ; ouvrir la messagerie (WebSocket) puis `sudo grep -c 'token=' /var/log/nginx/digisante-preprod-ws.log`.
- **Attendu** : Certificat valide, renouvellement à blanc réussi, en-tête HSTS présent ; `/api/v1/ready` `db: up, redis: up` ; upgrade WebSocket 101 ; **0** occurrence de `token=` au journal WS.
- **Preuve à relever** : Sorties des quatre commandes (sans jeton ni cookie).
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### I5

- **Scénario** : Secrets privés/permissions, filestore KYC+DMP, clés conservées hors VPS, héritage audit vérifié sans réécriture
- **Qui** : Opérateur, sur le VPS.
- **Action** : `provision-ionos.sh --verify` (commande en tête de section) ; `sudo ls -l /etc/digisante-preprod/ /var/www/digisante-preprod/apps/api/.env` ; `sudo ls -ld /var/lib/digisante-preprod-files` ; vérification de la chaîne d'audit (`scripts/audit/verify-chain.mjs`, en lecture seule) et relevé de la tête d'audit.
- **Attendu** : `--verify` 0 FAIL (droits, sudoers, rôle PG non propriétaire, ACL Valkey, B3, B4 sans fichier manquant) ; `.env` 0600 du compte, fichiers de `/etc/digisante-preprod` root ; magasin 0700 ; chaîne d'audit intègre (0 lien rompu, tous les hash recalculés), tête d'audit inchangée par le déploiement ; clés (santé, sauvegarde) conservées hors VPS.
- **Preuve à relever** : Sortie de `--verify`, listings de permissions, résultat de la vérification de chaîne, référence privée de l'emplacement hors VPS des clés.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### I6

- **Scénario** : Crons installés ET observations horodatées des quatre générateurs, dispatch et purge reçus ; absence de doublons
- **Qui** : Opérateur, sur le VPS, sur au moins 24 h.
- **Action** : Préparer des données éligibles avec des comptes synthétiques : rappel de traitement à une heure proche, RDV confirmé dans la fenêtre de rappel, grossesse avec CPN à venir, sujet PEV avec une dose dans `[aujourd'hui − 30 j ; + 7 j]` (fixture du 06/12). Laisser passer les tâches planifiées, puis lire les journaux de `/var/log/digisante-preprod-cron/` (`med_reminders.log`, `appt_reminders.log`, `vaccination_reminders.log` à 06:30, `maternity_reminders.log` à 06:40, `notify_dispatch.log`, `retention.log` à 03:20).
- **Attendu** : Une ligne horodatée HTTP 200 par tâche : les quatre générateurs avec `generated` ≥ 1 sur les fixtures, le dispatch, et la purge (0 suppression tant qu'aucune durée n'est configurée). Second passage du même jour : **aucun doublon** (`generated: 0`). Notifications visibles une seule fois dans le compte de test.
- **Preuve à relever** : Lignes de journal horodatées de chaque tâche (deux passages pour les générateurs), capture du centre de notifications du compte de test.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### I7

- **Scénario** : Réconciliation cron réelle/idempotente et diagnostics healthwatch ; alertes vers destinataire autorisé
- **Qui** : Opérateur, sur le VPS.
- **Action** : Lire le passage réel de 02:30 dans `/var/log/digisante-preprod-cron/reconcile.log` (celui du 23/12 : le passage du 22/12 n'a pas eu lieu pendant la fenêtre). Relancer une fois à la main par `fedapay_reconcile.sh` de la copie root. Lire le journal de `healthwatch.sh` et provoquer une alerte contrôlée vers le destinataire autorisé.
- **Attendu** : Passage cron réel en HTTP 200 ; relance sans aucun changement (idempotent) ; healthwatch sans alerte en régime normal, alerte reçue par le seul destinataire autorisé lors du test.
- **Preuve à relever** : Lignes de journal des deux passages, ligne healthwatch, heure de réception de l'alerte de test.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### I8

- **Scénario** : Première sauvegarde cible DB + fichiers + manifeste, contrôle SHA256, copie et clé hors VPS référencées
- **Qui** : Opérateur, sur le VPS.
- **Action** : `sudo DIGISANTE_ENV=preproduction bash /usr/local/lib/digisante-preprod/infra/deploy/scripts/pg_dump_encrypted.sh`, puis `sudo node /usr/local/lib/digisante-preprod/scripts/preproduction/check-backup.mjs <manifeste>`, copie du trio vers R2 et relecture `rclone hashsum sha256 --download`.
- **Attendu** : Trio complet (base, fichiers, manifeste), `check-backup.mjs` code 0, `files_missing=0`, **40 migrations** ; SHA-256 relus depuis R2 identiques ; clé de sauvegarde référencée hors VPS. Le trio `20261222_023840` du 22/12 peut servir s'il est sur `b5ecb99`.
- **Preuve à relever** : Nom du manifeste, sortie de `check-backup.mjs`, sortie `rclone hashsum`, référence privée de la clé hors VPS.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### I9

- **Scénario** : Configuration fournisseur chiffrée/priorité DB ; Firebase public + VAPID au build, pas de devCode/stub
- **Qui** : Opérateur et SUPER_ADMIN.
- **Action** : Ouvrir `/admin/integrations` : pour chaque fournisseur, source affichée et bouton « Tester ». Vérifier que le `.env` de l'API ne contient aucune variable fournisseur (noms seulement : `sudo grep -c -E '^(FEDAPAY|TWILIO|DAILY|RESEND|FIREBASE)_' /var/www/digisante-preprod/apps/api/.env`). Vérifier les `NEXT_PUBLIC_FIREBASE_*` du build web. Sur `/login`, demander un code.
- **Attendu** : Source = base pour les cinq fournisseurs, secrets masqués, test de readiness vert ; aucune variable fournisseur dans le `.env` ; configuration Firebase publique et clé VAPID présentes au build ; aucun `devCode` affiché, aucun envoi en stub.
- **Preuve à relever** : Capture de `/admin/integrations` (valeurs masquées), sortie du `grep -c`, capture de `/login` sans code affiché.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____


## FedaPay bac à sable (S1 à S10) — 10 cas

Recette source : `docs/RECETTE_FedaPay_Sandbox.md`.

**Qui** : opérateur VPS (sondes), un testeur avec comptes synthétiques patient et diaspora, un admin `finance:write`, accès au tableau de bord **bac à sable** FedaPay.

**Prérequis** : intégration FEDAPAY saisie et activée dans `/admin/integrations` (`sk_sandbox_…`, `pk_sandbox_…`, secret webhook) ; URL de webhook `https://preprod.digisantemobile.app/api/v1/payments/webhook` déclarée chez FedaPay et joignable malgré la maintenance.

**Ordre imposé** : préflight, puis **S8 avant tout autre cas de la campagne**, puis S1, S9, S7, S6, S2, S3, S4, S5, S10. Un verdict S8 différent de `HOTE_AUTORISE` arrête la campagne : aucun élargissement de la liste d'hôtes sans PR §5 dédiée, et un correctif crée un nouveau SHA qui périme toutes les preuves.

**Préflight** (lecture seule, juste avant S8) :

```bash
cd /var/www/digisante-preprod/apps/api
```

```bash
NODE_ENV=production SMOKE_ENVIRONMENT=preproduction \
SMOKE_EXPECTED_SHA=b5ecb995c32b7308ffbea57ad78d0900c6ba2e43 SMOKE_DATABASE_NAME=digisante_preprod \
SMOKE_REDIS_DB=5 SMOKE_FEDAPAY=1 \
node --env-file=.env node_modules/vitest/vitest.mjs run --config vitest.smoke.config.ts
```

**Sonde S8** : même commande avec `SMOKE_FEDAPAY_S8=1` à la place de `SMOKE_FEDAPAY=1`.

**Preuves** : identifiant FedaPay masqué (4 derniers caractères), statut avant et après, heure, ligne d'audit ou capture de `/admin/finance`. Jamais de numéro de carte ou de téléphone complet, de lien de paiement, de jeton ni de corps de webhook.

**Sortie minimale** de la recette : S1, S2, S3, S5, S6, S7 réussis, plus les relevés S8, S9, S10.

### FEDAPAY-S1 — Recharge wallet (diaspora)

- **Action** : `/diaspora/wallet` → recharger 10 € carte test → **redirection** vers la page FedaPay → payer
- **Attendu** : PENDING → **COMPLETED par webhook** ; solde +6 560 XOF **une fois** ; audit `PAYMENT_CONFIRMED source=webhook`
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FEDAPAY-S2 — Consultation Mobile Money

- **Action** : patient → RDV confirmé → payer MTN MoMo (numéro de test sandbox)
- **Attendu** : montant = tarif médecin (serveur) ; COMPLETED par webhook
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FEDAPAY-S3 — Paiement WALLET

- **Action** : patient avec solde → payer un RDV par portefeuille
- **Attendu** : COMPLETED **immédiat**, sans transaction FedaPay ; solde débité une fois
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FEDAPAY-S4 — Webhook rejeté

- **Action** : temporairement, secret webhook FedaPay ≠ base (ou rejeu manuel altéré)
- **Attendu** : **401**, audit `AUTH_FAIL source=fedapay_webhook`, statut inchangé
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FEDAPAY-S5 — Réconciliation manuelle

- **Action** : paiement laissé PENDING ou PROCESSING > 1 h puis `curl -X POST -H "x-service-token: $RECONCILE_TOKEN" https://<recette>/api/v1/payments/reconcile`
- **Attendu** : statut résolu ; relancer : **aucun** changement (idempotent)
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FEDAPAY-S6 — Remboursement admin

- **Action** : `/admin/finance` → rembourser S1 (scope `finance:write`)
- **Attendu** : COMPLETED → REFUNDED ; reversal −6 560 **une fois** ; audit `PAYMENT_REFUND` ; 2ᵉ clic = idempotent
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FEDAPAY-S7 — Rejeu du webhook

- **Action** : dashboard FedaPay → renvoyer l'événement de S1 (plusieurs fois, rapprochés)
- **Attendu** : réponse `idempotent: true` ; **aucun crédit supplémentaire** — **à observer réellement sur la candidate courante**
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FEDAPAY-S8 — Hôte exact de `token.url` en bac à sable (B1)

- **Action** : **avant S1** : sonde `SMOKE_FEDAPAY_S8=1` (§ « S8 — mode opératoire » de la recette) — une transaction bac à sable de 100 XOF jamais payée, seuls l’**hôte** et la forme du chemin sont affichés ; puis S1 pour la redirection effective
- **Attendu** : verdict `HOTE_AUTORISE` (`sandbox-process.fedapay.com` ou `sandbox-checkout.fedapay.com`) puis redirection effective en S1. Tout autre code = FAIL (S1 répondrait 502) : **ne pas élargir** ; consigner l’hôte, revue §5 puis ajout de l’hôte exact seulement
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FEDAPAY-S9 — Forme réelle d’une livraison webhook (B2)

- **Action** : journal de livraison du tableau de bord FedaPay pour `transaction.approved`, puis `transaction.declined`/`canceled` (le corps n’est jamais journalisé côté API)
- **Attendu** : transaction dans `entity` (objet), `entity.id` = id FedaPay stocké, `entity.status` textuel ; noter la présence/le type d’un `id` racine et de `name`. Réponse 200 `processed` puis `idempotent` au rejeu ; un `customer.*` → 200 `ignored`
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FEDAPAY-S10 — Transaction refusée puis approuvée (B2, D-10)

- **Action** : refuser un paiement test puis réessayer sur le même lien si FedaPay le permet
- **Attendu** : consigner si le même `entity.id` passe `declined` → `approved`. Décision D-10 (22/10/2026) : le paiement reste FAILED/CANCELLED, **aucun effet** (crédit, activation, capture) ; audit `PAYMENT_LATE_APPROVAL` unique et ligne dans /admin/finance › anomalies ; remboursement opérateur manuel
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____


## Twilio (T1 à T12) — 12 cas

Recette source : `docs/RECETTE_Twilio_SMS.md`.

**Qui** : un testeur avec deux téléphones de recette, un **MTN** et un **Moov** (`+22901XXXXXXXX`), un admin `otp:write`, accès à la console Twilio.

**Prérequis** : compte Twilio hors essai, expéditeur = numéro long, intégration TWILIO activée dans `/admin/integrations`. Comptes synthétiques patient en FR, FON et EN avec un contact d'urgence = l'autre téléphone de recette.

**Sonde serveur** (avant les téléphones), avec `SMOKE_TWILIO_TO` fourni depuis le coffre :

```bash
cd /var/www/digisante-preprod/apps/api
```

```bash
NODE_ENV=production SMOKE_ENVIRONMENT=preproduction \
SMOKE_EXPECTED_SHA=b5ecb995c32b7308ffbea57ad78d0900c6ba2e43 SMOKE_DATABASE_NAME=digisante_preprod \
SMOKE_REDIS_DB=5 SMOKE_TWILIO=1 SMOKE_TWILIO_TO=<numéro de recette> \
node --env-file=.env node_modules/vitest/vitest.mjs run --config vitest.smoke.config.ts
```

**Règle** : un cas n'est réussi que sur réception **constatée sur le téléphone**. « Accepté par Twilio » ne suffit pas. Aucun SMS vers un service d'urgence réel.

**Preuves** : SID masqué (4 derniers caractères), heure de réception, réseau, capture de l'écran du téléphone sans code OTP lisible ni numéro complet.

**T11** est conditionnel : réussi seulement vers une destination validée par le porteur ; sinon N/A avec `reason` et `scopeDecisionRef`. **T9** : il n'existe pas de SMS SOS en Yorùbá (repli FR).

### TWILIO-T1 — OTP SMS

- **Réseau** : MTN
- **Action** : `/login` → numéro MTN → « Recevoir le code »
- **Attendu** : SMS `DigiSanté: NNNNNN` en < 60 s, depuis le numéro long
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T2 — OTP SMS

- **Réseau** : Moov
- **Action** : idem, numéro Moov
- **Attendu** : idem
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T3 — Connexion

- **Réseau** : MTN
- **Action** : saisir le code reçu
- **Attendu** : espace du rôle ouvert
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T4 — Quota d'envoi

- **Réseau** : MTN
- **Action** : 6 demandes de code en < 15 min
- **Attendu** : 6ᵉ refusée (429 « Trop de demandes ») ; **5 SMS max** reçus
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T5 — Verrouillage

- **Réseau** : Moov
- **Action** : 5 codes faux
- **Attendu** : 5ᵉ → refus public générique L8, verrou interne 30 minutes ; audit `AUTH_LOCKOUT` visible `/admin/audit`
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T6 — Déverrouillage support

- **Réseau** : Moov
- **Action** : `/admin/support` → déverrouiller (scope `otp:write`)
- **Attendu** : nouvelle demande de code acceptée ; audit `OTP_RESET`
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T7 — OTP vocal

- **Réseau** : MTN
- **Action** : canal VOICE
- **Attendu** : appel lisant le code chiffre par chiffre
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T8 — SOS — FR

- **Réseau** : MTN
- **Action** : patient FR, contact d'urgence = numéro Moov → SOS
- **Attendu** : SMS « URGENCE DigiSanté… » + lien carte, reçu par le **contact**
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T9 — SOS — FON

- **Réseau** : Moov
- **Action** : patient FON → SOS
- **Attendu** : SMS « DigiSanté ADANDÓ… »
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T10 — SOS — EN

- **Réseau** : MTN
- **Action** : patient EN → SOS
- **Attendu** : SMS « DigiSanté EMERGENCY… »
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T11 — Numéro public SOS

- **Réseau** : sans objet
- **Action** : `SOS_PUBLIC_NUMBER` posé → SOS
- **Attendu** : SMS reçu par la destination **validée par le porteur**
- **Conditionnel** : N/A possible avec décision du porteur référencée.
- **Résultat** : ☐ PASS ☐ FAIL ☐ N/A — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### TWILIO-T12 — Repli numéro long

- **Réseau** : MTN + Moov
- **Action** : vérifier l'expéditeur affiché sur les 2 réseaux
- **Attendu** : numéro long affiché (pas d'ID alphanumérique rejeté)
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____


## Daily, téléconsultation (D1 à D21) — 21 cas

Recette source : `docs/RECETTE_Daily_Teleconsultation.md`.

**Qui** : deux testeurs sur **deux appareils** (un Android et un iPhone), un troisième appareil ou navigateur pour le tiers, un admin (suspension), l'opérateur VPS (sonde, journaux), accès au tableau de bord Daily.

**Prérequis** : intégration DAILY activée (`apiKey`, `domain`) ; médecin synthétique actif, vérifié et **PRO courant** (donc après SUBSCRIPTION-A5, ou un droit PRO déjà prouvé) ; patient synthétique ; un RDV de téléconsultation confirmé par cas qui en consomme un.

**Sonde serveur** :

```bash
cd /var/www/digisante-preprod/apps/api
```

```bash
NODE_ENV=production SMOKE_ENVIRONMENT=preproduction \
SMOKE_EXPECTED_SHA=b5ecb995c32b7308ffbea57ad78d0900c6ba2e43 SMOKE_DATABASE_NAME=digisante_preprod \
SMOKE_REDIS_DB=5 SMOKE_DAILY=1 \
node --env-file=.env node_modules/vitest/vitest.mjs run --config vitest.smoke.config.ts
```

En cas d'erreur de la sonde, vérifier le tableau de bord Daily et supprimer la seule salle `smoke-<horodatage>` restante.

**Preuves** : date, modèle, OS et navigateur de chaque appareil, réseau, opérateur, résultat et incident par cas. Jamais de lien de salle ni de jeton.

**Regroupement conseillé** : D1 à D9 dans une même séance ; D10 à D12 juste après la clôture ; D13, D14 avec de nouveaux RDV ; D15, D16 pendant une séance ; D17 à D21 avec l'opérateur.

### DAILY-D1

- **Action** : Médecin actif/vérifié ouvre un RDV confirmé depuis agenda
- **Attendu** : consultation et notification patient dans sa langue ; aucune salle/notification dupliquée
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D2

- **Action** : Patient rejoint depuis ses rendez-vous
- **Attendu** : chacun voit et entend l'autre ; SDK utilise son token nominatif
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D3

- **Action** : Refuser caméra, accepter micro
- **Attendu** : état fournisseur clair ; AUDIO possible, caméra réellement éteinte
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D4

- **Action** : Refuser micro
- **Attendu** : message fournisseur clair ; bouton Ouvrir le chat accessible
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D5

- **Action** : Bouton AUDIO puis réseau très faible
- **Attendu** : caméra et émission vidéo coupées, voix continue ; autre client converge au palier serveur
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D6

- **Action** : Nouvelle dégradation vers CHAT
- **Attendu** : caméra/micro libérés, messagerie DigiSanté accessible ; pas de contenu envoyé au chat Daily
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D7

- **Action** : Recharger/revenir
- **Attendu** : AUDIO/CHAT serveur conservé ; aucun redémarrage vidéo silencieux
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D8

- **Action** : Attendre l'expiration du bearer (≤ 15 min)
- **Attendu** : éjection ; message et Réessayer ; rejoin seulement si droits actuels et salle < 4 h
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D9

- **Action** : Médecin clôture
- **Attendu** : DB COMPLETED ; éjection/ban nominatif Daily + DELETE ; autres clients quittent
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D10

- **Action** : Ouvrir URL seule et ancien bearer après clôture
- **Attendu** : aucun accès ; contrôler séparément suppression ET éjection session déjà ouverte
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D11

- **Action** : Tiers ouvre l'URL sans token
- **Attendu** : refus, aucune frappe/admission anonyme ; tiers/admin API refusés
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D12

- **Action** : Token expiré réutilisé directement hors application
- **Attendu** : refus fournisseur réel, pas seulement contrôle de l'API
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D13

- **Action** : Suspendre patient ou médecin / retirer habilitation médecin
- **Attendu** : nouveaux join refusés ; client connecté ferme au prochain polling ; bearer externe borné 15 min
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D14

- **Action** : Annuler RDV puis tenter join et clôturer le média
- **Attendu** : join refusé ; clôture conserve CANCELLED sans changer le remboursement
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D15

- **Action** : Inspecter historique, DOM iframe, URLs, logs/API/cache/SW
- **Attendu** : token absent des URLs/attributs/stockages ; pas de réponse cacheable ; clé API jamais exposée
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D16

- **Action** : Quitter/raccrocher/fermer page puis Réessayer rapidement
- **Attendu** : périphériques libérés ; pas d'ancienne session qui redémarre après réponse tardive
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D17

- **Action** : Daily 401/5xx/timeout ou configuration absente
- **Attendu** : pas d'iframe/jeton fictif ; erreur normalisée ou vidéo indisponible explicite, chat accessible
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D18

- **Action** : Deux connexions de même identité puis troisième identité
- **Attendu** : unicité d'identité et limite deux vérifiées ; documenter le comportement fournisseur réel
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D19

- **Action** : B5 — compte et noms : vérifier que le compte n'est pas en mode HIPAA ; créer `consult-<id>-<32 hex>`, puis tenter 129 caractères et un caractère hors `[A-Za-z0-9_-]`
- **Attendu** : nom de 105 caractères accepté ; statut et `error` des refus consignés (jamais `info`) ; mode HIPAA = flux incompatible, bloquant
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D20

- **Action** : B5 — démarrage lent : retarder Daily (proxy/latence) puis, pendant la création, réserver un autre créneau chez ce médecin et annuler le RDV
- **Attendu** : réservation acceptée sans P2028 ; démarrage refusé (400), aucune consultation ni notification, salle de la tentative absente de la liste Daily
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### DAILY-D21

- **Action** : B5 — délai/coupure après envoi du POST, et deux démarrages simultanés du même RDV
- **Attendu** : DELETE du nom envoyé (200 ou 404) ; une seule consultation/notification, salle perdante supprimée ; aucune salle orpheline au-delà des avertissements journalisés (nom seul)
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____


## Firebase, notifications push (F1 à F9) — 17 cas

Recette source : `docs/RECETTE_Firebase_Push.md`.

**Qui** : un testeur avec un **Android (Chrome)** et un **iPhone iOS ≥ 16.4 avec la PWA installée sur l'écran d'accueil**, l'opérateur VPS (sonde, lecture du token en base de recette).

**Prérequis** : compte de service saisi dans `/admin/integrations` (FIREBASE) ; `NEXT_PUBLIC_FIREBASE_*` et clé VAPID présentes **au build** du 22/12. Si elles étaient vides, les 17 cas sont bloqués : il faut les poser et reconstruire, ce qui se fait sans changer de SHA (variables hors dépôt).

**Sonde serveur**, token lu en base de recette pour le compte synthétique et jamais recopié ailleurs :

```bash
cd /var/www/digisante-preprod/apps/api
```

```bash
NODE_ENV=production SMOKE_ENVIRONMENT=preproduction \
SMOKE_EXPECTED_SHA=b5ecb995c32b7308ffbea57ad78d0900c6ba2e43 SMOKE_DATABASE_NAME=digisante_preprod \
SMOKE_REDIS_DB=5 SMOKE_FCM=1 SMOKE_FCM_TOKEN=<token de l'appareil> \
node --env-file=.env node_modules/vitest/vitest.mjs run --config vitest.smoke.config.ts
```

Contrôle négatif de F6 : même commande avec `SMOKE_FCM_EXPECT_REJECTED=1` et un token effectivement invalidé.

**Chaque cas F1 à F8 se joue deux fois** : une fois sur Android, une fois sur iPhone. Ce sont deux enregistrements distincts.

**Preuves** : capture de la notification sur l'appareil, heure, modèle et OS. Jamais de token.

**Sortie minimale** : F3, F4, F5, F7 réussis sur les deux appareils.

### FIREBASE-F1-ANDROID (Android)

- **Action** : Connexion OTP, permission **refusée**
- **Attendu** : aucune erreur ; l'app fonctionne ; pas de token enregistré
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F1-IPHONE (iPhone, PWA installée)

- **Action** : Connexion OTP, permission **refusée**
- **Attendu** : aucune erreur ; l'app fonctionne ; pas de token enregistré
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F2-ANDROID (Android)

- **Action** : Réautoriser (réglages) puis reconnexion
- **Attendu** : invite de permission ; token enregistré
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F2-IPHONE (iPhone, PWA installée)

- **Action** : Réautoriser (réglages) puis reconnexion
- **Attendu** : invite de permission ; token enregistré
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F3-ANDROID (Android)

- **Action** : App **au premier plan** + smoke test
- **Attendu** : notification système affichée
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F3-IPHONE (iPhone, PWA installée)

- **Action** : App **au premier plan** + smoke test
- **Attendu** : notification système affichée
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F4-ANDROID (Android)

- **Action** : App **en arrière-plan / fermée** + smoke test
- **Attendu** : notification reçue (SW)
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F4-IPHONE (iPhone, PWA installée)

- **Action** : App **en arrière-plan / fermée** + smoke test
- **Attendu** : notification reçue (SW)
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F5-ANDROID (Android)

- **Action** : **Clic** sur la notification
- **Attendu** : l'app s'ouvre / revient au premier plan
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F5-IPHONE (iPhone, PWA installée)

- **Action** : **Clic** sur la notification
- **Attendu** : l'app s'ouvre / revient au premier plan
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F6-ANDROID (Android)

- **Action** : **Rotation** : effacer les données du site, se reconnecter
- **Attendu** : nouveau token enregistré ; l’ancien peut rester valide chez FCM. Contrôle négatif séparé avec token **effectivement invalidé**, SMOKE_FCM_EXPECT_REJECTED=1 : rejet explicite ; dispatch purge un token UNREGISTERED
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F6-IPHONE (iPhone, PWA installée)

- **Action** : **Rotation** : effacer les données du site, se reconnecter
- **Attendu** : nouveau token enregistré ; l’ancien peut rester valide chez FCM. Contrôle négatif séparé avec token **effectivement invalidé**, SMOKE_FCM_EXPECT_REJECTED=1 : rejet explicite ; dispatch purge un token UNREGISTERED
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F7-ANDROID (Android)

- **Action** : **Déconnexion** puis notification via dispatch applicatif vers ce compte
- **Attendu** : le compte n'a plus de token en base, dispatch ne l’envoie pas ; un smoke direct vers un token brut contournerait ce contrôle
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F7-IPHONE (iPhone, PWA installée)

- **Action** : **Déconnexion** puis notification via dispatch applicatif vers ce compte
- **Attendu** : le compte n'a plus de token en base, dispatch ne l’envoie pas ; un smoke direct vers un token brut contournerait ce contrôle
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F8-ANDROID (Android)

- **Action** : Reprise de session sans reconnexion (rouvrir l'app)
- **Attendu** : aucune invite de permission ; token rafraîchi en silence
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F8-IPHONE (iPhone, PWA installée)

- **Action** : Reprise de session sans reconnexion (rouvrir l'app)
- **Attendu** : aucune invite de permission ; token rafraîchi en silence
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FIREBASE-F9

- **Action** : Changement d'une `NEXT_PUBLIC_FIREBASE_*`
- **Attendu** : pris en compte **seulement après rebuild**
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____


## Resend, e-mail (R1 à R6) — 6 cas

Recette source : `docs/RECETTE_Resend_Email.md`.

**Qui** : opérateur VPS (sonde), un testeur avec deux boîtes de recette (Gmail et Outlook), un admin `campaigns:write`, accès DNS et compte Resend.

**Prérequis** : domaine d'envoi **Verified** chez Resend (SPF, DKIM, DMARC) ; intégration RESEND activée avec un `fromEmail` de ce domaine.

**Sonde serveur** :

```bash
cd /var/www/digisante-preprod/apps/api
```

```bash
NODE_ENV=production SMOKE_ENVIRONMENT=preproduction \
SMOKE_EXPECTED_SHA=b5ecb995c32b7308ffbea57ad78d0900c6ba2e43 SMOKE_DATABASE_NAME=digisante_preprod \
SMOKE_REDIS_DB=5 SMOKE_RESEND=1 EMAIL_RECIPIENT_TEST=<boîte de recette> \
node --env-file=.env node_modules/vitest/vitest.mjs run --config vitest.smoke.config.ts
```

**Preuves** : sortie de la sonde (adresse masquée), capture de la boîte de réception, en-têtes d'authentification du message. Jamais d'adresse complète dans le registre.

**Sortie minimale** : R1 à R4 réussis et domaine vérifié.

### RESEND-R1

- **Scénario** : Smoke test
- **Attendu** : `accepté=true`
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### RESEND-R2

- **Scénario** : Réception
- **Attendu** : message en **boîte de réception** (Gmail + Outlook), pas en spam
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### RESEND-R3

- **Scénario** : Authentification
- **Attendu** : en-tête d'origine : `spf=pass`, `dkim=pass`, `dmarc=pass`
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### RESEND-R4

- **Scénario** : Expéditeur
- **Attendu** : adresse du **domaine vérifié** (pas le défaut `digisante.bj` si ce n'est pas le vôtre)
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### RESEND-R5

- **Scénario** : Erreur fournisseur
- **Attendu** : `fromEmail` d'un domaine NON vérifié → échec propre (`accepté=false`), journal `resendError=validation_error`, sans adresse en clair
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### RESEND-R6

- **Scénario** : Campagne email
- **Attendu** : `/admin/campaigns`, canal EMAIL, audience de recette → reçu dans la langue du destinataire
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____


## Abonnement médecin (A1 à A17) — 17 cas

Recette source : `docs/RECETTE_Abonnements_L6.md`.

**Qui** : un testeur avec des comptes médecin synthétiques (un FREE vérifié, un non vérifié, un suspendu), un admin `finance:write`, l'opérateur VPS (webhook, réconciliation), tableau de bord bac à sable FedaPay.

**Prérequis** : recette FedaPay S8 et S1 réussies. Catalogue attendu : FREE et PRO à 5 000 XOF par mois calendaire, renouvellement manuel.

**Preuves** : capture de l'écran d'abonnement, réponse HTTP (code seul), ligne d'audit, identifiant FedaPay masqué. A10 et A11 demandent d'attendre ou de simuler une échéance : dire comment l'échéance a été obtenue.

**Ordre** : A1 à A4 sans paiement, puis A5, A7, A9, A6, A13, A14, puis A10 à A12, A15 à A17. A8 à tout moment.

### SUBSCRIPTION-A1

- **Scénario et attendu** : Médecin FREE actif/vérifié : profil/agenda/messages accessibles ; nouveau démarrage téléconsultation refusé API et offre PRO proposée
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A2

- **Scénario et attendu** : Vérifier FREE + PRO 5 000 XOF/mois calendaire, absence STARTER/CLINIC et prélèvement automatique
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A3

- **Scénario et attendu** : Compte non vérifié/suspendu ou tiers : aucune vente, aucun checkout d'autrui
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A4

- **Scénario et attendu** : POST PRO sans paiement, prix client, paiement SUBSCRIPTION générique : refus sans droits
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A5

- **Scénario et attendu** : FedaPay sandbox configuré : payer effectivement 5 000 XOF, webhook HMAC réel → une période et un audit, retour PRO ne confirme rien seul
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A6

- **Scénario et attendu** : Refus/annulation opérateur, secret invalide, absence configuration : aucun droit ni lien fictif
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A7

- **Scénario et attendu** : Coupure après POST : relire/reprendre commande, même clé sans nouveau débit ; recharge historique wallet reste correcte
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A8

- **Scénario et attendu** : Portefeuille refusé (A8, 22/10/2026) : « Wallet » absent de /pro/stats ; un `POST /subscriptions` `method: WALLET` répond 400 sans paiement, commande, débit ni appel fournisseur
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A9

- **Scénario et attendu** : Retry ×5 et webhook ∥ reconcile : aucune prolongation supplémentaire ; signature mauvaise refusée
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A10

- **Scénario et attendu** : Renouvellement manuel : nouveau paiement et mois à la fin payée ; fin de mois 31 janvier → 28 février, heure Bénin conservée
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A11

- **Scénario et attendu** : Expiration sans cron : nouveau démarrage refusé, join/end du soin ouvert conservés selon L5
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A12

- **Scénario et attendu** : Retour FREE : période payée conservée jusqu'à l'échéance, aucun débit automatique ultérieur
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A13

- **Scénario et attendu** : Abandon pendant attente puis confirmation tardive : argent tracé sans droits ; historique/référence et support remboursement
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A14

- **Scénario et attendu** : Remboursement interne concurrent : droit révoqué et restitution wallet unique ; opérateur restitué manuellement et rapproché séparément
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A15

- **Scénario et attendu** : Ancien PRO ACTIVE sans preuve : aucun droit ; inventaire et information médecin, aucune preuve de paiement fabriquée
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A16

- **Scénario et attendu** : Hors réseau et stockage navigateur : pas de mutation financière en file, ni checkout/token caché ; reprise en ligne relit l'API
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### SUBSCRIPTION-A17

- **Scénario et attendu** : Android/iOS, petits écrans, clavier/dialogues, FR/EN et repli natif ; droits revenus à vérifier avec L7
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____


## Finances (F1 à F8) — 8 cas

Recette source : `docs/RECETTE_Finances_L7.md`.

**Qui** : la personne responsable des finances, deux admins `finance:write`, deux médecins synthétiques avec des consultations payées, l'opérateur VPS pour F8.

**Prérequis** : recettes FedaPay et abonnement jouées (il faut des paiements réels en bac à sable et un relevé fournisseur).

**Règle** : aucun transfert externe automatique n'existe. Tout reversement ou retour opérateur est fait à la main hors application ; une issue incertaine reste `EXECUTING`, on ne répète jamais un transfert.

**Preuves** : référence d'opération, référence de preuve opaque, captures de `/admin/finance`, fichier CSV ouvert. Jamais de pièce nominative dans le dépôt.

**Limite** : F8 ne recueille en L10 que la preuve de maintenance et de sauvegarde ; la restauration réelle et la politique de conservation restent en L11.

### FINANCE-F1

- **Scénario et attendu** : Finance valide définition des indicateurs, commission 3 % existante, traitement de compensation et références opérateur ; vérifier gross/refund/commission/net et créance de deux médecins sur un relevé fournisseur réel.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FINANCE-F2

- **Scénario et attendu** : Rapprocher les paiements legacy L0, sans fabri­quer date/commission ni relancer un retour déjà effectué ; consigner les preuves et responsables.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FINANCE-F3

- **Scénario et attendu** : Créer demande, prendre en charge une fois, exécuter un reversement réel autorisé hors application, vérifier bénéficiaire/montant/devise et clôturer avec preuve unique. Vérifier deux admins et réponse réseau ambiguë.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FINANCE-F4

- **Scénario et attendu** : Remboursement réel : REFUNDED interne puis retour opérateur, référence fournisseur/operation et preuve distinctes ; ledger ne compte pas ce retour externe comme un autre remboursement du revenu.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FINANCE-F5

- **Scénario et attendu** : Exécution externe incertaine : conserver EXECUTING et rapprocher ; aucun second transfert. Remplacement d'un opérateur suspendu via finance habilitée avec clôture tracée.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FINANCE-F6

- **Scénario et attendu** : Vérifier UI téléphone/desktop, lecture FR/EN, navigation clavier/dialogues, CSV ouvrable et appareil partagé (fichier téléchargé à supprimer volontairement). FON/YOR nouveaux libellés en repli FR, validation native L9.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FINANCE-F7

- **Scénario et attendu** : Reçu non fiscal approuvé conservé comme tel ; tout futur besoin de facture fiscale exige règles légales/numérotation validées, périmètre distinct.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

### FINANCE-F8

- **Scénario et attendu** : Exploitation : maintenance/migration/arrêt anciens workers, sauvegarde/restore journal et preuves, politique de conservation et droits d'effacement validés avant GO L11.
- **Résultat** : ☐ PASS ☐ FAIL — date et heure : ____ — opérateur : ____ — référence de preuve : ____

## Points bloquants connus avant de commencer

- **I2** ne peut pas être consigné PASS (hôte partagé) : `preprod:gate` ne sera pas vert sans décision du porteur en L11.
- **Firebase** : les 17 cas supposent les variables publiques et la clé VAPID présentes au build du 22/12 ; à vérifier
  d'abord (cas I9).
- **SOS** : `NEXT_PUBLIC_SOS_NUMBER` était vide au build ; TWILIO-T11 dépend d'une destination validée par le porteur.
- **Daily** : un médecin PRO courant est nécessaire pour démarrer une téléconsultation.
- **Yorùbá** : pas de SMS SOS en Yorùbá (repli FR), 3 clés critiques sans texte par langue (campagne `L9-2026-12-21`).
