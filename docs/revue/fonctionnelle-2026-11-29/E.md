# Revue fonctionnelle E : adherence, reminders, vaccinations, maternity, education, asc (main `dbf8342`)

Revue en lecture seule : aucun fichier du dépôt n'a été modifié. Les chemins sont relatifs à `apps/api/src/modules/` (API) ou à `apps/web/src/` (web), sauf mention contraire.

Conventions communes à toutes les routes :
- **Validation** : `zParse`. Un refus de schéma renvoie 422 avec `{code,message}` normalisé.
- **Garde des générateurs** : `isValidServiceToken(x-service-token)`, sans `authenticate` ; refus = 401.
- **Audit** : aucun appel à `writeAudit` dans les six modules (vérifié par grep).

## 1. Tableau des routes (32)

### adherence (`/api/v1/adherence`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/adherence/today | auth + PATIENT | – | patientId de l'appelant | non | lib/api/adherence.ts:32 (`/patient/adherence`) | adherence.test.ts:62 | % 7 j = jours avec ≥1 prise, tous médicaments confondus (🟡 A1) |
| POST | /api/v1/adherence/intake | auth + PATIENT | intakeSchema (nom 1–200, itemId cuid) | item de ses ordonnances, sinon 404 (service:121-125) | non | adherence.ts:34 (`postNow`) | :73, :88 (idempotence), :97 (403) | « Idempotence » par lecture puis création, une prise par jour quelle que soit la fréquence (🟡 A1) |

### reminders (`/api/v1/reminders`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| POST | /api/v1/reminders | auth (tout rôle) ; pour autrui : MEDECIN + `assertCareRelationship` | createSchema : type ∈ NOTIFICATION_TYPES, canal SMS/EMAIL refusé, `scheduledAt` libre | patient suivi seulement | **non** | **aucun (route orpheline)** | security/release-audit-2026-09.test.ts:194-205 | Type libre : gabarits usurpables, push en clair (🟠 O3) |
| GET | /api/v1/reminders | auth | – | recipientId = soi | non | app/patient/reminders/page.tsx:24 | **aucun** | Toutes les notifications programmées, sans pagination ; écran trompeur (🟠 O4) |
| GET | /api/v1/reminders/medication | auth + PATIENT | – | patientId | non | lib/api/reminders.ts:19 | reminders.medication.test.ts:65 | – |
| POST | /api/v1/reminders/medication | auth + PATIENT | heure HH:mm, nom 1–200, itemId cuid | item de ses ordonnances, sinon 404 | non | reminders.ts:21 | :65, :105 | `medicationName` du client pas contrôlé contre l'item ; doublons d'heure acceptés |
| DELETE | /api/v1/reminders/medication/:id | auth + PATIENT | id cuid | `deleteMany {id, patientId}`, sinon 404 | non | reminders.ts:22 | :98 | Inaccessible depuis l'UI une fois l'ordonnance expirée (🟠 O2) |
| POST | /api/v1/reminders/generate | jeton de service | – | – | non | cron (crontab*.example:44/45, */5) | :77 (idempotence), :93 (401) | Lecture puis `update` non conditionnel (🟡 G1) ; rappels orphelins perpétuels (🟠 O2) |

### vaccinations (`/api/v1/vaccinations`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/vaccinations | auth + PATIENT | – | patientId | non | lib/api/vaccinations.ts:23 | vaccinations.test.ts:53 | – |
| POST | /api/v1/vaccinations/subjects | auth + PATIENT + `mutateOnce` (L3) | nom 1–120, `birthDate` sans borne, `isSelf` | patientId ; rejeu revalidé | non | vaccinations.ts:25 (`post`, file possible) | :40, sync.test.ts | Date future ou adulte acceptées, plusieurs « moi » (🟠 O1) |
| DELETE | /api/v1/vaccinations/subjects/:id | auth + PATIENT + `mutateOnce` | id cuid | `deleteMany {id, patientId}`, sinon 404 | non | vaccinations.ts:26 | sync.test.ts (à confirmer) | UI sans catch (🟡 V2) |
| POST | /api/v1/vaccinations/:id/administered | auth + PATIENT + `mutateOnce` | done, `administeredAt` sans borne | `subject.patientId`, sinon 404 | non | vaccinations.ts:28 | :53, :82 (404 sur autrui) | Date future ou antérieure à la naissance acceptée (🟡 V1) |
| POST | /api/v1/vaccinations/reminders/generate | jeton de service | – | – | non | cron 06:30 Porto-Novo (crontab.example:54, preprod:55) | :64, :77 | Pas de borne basse ni de fin : rappels quotidiens à vie (🟠 O1) |

### maternity (`/api/v1/maternity`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/maternity | auth + PATIENT | – | patientId | non | lib/api/maternity.ts:19 | maternity.test.ts:38 | – |
| POST | /api/v1/maternity | auth + PATIENT + `mutateOnce` | `lmpDate` sans borne | patientId ; une seule grossesse active (400) | non | maternity.ts:20 | :38, :46 | LMP ancienne ou future acceptée (🟠 O1) ; UI n'affiche pas le 400 (🟡 M1) |
| POST | /api/v1/maternity/end | auth + PATIENT (hors L3, conforme) | – | grossesse active de soi, sinon 404 | non | maternity.ts:21 | :80 | `update` non conditionnel, sans effet grave |
| POST | /api/v1/maternity/visits/:id/done | auth + PATIENT + `mutateOnce` | done, `doneAt` sans borne | `pregnancy.patientId`, sinon 404 | non | maternity.ts:22 | :51, :67 (404) | `doneAt` futur accepté |
| POST | /api/v1/maternity/reminders/generate | jeton de service | – | – | non | cron 06:40 (crontab.example:59, preprod:60) | :59 | Rappels perpétuels pour les CPN en retard, aucune clôture automatique après le terme (🟠 O1) |

### education (`/api/v1/education`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/education | auth (tout rôle) | pagination + catégorie | publiés seulement | – | lib/api/education.ts:43 (`pageSize=50`, sans pagination) | education.test.ts:54 | Pas de `total` ; au-delà de 50 articles, rien n'est visible (🟡 E3) |
| GET | /api/v1/education/manage | ADMIN + `education:write` | statut/catégorie | – | – | education.ts:49 | :54 (403 patient) | – |
| POST | /api/v1/education | ADMIN + `education:write` | titre 3–200, **corps sans max** | – | **non** | education.ts:61 | :54 | Aucune route d'édition ensuite (🟠 O5) |
| POST | /api/v1/education/:id/submit-review | ADMIN + scope | id | – | non | education.ts:62 | :54 | Transition lue puis `update` (🟡 E2) |
| GET | /api/v1/education/review-queue | MEDECIN + `assertVerifiedDoctor` | pagination | MEDICAL_REVIEW seulement | – | education.ts:56 (`/pro/education`, tuile `/pro`) | :105, :92 | Admin refusé (403), conforme §4 |
| POST | /api/v1/education/:id/medical-review | MEDECIN vérifié | `approve` booléen | – | **non** | education.ts:59 | :92, :105, :137 | Pas de motif de refus ; `reviewedById` écrasé ; course entre deux médecins (🟡 E2) |
| PATCH | /api/v1/education/:id/translations | ADMIN + scope | `partialRecord` langue → {title, body} **sans bornes** | – | **non** | education.ts:63 (modal admin, statut TRANSLATION) | :54 | **Aucune garde de statut** : modifiable après publication (🟠 O5) |
| POST | /api/v1/education/:id/publish | ADMIN + scope | id | – | **non** | education.ts:64 | :54 | PUBLISHED est terminal : aucun retrait possible (🟠 O5) |

### asc (`/api/v1/asc`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/asc/beneficiaries | auth + ASC + `ascIdOf` (403 sans profil) | – | ascId | – | lib/api/asc.ts:34 | asc.test.ts:54, :98 (403 patient) | – |
| POST | /api/v1/asc/beneficiaries | auth + ASC | nom, tél. ≤30, village, date de naissance, notes | ascId | non | asc.ts:36 | :54 | Aucune route d'édition de la fiche |
| GET | /api/v1/asc/beneficiaries/:id | auth + ASC | id cuid | `{id, ascId}`, sinon 404 | – | asc.ts:37 | :54, :69 (404 autre ASC) | Pas d'accès DMP (conforme) |
| DELETE | /api/v1/asc/beneficiaries/:id | auth + ASC | id cuid | `deleteMany {id, ascId}`, sinon 404 | non | **aucun** (`ascApi.remove` jamais appelé) | **aucun** | Route orpheline (🟡 S2) |
| POST | /api/v1/asc/beneficiaries/:id/observations | auth + ASC | constantes bornées, triage ∈ enum, note ≤1000 | `ownBeneficiary`, sinon 404 | non | asc.ts:40 | :54, :69 | `triageOutcome` choisi librement par l'ASC, sans passer par le triage embarqué |
| POST | /api/v1/asc/beneficiaries/:id/relay | auth + ASC | doctorId cuid, message 1–1000 | bénéficiaire de l'ASC (404) ; médecin `verifiedAt` non nul (404) | **non** | asc.ts:42 | :78 | Seuls 20 médecins proposés ; statut du compte médecin non relu (🟠 O6) |

### Générateurs et crontabs

**Couverture des crontabs : conforme.**
- Les deux crontabs planifient les mêmes tâches, avec la garde `TZ=$LOCAL_TZ` (`Africa/Porto-Novo`) pour les horaires fixes : rappels de traitement (*/5), rappels de RDV (*/15), PEV (06:30), CPN (06:40) et dispatch (*/2).
- Le fuseau du processus est épinglé par l'API. Les fonctions `startOfDay` et `setHours` des générateurs dépendent donc de Porto-Novo en production.

**Idempotence par jour : présente.**
- Champs utilisés : `lastGeneratedOn` (traitement) et `lastNotifiedOn` (PEV, CPN).
- Elle n'est pas atomique (🟡 G1).

## 2. Constats

Aucun 🔴 relevé dans ce périmètre.

### 🟠 O1 — Rappels PEV et CPN quotidiens sans fin (pas de borne basse, pas de clôture)

**Où :**
- PEV : `vaccinations/vaccinations.service.ts:224-228`, filtre `dueDate ≤ aujourd'hui + 7 j`, sans borne basse.
- CPN : `maternity/maternity.service.ts:441-447`.
- Dates d'entrée sans borne :
  - `vaccinations.routes.ts:21`, `birthDate` ;
  - `maternity.routes.ts:278`, `lmpDate` ;
  - l'UI maternité ne pose qu'un `max` (`app/patient/maternity/page.tsx:84`).

**Scénario :**
1. Un patient coche « moi » et saisit sa date de naissance, par exemple 1990. `buildVaccinationSchedule` crée les 19 doses du calendrier de 0 à 15 mois (`packages/shared/src/pev.ts:75`).
2. Les 19 doses sont « en retard ».
3. Le générateur crée alors 19 notifications **chaque jour, indéfiniment**, en plus de 19 miroirs push.
4. Cas voisins :
   - un enfant de 3 ans saisi tardivement : même effet ;
   - une LMP ancienne, ou une grossesse non close après le terme : jusqu'à 8 rappels CPN par jour, aucune clôture automatique.

**Effet :**
- Spam qui use le canal de rappel ; l'utilisateur risque de couper les notifications, y compris les rappels critiques.
- Un carnet adulte affiché entièrement « en retard ».
- Le piège §8 (« cible les doses non faites ≤ aujourd'hui + 7 j, inclut les retards ») ne prévoit ni plafond ni fin.

### 🟠 O2 — Rappels horaires de traitement orphelins après la fin de l'ordonnance

**Où :**
- Le générateur ne filtre rien (`reminders/reminders.medication.ts:322-324`) : il ne regarde ni l'ordonnance active, ni le statut du compte.
- Le schéma fait `onDelete: SetNull` sur `itemId` (`apps/api/prisma/schema.prisma:1128`).
- L'UI ne montre et ne supprime les heures **que** pour les traitements actifs (`app/patient/adherence/page.tsx:28-33` et `:109`) : rappels de `/adherence/today`, filtrés sur `validUntil > now`, `adherence.service.ts:86-89`.

**Scénario :** le patient programme 08:00 pour un antibiotique. L'ordonnance expire.

**Effet :**
- Le traitement disparaît de l'écran, mais le rappel « Pensez à prendre : X » continue chaque jour.
- Le patient n'a **aucun moyen** de le supprimer depuis l'UI.
- Message clinique erroné : il pousse à continuer un traitement terminé.

### 🟠 O3 — `POST /api/v1/reminders` : route orpheline, type libre, push en clair

**Où :** `reminders/reminders.routes.ts:12-19` et `:37-65`. Aucun appelant web.

**Scénario 1, usurpation de gabarit :**
- Le schéma accepte tout `NOTIFICATION_TYPES`.
- Un patient (pour lui-même) ou un médecin en relation de soin crée `type: PAYMENT_CONFIRMED`, `SOS_ALERT` ou `LAB_RESULT`.
- `localize` remplace alors le titre et le corps par le gabarit officiel (`notifications/notifications.templates.ts:14-41`, `:46-53`).
- Le patient reçoit un faux « Paiement confirmé » ou « Un résultat important est disponible ».
- Les priorités de dispatch sont faussées (`sortByPriority`).

**Scénario 2, push en clair :**
- Le canal `PUSH_FCM` est accepté.
- `deliver` l'envoie avec le titre et le corps **libres** du médecin (`notifications.service.ts:68-70`).
- Le texte clinique s'affiche sur l'écran verrouillé, en contournant la règle du miroir générique (§4, reprise du 07/11).

**Autres points :**
- Aucun audit lorsqu'un médecin écrit à un patient.
- `scheduledAt` n'est pas borné.

**Action :** supprimer la route, ou la restreindre (type SYSTEM imposé, canal IN_APP, audit).

### 🟠 O4 — Écran « Rappels » (`/patient/reminders`) trompeur

**Où :** `app/patient/reminders/page.tsx:24-34` et `:55`, appelant `GET /api/v1/reminders` (`reminders.routes.ts:53-58`).

**Ce que fait l'écran :**
- Il liste **toutes** les notifications programmées : RDV, PEV, CPN, traitements.
- Chacune porte un bouton « ✓ Pris ».

**Ce que fait le bouton :**
- Il appelle seulement `POST /notifications/:id/read`.
- Il n'enregistre **aucune** prise dans l'observance (`/adherence/intake`).
- L'état n'est conservé qu'en mémoire : `readAt` est ignoré, donc le bouton redevient actif au rechargement.

**Effet :**
- Un patient qui coche « Pris » ne fait pas progresser son observance.
- On propose « Pris » sur un rappel de vaccination ou de RDV.
- La liste grossit sans pagination ; seule la purge de rétention la vide, et seulement si elle est configurée.

### 🟠 O5 — CMS éducation : aucune correction, aucun retrait, traductions hors relecture

**Où :** `education/education.routes.ts` (aucune route PATCH titre/corps), `education.rules.ts:217` (`PUBLISHED: []`), `education.service.ts:160-166`.

**Pas de correction possible :**
- Un contenu renvoyé en DRAFT par le médecin, sans motif (`reviewSchema` = `approve` seul), ne peut être que resoumis **à l'identique**.
- La seule issue est de recréer l'article.

**Pas de retrait possible :**
- Un article publié erroné ne peut pas être dépublié sans intervention SQL.

**Traductions hors relecture :**
- `setTranslations` n'a **aucune garde de statut**. Un admin peut réécrire FON/YOR/EN **après publication**.
- La nouvelle traduction est servie immédiatement au patient (`app/patient/education/page.tsx:40`).
- Elle n'a jamais été relue par un médecin, et rien n'est audité.
- Pas de bornes de longueur : corps (`routes:15`) et traductions (`routes:22`).

### 🟠 O6 — Signalement ASC : 20 médecins seulement, statut du compte non relu

**Où :**
- Le menu déroulant vient de `professionalsApi.list({})`, en `pageSize=20` fixe (`lib/api/professionals.ts:76`, `app/asc/beneficiary/[id]/page.tsx:34` et `:145`).
- Pas de recherche ni de pagination.
- Côté serveur, `relayToDoctor` ne vérifie que `verifiedAt` (`asc/asc.service.ts:184-187`).

**Effet :**
- Un ASC ne peut joindre que les 20 médecins vérifiés les plus récents, sans lien avec sa zone.
- Un médecin dont le compte est SUSPENDED mais garde `verifiedAt` reçoit encore des signalements : à confirmer, selon que la suspension efface ou non `verifiedAt`.
- Le médecin n'a aucun moyen de répondre ou de recontacter l'ASC : aucune coordonnée dans le message (`asc.service.ts:159-164`).

### 🟡 Constats mineurs

| Code | Où | Constat |
|---|---|---|
| G1 | reminders.medication.ts:332-347 ; vaccinations.service.ts:241-254 ; maternity.service.ts:459-472 | L'idempotence repose sur « lire puis `update` » non conditionnel, contraire à l'invariant §8. Pas de `flock` dans `internal_job.sh` ; `curl --max-time 120` alors que le serveur peut continuer à traiter. Deux exécutions qui se chevauchent produisent des doublons. |
| G2 | idem | Les générateurs ne filtrent pas le statut du compte : un patient suspendu continue de recevoir des rappels. Les comptes effacés, eux, sont purgés (users.privacy.ts:126-129). |
| G3 | reminders.medication.ts:322 | `findMany` sur **tous** les rappels toutes les 5 min, sans filtre ni lot (charge croissante). Un rappel ajouté après l'heure déclenche une notification immédiate datée du passé (:331). |
| A1 | adherence.service.ts:70-78, :127-137 | « % observance » = jours avec au moins une prise, tous médicaments confondus : 1 prise sur 3 donne 100 %. Une seule prise par jour et par traitement, même pour une posologie de 3 fois par jour. L'idempotence lit puis crée : un double appui crée 2 prises. `logIntake` accepte l'item d'une ordonnance expirée ou annulée (:121-124). |
| A2 | app/patient/adherence/page.tsx:42-69 | Erreurs toujours affichées en `auth.error` (pas d'`apiErrorMessage`). Doublons d'heure possibles. Suppression d'une heure sans confirmation. |
| V1 | vaccinations.routes.ts:19-28 | `birthDate` futur (API), `administeredAt` futur ou antérieur à la naissance, plusieurs sujets « moi » : tous acceptés. |
| V2 | app/patient/vaccinations/page.tsx:56-71 | `toggleDone` et `removeSubject` sans `catch` : rejet non géré, aucun message. Une mise en file (`{queued:true}`) n'est pas signalée. |
| M1 | app/patient/maternity/page.tsx:36-60 | `start`, `toggle` et `end` sans `catch` : le 400 « grossesse déjà en cours » et l'`OfflineError` de `/end` (non rejouable) ne sont pas affichés. `doneAt` futur accepté (routes:279). |
| E2 | education.service.ts:115-117, :153-156, :170-172 | Transitions par lecture puis `update` : deux médecins qui approuvent et refusent en même temps, le dernier écrit gagne. Aucun audit de relecture ni de publication ; `reviewedById` est écrasé à chaque relecture, donc aucune trace de qui a validé une version. |
| E3 | lib/api/education.ts:43 ; education.service.ts:197-205 | Le catalogue patient est figé à 50 articles, sans `total` ni pagination UI. |
| S1 | asc.service.ts:172-196 | Aucun audit du signalement ASC, qui partage une information de santé sur un tiers (comparer avec `REFERRAL_CREATE`). Résiduel A1 du CSO connu : un ASC auto-inscrit peut contacter n'importe quel médecin vérifié. |
| S2 | asc.routes.ts:54-58 ; lib/api/asc.ts:38 | `DELETE` bénéficiaire sans appelant web ni test : l'ASC ne peut pas retirer un habitant, alors que ce sont des données de santé d'un tiers non inscrit. Pas d'édition de la fiche. |
| S3 | asc observations | `triageOutcome` est un choix libre de l'ASC (select) et non le résultat de `evaluateTriage`, contrairement au commentaire du schéma (« résultat du triage embarqué »). |

### Points conformes

- **Cloisonnement :** 404 sur la ressource d'autrui pour les sujets, vaccinations, CPN, rappels et bénéficiaires ASC (tests 404 existants pour vaccination, CPN et ASC).
- **Frontière DMP :** l'ASC n'a aucun accès au DMP ; la file de relecture refuse l'admin.
- **Gardes :** générateurs sous jeton de service (401 testé).
- **L3 :** `mutateOnce` sur les cinq routes rejouables de vaccination et de maternité ; `/maternity/end` reste hors liste, comme prévu.
