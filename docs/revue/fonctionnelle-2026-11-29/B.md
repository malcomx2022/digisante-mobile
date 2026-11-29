# Revue fonctionnelle B — dmp, prescriptions, laboratory, pharmacy, referrals, kyc

Base : `main` `dbf8342`, lecture seule. Chemins relatifs à `apps/api/src/` (API) et `apps/web/src/` (web).
47 routes revues : dmp 12, prescriptions 3, lab 9, pharmacy 9, referrals 3, kyc 11.

Conventions communes, vérifiées une fois :
- `app.authenticate` relit statut et rôle à chaque requête. Un compte suspendu reçoit 401 (piège §8).
- `zParse` renvoie 422 et `lib/errors` normalise les erreurs en `{code,message}`.

Ces deux points ne sont pas répétés ligne par ligne.

Légende des colonnes :
- **Garde** : A = authentifié ; R(x) = `requireRole(x)` ; S(x) = `requireScope(x)` ; V = badge `verifiedAt` exigé.
- **Test** : fichier `*.test.ts` qui appelle l'URL, ou « — » si aucun.

## 1. Tableaux par module

### DMP (`/api/v1/dmp`, `modules/dmp/dmp.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| POST | /api/v1/dmp/records | A ; médecin V via `resolveDmpScope` (lib/dmp-consent.ts:129) | createSchema (data `unknown`) | `assertDmpAccess`, portée au niveau du patient (un seul lien actif suffit) | DMP_ACCESS seulement, pas d'audit d'écriture | lib/api/dmp.ts:84,91 (createForPatient, addVital) | dmp.test, journeys | auteur fixé par le serveur ✓ ; `title` stocké en clair (voir 🟡) |
| GET | /api/v1/dmp/records | A | listSchema | `resolveDmpScope`, portée par entrée ✓ | DMP_ACCESS / DMP_DENIED, plus DMP_CONSENT_GRANT à la réclamation | dmp.ts:67,74 | dmp.*, entry-scope | ✓ |
| GET | /api/v1/dmp/records/:id | A | idParams | 404 si absente, puis portée | DMP_ACCESS **puis** DMP_DENIED pour une même requête refusée (voir 🟡) | dmp.ts:106 (RecordDocuments) | entry-scope | |
| POST | /api/v1/dmp/records/:id/share | A, propriétaire | shareSchema | 403 si non propriétaire | DMP_SHARE (transaction, verrou) | DmpShareDialog.tsx:61 | dmp.test, entry-scope | ✓ |
| DELETE | /api/v1/dmp/records/:id/share | A, propriétaire | idParams | 403 si non propriétaire | DMP_SHARE_REVOKE sans IP (service:401) | DmpShareDialog.tsx:74 | entry-scope | ne resynchronise pas `Consent.expiresAt` (non autoritatif, sans effet) |
| POST | /api/v1/dmp/records/:id/documents | A | documentSchema + magic bytes | `assertRecordInScope` ✓ | DMP_DOCUMENT_ADD (transaction), méta = ids/mime/taille ✓ | dmp.ts:110 | dmp.documents | ✓ |
| GET | /api/v1/dmp/documents/:id/file | A | idParams | `assertRecordInScope` ✓ | DMP_ACCESS | dmp.ts:118 | documents, entry-scope | PDF servi en `attachment` ✓, `no-store` ✓ |
| DELETE | /api/v1/dmp/documents/:id | A, patient propriétaire | idParams | 403 si non propriétaire | DMP_DOCUMENT_REMOVE ; `targetId` = recordId, alors que l'ajout utilise patientId (service:233) | dmp.ts:112 | dmp.documents | incohérence de cible d'audit (🟡) |
| GET | /api/v1/dmp/consents | A, patient | — | `ownPatientId` (403 si pas de profil patient) | — | dmp.ts:94 | consent, entry-scope | ✓ |
| DELETE | /api/v1/dmp/consents/:granteeId | A, patient | cuid | 404 si consentement absent | DMP_CONSENT_REVOKE | dmp.ts:98 | consent | ✓ |
| POST | /api/v1/dmp/consents/:granteeId/regrant | A, patient | ttl 1–720 | liens NULL non rouverts ✓ | DMP_CONSENT_GRANT (via regrant, compteur) | dmp.ts:102 | consent, entry-scope | ✓ |
| GET | /api/v1/dmp/export | A | exportSchema | portée par entrée ✓ | DATA_EXPORT (compteur) | patient/dmp/page.tsx:63, patient/profile:27 | dmp.test, consent | côté médecin, pas de `shareToken` lu : aucune réclamation, ce qui est voulu |

### Prescriptions (`/api/v1/prescriptions`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| POST | /api/v1/prescriptions | A, R(MEDECIN), V + relation de soin (`assertCareRelationship`, service:164) | createSchema ; `validUntil` sans borne | relation de soin vérifiée **avant** le contrôle d'allergies ✓ | aucun | pro/prescribe/page.tsx:68 | journeys, dmp.test, release-audit | `consultationId` non rattaché au médecin ni au patient ; création puis signature non atomiques (🟡) |
| GET | /api/v1/prescriptions | A | — | médecin : ses ordonnances émises ; autre rôle : profil patient exigé, sinon 403 | — | patient/prescriptions:34, patient/offline:45 | journeys, dmp.test | ✓ |
| GET | /api/v1/prescriptions/:id | A, participant | idParams | 404 puis 403 hors participants | — | **aucun (orpheline)** | **—** | |

### Laboratoire (`/api/v1/lab`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| POST | /api/v1/lab/orders | A, R(MEDECIN), V + relation de soin | orderSchema | labo ciblé : `authorizedLaboratory` (actif et vérifié) ✓ | — | **aucun (orpheline)** | inbox, interpret, verification | 🟠 aucun écran ne permet de prescrire une analyse |
| GET | /api/v1/lab/orders | A | — | médecin : ses prescriptions ; labo : `listIncoming` (V) ; patient : les siennes ; autres rôles : 403 | — | patient/results/page.tsx:23 | plusieurs | ✓ |
| GET | /api/v1/lab/results | A, R(MEDECIN) | — | prescripteur ; badge V **non** exigé | — | lib/api/labResults.ts:24 | interpret | |
| POST | /api/v1/lab/orders/:id/interpret | A, R(MEDECIN) | 1–2000 caractères | prescripteur, sinon 403 ; badge V non exigé | **aucun** | labResults.ts:26 | interpret | lecture puis `update` non gardé ; interprétation réécrite sans historique (🟡) |
| GET | /api/v1/lab/orders/available | A, R(LABORATOIRE), V sous verrou User | — | projection anonyme (id, type, dates) ✓ | — | laboratory.ts:38 | inbox, verification | ✓ |
| GET | /api/v1/lab/orders/incoming | A, R(LABORATOIRE), V | — | `labId` = ce laboratoire ✓ | — | laboratory.ts:39 | inbox, verification | ✓ |
| POST | /api/v1/lab/orders/:id/claim | A, R(LABORATOIRE), V | idParams | CAS `updateMany` ✓ | LAB_ORDER_CLAIM (même transaction, orderId seul) ✓ | laboratory.ts:40 | inbox, interpret, verification | ✓ |
| POST | /api/v1/lab/orders/:id/advance | A, R(LABORATOIRE), V | idParams | appartenance + CAS ✓ | — | laboratory.ts:41 | idem | ✓ |
| POST | /api/v1/lab/orders/:id/result | A, R(LABORATOIRE), V | `values` record libre ; `reportUrl` URL | appartenance + CAS PROCESSING ✓ | LAB_CRITICAL (même transaction, orderId + compteur) ✓ | laboratory.ts:43 (labo/page.tsx:111) | inbox, interpret, verification | 🔴 détection critique sur clé exacte en anglais et unité implicite (voir constats) |

### Pharmacie (`/api/v1/pharmacy`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/pharmacy/me | A, R(PHARMACIE) | — | propre officine | — | pharmacy.ts:65 | verification | ✓ |
| POST | /api/v1/pharmacy/scan | A, R(PHARMACIE), V (`verifiedPharmacyIdOf`) | qrCode ≥ 16 | possession du QR | **aucun** (identité patient + traitements lus) | pharmacy.ts:66 | pharmacy, verification, journeys | 🟡 |
| POST | /api/v1/pharmacy/prescriptions/:id/dispense | A, R(PHARMACIE), V | dispenseSchema (lignes uniques) | QR courant et signé exigé, `FOR UPDATE` ✓ | **aucun** (journal `Dispensation` seulement) | pharmacy.ts:68 | pharmacy, security, verification, journeys | ligne PARTIALLY_DISPENSED ramenable à UNAVAILABLE ; délivrance « tout indisponible » journalisée et notifiée (🟡) |
| GET | /api/v1/pharmacy/dispensations | A, R(PHARMACIE) | — | `pharmacyId` propre ✓ | — | pharmacy.ts:69 | pharmacy | badge V non exigé, sans risque (ne liste que ses propres délivrances) |
| GET | /api/v1/pharmacy/stock | A, R(PHARMACIE) | — | propre officine | — | pharmacy.ts:71 | stock | |
| POST | /api/v1/pharmacy/stock | A, R(PHARMACIE) | stockSchema (prix entier) | propre officine | — | pharmacy/stock/page.tsx:33 | stock | page : `try/finally` sans `catch`, une 422 (prix « 1.5 ») n'affiche rien (🟡) |
| DELETE | /api/v1/pharmacy/stock/:id | A, R(PHARMACIE) | idParams | `deleteMany` par `pharmacyId`, 404 si absente ✓ | — | pharmacy.ts:73 | stock | aucune confirmation ni gestion d'erreur à l'écran (🟡) |
| GET | /api/v1/pharmacy/availability | A (tout rôle) | q 2–160, lat/lng | officines V et actives seulement ✓ ; jokers LIKE retirés ✓ | — | pharmacy.ts:80 | stock, verification | ✓ |

### Orientations (`/api/v1/referrals`, `modules/referrals/referrals.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| POST | /api/v1/referrals | A, R(MEDECIN), expéditeur V + relation de soin | createSchema | **destinataire ni vérifié ni contrôlé** (l.93-106) | REFERRAL_CREATE (ids seuls, hors transaction) | lib/api/referrals.ts:33 | referrals | 🟠 |
| GET | /api/v1/referrals | A, R(MEDECIN) ; badge V non exigé | — | `from`/`to` = moi | — | referrals.ts:32 | referrals | expose nom du patient et `reason` (motif clinique) à un médecin non vérifié |
| POST | /api/v1/referrals/:id/respond | A, R(MEDECIN), destinataire | respondSchema | 404 puis 403 | **aucun** | referrals.ts:36 | referrals | lecture puis `update` non gardé (l.167-174) ; l'expéditeur ne peut pas annuler (🟡) |

### KYC (`/api/v1/kyc`, `modules/kyc/kyc.routes.ts`)

| Méthode | Chemin | Garde | Validation | Cloisonnement | Audit | Appelant web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /api/v1/kyc/laboratory | A, R(LABORATOIRE) | — | propre compte, verrou | — | laboratoryKyc.ts:19 | verification | ✓ |
| PUT | /api/v1/kyc/laboratory | A, R(LABORATOIRE) | identité, tél. +229 | modifiable seulement si dossier ouvert et non vérifié | — | laboratoryKyc.ts:20 | verification | ✓ |
| POST | /api/v1/kyc | A, R(MEDECIN/PHARMACIE/LABORATOIRE) | — | propre compte | — | KycDossier.tsx:64 (sur 404 seulement), laboratoryKyc.ts:25 | kyc.test | médecin/pharmacie : un **2ᵉ dossier** est créé si le courant est UNDER_REVIEW ou APPROVED (`OPEN_STATUSES`, service:136/141) |
| POST | /api/v1/kyc/documents | idem | documentSchema + magic bytes | dossier ouvert du compte | — | KycDossier.tsx:87, labo/kyc:45 | kyc, verification | ✓ |
| GET | /api/v1/kyc/documents/:id/file | A ; propriétaire ou ADMIN + S(kyc:review) | idParams | 404 puis 403 | **aucun** (lecture d'une pièce d'identité par l'admin) | KycDossier:100, admin/kyc:115, labo/kyc:50 | kyc, verification | 🟡 |
| POST | /api/v1/kyc/submit | idem caregiver | — | dossier ouvert | KYC_SUBMIT (transaction) | KycDossier:113, laboratoryKyc:26 | kyc, verification | médecin/pharmacie : lecture puis `update` ; pharmacie soumissible sans les pièces requises |
| GET | /api/v1/kyc/me | A (tout rôle) | — | propre compte | — | KycDossier:58, laboratoryKyc:22 | **—** | |
| GET | /api/v1/kyc/submissions | A, R(ADMIN), S(kyc:review) | pagination + statut | identité seule | — | admin/page.tsx:41, adminKyc.ts:46 | kyc.test | ✓ |
| GET | /api/v1/kyc/submissions/:id | idem | idParams | identité et pièces (§4 ✓) | — | adminKyc.ts:47 | kyc, verification, suspension | renvoie `fileUrl` (identifiant de stockage opaque) inutilement |
| POST | /api/v1/kyc/documents/:id/verify | idem | `verified` booléen | labo : dossier UNDER_REVIEW exigé ✓ ; médecin/pharmacie : **aucun contrôle de statut** | **aucun** | adminKyc.ts:49 | kyc.test | 🟡 |
| POST | /api/v1/kyc/submissions/:id/review | idem | reviewSchema | verrou User, CAS UNDER_REVIEW ✓, suspension respectée ✓, pièces pharmacie exigées ✓ | KYC_APPROVE/REJECT/REVISION (même transaction) | admin/page.tsx:49, adminKyc.ts:51 | kyc, suspension, verification | dossier hors revue ⇒ 403 au lieu de 409/400 |

## 2. Constats

### 🔴 Bloquants

**B-1. Valeur critique de laboratoire : alerte manquée ou fausse alerte selon le libellé et l'unité saisis.**
- Code :
  - `modules/laboratory/laboratory.rules.ts:9-16` : clés anglaises exactes (`glucose`, `potassium`, `sodium`, `hemoglobin`, `spo2`, `creatinine`), unités implicites.
  - `:24-32` : `values[key]`, sans normalisation de casse ni d'accents.
  - Web `app/labo/page.tsx:134` : nom d'analyse en texte libre (« Analyse (ex. glucose) », messages.ts:793).
  - Web `app/labo/page.tsx:25-38` : la table de plausibilité du même écran raisonne en clés françaises (`glycemie`, `hemoglobine` en g/L, `kaliemie`, `natremie`) et en créatinine µmol/L.
- Scénarios :
  - Un biologiste saisit `Glycémie = 0.3` (ou `Glucose = 0.3`, avec majuscule). Aucune clé ne correspond : aucune alerte LAB_CRITICAL, aucun SMS au prescripteur, alors qu'il s'agit d'une hypoglycémie sévère.
  - Il saisit `creatinine = 90` (µmol/L, valeur normale, unité que l'écran suggère avec une borne à 3000). Le serveur compare au seuil de 30 mg/L : **fausse alerte critique** par SMS et push.
  - `hemoglobin = 140` (g/L, unité de l'écran) déclenche HIGH, car le seuil serveur est 20 g/dL.
- Effet : données cliniques fausses dans les deux sens. Le même écart se propage à `GET /lab/results` (`critical` recalculé, service:285) et à l'écran `/pro/results`.
- Le module signale lui-même des seuils indicatifs ; le défaut tient à l'appariement clé/unité, pas seulement aux seuils.

**B-2. Résultats de laboratoire et interprétations stockés en clair** (§4, chiffrement au repos).
- Code : `prisma/schema.prisma:857-871`. `LabResult.values` est un `Json` et `interpretation` un `String`. Aucun `sealMedicalData` dans `laboratory.service.ts:140` ni `:308`, contrairement au DMP (`encryptedData`).
- Même constat, à confirmer comme choix assumé, pour `PrescriptionItem.medicationName/dosage` (schema:560-568) et `Referral.reason` (schema:758, motif clinique libre).
- Effet : un dump, une réplique ou un compte de base lit les résultats biologiques, alors que §4 impose le chiffrement AES-256 au repos des données de santé.
- Non exploitable par l'API : l'admin n'a pas de route vers ces données. C'est un écart de conformité.

### 🟠 Majeurs

**M-1. KYC médecin et pharmacie : impasse après rejet, et officine « APPROVED » d'avant la migration bloquée sans recours.**
- Code :
  - `components/kyc/KycDossier.tsx:56-68` : `POST /kyc` n'est appelé que sur 404.
  - `:71` : `editable` seulement pour NOT_SUBMITTED / NEEDS_REVISION.
  - `:195` : bouton de soumission désactivé dans les autres cas.
  - Aucun bouton « ouvrir un nouveau dossier ».
  - Migration `20261107120000_pharmacy_verification` : colonne NULL, sans reprise automatique.
- Scénario A : une officine dont le dossier était APPROVED avant la migration a `verifiedAt = NULL`.
  - `/pharmacie` affiche « non vérifiée » et renvoie vers `/pharmacie/kyc`.
  - `/pharmacie/kyc` montre un badge vert « Approuvé » (KycDossier:131, variante `normal`), sans action possible.
  - Scan et délivrance restent refusés en 403, indéfiniment.
- Scénario B : un médecin ou une pharmacie REJECTED ne peut jamais resoumettre.
- Le serveur le permettrait : `getOrCreateSubmission` crée un nouveau dossier quand aucun n'est ouvert (service:141-149). Le parcours laboratoire gère ces deux cas (`app/labo/kyc/page.tsx:66`).
- Aggravant : KycDossier n'affiche ni `reviews.notes` ni `rejectionReason`. En NEEDS_REVISION, le professionnel ne sait pas quoi corriger.

**M-2. Aucun écran pour prescrire une analyse (`POST /api/v1/lab/orders` sans appelant).**
- Code : routes:32. Aucune occurrence d'un POST `/lab/orders` dans `apps/web/src`. `pro/results`, `pro/patient` et `pro/prescribe` n'en contiennent pas.
- Effet : toute la chaîne laboratoire (pool, prise en charge, résultat, valeur critique, interprétation) n'a pas de point d'entrée dans l'interface. Les écrans labo, patient « résultats » et médecin « résultats » restent vides en usage réel. La chaîne n'est exercée que par les tests.

**M-3. Orientation vers un médecin non vérifié : motif clinique et identité du patient exposés.**
- Code : `referrals.routes.ts:92-106`. Le destinataire est seulement cherché par id, sans contrôle de `verifiedAt` ni de `user.status`. La notification (l.115-123) et `GET /referrals` (l.138, `doctorOnly` sans badge V) portent `patientName` et `reason`.
- Scénario : un médecin vérifié (erreur, ou appel API direct, l'annuaire ne listant que les vérifiés : professionals.routes.ts:59) oriente vers l'id d'un compte MEDECIN auto-inscrit non vérifié. Ce compte reçoit le nom du patient et le motif clinique.
- Effet : la règle « médecin vérifié uniquement » appliquée au DMP (§4) et à `care.ts` est contournée pour une donnée clinique.
- L'orientation crée aussi une relation de soin durable (care.ts:45, PENDING/ACCEPTED sans échéance). Le patient n'en est pas informé (choix C3 arbitré, à rappeler).

### 🟡 Mineurs

1. **Machine à états des orientations non atomique** (`referrals.routes.ts:167-174`). Lecture puis `update` non conditionnel. Deux réponses concurrentes passent toutes deux : un ACCEPT et un CANCEL simultanés, ou un CANCEL qui écrase un COMPLETED déjà écrit. CLAUDE.md exige des `updateMany` gardés pour les transitions. Pas d'audit ni de notification à l'expéditeur. L'expéditeur ne peut pas retirer une orientation envoyée par erreur (403, l.169 ; l'UI masque l'action, `pro/referrals/page.tsx:110`).
2. **Interprétation d'un résultat** (`laboratory.service.ts:293-327`) :
   - badge V non relu ;
   - lecture puis `update`, réécriture illimitée sans historique ni auteur précédent ;
   - aucun audit d'un acte clinique ;
   - notification hors transaction.
3. **Signal « critique » perdu à la livraison** :
   - `notifications.service.ts:64,72` applique `localize()` à tous les canaux.
   - Le gabarit `LAB_RESULT` (notifications.templates.ts:25-27) remplace le titre « Résultat de laboratoire CRITIQUE ». Le SMS et le push du prescripteur deviennent « Résultat de laboratoire — Un résultat important est disponible ».
   - C'est sans fuite (bien pour §4), mais rien ne distingue l'urgence.
   - Inversement, le patient reçoit « important » pour tout résultat ordinaire (service:142-151).
4. **KYC médecin/pharmacie : 2ᵉ dossier concurrent possible**. `OPEN_STATUSES` exclut UNDER_REVIEW et APPROVED (kyc.service.ts:136,141). Un `POST /kyc` pendant la revue crée un dossier NOT_SUBMITTED, que `GET /kyc/me` renvoie ensuite (le plus récent). Cela donne deux dossiers en file et un statut affiché faux. Le laboratoire l'interdit (kyc.laboratory.ts:49-50). L'UI ne le déclenche pas aujourd'hui (POST sur 404 seulement).
5. **KYC : coches de vérification non remises à zéro et non auditées**.
   - Médecin et pharmacie : aucune remise à zéro des coches à la resoumission, contrairement au laboratoire (kyc.laboratory.ts:80, règle L2).
   - `setDocumentVerified` (kyc.service.ts:293-302) coche une pièce d'un dossier dans n'importe quel statut, sans audit.
   - La pharmacie peut soumettre sans `NATIONAL_ID`/`PRACTICE_LICENSE` (service:215 ne vérifie que le nombre de pièces). L'erreur n'apparaît qu'à l'approbation.
   - L'UI avale l'erreur de soumission (KycDossier:115) et affiche un générique `auth.error` à l'envoi (l.90), sans `apiErrorMessage`.
6. **KYC : REJECTED/NEEDS_REVISION ne retire pas le badge** d'un médecin ou d'une pharmacie déjà vérifiés qui rouvrent un dossier (service:378-388 n'agit que sur APPROVED). Le laboratoire le retire (kyc.laboratory.ts:116). Asymétrie à arbitrer (à confirmer).
7. **Audit DMP contradictoire** (`dmp.service.ts:101-104`, `lib/dmp-consent.ts:170`). Pour une entrée hors portée, `resolveDmpScope` écrit DMP_ACCESS (`reason CONSENT`), puis `getRecord` écrit DMP_DENIED pour la même requête refusée. Le cas est identique dans `assertRecordInScope` (service:134-143) : un refus apparaît aussi comme un accès dans le registre.
8. **Pas d'audit pour les écritures DMP d'un médecin** (`createRecord`, service:45-61 : DMP_ACCESS seulement, sans recordId). La création d'une entrée dans le dossier d'autrui n'est pas tracée en tant que telle. `MedicalRecord.title` est en clair (schema:495). C'est une donnée de santé potentielle, par exemple « Résultat VIH ».
9. **Pharmacie : ni le scan ni la délivrance ne sont audités** (pharmacy.routes.ts:46-58). Les deux exposent l'identité du patient et ses traitements. Seul le journal `Dispensation` reste, et il est modifiable. Dans `dispense`, une ligne PARTIALLY_DISPENSED peut repasser à UNAVAILABLE. Une délivrance « tout indisponible » crée une `Dispensation` et notifie « Ordonnance délivrée » (service:211-223), sans que rien ait été délivré.
10. **Prescription, contrôles manquants** (`prescriptions.service.ts:156-193`) :
    - `consultationId` n'est pas vérifié comme consultation de ce médecin et de ce patient ;
    - `validUntil` est sans borne (passé ou lointain accepté) ;
    - la création et la signature se font en deux écritures hors transaction (un échec laisse une ordonnance ACTIVE sans `qrCode`) ;
    - aucun audit.
11. **Routes orphelines ou non testées** :
    - `GET /api/v1/prescriptions/:id` : ni appelant ni test.
    - `GET /api/v1/kyc/me` : appelée mais jamais testée directement.
12. **Stock pharmacie, écran** (`app/pharmacie/stock/page.tsx:29-40`). Pas de `catch` : une 422 (prix décimal) ou une erreur réseau ne donne aucun retour. La suppression se fait sans `ConfirmDialog` ni gestion d'erreur (l.102-104).
13. **Cible d'audit incohérente**. `DMP_DOCUMENT_REMOVE` a `targetId = recordId` (service:233), alors que `DMP_DOCUMENT_ADD` a `targetId = patientId`. `DMP_SHARE_REVOKE` n'a pas d'IP (service:401). Une recherche d'audit par patient manque ces retraits.
14. **Vue 360° médecin** (`app/pro/patient/page.tsx:40`). Sans `token` dans l'URL, aucune requête : un médecin déjà consenti doit re-scanner le QR pour revoir le dossier. Le jeton de partage reste dans l'URL de la page, donc dans l'historique du navigateur.

## 3. Points vérifiés conformes (sans constat)

- Portée par entrée L1 : la liste, le détail, l'export et les pièces utilisent `resolveDmpScope` + `assertRecordInScope`. ADMIN, ASC, diaspora, pharmacie et laboratoire sont refusés, même avec un QR (dmp-consent.ts:118-123). Le badge médecin et le statut sont relus sous verrou (l.125-131). La révocation est persistante.
- Laboratoire L2 : `authorizedLaboratory` est relu sous verrou User dans chaque transaction. Le pool est anonymisé. Prise en charge, avance et résultat passent par un CAS. LAB_CRITICAL et LAB_ORDER_CLAIM sont transactionnels, méta = ids et compteurs.
- Pharmacie : `verifiedPharmacyIdOf` pour le scan et la délivrance. La délivrance exige le QR courant signé, sous `FOR UPDATE`. La recherche est filtrée sur les officines vérifiées et actives, jokers LIKE neutralisés.
- KYC : revue sous verrou User et CAS UNDER_REVIEW. Une suspension n'est jamais levée par une approbation. L'approbation d'une pharmacie exige les pièces vérifiées. Les décisions sont toutes auditées dans la transaction.
