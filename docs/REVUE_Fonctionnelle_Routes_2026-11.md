# Revue fonctionnelle complète — routes et pages (29 novembre 2026)

> Base : `main` `dbf8342` (code identique à la candidate préprod `0c2a4017…`, seuls des documents diffèrent).
> Méthode : six relectures indépendantes en **lecture seule**, une par groupe de modules, sur la même grille
> (garde d'accès, validation, cloisonnement, audit, appelant web, test, comportement réel face à l'écran), puis
> **contre-vérification dans le code** des constats 🔴 et 🟠 principaux (colonne « Vérifié »). Aucun code modifié.
> Rapports détaillés (tableau de chaque route, puis constats avec fichier:ligne) :
> `docs/revue/fonctionnelle-2026-11-29/A.md` à `F.md`.

## 1. Périmètre et bilan

| Lot | Modules | Routes | 🔴 | 🟠 |
|---|---|---:|---:|---:|
| A | auth, users, health, retention, sync, notifications, sos, insurance | 29 | 1 | 5 |
| B | dmp, prescriptions, laboratory, pharmacy, referrals, kyc | 47 | 2 | 3 |
| C | appointments, consultations, chat, professionals, subscriptions, payments, wallet, beneficiaries | 45 | 0 | 11 |
| D | admin (dashboard, audit, users, admins, support, finance, ops, deletions, campaigns, integrations) | 43 | 0 | 7 |
| E | adherence, reminders, vaccinations, maternity, education, asc (+ crontabs) | 32 | 0 | 6 |
| F | 76 pages web, 194 appels API, câblage, i18n, design system | — | 1 | 5 |

**195 routes** (194 REST + 1 WebSocket), **76 pages**. Les doublons entre lots sont fusionnés ci-dessous.

**Ce qui tient** (constaté par les six relectures) :
- aucun appel web vers une route absente, aucun lien interne vers une page inexistante ;
- gardes de rôle et de scope présentes partout, admin suspendu refusé, aucune donnée médicale ni secret côté admin ;
- cloisonnement 404 sur la ressource d'autrui (vaccination, CPN, ASC, RDV, wallet…), frontière DMP respectée (ASC, admin) ;
- verrou de réservation, transitions gardées des paiements et du wallet, montant de consultation imposé par le serveur,
  invariants Daily L5 ;
- file hors ligne conforme (SOS, paiements, consentements, transferts jamais mis en file) ;
- i18n : parité FR/EN complète (1 156 clés), aucune clé `t()` manquante ;
- chaque route d'auth, users, sos, notifications… a au moins un test.

## 2. Constats 🔴 bloquants

| # | Constat | Vérifié | Effet |
|---|---|---|---|
| R1 | **SOS impossible sans géolocalisation.** Le web envoie `{}` quand la position est refusée ou indisponible (`app/patient/sos/page.tsx:72`) ; l'API exige latitude/longitude (`geoPointSchema`, `sos.routes.ts:28`) → 422. Aucune alerte, aucun SMS au contact, aucun audit `SOS_ALERT`. Le repli SMS vise `NEXT_PUBLIC_SOS_NUMBER`, vide dans les modèles `.env`. | ✅ | Un patient qui refuse le GPS (ou en intérieur) ne peut pas lancer d'alerte. |
| R2 | **Valeurs critiques de laboratoire mal détectées.** `laboratory.rules.ts:12-19` ne reconnaît que des clés anglaises exactes (`glucose`, `creatinine` en mg/L…) ; l'écran `/labo` guide vers des clés françaises (`glycemie`) et la créatinine en µmol/L (`labo/page.tsx:25-38`). | ✅ | Hypoglycémie saisie « glycemie » jamais alertée ; créatinine normale en µmol/L → fausse alerte critique (SMS + push). |
| R3 | **Résultats et interprétations de labo stockés en clair** (`LabResult.values`, `interpretation`, `schema.prisma:857-871`), alors que le DMP est chiffré (`encryptedData`). À confirmer pour les lignes d'ordonnance et `Referral.reason`. | ✅ (LabResult) | Écart §4 « données de santé chiffrées au repos ». |
| R4 | **Aucun écran ne prescrit une analyse.** `POST /lab/orders` (`laboratory.routes.ts:31`) n'a aucun appelant ; `/pro/prescribe` ne crée que des ordonnances. | ✅ | Toute la chaîne labo (`/labo`, `/pro/results`, `/patient/results`) reste vide ; le rôle laboratoire n'a pas d'usage réel. |

## 3. Constats 🟠 majeurs

### Parcours patient / médecin (RDV, téléconsultation, paiements — lot C)
| # | Constat | Vérifié |
|---|---|---|
| M1 | Le médecin ne peut ni annuler ni refuser un RDV (annulation côté patient seulement, `lib/api/appointments.ts:29`) ; le remboursement sur annulation médecin est inatteignable. | ✅ |
| M2 | Un RDV passé ne se clôture que le jour même : l'agenda ne couvre qu'aujourd'hui → J+7 (`pro/agenda/page.tsx:57-66`) ; avis et reversement bloqués. | rapporté |
| M3 | Téléconsultation : démarrage sans contrôle d'horaire, un seul démarrage par RDV, pas d'issue « absent » (`/end` marque terminé). | rapporté |
| M4 | La téléconsultation est proposée à la réservation pour tout médecin (`BookingModal.tsx:212`), alors que le démarrage exige PRO : un patient peut réserver et payer une consultation impossible. | ✅ |
| M5 | Annuaire, réservation, paiement et ouverture de chat ne contrôlent pas le statut courant du médecin (suspendu visible et réservable). | ✅ (réservation) |
| M6 | §5 — tout paiement existant bloque le RDV, même FAILED/CANCELLED (`payments.service.ts:186`) : un paiement Mobile Money abandonné verrouille le RDV à vie. | ✅ |
| M7 | Annulation par le patient d'un RDV payé : ni remboursement ni information. | rapporté (règle documentée, information à arbitrer) |
| M8 | §5 — types `PHARMACY`/`LAB_TEST` : montant libre, rattaché à rien ; en portefeuille, débit sans bénéficiaire (même défaut que l'ex-`/wallet/pay`). | ✅ |
| M9 | Aucun écran portefeuille côté patient, qui reçoit pourtant « argent reçu pour vos soins ». | rapporté |
| M10 | Messagerie limitée aux 50 premiers messages d'un fil, sans pagination ; les suivants n'apparaissent plus. | rapporté |
| M11 | Envoi d'argent à un proche : pas d'idempotence (double transfert au réessai), audit et notification hors transaction. | rapporté |
| M12 | `/pro/stats` (revenus, CSV, renouvellement PRO) n'est lié que depuis l'agenda **quand le médecin n'est pas PRO** (`pro/agenda/page.tsx:128`) : un médecin PRO n'y accède pas. | ✅ |

### Laboratoire, KYC, orientation (lot B)
| # | Constat | Vérifié |
|---|---|---|
| K1 | `KycDossier` n'ouvre un nouveau dossier que sur 404 : officine APPROVED avant la migration bloquée, dossier REJECTED non resoumissible, motifs de rejet non affichés. | ✅ |
| K2 | Orientation vers un médecin non vérifié ou suspendu : il reçoit nom du patient et motif clinique (`referrals.routes.ts:92-106`). | rapporté |

### Notifications, auth, langue (lot A)
| # | Constat | Vérifié |
|---|---|---|
| N1 | Échec Twilio/FCM enregistré `SENT`, jamais réessayé (`notifications.service.ts:116`) : un SMS de valeur critique peut se perdre sans trace. | ✅ |
| N2 | Dispatch « lire puis update » sans verrou, cron toutes les 2 min : doublons de SMS/push possibles sur un lot lent. | rapporté |
| N3 | `/login` ne traduit que 409/422 : code faux (401), compte suspendu, verrou 30 min et quotas (429) affichent un message générique. | ✅ |
| N4 | La langue choisie par le patient reste locale au navigateur : `User.lang` garde la langue d'inscription, donc SMS SOS, rappels et campagnes partent dans une autre langue que l'écran. | rapporté |
| N5 | SMS SOS dans la langue du patient, pas celle du destinataire (§4) ; texte Fɔ̀ngbè codé en dur hors corpus L9, Yorùbá en repli FR. | rapporté |

### Rappels, éducation, ASC (lot E)
| # | Constat | Vérifié |
|---|---|---|
| E1 | Rappels PEV/CPN sans borne basse ni contrôle de `birthDate`/`lmpDate` : un sujet adulte reçoit ~19 rappels « en retard » par jour, indéfiniment. | ✅ |
| E2 | Rappels de traitement générés après la fin de l'ordonnance, sans moyen de les arrêter côté patient. | rapporté |
| E3 | `POST /reminders` : type de notification libre (faux « Paiement confirmé » possible), push `PUSH_FCM` avec texte libre en clair (contourne le push générique §4), sans audit, sans appelant web. | ✅ |
| E4 | `/patient/reminders` : « ✓ Pris » marque seulement lu, aucune prise d'observance enregistrée. | rapporté |
| E5 | CMS éducation : aucun moyen d'éditer ni de dépublier ; traductions modifiables après publication sans relecture ni audit. | rapporté |
| E6 | Signalement ASC : 20 médecins les plus récents seulement, statut du médecin non relu, aucune réponse possible. | rapporté |

### Back-office (lot D)
| # | Constat | Vérifié |
|---|---|---|
| A1 | `POST /admin/users/:id/activate` ne vérifie pas `deletedAt` : un compte effacé (APDP) peut être réactivé et une ancienne session reprendre. | ✅ |
| A2 | `POST /admin/admins` (upsert par téléphone) contourne l'anti-verrouillage et réactive un admin suspendu. | rapporté |
| A3 | La promotion admin change le rôle de n'importe quel compte (patient, médecin) sans confirmation ni retour possible. | rapporté |
| A4 | Décision KYC en un clic depuis le tableau de bord : sans confirmation, erreurs avalées (`.catch(() => {})`), motifs en dur. | ✅ (F) |
| A5 | Ops compte la réconciliation sur PENDING seul (`admin.ops.routes.ts:32`) au lieu de `reconciliationWhere` (PENDING + PROCESSING). | ✅ |
| A6 | Désactivation d'une intégration en un clic, sans confirmation (Twilio coupe OTP et SOS). | rapporté |
| A7 | Campagnes : formulaire FR/EN seulement (FON/YOR reçoivent le français) ; brouillon ni modifiable ni supprimable depuis l'écran. | rapporté |

### Web transverse (lot F)
| # | Constat |
|---|---|
| W1 | Actions sans retour d'erreur : maternité, vaccination, ASC, stock pharmacie ; action mise en file hors ligne non signalée. |
| W2 | Focus clavier absent sur ~30 éléments `card-pagne` (déconnexion, profil, « Installer », repli SMS SOS) ; le contrôle grep du §8 ne voit pas les balises multi-lignes. |

## 4. Mineurs

Une cinquantaine au total, détaillés dans les annexes. Familles récurrentes : messages d'erreur génériques au lieu de
`apiErrorMessage` ; transitions « lire puis update » non gardées (clôture SOS, orientation, interprétation) ; actions
non auditées (scan/délivrance pharmacie, interprétation, publication éducation, notes support, brouillons de campagne) ;
téléphone en clair dans des méta d'audit (`AUTH_FAIL`, `OTP_RESET`) ; listes sans pagination ; routes sans appelant
(`GET /auth/me`, `GET /appointments/:id`, `GET /prescriptions/:id`).

## 5. Lecture pour la suite

- **Avant la recette des 100 cas** : R1 à R4 et la majorité des 🟠 changent du code, donc une **nouvelle candidate**.
  Les corriger après la recette imposerait de la rejouer en partie.
- **§5 (paiements gelés)** : M6 et M8 touchent la logique de paiement : revue explicite et re-tests des webhooks.
- **L9** : N3, N5, A7 et les messages d'erreur ajoutent ou modifient des clés de `messages.ts` (source verrouillée par
  la campagne L9-2026-11-19) : archivage et nouvelle campagne, sur décision du porteur.
- **Clinique** : R2 (seuils et clés des valeurs critiques) relève aussi de la validation clinique.
- Les constats « rapporté » n'ont pas été revérifiés un par un : chaque correctif commence par reproduire le constat.

## 6. Lot de correction « b » (29/11/2026, même branche)

Décision du porteur : 4 bloquants et majeurs vérifiés corrigés avant la recette des 100 cas. Chaque correction
porte un test de non-régression ; détail des invariants dans `CLAUDE.md` (« Reprise — lot de correction… »).

| Constat | Correction |
|---|---|
| R1 | SOS créé sans position (migration additive, SMS sans position) |
| R2 | Clés FR/EN normalisées, unités de l'écran, virgule décimale ; seuils à valider (`VALIDATION_Clinique.md` §6) |
| R3 | `LabResult` scellé au repos (migration additive), lecture par fonctions dédiées |
| R4 | Formulaire de prescription d'analyse sur la vue 360° patient |
| M1 | Annulation par le médecin dans l'agenda |
| M4 | Téléconsultation proposée et réservable seulement chez un médecin PRO courant |
| M5 | Médecin vérifié et actif exigé : annuaire, réservation, nouveau fil |
| M6 (§5) | Paiement FAILED/CANCELLED détaché du RDV sous verrou |
| M8 (§5) | `POST /payments` refuse PHARMACY/LAB_TEST |
| M12 | Lien `/pro/stats` sur le tableau de bord PRO |
| K1 | `accountVerified` + nouveau dossier KYC + motifs affichés |
| N1 | Dispatch : prise atomique, échec = FAILED (couvre aussi N2) |
| N3 | Messages de connexion 401/429 |
| E1 | Rappels PEV/CPN bornés, dates validées, marque atomique |
| E3 | Rappel programmé : SYSTEM/IN_APP seuls, audit pour autrui |
| A1 | Réactivation d'un compte effacé refusée |
| A4 | Plus de décision KYC en un clic sur le tableau de bord |
| A5 | Ops via `reconciliationWhere` |

Restent ouverts (non retenus dans « b », ou « rapporté ») : M2, M3, M7, M9, M10, M11, K2, N4, N5, E2, E4, E5, E6, A2, A3,
A6, A7, W1, W2 et les mineurs des annexes.
