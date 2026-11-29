# Revue fonctionnelle C — RDV, téléconsultation, chat, professionnels, abonnements, paiements, wallet, bénéficiaires

Base : `main` `dbf8342`, lecture seule. Chemins relatifs à `apps/api/src/modules/` (API) et `apps/web/src/` (web), sauf mention contraire.
Légende Test : « oui » = un test d'API exerce la route (recherche par URL dans `*.test.ts`) ; « ? » = non trouvé par recherche, à confirmer.
§5 : les constats sur la logique de paiement sont **signalés seulement**, sans proposition de réécriture.

**45 routes revues** (appointments 11, consultations 5, chat 6, professionals 7, subscriptions 5, payments 4, wallet 2, beneficiaries 5).

Gardes communes : `app.authenticate` relit statut et rôle courants à chaque requête (401 si suspendu) ; erreurs normalisées `{code,message}` via `lib/errors.ts` ; zod → 422 via `zParse`.

---

## 1. Tableaux par module

### appointments (`/api/v1/appointments`, `appointments/appointments.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/appointments` | auth + PATIENT | doctorId cuid, type, date future | patient courant | aucun | `components/patient/BookingModal.tsx:87` | oui | Verrou `FOR UPDATE` médecin + chevauchement dans la même tx READ COMMITTED (service:45-73), conforme §8. **Médecin ni vérifié ni actif contrôlé** (service:49-52). Aucune borne horaire ni alignement sur les créneaux. |
| GET | `/api/v1/appointments` | auth (patient ou médecin, sinon 403) | pagination, status | par patientId / doctorId | — | `lib/api/appointments.ts:28`, `app/pro/page.tsx:26`, `app/patient/page.tsx:25`, `app/pro/prescribe/page.tsx:37` | oui | Expose `fee`, `paymentStatus`, `paymentId`, `consultationId`. |
| GET | `/api/v1/appointments/agenda` | auth + MEDECIN | from/to dates | doctorId courant | — | `app/pro/agenda/page.tsx:65` | oui | Plage non bornée. |
| GET | `/api/v1/appointments/slots` | auth | doctorId, AAAA-MM-JJ | médecin vérifié + actif | — | `BookingModal.tsx:77` | oui | Aucune info patient. |
| GET | `/api/v1/appointments/:id` | auth | cuid | participant, sinon **403** | — | aucun | ? | Route orpheline. Renvoie la ligne brute : triage, cancelReason, `doctor.userId`, `patient.userId` (service:160-173). |
| POST | `/api/v1/appointments/:id/confirm` | auth + MEDECIN | cuid | médecin du RDV | aucun | `app/pro/page.tsx:52` | oui | `updateMany` gardé PENDING (service:182). Pas de contrôle « médecin vérifié ». |
| POST | `/api/v1/appointments/:id/cancel` | auth (participant) | reason 1-500 | participant actif relu `FOR SHARE` | PAYMENT_REFUND via refundWithin (médecin) | patient seulement : `lib/api/appointments.ts:30` | oui | Transition gardée `notIn CANCELLED/COMPLETED` (service:205) : **NO_SHOW reste annulable**. Remboursement seulement si annulation par le médecin. **Aucun écran médecin.** |
| POST | `/api/v1/appointments/:id/complete` | auth + MEDECIN | cuid | médecin du RDV | aucun | `app/pro/agenda/page.tsx:96` | oui | `updateMany` gardé CONFIRMED après l'heure (service:284-298). Ne vérifie pas le type (une téléconsultation non démarrée peut passer COMPLETED). |
| POST | `/api/v1/appointments/:id/no-show` | auth + MEDECIN | cuid | médecin du RDV | aucun | `agenda/page.tsx:96` | oui | Idem. |
| POST | `/api/v1/appointments/:id/triage` | auth + MEDECIN | level enum, note ≤1000 | médecin du RDV | aucun | `agenda/page.tsx:111` | oui | `update` non gardé, quel que soit le statut (service:238). Note visible du patient par GET /:id. |
| POST | `/api/v1/appointments/reminders/generate` | x-service-token | — | — | log | cron | oui | Lecture puis `update` non conditionnel (service:136-151) : deux exécutions concurrentes peuvent doubler un rappel. |

### consultations (`/api/v1/consultations`, `consultations/consultations.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/consultations/:id/session` | auth | cuid | participant (403) + `assertActive` | — | `components/consult/ConsultationRoom.tsx:164` | ? | Sans jeton, conforme L5. 400 après 4 h, y compris en mode CHAT (service:88-89). |
| POST | `/api/v1/consultations` | auth + MEDECIN | appointmentId cuid | médecin du RDV, vérifié, PRO courant (`requireProWithin`), sous verrou RDV | aucun (notif CONSULTATION_START) | `app/pro/agenda/page.tsx:76` | oui | Daily hors tx puis relecture (B5) ; conforme. **Aucun contrôle d'heure** du RDV (service:94-113). Sans Daily configuré, la consultation est créée sans salle (`provider: UNAVAILABLE`). |
| POST | `/api/v1/consultations/:id/join` | auth | cuid | participant actif, médecin vérifié, ACTIVE/CONFIRMED, < 4 h | — | `ConsultationRoom.tsx:125` | oui | Seul émetteur du jeton ; relecture après l'appel réseau. Conforme L5. |
| POST | `/api/v1/consultations/:id/downgrade` | auth | cuid | participant actif | — | `ConsultationRoom.tsx:89` | oui | CAS monotone (service:183-195). |
| POST | `/api/v1/consultations/:id/end` | auth + MEDECIN | `strictObject({report?})` | médecin du RDV | DMP via `createRecord` | `app/pro/teleconsult/page.tsx:32` | oui | Compte rendu écrit avant la clôture. Deux clôtures simultanées avec `report` créent **deux entrées DMP**, l'une renvoyant 400 (service:210-223). RDV CONFIRMED → COMPLETED sans alternative NO_SHOW. |

### chat (`/api/v1/chat`, `chat/chat.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET (WS) | `/api/v1/chat/ws` | JWT en query + `currentAccessUser`, rôle PATIENT/MEDECIN | — | fan-out par userId | — | `lib/realtime/chatSocket.ts:54` | oui | Fermeture à l'expiration du JWT. Conforme §8. |
| GET | `/api/v1/chat/threads` | auth + PATIENT/MEDECIN | — | fils de l'acteur | — | `lib/api/chat.ts:34` | oui | — |
| POST | `/api/v1/chat/threads` | auth + PATIENT/MEDECIN | counterpartId cuid | médecin : `assertCareRelationship` pour un nouveau fil ; patient : n'importe quel Doctor | — | `lib/api/chat.ts:37` | oui | Côté patient, **aucun filtre vérifié/actif** sur le médecin (service:116). |
| GET | `/api/v1/chat/threads/:id/messages` | auth + PATIENT/MEDECIN | page, pageSize ≤100 (défaut 50) | participant (403) | — | `lib/api/chat.ts:38` | oui | Tri **ascendant** (service:188) ; le client n'envoie ni page ni pageSize. |
| POST | `/api/v1/chat/threads/:id/messages` | auth + PATIENT/MEDECIN + `mutateOnce` (L3) | body 1-4000 | participant revalidé dans la tx | — | `lib/api/chat.ts:41` | oui | Chiffré au repos, hint après commit. Pas de contrôle « médecin encore vérifié » sur un fil existant. |
| POST | `/api/v1/chat/threads/:id/read` | auth + PATIENT/MEDECIN + `mutateOnce` | cuid | participant | — | `lib/api/chat.ts:42` | oui | Marque lus aussi les messages non chargés (au-delà des 50). |

### professionals (`/api/v1/professionals`, `professionals/professionals.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/professionals/me/revenue` | auth + MEDECIN ; service : actif, vérifié, PRO (`finance.service.ts:24-28`) | periodSchema | médecin courant | — | `components/pro/RevenuePanel.tsx:24` | oui | Conforme L7. |
| GET | `/api/v1/professionals/me/revenue/export` | idem | idem | idem | à confirmer | `RevenuePanel.tsx:30` | oui | CSV non fiscal. |
| GET | `/api/v1/professionals` | auth | pagination, q, speciality, lang | `verifiedAt` non nul uniquement | — | `lib/api/professionals.ts:79` | oui | **Statut du compte non filtré** (routes:59) : les médecins suspendus restent listés (cache 60 s). |
| GET | `/api/v1/professionals/:id` | auth | cuid | toute fiche, vérifiée ou non | — | `lib/api/professionals.ts:81` | oui | `canReview` calculé. |
| GET | `/api/v1/professionals/:id/reviews` | auth | cuid | public authentifié | — | `lib/api/professionals.ts:82` | oui | Expose le prénom du patient auteur à tout compte authentifié (`professionals.reviews.ts:53,63`). |
| POST | `/api/v1/professionals/:id/reviews` | auth + PATIENT | rating 1-5, comment ≤1000 | RDV COMPLETED avec ce médecin | — | `lib/api/professionals.ts:84` | oui | Upsert d'un avis par couple. |
| PATCH | `/api/v1/professionals/me` | auth + MEDECIN | speciality, slotDuration 5-120, consultFee ≥0, bio | sa fiche | **aucun** | `lib/api/professionals.ts:71` (`DoctorProfileCard`) | oui | `consultFee` (montant autoritatif) : ni borne haute, ni audit ; 0 accepté (routes:33). |

### subscriptions (`/api/v1/subscriptions`, `subscriptions/subscriptions.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/subscriptions/catalog` | auth + MEDECIN | — | — | — | `app/pro/stats/page.tsx:30` | oui | STARTER/CLINIC désactivés. |
| GET | `/api/v1/subscriptions/me` | auth + MEDECIN | — | médecin courant | — | `stats/page.tsx:30`, `agenda/page.tsx:45` | oui | PRO déduit des seules commandes payées, conforme L6 (service:42-65). |
| GET | `/api/v1/subscriptions/history` | auth + MEDECIN | — | médecin courant | — | `stats/page.tsx:30` | oui | — |
| GET | `/api/v1/subscriptions/:id/checkout` | auth + MEDECIN + vérifié | cuid | commande du médecin (404) | — | `stats/page.tsx:51` | oui | Lien déchiffré seulement si en attente. |
| POST | `/api/v1/subscriptions` | auth + MEDECIN ; tx : actif + vérifié | strict : plan, method, requestId uuid | médecin, verrous users+doctors | PAYMENT_CONFIRMED à la confirmation ; rien à la commande ni à l'arrêt FREE | `stats/page.tsx:52,55` | oui | WALLET refusé (A8). Prix serveur. §5 (signalé) : appel FedaPay **dans** la transaction qui tient les verrous jusqu'à 25 s (service:109-131), un choix documenté. `plan: FREE` (`cancel`) ne vérifie pas le statut vérifié et n'est pas audité. |

### payments (`/api/v1/payments`, `payments/payments.routes.ts`) — §5

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/payments/:id/receipt` | auth | cuid | `userId` = payeur (404) | — | `components/ui/PaymentReceipt.tsx:13` | oui | 409 si non confirmé. |
| POST | `/api/v1/payments` | auth (**tout rôle**) | type, method, amount int>0 optionnel, appointmentId | CONSULTATION : RDV du patient, montant = tarif médecin, revérifié sous verrou | PAYMENT_CONFIRMED (WALLET) ; rien à l'initiation opérateur | `app/patient/appointments/page.tsx:63` | oui | **Types `PHARMACY`/`LAB_TEST` : montant libre, rattachés à rien** (service:213-222). RDV NO_SHOW payable (service:185). Pas de clé d'idempotence côté opérateur. |
| POST | `/api/v1/payments/webhook` | HMAC `t=,s=` (secret résolu) | corps brut | — | AUTH_FAIL / PAYMENT_CONFIRMED / LATE_APPROVAL | FedaPay | oui | Transition conditionnelle et crédit dans la même tx (service:62-79). Conforme §8. |
| POST | `/api/v1/payments/reconcile` | x-service-token | — | — | via applyPaymentStatus | cron | oui | 500 `RECONCILE_PARTIAL_FAILURE` si échec partiel (B2). |

### wallet (`/api/v1/wallet`, `wallet/wallet.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/wallet` | auth (**tout rôle**) | — | portefeuille propre | — | `app/diaspora/page.tsx:23`, `app/diaspora/wallet/page.tsx:27` | oui | Crée un portefeuille pour tout rôle (admin, médecin…) (service:14-18). **Aucun écran patient.** |
| POST | `/api/v1/wallet/topup` | auth (tout rôle) | amountEur > 0 sans borne, method | payeur | via webhook | `app/diaspora/wallet/page.tsx:45` | oui | Méthode figée VISA_MC côté web. Pas d'idempotence (§5, signalé). |

### beneficiaries (`/api/v1/beneficiaries`, `beneficiaries/beneficiaries.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/beneficiaries` | auth + DIASPORA | — | ownerId | — | `lib/api/beneficiaries.ts:44` | oui | `canReceive` booléen seul (§4 OK). |
| POST | `/api/v1/beneficiaries` | auth + DIASPORA | name, phone, langues, notes | ownerId | — | `beneficiaries.ts:45` | oui | — |
| PATCH | `/api/v1/beneficiaries/:id` | auth + DIASPORA | idem | 404 si autrui | — | `beneficiaries.ts:46` | oui | Contrôle puis `update` séparés : fenêtre minime. |
| DELETE | `/api/v1/beneficiaries/:id` | auth + DIASPORA | cuid | 404 si autrui | — | `beneficiaries.ts:47` | oui | — |
| POST | `/api/v1/beneficiaries/:id/send` | auth + DIASPORA | amount int > 0 | carnet de l'appelant (404) ; destinataire = **n'importe quel compte ACTIF** ayant ce numéro | WALLET_TRANSFER (méta id + montant), **hors tx** | `beneficiaries.ts:51` | oui | Débit et crédit atomiques (wallet.service:184-191). Notification et audit écrits après coup ; aucune idempotence. |

---

## 2. Constats

Aucun constat classé 🔴 : rien ne casse un parcours de base à coup sûr ni n'expose de données de santé. Plusieurs 🟠 bloquent toutefois des parcours réels du pilote.

### 🟠 Majeurs

**M1. Le médecin n'a aucun écran pour annuler ou refuser un RDV, donc aucun remboursement automatique ne peut être déclenché.**
- Où : `POST /appointments/:id/cancel` n'est appelé que côté patient (`lib/api/appointments.ts:30`, seul usage dans `app/patient/appointments/page.tsx:99`). `app/pro/page.tsx` ne propose que « confirmer » (l.52) ; `app/pro/agenda/page.tsx` propose démarrer, clôturer et trier, sans annulation.
- Scénario : un médecin ne peut pas honorer un RDV déjà payé.
- Effet : le remboursement (`appointments.service.ts:212-214`), déclencheur prévu au §8 « Remboursement », est inatteignable depuis l'interface. Une demande PENDING ne peut être ni refusée ni expirer ; elle reste « En attente » à vie.

**M2. Un RDV confirmé et passé ne se clôture que le jour même.**
- Où : l'agenda ne charge que la fenêtre d'aujourd'hui 00:00 à J+7 (`agenda/page.tsx:57-66`) ; le tableau de bord ne propose que la confirmation.
- Scénario : un RDV d'hier reste CONFIRMED et n'est plus affiché nulle part avec « Vu / Absent ».
- Effet : pas d'avis patient possible (`professionals.reviews.ts:17` exige COMPLETED) et revenu non éligible au reversement (`finance.service.ts:112` exige `a.status = 'COMPLETED'`).

**M3. La téléconsultation n'a pas d'issue « absent », et un démarrage anticipé consomme le RDV.**
- Où : `lockStartable` ne contrôle pas l'heure du RDV (`consultations.service.ts:94-113`) ; le bouton s'affiche dès que le RDV est confirmé (`agenda/page.tsx:136`).
- Scénario : une seule consultation est autorisée par RDV (l.110) et elle expire au bout de 4 h. Le seul moyen d'en sortir est `/end`, qui passe le RDV en COMPLETED (l.225). `closeVisit` refuse tant que la consultation est active (`appointments.service.ts:293`).
- Effet :
  - un patient absent est enregistré comme vu ;
  - une salle ouverte par erreur plusieurs jours avant le RDV le rend inutilisable, sauf à le « terminer ».

**M4. La téléconsultation est proposée au patient chez un médecin FREE, qui ne peut pas la démarrer.**
- Où : `BookingModal.tsx:212` offre les deux types de RDV pour tout médecin ; `book` n'en contrôle aucun.
- Scénario : le démarrage exige PRO (`requireProWithin`, `consultations.service.ts:111`).
- Effet : le patient réserve et peut même payer (paiement accepté sur un RDV PENDING ou CONFIRMED) une téléconsultation impossible à tenir. Le médecin ne peut alors que la marquer « Vu » (`closeVisit` ne vérifie pas le type), ce qui est un état trompeur.

**M5. Les médecins suspendus restent dans l'annuaire, et la réservation ne vérifie ni l'habilitation ni le statut.**
- Où : `professionals.routes.ts:59` ne filtre que `verifiedAt` ; la suspension ne remet pas `verifiedAt` à NULL (`admin.users.routes.ts:68`, aucune écriture de `verifiedAt` à null sur ce chemin). `book` verrouille le médecin par son seul id (`appointments.service.ts:49-52`).
- Effet :
  - un patient voit un médecin suspendu (les créneaux répondent 404, car `slots` filtre `ACTIVE`) ;
  - par l'API, il peut réserver chez un médecin non vérifié ou suspendu. Le RDV reste PENDING, mais il est **payable** : `payableAppointment` ne vérifie pas le médecin (`payments.service.ts:179-188`).
- Même lacune pour un fil de chat ouvert par un patient vers un médecin non vérifié (`chat.service.ts:116`).

**M6. Le RDV est verrouillé à vie après un paiement opérateur échoué ou abandonné (§5, signalé).**
- Où : `payableAppointment` refuse tout RDV ayant un paiement, quel que soit son statut (`payments.service.ts:186`) ; `Payment.appointmentId` est unique.
- Scénario : la page FedaPay est fermée, ou le paiement est FAILED/CANCELLED après réconciliation. Le lien de paiement de consultation n'est pas conservé (contrairement à l'abonnement : `subscriptionOrder.checkoutUrl`).
- Effet : le patient voit « échoué » ou « en attente » sans aucune action possible (`appointments/page.tsx:124-125`). Il ne peut ni reprendre le paiement ni payer autrement. C'est l'aggravant déjà décrit au §8 (D2), toujours actif pour les paiements opérateur. Décision §5 requise.

**M7. L'annulation par le patient d'un RDV payé n'est ni remboursée ni signalée.**
- Où : remboursement seulement si `appt.doctor.userId === user.sub` (`appointments.service.ts:212`) ; l'écran patient propose « Annuler » sur un RDV payé sans avertissement (`appointments/page.tsx:120,149-172`).
- Effet :
  - l'argent est capturé et n'est remboursé que par une action manuelle de l'admin ;
  - le médecin ne le perçoit pas non plus (le reversement exige un RDV COMPLETED) ;
  - le patient n'est pas informé.
- La règle elle-même (déclencheurs = admin ou médecin) est documentée : c'est l'absence d'information du patient et de parcours qui fait défaut. À arbitrer par le porteur.

**M8. Les types de paiement `PHARMACY` et `LAB_TEST` acceptent un montant libre et ne sont rattachés à rien (§5, signalé).**
- Où : `initiate` n'impose un montant serveur que pour CONSULTATION (`payments.service.ts:213-222`), et ne restreint pas le rôle (`payments.routes.ts:47`).
- Scénario : `POST /payments {type:'PHARMACY', method:'WALLET', amount:N}` débite le portefeuille et crée un Payment COMPLETED rattaché à aucune ordonnance ni pharmacie. `captureWithin` l'ignore (`finance.effects.ts:15`). Le test `finance.test.ts:63` utilise d'ailleurs ce chemin comme fixture.
- Effet : on retrouve le défaut de l'ancienne `POST /wallet/pay` (§8 E2) : l'argent quitte le solde et n'arrive nulle part. En méthode opérateur, une transaction FedaPay réelle est créée à montant libre. Aucun écran ne l'utilise (la clé i18n `prescriptions.pay` est morte).

**M9. Le patient ne voit jamais son portefeuille.**
- Où : aucun appel `GET /wallet` dans `app/patient` (recherche vide). Le seul usage du solde est l'option « Wallet 🇫🇷 » au moment de payer (`appointments/page.tsx:26`).
- Scénario : le proche reçoit « X vous a envoyé N XOF pour vos soins » (`beneficiaries.service.ts:116-119`).
- Effet : il ne peut consulter ni son solde ni l'historique (TRANSFER_IN, REFUND_IN). Seul un échec « Solde insuffisant » lui en apprend quelque chose.

**M10. La messagerie n'affiche que les 50 premiers messages d'un fil.**
- Où : l'API trie par ordre ascendant avec `pageSize` à 50 par défaut (`chat.routes.ts:20`, `chat.service.ts:186-190`). Le client n'envoie aucune pagination et remplace la liste (`components/chat/ChatRoom.tsx:86-88`).
- Effet :
  - au-delà de 50 messages, les nouveaux n'apparaissent plus après rechargement ou rafraîchissement temps réel ;
  - `markRead` les marque pourtant lus (`chat.service.ts:240`), donc le correspondant ne voit pas de non-lus.
- Pour un suivi patient-médecin, c'est une perte silencieuse d'information clinique.

**M11. L'envoi d'argent à un proche n'a ni idempotence ni audit atomique, et le destinataire peut avoir n'importe quel rôle.**
- Où : `sendMoney` résout `user.findFirst({phone, status:'ACTIVE'})` sans filtre de rôle (`beneficiaries.service.ts:148-151`). La notification et l'audit `WALLET_TRANSFER` sont écrits **après** la transaction de transfert (l.160-172). La route n'a pas de `requestId` (`beneficiaries.routes.ts:24,50`).
- Effet :
  - un échec réseau ou un 500 après le commit, puis un nouvel essai, produit un second transfert ;
  - un transfert peut exister sans audit ;
  - un numéro appartenant à un médecin, une pharmacie ou un admin reçoit des fonds qu'il ne peut pas dépenser (seul `initiate` CONSULTATION côté patient consomme le portefeuille).
- Hors §5 (mouvement interne), à confirmer avec le porteur.

### 🟡 Mineurs

1. **Messages d'erreur génériques à la place du refus précis** (contraire à la règle `apiErrorMessage`, `lib/api/errors.ts`) :
   - `agenda/page.tsx:82-84` : démarrage (403 PRO requis, 400 non confirmé, 502 Daily) ;
   - `agenda/page.tsx:98-99` : clôture ;
   - `stats/page.tsx:59` : abonnement (403 non vérifié, 409 déjà en attente, 502 FedaPay non configuré) ;
   - `appointments/page.tsx:88` : n'affiche le message serveur que pour un 400 ;
   - `wallet/page.tsx:73` ;
   - `beneficiaries/page.tsx:90`.
2. **Médecin non vérifié** : il voit « Payer » sur `/pro/stats` et reçoit une erreur générique (`subscriptions.service.ts:113`).
3. **Transitions incomplètes du RDV** :
   - NO_SHOW peut être annulé, et une annulation médecin d'un NO_SHOW payé le rembourse (`appointments.service.ts:206`) ;
   - un RDV NO_SHOW reste payable par l'API (`payments.service.ts:185`).
4. **`setTriage`** : `update` non gardé, sur tout statut (`appointments.service.ts:238`). La note interne du médecin est renvoyée au patient par `GET /appointments/:id` (route orpheline, l.171-173). Cette route renvoie aussi les `userId` des deux parties et répond 403 au lieu de 404 aux non-participants.
5. **Tarif du médecin (`PATCH /professionals/me`)** :
   - aucun audit d'un changement de tarif (montant autoritatif §5) ;
   - pas de borne haute ;
   - un tarif à 0 affiche « Payer · 0 XOF », qui échoue en 400 « Montant invalide » (`payments.service.ts:222`) ;
   - le patient paie le tarif courant, pas celui affiché à la réservation.
6. **Durée de créneau** : un changement de `slotDuration` modifie rétroactivement le calcul de chevauchement des RDV existants (`appointments.service.ts:66`).
7. **Rappels de RDV** : lecture puis `update` non conditionnel (`appointments.service.ts:136-151`), doublon possible si le cron chevauche.
8. **Double clôture de téléconsultation** avec compte rendu : deux entrées DMP (`consultations.service.ts:210-223`).
9. **Salle sans Daily** (`provider UNAVAILABLE`) : la consultation est créée et consomme l'unique démarrage du RDV (`consultations.service.ts:138`) ; seule la clôture (donc COMPLETED) permet d'en sortir.
10. **Bouton « messagerie » de la salle** : il renvoie à la liste générale (`/pro/messages`, `ConsultationRoom.tsx:243`), pas au fil du correspondant.
11. **Avis publics** : le prénom du patient auteur est exposé à tout compte authentifié (`professionals.reviews.ts:63`). Combiné à la spécialité, cela peut suggérer une pathologie (§4, minimisation) : à arbitrer.
12. **Portefeuilles de tout rôle** : `GET /wallet` en crée un pour tout rôle (admin, médecin…) et `POST /wallet/topup` est ouvert à tous les rôles, sans borne haute de montant (`wallet.routes.ts:19,26-35`).
13. **Envoi d'argent** : le message de succès affiche le montant saisi alors que `Math.trunc` est envoyé (`beneficiaries/page.tsx:82-83`).
14. **Écran recharge** : la branche « queued » est morte (`/wallet/topup` est en NEVER_QUEUE, `lib/api/client.offline.test.ts:23`) ; le message « ✓ recharge initiée » sans lien laisse croire à une action (`wallet/page.tsx:69`).
15. **Abonnement** : l'arrêt `plan: FREE` et la création de commande ne sont pas audités ; seule la confirmation l'est (PAYMENT_CONFIRMED).
16. **Réservation** : aucun plafond de demandes PENDING par patient (encombrement de l'agenda) ; aucune borne horaire serveur (8 h–17 h seulement côté `freeSlots`).
17. **Tests non trouvés** par recherche d'URL : `GET /appointments/:id`, `GET /consultations/:id/session`. À confirmer.

### Points conformes vérifiés

- Verrou de réservation `FOR UPDATE` dans la transaction READ COMMITTED.
- Transitions gardées : `confirm`, `cancel`, `closeVisit`, `downgrade`, `end`, webhook, `refund`.
- Débit du portefeuille conditionnel (garde unique).
- Montant de consultation imposé par le serveur.
- WALLET refusé pour l'abonnement.
- `join` seul émetteur du jeton, relecture après l'appel réseau.
- Daily hors transaction (B5).
- Compte rendu DMP avant clôture, `strictObject`.
- Chat en L3 (`mutateOnce`), WebSocket fermé à l'expiration.
- `canReceive` booléen seul.
- Redirection `paymentOutcome` et libellés `paymentStatusView`.
