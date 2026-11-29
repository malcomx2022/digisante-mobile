# Revue F — câblage web ↔ API et routes de pages (lecture seule, main `dbf8342`)

Méthode : inventaire scripté des 76 `page.tsx` et des liens entrants (`href`, `router.push/replace`, tableaux de nav des `layout.tsx`, `ADMIN_NAV`, `SPACE_PATH`). Extraction des 195 routes serveur (préfixes `server.ts` 143-173 + sous-modules `admin.*.routes.ts`), dont 194 REST + 1 WS. Extraction des 194 sites d'appel du web (`get/getBlob/post/patch/put/del/*Now`, `fetch` interne de `client.ts`, `new WebSocket`), avec rapprochement méthode + chemin. Les 4 chemins dynamiques (`/${action}`) et les gabarits imbriqués (`audience${qs ? …}`, `education?…${category ? …}`) ont été vérifiés à la main. Chaque constat ci-dessous a été relu dans le fichier.

## 1. Pages (76)

Rôle : posé par le `layout.tsx` de l'espace (`<Protected role=…>`), sauf `/print/dmp`, protégé dans la page. Un mauvais rôle est redirigé vers `spaceFor(role)` (`components/auth/Protected.tsx:22`), un visiteur anonyme vers `/onboarding`. Colonne « Appels API » : modules `lib/api/*` importés, plus le nombre d'appels directs dans la page (`+n`) et les composants qui appellent l'API.

| URL | Rôle | Espace | Atteignable depuis | Appels API | Remarque |
|---|---|---|---|---|---|
| `/` | — | — | entrée, `SpaceError`, `error.tsx` | — | redirige vers l'espace ou `/onboarding` |
| `/onboarding` | public | — | `Protected`, `OfflineBanner`, `/` | — | |
| `/login` | public | — | onboarding, logout | auth | 429/401 non distingués (🟠-2) |
| `/legal/[doc]` | public | — | `LegalLinks` (TermsGate, PrivacySection) | — | `notFound()` si doc inconnu |
| `/showcase` | public | — | aucun lien | — | 404 en prod sauf `NEXT_PUBLIC_SHOWCASE=1` (voulu) |
| `/print/dmp` | PATIENT | — | `/patient/dmp` | dmp, users | |
| `/patient` | PATIENT | patient | BottomNav, `SPACE_PATH` | +1 (`/appointments?pageSize=5`) | 🟡-9 |
| `/patient/dmp` | PATIENT | patient | BottomNav, dashboard | dmp, users, +1 ; DmpShareDialog, RecordDocuments | |
| `/patient/doctors` | PATIENT | patient | BottomNav, dashboard, triage | professionals ; BookingModal | |
| `/patient/doctors/[id]` | PATIENT | patient | `/patient/doctors` | professionals ; BookingModal | |
| `/patient/profile` | PATIENT | patient | BottomNav | +1 (`/dmp/export`) ; PrivacySection | |
| `/patient/adherence` | PATIENT | patient | dashboard | adherence, reminders | |
| `/patient/appointments` | PATIENT | patient | dashboard | appointments, +1 (`/payments`) ; PaymentReceipt | paymentOutcome ✓ |
| `/patient/chat` | PATIENT | patient | doctors, fiche médecin, teleconsult uniquement | ChatRoom | 🟡-6 : pas d'accès direct à la messagerie |
| `/patient/education` | PATIENT | patient | dashboard | education | |
| `/patient/emergency` | PATIENT | patient | `/patient/sos`, TermsGate | users | |
| `/patient/insurance` | PATIENT | patient | dashboard | insurance | |
| `/patient/maternity` | PATIENT | patient | dashboard, SyncActions | maternity | 🟠-4 |
| `/patient/notifications` | PATIENT | patient | dashboard | NotificationList | |
| `/patient/offline` | PATIENT | patient | OfflineBanner, OfflineMedicalLink | dmp, users, +1 | |
| `/patient/pharmacy` | PATIENT | patient | dashboard | pharmacy | |
| `/patient/prescriptions` | PATIENT | patient | dashboard, adherence | +1 | |
| `/patient/reminders` | PATIENT | patient | dashboard | +2 | |
| `/patient/results` | PATIENT | patient | dashboard | +1 (`/lab/orders`) | toujours vide en pratique (🔴-1) |
| `/patient/sos` | PATIENT | patient | BottomNav (FAB), dashboard, TermsGate | +3 | 🟡-3 |
| `/patient/teleconsult` | PATIENT | patient | dashboard (sans `?id`), RDV (`?id=`) | ConsultationRoom | 🟡-5 : la tuile du dashboard mène à une impasse |
| `/patient/triage` | PATIENT | patient | dashboard, maternity, offline | — (local) | |
| `/patient/vaccinations` | PATIENT | patient | dashboard, SyncActions | vaccinations | 🟠-4 |
| `/patient/vitals` | PATIENT | patient | `/patient/dmp` seulement | dmp | |
| `/pro` | MEDECIN | pro | BottomNav, `SPACE_PATH` | education, notifications, +2 | 🟡-9 |
| `/pro/agenda` | MEDECIN | pro | BottomNav, teleconsult | +5 | |
| `/pro/patient` | MEDECIN | pro | BottomNav | dmp | |
| `/pro/kyc` | MEDECIN | pro | BottomNav | KycDossier | |
| `/pro/prescribe` | MEDECIN | pro | FAB BottomNav, `/pro/patient` | +2 | 🟡-8 |
| `/pro/profile` | MEDECIN | pro | `ProHeader` (icône profil) | DoctorProfileCard, ProfileSettings | |
| `/pro/education` | MEDECIN | pro | tuile dashboard (masquée sur 403) | education | |
| `/pro/messages` | MEDECIN | pro | dashboard, patient, teleconsult | ChatRoom | |
| `/pro/notifications` | MEDECIN | pro | dashboard | NotificationList | |
| `/pro/referrals` | MEDECIN | pro | dashboard, patient | professionals, referrals | |
| `/pro/results` | MEDECIN | pro | dashboard | labResults | toujours vide en pratique (🔴-1) |
| `/pro/stats` | MEDECIN | pro | **seulement** un lien de `/pro/agenda:128`, affiché quand `!rights.startTeleconsultation` | +4 ; RevenuePanel, PaymentReceipt | 🟠-1 |
| `/pro/teleconsult` | MEDECIN | pro | agenda (`?id=`) | +1 ; ConsultationRoom | |
| `/pharmacie` | PHARMACIE | pharmacie | BottomNav | pharmacy | |
| `/pharmacie/stock` | PHARMACIE | pharmacie | BottomNav | pharmacy | 🟠-4 |
| `/pharmacie/history` | PHARMACIE | pharmacie | BottomNav | pharmacy | |
| `/pharmacie/kyc` | PHARMACIE | pharmacie | accueil, profil | KycDossier | |
| `/pharmacie/notifications` | PHARMACIE | pharmacie | accueil | SpaceNotifications | |
| `/pharmacie/profile` | PHARMACIE | pharmacie | BottomNav | ProfileSettings | |
| `/labo` | LABORATOIRE | labo | BottomNav | laboratory ; LaboratoryGate | pool toujours vide (🔴-1) |
| `/labo/orders` | LABORATOIRE | labo | BottomNav, accueil | laboratory ; LaboratoryGate | |
| `/labo/kyc` | LABORATOIRE | labo | LaboratoryGate, profil | laboratoryKyc, +2 | |
| `/labo/notifications` | LABORATOIRE | labo | accueil | SpaceNotifications | |
| `/labo/profile` | LABORATOIRE | labo | BottomNav | ProfileSettings | |
| `/diaspora` | DIASPORA | diaspora | BottomNav | beneficiaries, +1 | |
| `/diaspora/wallet` | DIASPORA | diaspora | BottomNav | +2 | paymentOutcome ✓ |
| `/diaspora/beneficiaries` | DIASPORA | diaspora | BottomNav | beneficiaries | 🟡-2 |
| `/diaspora/notifications` | DIASPORA | diaspora | accueil | SpaceNotifications | |
| `/diaspora/profile` | DIASPORA | diaspora | BottomNav | ProfileSettings | |
| `/asc` | ASC | asc | BottomNav | asc | 🟠-4 |
| `/asc/beneficiary/[id]` | ASC | asc | liste `/asc` | asc, professionals | 🟠-4 |
| `/asc/notifications` | ASC | asc | accueil | SpaceNotifications | |
| `/asc/profile` | ASC | asc | BottomNav | ProfileSettings | |
| `/admin` | ADMIN | admin | `ADMIN_NAV`, BottomNav | +3 | 🟠-3 |
| `/admin/users` | ADMIN | admin | `ADMIN_NAV` (`users:read`) | +2 | |
| `/admin/kyc` | ADMIN | admin | `ADMIN_NAV` (`kyc:review`) | adminKyc, +1 | |
| `/admin/finance` | ADMIN | admin | `ADMIN_NAV` (`finance:read`) | admins, finance ; FinanceOperations | |
| `/admin/ops` | ADMIN | admin | `ADMIN_NAV` | ops | |
| `/admin/audit` | ADMIN | admin | `ADMIN_NAV` | +1 | |
| `/admin/education` | ADMIN | admin | `ADMIN_NAV` | education | |
| `/admin/campaigns` | ADMIN | admin | `ADMIN_NAV` | campaigns | |
| `/admin/support` | ADMIN | admin | `ADMIN_NAV` | support, +1 | |
| `/admin/deletions` | ADMIN | admin | `ADMIN_NAV` (`users:read`) | +2 | |
| `/admin/integrations` | ADMIN | admin | `ADMIN_NAV` | integrations | |
| `/admin/admins` | ADMIN | admin | `ADMIN_NAV` (`admin:manage`) | admins | |
| `/admin/menu` | ADMIN | admin | FAB BottomNav mobile | admins | |
| `/admin/profile` | ADMIN | admin | `profileHref` de `/admin` et `/admin/kyc` seulement, OfflineBanner | ProfileSettings | 🟡-6 : absent des autres pages admin et du menu |

**Liens internes vers des chemins inexistants : aucun.** Tous les `href` et `router.push` du code applicatif (hors tests) pointent vers une page existante, y compris les liens portés par les notifications serveur (`/patient/appointments|dmp|prescriptions|results`, `/diaspora/wallet`, `/pro/stats`). **Aucune page n'est totalement orpheline** hors `/showcase` (voulu). Restent les accès conditionnels ou indirects signalés (🟠-1, 🟡-5, 🟡-6).

## 2. Appels morts (web → route absente)

**Aucun.** Les 194 sites d'appel correspondent à une route serveur de même méthode et de même chemin, y compris les 4 chemins dynamiques vérifiés à la main :
- `FinanceOperations.tsx:34` → `start|complete|cancel` ;
- `admin/users/page.tsx:105` → `suspend|activate` ;
- `admin/deletions/page.tsx:41` → `execute|reject` ;
- `pro/agenda/page.tsx:96` → `complete|no-show`.

Les noms de paramètres de requête contrôlés correspondent aux schémas zod : `/pharmacy/availability` (`q`, `lat`, `lng`), `/admin/users` (`q`, `role`, `status`), `/appointments/slots`. Les `pageSize` envoyés sont tous ≤ 100, le maximum de `packages/shared/src/schemas.ts:59`.

Notes :
- `queue.ts:31` pose `path: '/sync/receipts/verify'` sur les tickets sans corps. Ce chemin n'est jamais envoyé : `client.ts:332` appelle en réalité `GET /sync/receipts/:key`. Libellé trompeur, sans effet.
- Le WebSocket `GET /chat/ws` est appelé par `lib/realtime/chatSocket.ts:54`.

## 3. Routes serveur sans appelant web (orphelines) — liste complète

**Fonctionnelles, sans écran :**
1. 🔴 `POST /api/v1/lab/orders` (`laboratory.routes.ts:31`, MEDECIN) : prescription d'une analyse. Aucun appelant (voir 🔴-1).
2. 🟡 `POST /api/v1/reminders` (`reminders.routes.ts:39`) : rappel programmé, y compris par un médecin pour son patient. Aucun écran : le patient n'a que `GET /reminders` et `/reminders/medication` ; le médecin ne peut pas programmer de rappel.
3. 🟡 `GET /api/v1/appointments/:id` (`appointments.routes.ts:53`) : détail d'un RDV, non utilisé (les listes suffisent).
4. 🟡 `GET /api/v1/prescriptions/:id` (`prescriptions.routes.ts:39`) : détail d'une ordonnance, non utilisé.

**Techniques ou planifiées (orphelines par nature, normal) :**
- `GET /health`, `GET /ready` ;
- `POST /payments/webhook` (FedaPay), `POST /payments/reconcile` ;
- `POST /notifications/dispatch` ;
- `POST /reminders/generate`, `/appointments/reminders/generate`, `/vaccinations/reminders/generate`, `/maternity/reminders/generate` ;
- `POST /retention/purge`, `POST /sync/receipts/prune`.

Toutes les autres routes ont au moins un appelant. Contrôle complémentaire : aucune méthode exportée des clients `lib/api/*.ts` n'est inutilisée. Seule exception, la fonction utilitaire `expectedMask` (`lib/api/integrations.ts`), sans effet sur le câblage.

## 4. Constats

### 🔴

**🔴-1 — Le circuit laboratoire n'est jamais alimenté : aucun écran ne prescrit une analyse.**
- Fichiers : `apps/api/src/modules/laboratory/laboratory.routes.ts:31` (`POST /lab/orders`, MEDECIN). Le seul `tx.labOrder.create` du dépôt est dans `laboratory.service.ts:25`.
- Constat : aucune occurrence de `post('/lab/orders'` dans `apps/web/src` ; `/pro/prescribe` ne fait que `POST /prescriptions` (`app/pro/prescribe/page.tsx:68`).
- Scénario : un médecin veut demander une glycémie.
- Effet :
  - côté laboratoire, le pool (`/labo`, `GET /lab/orders/available`) et la file (`/labo/orders`) restent vides en permanence ;
  - côté médecin, `/pro/results` (interprétation) et, côté patient, `/patient/results` sont toujours vides ;
  - le rôle LABORATOIRE (habilitation L2, KYC complet) n'a aucun usage réel en recette.
  
  Seuls les tests d'API (`laboratory.*.test.ts`) créent des demandes. Même forme que les écarts D1/C1 : backend complet et testé, aucun écran.

### 🟠

**🟠-1 — Revenus et abonnement médecin (`/pro/stats`) quasi inaccessibles.**
- Fichiers :
  - `app/pro/layout.tsx:9-12` : la nav ne propose que accueil, agenda, patients et KYC ;
  - `app/pro/page.tsx:81-108` : aucune tuile stats ;
  - seul lien entrant : `app/pro/agenda/page.tsx:128`, affiché seulement si `!subscription?.rights.startTeleconsultation`.
- Scénario : un médecin PRO actif veut consulter ses revenus ou exporter le CSV (L7), ou renouveler (renouvellement manuel L6) avant l'échéance.
- Effet : aucun chemin de navigation. Il faut connaître l'URL, ou attendre l'expiration des droits pour voir le lien. Une notification serveur pointe bien vers `/pro/stats`, mais ne suffit pas.

**🟠-2 — Login : un compte verrouillé ou un code faux affiche « erreur » générique.**
- Fichiers :
  - `app/login/page.tsx:84-90` ne traduit que 409 et 422, tout le reste donne `auth.error` ;
  - côté serveur, `auth.service.ts:71` (429 « Trop de demandes de code ») et `:108` (429 « Compte temporairement verrouillé ») ; code invalide ou expiré = 401 générique ; rate-limit Fastify = 429.
- Scénario : cinq codes faux, puis l'utilisateur réessaie.
- Effet : il ne sait pas qu'il est verrouillé 30 min, recommence et ne distingue pas « code faux » de « réseau ». Le message métier n'est jamais affiché ; `apiErrorMessage` (`lib/api/errors.ts`) n'est pas utilisé ici.

**🟠-3 — Dashboard admin : validation KYC rapide qui échoue en silence.**
- Fichier : `app/admin/page.tsx:49`, `post('/kyc/submissions/${id}/review', { decision, notes: decision === 'REJECTED' ? 'Non conforme' : 'OK' }).catch(() => {})`.
- Scénario : approbation rapide d'une pharmacie ou d'un laboratoire dont les pièces ne sont pas toutes cochées. Le serveur répond 400 « Pièce d'identité et autorisation d'exercice vérifiées requises » (`kyc.service.ts:250-251`).
- Effet :
  - l'erreur est avalée, la liste se rafraîchit et rien n'indique le refus ;
  - de plus, le motif envoyé au demandeur est une chaîne française codée en dur (`'Non conforme'` / `'OK'`), hors i18n et sans saisie par l'admin.

**🟠-4 — Mutations sans `catch` : échecs muets et rejets de promesse non gérés.** Les blocs `try { await … } finally` ci-dessous n'ont pas de `catch` :

| Fichier:ligne | Action |
|---|---|
| `app/patient/maternity/page.tsx:39` | démarrer une grossesse (400 si une grossesse est déjà active ; `VaultLockedError` hors ligne sans coffre) |
| `app/patient/maternity/page.tsx:49` | cocher une CPN |
| `app/patient/maternity/page.tsx:56-60` | `end()` sans aucun `try` ; `/maternity/end` n'est pas en file, donc `OfflineError` hors ligne et le `ConfirmDialog` reste ouvert |
| `app/patient/vaccinations/page.tsx:58` | dose administrée |
| `app/patient/vaccinations/page.tsx:66-70` | suppression d'un sujet, sans `try` |
| `app/asc/page.tsx:31` | ajout d'un bénéficiaire (422 téléphone ou date) |
| `app/asc/beneficiary/[id]/page.tsx:51` | observation |
| `app/asc/beneficiary/[id]/page.tsx:69` | signalement à un médecin (403/404) |
| `app/pharmacie/stock/page.tsx:32` | enregistrement d'une ligne de stock |

Effet : aucun message, le bouton se réactive et l'utilisateur croit que l'action est passée, ou ne comprend pas l'échec. Le cas est grave pour le signalement ASC vers un médecin.

À noter : sur les routes en file (`POST /maternity`, `/vaccinations/*`), le retour `{ queued: true }` n'est signalé nulle part dans ces pages. La donnée « disparaît » jusqu'au rejeu.

**🟠-5 — Anneau de focus absent sur des `card-pagne` (WCAG 2.4.7).** Le balayage prescrit au §8 ne lit qu'une ligne et ne voit pas les balises écrites sur plusieurs lignes. Un scan multi-ligne trouve :
- **Boutons :**
  - `components/auth/HeaderLogout.tsx:33` (déconnexion, présent sur tous les en-têtes) ;
  - `components/pwa/PwaRegister.tsx:93` (bouton « Installer ») ;
  - une `<a>` critique, `app/patient/sos/page.tsx:167` (**repli SMS SOS**).
- **Liens `Link`/`a` (environ 28) :**
  - `components/auth/HeaderProfileLink.tsx:12` (tous les en-têtes) ;
  - `LaboratoryGate.tsx:25`, `OfflineMedicalLink.tsx:6`, `SpaceError.tsx:48` ;
  - `app/pro/page.tsx:81,88,94,100,107` ;
  - `app/pro/patient/page.tsx:129,136,144` ;
  - `app/patient/page.tsx:78`, `patient/doctors/page.tsx:129`, `patient/doctors/[id]/page.tsx:112`, `patient/sos/page.tsx:175`, `patient/dmp/page.tsx:81`, `patient/appointments/page.tsx:145` ;
  - `diaspora/page.tsx:43,65` ;
  - `pharmacie/page.tsx:99,102,105`, `pharmacie/history/page.tsx:29`, `pharmacie/stock/page.tsx:53` ;
  - `labo/page.tsx:126`, `labo/profile/page.tsx:18`.
  
  `AdminShell.tsx:143` et `AppShell.tsx:57` sont des liens d'évitement avec leur propre style de focus : acceptables.
- Effet : au clavier, aucun indicateur visible, car le `clip-path` rogne l'outline. Il manque `pagne-focus`.

### 🟡

1. **Messages d'erreur bruts.** Une vingtaine de sites utilisent `e instanceof Error ? e.message : t('auth.error')` au lieu de `apiErrorMessage`. Le texte affiché peut alors être une erreur navigateur anglaise (« Failed to fetch »), un 5xx (« Erreur interne du serveur ») ou un texte client codé en dur en français (« Connexion réseau requise pour cette action », « Action précédente à vérifier… », `client.ts:225`, `lib/api/*.ts`). Ces textes ne sont jamais traduits en EN/FON/YOR. Sites concernés :
   - `admin/integrations/page.tsx:107,120,134` ;
   - `labo/orders/page.tsx:45,58` ;
   - `patient/doctors/[id]/page.tsx:62`, `patient/profile/page.tsx:36`, `patient/insurance/page.tsx:56,77`, `patient/appointments/page.tsx:105` ;
   - `pharmacie/page.tsx:37` ;
   - `labo/page.tsx:150` (erreur `useApi` brute) ;
   - `lib/api/useApi.ts:29` (`'Erreur'` en dur).
2. **Refus métier masqués par un message générique.**
   - `pro/prescribe/page.tsx:73-76` : 403 relation de soin ou non vérifié → `submitError` générique ;
   - `pro/stats/page.tsx:58` : refus d'abonnement → `subscriptions.error` ;
   - `diaspora/wallet/page.tsx:70`, `diaspora/beneficiaries/page.tsx:67,110`, et `:90` qui n'affiche le message que pour un 400 ;
   - `pro/agenda/page.tsx:82,98,112` : clôture refusée (400 « RDV pas encore passé », 409) → `auth.error` ;
   - `pro/referrals/page.tsx:66,78` ;
   - `patient/vaccinations/page.tsx:48`.
3. **Clôture SOS sans retour.** `patient/sos/page.tsx:57` : un échec de `resolve` est avalé sans aucun message. Ne rien changer à l'affichage est voulu, mais l'utilisateur ne sait pas que sa clôture n'est pas partie.
4. **Téléconsultation : refus indistincts.** `ConsultationRoom.tsx:174` regroupe 400, 401, 403 et 404 sous `teleconsult.not_active`. Un refus de droits (médecin non vérifié, RDV non confirmé) est présenté comme « non active ».
5. **Tuile « Téléconsultation » du dashboard patient vers une impasse.** `app/patient/page.tsx:50` mène à `/patient/teleconsult` sans `?id` ; `ConsultationRoom.tsx:123` affiche alors `teleconsult.no_session`. L'accès réel passe par `/patient/appointments:145`.
6. **Accès indirects.**
   - Aucune entrée « Messagerie » côté patient : `/patient/chat` n'est atteint que depuis une fiche médecin ou une téléconsultation. Un message reçu d'un médecin reste accessible seulement par la notification.
   - `/admin/profile` n'est lié que depuis `/admin` et `/admin/kyc` ; il n'est ni dans `ADMIN_NAV` ni dans `/admin/menu`.
   - `/patient/vitals` n'est lié que depuis le DMP.
7. **SOS : file hors ligne correcte.** `POST /sos`, `/sos/:id/resolve`, `/payments`, `/wallet/topup`, `/subscriptions`, les consentements DMP et les transferts ne figurent pas dans `REPLAYABLE_ROUTES` (`packages/shared/src/sync.ts:6-15`). Ils ne sont jamais mis en file (`OfflineError` hors ligne) : point 4 conforme. `paymentOutcome` est utilisé pour les consultations (`patient/appointments:68`) et la recharge (`diaspora/wallet:49`) ; l'abonnement passe par un `subscriptionOutcome` dédié (`pro/stats:43`). Aucune mutation critique n'est différée.
8. **Sélecteur de patients de `/pro/prescribe` incomplet.** Il est construit sur les 100 RDV les plus lointains (`get('/appointments?pageSize=100')`, tri `scheduledAt desc`, `prescribe/page.tsx:37`). Un patient suivi de longue date peut en sortir. À confirmer selon le volume réel.
9. **Dashboards calculés sur les RDV les plus lointains.** Les deux listes sont triées `scheduledAt desc` :
   - patient, `app/patient/page.tsx:25` (`pageSize=5`) : le « prochain RDV » est calculé sur les 5 RDV les plus lointains ; avec plus de 5 RDV futurs, le plus proche peut manquer ;
   - médecin, `app/pro/page.tsx:26` (`pageSize=30`) : la file et les compteurs « à confirmer » ne voient pas les RDV proches si plus de 30 RDV sont planifiés plus loin.
   
   À confirmer.
10. **i18n.**
    - Clés et parité : 0 clé `t('…')` statique absente du FR ; parité FR/EN complète (1 156 / 1 156 clés). Les clés dynamiques contrôlées contre les enums Prisma (statuts RDV, ordonnance, labo, KYC, rôle, référencement, stock, utilisateur, mouvements wallet, catégories, types de dossier) sont toutes présentes.
    - Chaînes visibles en dur : `'Non conforme'`/`'OK'` (`admin/page.tsx:49`, envoyées au demandeur) ; `aria-label="Audio Fɔ̀ngbè"` (`onboarding/page.tsx:43`) ; libellés « Redis » et « FedaPay » (`admin/ops/page.tsx:43,46`, noms propres acceptables) ; messages d'erreur client du point 1.
11. **Design system.**
    - 0 `window.confirm`. Le `confirm(a.id)` de `pro/page.tsx:132` est une fonction locale.
    - `<Loading>` n'est jamais utilisé sur une liste : les usages restants sont un détail, un formulaire, une carte de métriques ou un `Suspense` (`admin/page.tsx:71`, `admin/kyc:145`, `labo/kyc:58`, `patient/doctors/[id]:72`, `patient/emergency:95`, `patient/page.tsx:71`, `ChatRoom:195`, `KycDossier:124`).
12. **Libellé trompeur sans effet.** `lib/offline/queue.ts:31` : chemin `/sync/receipts/verify` inexistant côté serveur (voir §2).
