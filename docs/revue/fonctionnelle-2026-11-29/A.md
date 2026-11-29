# Revue fonctionnelle A — auth, users, health, retention, sync, notifications, sos, insurance

Base : `main` `dbf8342`, lecture seule. 29 routes revues. Les chemins API sont relatifs à `apps/api/src/` et les chemins web à `apps/web/src/`.

Légende des colonnes :
- **Garde** : `auth` = `app.authenticate`, qui relit le statut et le rôle à chaque requête (CLAUDE.md §8) ; `svc` = jeton de service `x-service-token` comparé en temps constant ; `pub` = route publique.
- **Validation** : schéma zod passé à `zParse` ; une erreur donne un 422 `VALIDATION_ERROR`.
- **Test** : fichier `*.test.ts` qui appelle la route.

## 1. Tableaux par module

### auth (`/api/v1/auth`, `modules/auth/auth.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| POST | /api/v1/auth/register | pub + verrou OTP + quota d'envoi | `registerSchema` (CGU version courante) | n/a | non (le code OTP envoyé n'est pas audité) | `lib/api/auth.ts:55` | auth.test, l8-security | Conflit P2002 : réponse identique, sans profil créé (L8). Licence déjà prise avec un numéro neuf : « code envoyé » mais aucun SMS (🟡 F13). |
| POST | /api/v1/auth/otp/request | pub + verrou + quota | `requestOtpSchema` | n/a | non | `lib/api/auth.ts:57` | auth.test, auth.quota.test | Numéro inconnu : même réponse, sans SMS (choix L8). Option VOICE : voir F12. |
| POST | /api/v1/auth/otp/verify | pub + verrous IP et global (Lua) | `verifyOtpSchema` | n/a | `AUTH_FAIL`, `AUTH_LOCKOUT` ; méta avec `phone` en clair (F11) | `lib/api/auth.ts:60` | auth.test, auth.otp.test | Compte suspendu : 401 et audit. L'UI ne distingue ni 401 ni 429 (F4). |
| POST | /api/v1/auth/refresh | pub, cookie `HttpOnly` | — (cookie) | `sub` comparé à l'allowlist (GETDEL) | `AUTH_FAIL` en cas de rejeu | `lib/api/auth.ts:62`, `AuthProvider` | auth.test, l8-security | Statut et rôle relus en base. RAS. |
| POST | /api/v1/auth/logout | auth | — | `sub` du refresh = JWT courant, sinon 403 (`auth.service.ts:446`) | non | `lib/api/auth.ts:65` | auth.logout.test | Sans cookie valide, `fcmToken` n'est pas purgé (🟡 F17). |
| GET | /api/v1/auth/me | auth | — | soi | — | **aucun** : `authApi.me` est défini (`lib/api/auth.ts:63`) mais jamais appelé | auth.test | **Orpheline**, doublon de `/users/me`, sans `termsVersion` (🟡 F16). |

### users (`/api/v1/users`, `modules/users/users.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/users/me | auth | — | soi | — | `lib/api/users.ts:76` (ProfileSettings, DMP, impression) | auth.test, users.privacy.test, professionals.test | RAS |
| PATCH | /api/v1/users/me | auth | `updateMeSchema` | soi | non | `lib/api/users.ts:77`, appelé seulement par `ProfileSettings.tsx:88` | auth.test, users.privacy.test | **Aucun écran patient ne l'appelle** : `User.lang` du patient reste figé (🟠 F3). |
| POST | /api/v1/users/me/terms | auth | `termsSchema` + version courante (400 sinon) | soi | `TERMS_ACCEPTED` (version seule) | `TermsGate.tsx:43` | users.privacy.test | RAS |
| GET | /api/v1/users/me/deletion-request | auth | — | soi | — | `PrivacySection.tsx:28` | users.privacy.test | RAS |
| POST | /api/v1/users/me/deletion-request | auth | — | soi, verrou `FOR UPDATE`, idempotent | `ACCOUNT_DELETION_REQUEST` (ids et rôle) | `PrivacySection.tsx:36` | users.privacy.test | Admin : 403, mais section masquée pour lui dans `ProfileSettings`. Erreur UI générique. |
| POST | /api/v1/users/me/device | auth | `deviceSchema` | soi, verrou consultatif + transfert exclusif | non | `lib/api/auth.ts:67` (`auth/push.ts:123`) | users.devices.test, notifications.devices.test | RAS |
| GET | /api/v1/users/me/medical | auth + rôle PATIENT | — | soi | — | `lib/api/users.ts:78` (`/patient/emergency`) | users.medical.test | `insuranceNumber` renvoyé mais absent de l'écran (🟡 F15). |
| PATCH | /api/v1/users/me/medical | auth + rôle PATIENT | `medicalSchema` | soi | non | `lib/api/users.ts:79` | users.medical.test | `emergencyContact` non validé comme numéro (🟡 F10) ; deux `update` hors transaction (🟡). |

### health (`/api/v1`, `modules/health/health.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/health | pub | — | — | — | aucun (Nginx, `deploy.sh`, `healthwatch.sh`, `verify_deploy.sh`) | health.test | RAS |
| GET | /api/v1/ready | pub | — | — | — | aucun (infra) | health.test | Le 503 répond `{status}`, pas au format `{code,message}` (🟡, l'outillage infra lit ce format). |

### retention (`/api/v1/retention`, `modules/retention/retention.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| POST | /api/v1/retention/purge | svc | `dryRun` lu sans schéma (`retention.routes.ts:11`) | — | `RETENTION_PURGE` (compteurs seuls, jamais en simulation) | cron 03:20 (deux crontabs) | retention.test | Durée absente = catégorie désactivée. Filtre réappliqué à chaque lot (`retention.service.ts:47`, `58`). RAS. |

### sync (`/api/v1/sync`, `modules/sync/sync.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/sync/receipts/:key | auth + statut relu sous verrou (`lib/idempotency.ts:96-99`) | params et query zod ; clé validée par `mutationKeyTime` | reçus du seul `userId` ; propriétaire et rôle revalidés (`sync.service.ts:9-30`) | non | `lib/api/client.ts:332`, **sans** `method`/`route` | sync.test, toujours **avec** `method`+`route` | La forme d'appel du web n'est pas celle testée (🟡 F18). Reçu d'une notification purgée par la rétention : 404, archivé « non confirmé » (🟡 à confirmer). |
| POST | /api/v1/sync/receipts/prune | svc | — | — | non | cron 03:10 | sync.test | RAS |

### notifications (`/api/v1/notifications`, `modules/notifications/notifications.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/notifications | auth | — | `recipientId = sub` | — | `lib/api/notifications.ts:18` (`NotificationList`, 6 espaces) | notifications.test, asc.test | Pas de filtre `scheduledAt` ni de canal : PENDING futures et copies SMS/PUSH listées (🟡 F9). |
| POST | /api/v1/notifications/:id/read | auth | `cuid` | 404 pour la notification d'autrui | non | `lib/api/notifications.ts:19` | notifications.test | Passe `PENDING` à `READ`, ce qui annule l'envoi SMS/PUSH pas encore parti (🟡 F9). |
| POST | /api/v1/notifications/dispatch | svc | — | — | non | cron toutes les 2 min | notifications.test | Lecture puis `update` non conditionnel (🟠 F5) ; un échec fournisseur est marqué SENT, sans réessai (🟠 F6). |

### sos (`/api/v1/sos`, `modules/sos/sos.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| POST | /api/v1/sos | auth + rôle PATIENT | `geoPointSchema`, latitude **et** longitude **obligatoires** | soi | `SOS_ALERT` (sans coordonnées) | `app/patient/sos/page.tsx:72`, envoie `{}` sans géolocalisation | sos.test (toujours avec coordonnées) | **🔴 F1** : sans géolocalisation, 422 ; aucune alerte, aucun SMS. Textes SMS : voir 🟠 F2. Pas de garde contre le double appui (🟡 F14). |
| GET | /api/v1/sos | auth + rôle PATIENT | — | `patientId` de soi | — | `sos/page.tsx:35` | sos.test | RAS |
| POST | /api/v1/sos/:id/resolve | auth + rôle PATIENT | `cuid` + `resolveSchema` | 404 pour l'alerte d'autrui | `SOS_RESOLVED` (statut) | `sos/page.tsx:55` | sos.test | Lecture puis `update` non gardé (🟡 F8). |

### insurance (`/api/v1/insurance`, `modules/insurance/insurance.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/insurance/providers | auth | — | référentiel public, cache 300 s | — | `lib/api/insurance.ts:30` | insurance.test | RAS |
| GET | /api/v1/insurance/me | auth + rôle PATIENT | — | soi | — | `lib/api/insurance.ts:31` | insurance.test | ACTIVE affiché « Déclarée » (`insurance/page.tsx:16-18`), conforme à la décision du 19/11. |
| POST | /api/v1/insurance/me | auth + rôle PATIENT | `addSchema` | soi | non | `lib/api/insurance.ts:33` | insurance.test | Vérification puis `create` : en concurrence, P2002 donne un 500 au lieu de 409 (🟡 F19). UI : `e.message` brut au lieu de `apiErrorMessage`. |
| DELETE | /api/v1/insurance/me/:id | auth + rôle PATIENT | `cuid` | 404 pour la couverture d'autrui | non | `lib/api/insurance.ts:34` | insurance.test | RAS |

Bilan :
- Toutes les routes sont couvertes par au moins un test.
- Une seule route est orpheline : `GET /auth/me`.
- Aucun appel web vers une route inexistante :
  - `/auth/login` dans `AUTH_PATHS` (`lib/api/client.ts:15`) est une entrée morte, sans effet ;
  - `/sync/receipts/verify` (`lib/offline/queue.ts:31`) n'est qu'un chemin factice de l'entrée en file ; le rejeu appelle bien `GET /sync/receipts/:key`.

## 2. Constats

### 🔴 Bloquant

**F1 — Un SOS sans géolocalisation n'est jamais enregistré et ne prévient personne.**
- Code :
  - `apps/web/src/app/patient/sos/page.tsx:72` envoie `post('/sos', hasCoords ? {...} : {})`.
  - Le refus ou l'échec de géolocalisation (timeout de 8 s, permission refusée, intérieur) appelle `finish()` sans coordonnées (`:89-94`).
  - Côté API, `sos.routes.ts:28` valide avec `geoPointSchema` (`packages/shared/src/schemas.ts:76-79`), où `latitude` et `longitude` sont obligatoires.
  - Le modèle est aligné : `Sos.latitude` et `longitude` sont non nuls (`prisma/schema.prisma:682-683`).
- Scénario : un patient en zone rurale refuse ou n'obtient pas la position, puis appuie sur SOS. L'API répond 422. Aucune ligne `Sos`, aucun SMS au contact d'urgence ni au `SOS_PUBLIC_NUMBER`, aucun audit `SOS_ALERT`.
- Effet :
  - L'UI passe en `failed` et propose seulement le SMS de secours (`sos.fallback`).
  - Ce SMS part vers `NEXT_PUBLIC_SOS_NUMBER` (`lib/sos.ts:8,21`), qui vaut `""` dans `.env.prod.example:65` et `.env.preprod.example:65`. Si la variable est vide au build, le lien est `sms:?body=…` (sans destinataire) et le lien d'appel est `tel:` vide. Si elle est absente, c'est le numéro factice `+2290100000000`. La valeur réelle au build est à confirmer.
  - Le contact d'urgence du patient n'est jamais prévenu.
  - Le code prévoit pourtant ce cas : méta `hasLocation` dans `sos.service.ts:187`, commentaire « le SMS partira sans position » dans `page.tsx:45`.
  - Aucun test ne couvre ce cas (`sos.test.ts:28` fournit toujours des coordonnées).

### 🟠 Majeur

**F2 — Les SMS SOS ne suivent pas la langue du destinataire, et le texte Fɔ̀ngbè n'est pas validé.**
- Code : `sos.service.ts:82-94,129,139`.
- Le corps du SMS est rendu dans la langue **du patient**, puis envoyé au contact d'urgence **et** au numéro de secours public.
- CLAUDE.md §4 exige « toujours dans la langue du destinataire ».
- Le gabarit FON (« DigiSanté ADANDÓ: SOS ɖé wá… ») est codé en dur dans l'API. Il est hors du corpus L9 : `sos.service.ts` est absent de `docs/validation/L9/snapshot.json`, et aucune entrée n'existe dans `docs/i18n/TRACABILITE_Relectures.md`, qui ne trace que les clés web `sos.*`.
- Le YOR retombe sur le FR.
- Scénario : un patient FON déclenche un SOS. Le service de secours public reçoit un SMS en Fɔ̀ngbè non relu.
- Effet : un message critique est transmis dans une langue que le destinataire ne lit peut-être pas, avec un texte jamais validé (§6 : double validation des textes critiques).

**F3 — La langue choisie par un patient n'atteint jamais le serveur.**
- Code :
  - `/patient/profile` (`app/patient/profile/page.tsx:53`) et le sélecteur `LangSwitcher` (`components/ui/LangSwitcher.tsx:49`) appellent seulement `setLang` de `LocaleProvider` (`i18n/LocaleProvider.tsx:40-44`), qui écrit dans `localStorage`.
  - Le seul appel à `PATCH /users/me` est dans `ProfileSettings.tsx:88`, que l'espace patient n'utilise pas. Les autres espaces ne l'envoient qu'au clic sur « Enregistrer ».
- Scénario : un patient inscrit en FR passe l'interface en FON ou en EN.
- Effet :
  - `User.lang` reste FR. SMS SOS (F2), rappels, campagnes et notifications, tous choisis par `user.lang` (`notifications.service.ts:104`, `sos.service.ts:127`), partent dans une autre langue que celle affichée à l'écran.
  - Contrevient à la règle des SMS critiques (§4).
  - Le patient ne peut pas non plus modifier son nom ni ses langues parlées : aucun écran patient n'appelle cette route.

**F4 — Les refus d'authentification s'affichent en message générique, et le 429 invite à réessayer.**
- Code : la fonction locale `apiErrorMessage` de `app/login/page.tsx:84-90` ne traite que 409 et 422. Tout le reste devient « Une erreur est survenue. Réessayez. » (`messages.ts:1016`).
- Messages précis perdus :
  - 401 « Code invalide ou expiré. Demandez un nouveau code. » (`auth.service.ts:31`) ;
  - 401 « Compte suspendu » (`:381`) ;
  - 429 « Compte verrouillé 30 minutes » (`:337`, `:353`) ;
  - 429 « Réessayez dans une heure » (`:333`, `:346`) ;
  - 429 « Trop de demandes de code » (`:71`).
- Le 409 n'est plus jamais renvoyé depuis L8 : `auth.err_conflict` est mort.
- Scénario : après 5 échecs, l'utilisateur lit « Réessayez ». Chaque nouvel essai renvoie 429 sans qu'il sache qu'il doit attendre 30 minutes ou demander un nouveau code.
- Effet : comportement trompeur sur l'écran d'entrée de toute l'application. La règle `apiErrorMessage` (`lib/api/errors.ts`) n'est pas utilisée ici.

**F5 — Le dispatch lit puis met à jour sans condition : SMS et push peuvent partir en double (à confirmer en charge réelle).**
- Code :
  - `notifications.service.ts:141-157` : `findMany` des PENDING, envoi, puis `update` sans condition sur le statut.
  - Le cron tourne toutes les 2 minutes (`crontab.example:63`). Le client coupe à `--max-time 120` (`internal_job.sh:143`), mais le serveur continue le lot jusqu'à 100 envois réseau. Aucun `flock` dans `internal_job.sh`.
- Scénario : un lot ralenti par Twilio ou FCM dépasse 2 minutes. Le cron suivant relit les mêmes PENDING et renvoie le SMS (par exemple l'alerte critique labo, `laboratory.service.ts:79-87`, ou une campagne SMS).
- Effet :
  - SMS facturés en double, messages reçus deux fois.
  - C'est le motif « lire puis update » que CLAUDE.md interdit pour les transitions.
  - De plus, une notification passée à `READ` pendant le lot est réécrite `DELIVERED`. L'affichage reste correct, car il se base sur `readAt`.

**F6 — Un échec d'envoi fournisseur est enregistré comme SENT et n'est jamais réessayé.**
- Code :
  - `notifications.service.ts:156` écrit `status: delivered ? 'DELIVERED' : 'SENT'`.
  - `sendSms` renvoie `delivered: false` sur un refus HTTP Twilio, sans lever d'erreur (`services/twilio.ts:117`). Même chose pour le stub et pour un push sans jeton.
  - Seule une exception mène à `FAILED`, qui n'est jamais repris non plus.
- Scénario : Twilio répond 5xx à l'alerte critique labo envoyée au prescripteur.
- Effet :
  - La notification sort de la file (elle n'est plus PENDING) avec un statut qui laisse croire à un envoi.
  - Aucun réessai, aucune alerte.
  - La file de notifications de `/admin/ops` ne voit plus rien.

### 🟡 Mineur

**F7 — SOS : la notification in-app est rédigée en français, quelle que soit la langue du patient.**
- Code : `sos.service.ts:152-161`.
- `localize` ne sert qu'au dispatch. `NotificationList` (`components/notifications/NotificationList.tsx:66-68`) affiche le titre et le corps stockés, donc un patient EN, FON ou YOR lit « …aucun contact n'a pu être prévenu. Appelez les secours. » en français.

**F8 — La clôture SOS lit puis met à jour sans garde.**
- Code : `sos.service.ts:220-231` (`findFirst` puis `update`).
- Deux clôtures concurrentes (deux onglets, double appui) passent toutes deux. Il y a alors deux audits `SOS_RESOLVED`, et la seconde écrase le statut (RESOLVED ↔ FALSE_ALARM) et `resolvedAt`.
- CLAUDE.md demande des `updateMany` gardés par statut pour les transitions.

**F9 — Le centre de notifications ne filtre ni l'échéance ni le canal.**
- Code : `listMine` (`notifications.service.ts:170-176`) renvoie tout, y compris :
  - les notifications PENDING à `scheduledAt` futur (créées par `POST /reminders`, `reminders.routes.ts:56-66`) ;
  - les copies SMS et PUSH d'une même alerte : la notification critique labo apparaît deux fois (`laboratory.service.ts:79-87`).
- `markRead` (`:179-182`) passe une PENDING à `READ`, ce qui la retire du dispatch.
- Scénario : un clic avant le prochain cron supprime l'envoi du SMS critique, ou un rappel futur est « consommé » avant son échéance.

**F10 — Le contact d'urgence n'est pas validé comme numéro de téléphone.**
- Code : `users.routes.ts:27,36` (`z.string().max(80)`). Le champ de `/patient/emergency` (`page.tsx:185-189`) n'a ni `type="tel"` ni contrôle de format.
- Scénario : le patient saisit « Maman Awa ». L'envoi du SMS SOS échoue en silence.
- L'UI affiche ensuite correctement « personne n'a pu être prévenu », mais aucun avertissement n'est donné à la saisie.

**F11 — Le numéro de téléphone est en clair dans la méta d'audit `AUTH_FAIL` et `AUTH_LOCKOUT`.**
- Code : `auth.service.ts:341,345,352`.
- `phone` ne fait pas partie de `ADMIN_HIDDEN_META_KEYS` (`lib/audit.ts:117`). Il reste lisible par l'admin, conservé 5 ans dans un journal immuable, et survit à l'effacement du compte, qui anonymise pourtant `User.phone` (`users.privacy.ts:152`).
- Cela concerne aussi les numéros jamais inscrits.
- À arbitrer : la console support s'appuie peut-être sur ce champ (à confirmer).

**F12 — L'OTP vocal et l'OTP SMS ne sont pas localisés.**
- Code : `services/twilio.ts:90-93`.
- Le TwiML `<Say>` lit les chiffres avec la voix par défaut, quelle que soit la `lang`. Le SMS est `DigiSanté: <code>`.
- Le commentaire de `auth.routes.ts:51` annonce pourtant un « OTP vocal, ex. Fɔ̀ngbè ».

**F13 — Une inscription refusée en silence laisse l'utilisateur attendre un code qui n'arrivera pas.**
- Code : `auth.service.ts:264-269`. En cas de conflit de licence ou d'e-mail avec un numéro neuf, `deliver = false` : aucun SMS. L'UI affiche « code envoyé » (`login/page.tsx:102-103`).
- C'est un choix anti-énumération de L8, mais il n'existe aucune voie de sortie pour l'utilisateur légitime.
- Même effet pour un compte existant quand Twilio échoue : `requestOtp` ignore `delivered`.

**F14 — Rien n'empêche de déclencher plusieurs SOS d'affilée.**
- Code : le bouton SOS (`sos/page.tsx:103`) n'est pas désactivé pendant `locating` ou l'envoi, et l'API n'est pas idempotente (`sos.routes.ts:27-36`).
- Plusieurs appuis créent plusieurs alertes et plusieurs SMS au contact.

**F15 — `insuranceNumber` est accepté et renvoyé par l'API, mais aucun écran ne le saisit ni ne l'affiche.**
- Code : `users.routes.ts:26,113` ; seul le type le mentionne (`lib/api/users.ts:11,19`).
- Champ mort, à rapprocher de `PatientInsurance.memberNumber`.

**F16 — `GET /auth/me` est orpheline.**
- Code : `auth.routes.ts:88-103`. Doublon partiel de `/users/me`, sans `termsVersion`.
- `authApi.me` (`lib/api/auth.ts:63`) n'est jamais appelé.

**F17 — Sans cookie de refresh lisible, la déconnexion ne purge pas `fcmToken`.**
- Code : `auth.routes.ts:80-81`, `auth.service.ts:436-441`.
- Scénario : cookie expiré ou absent sur un appareil partagé. Le push du compte continue d'arriver sur cet appareil, alors que le JWT d'accès authentifie bien l'utilisateur.

**F18 — Le reçu de synchronisation n'est pas testé dans la forme où le web l'appelle.**
- Code : le web appelle `GET /sync/receipts/:key` sans `method` ni `route` (`lib/api/client.ts:332-335`), alors que tous les tests passent les deux (`sync.test.ts:28,182`).

**F19 — Une déclaration d'assurance concurrente donne un 500.**
- Code : `insurance.service.ts:127-141` (vérification puis création). En concurrence, P2002 tombe sur `mapError`, qui répond 500 `INTERNAL_ERROR` (`lib/http.ts:57-58`) au lieu de 409.
- Constat UI associé :
  - les boutons `card-pagne` de choix d'assureur n'ont pas `pagne-focus` (`insurance/page.tsx:134-141`, WCAG 2.4.7). Le balayage de CLAUDE.md, basé sur une seule ligne, ne voit pas ce bouton écrit sur plusieurs lignes ;
  - les erreurs affichent `e.message` brut.

**Autres points mineurs :**
- `PATCH /users/me/medical` fait deux écritures hors transaction (`users.routes.ts:131-140`).
- `/ready` répond en 503 sans le format `{code,message}` (`health.routes.ts:24`).
- `dryRun` de la purge n'est pas validé par un schéma (`retention.routes.ts:11-12`, sans conséquence).
