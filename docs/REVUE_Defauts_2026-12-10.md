# Recherche et correction de défauts — 10 décembre 2026

Branche `claude/kind-volta-pfhiqt`, depuis main `57fd005`. Demande : chercher les défauts, les corriger avec des
tests unitaires et d'intégration, et fournir des captures d'écran.

## 1. Méthode

- Constats laissés ouverts par `docs/REVUE_Ecrans_2026-12-08.md` §9.3, puis lecture ciblée du code (notifications,
  orientations).
- Parcours réel de 51 écrans (patient, médecin, pharmacie, laboratoire, diaspora), en français et en anglais. Le
  parcours se fait dans Chromium, sur la pile complète : web compilé, API, PostgreSQL 16 et Redis locaux. Pour chaque
  écran, le script relève les erreurs console, les exceptions, les réponses d'API en erreur et les clés i18n brutes,
  puis prend une capture.
- Chaque correction est accompagnée d'un test qui échoue sur l'ancien code et réussit après correction.

Aucune source figée par la campagne `L9-2026-12-08B` n'est modifiée, aucune clé i18n n'est ajoutée, il n'y a aucune
migration et la logique de paiement §5 n'est pas touchée.

## 2. Défauts corrigés

| # | Défaut | Conséquence | Correction | Preuve |
|---|---|---|---|---|
| 1 | Avis de laboratoire (résultat prêt, valeur critique au prescripteur, interprétation) et accusé SOS **stockés en français en dur**, quelle que soit la langue du destinataire (§4 ; relevé non traité en §9.3 de la revue du 08/12) | le centre de notifications affiche le texte stocké : un patient ou un médecin anglophone lisait du français, y compris l'accusé d'une alerte d'urgence | gabarits `labNotice` / `sosNotice` dans `notifications.templates.ts`, sur le modèle de `dispenseNotice` ; FR/EN, FON/YOR en repli FR (aucun texte inventé) | `notifications.templates.test.ts` (unitaire) ; `notifications.lang.test.ts` (intégration, 3 tests rouges avant correction) |
| 2 | Au **rechargement d'une page**, l'app s'affiche sur le profil en cache pendant que le refresh est en vol ; chaque appel partait sans jeton, recevait **401**, puis était rejoué | deux allers-retours par appel (2G rurale) et une rafale de 401 côté serveur ; le parcours en a relevé sur tous les écrans du patient | `withAuthRetry` (`lib/api/client.ts`) attend le refresh **déjà lancé** (jamais un nouveau) avant d'émettre ; refresh refusé ⇒ session fermée sans second refresh | `client.test.ts` (3 tests, le premier rouge avant correction) ; e2e `screen-defects` : aucun 401 hors `/auth/*` après rechargement |
| 3 | Orientation médecin→médecin vers un compte **non vérifié, suspendu ou effacé** acceptée | le destinataire reçoit le nom du patient et le motif clinique (§4) : un compte médecin auto-inscrit pouvait en recevoir | destinataire filtré comme dans l'annuaire (vérifié, actif, non effacé), 404 sinon | `referrals.recipient.test.ts` (3 cas rouges avant correction) |
| 4 | Réponse à une orientation : « lire puis écrire » le statut | deux réponses concurrentes (terminer / annuler) réussissaient toutes deux ; un état terminal était réécrit | transition conditionnelle `updateMany` gardée par l'état d'origine (même règle que RDV, KYC, paiements) | même fichier : 4 réponses concurrentes ⇒ une seule réussit (rouge avant correction) |
| 5 | Orientation, notification et audit `REFERRAL_CREATE` écrits hors transaction | une orientation pouvait exister sans sa trace d'audit ni sa notification | les trois écritures dans une transaction (`writeAuditWithin`) | même fichier : audit présent, sans le motif clinique |
| 6 | Accueil patient : « Bonjour, +229… » | l'utilisateur était salué par son **numéro de téléphone**, la session ne portant pas le prénom | l'accueil lit le prénom par `GET /users/me` (déjà existant) ; le numéro ne reste qu'un repli hors ligne (`lib/greeting.ts`) | `greeting.test.ts` ; e2e `screen-defects` |
| 7 | Tuile « Téléconsultation » / « Teleconsultation » rognée sur mobile | mot long sans coupure, coupé par le coin découpé de la carte | `hyphens-auto break-words` sur les tuiles | e2e : aucune tuile ne déborde |
| 8 | En-tête médecin : « Dr » seul | aucun nom affiché | `doctorTitle` : « Dr Prénom Nom » depuis le profil | `greeting.test.ts` ; e2e |
| 9 | Badge « PRO » lu « PRC » (et tous les badges) | sur un badge d'environ 16 px de haut, le coin coupé de 18 px traversait tout le bord droit et rognait la dernière lettre | marge droite de 18 px dans `Badge` ; le motif `patterns.css` reste intact | e2e : géométrie du texte contrôlée contre la diagonale du coin |
| 10 | Rappels de **rendez-vous** et de **traitement** : « lire la ligne non rappelée puis écrire » sans condition | deux générations qui se chevauchent (cron relancé, deux workers PM2) envoyaient chacune le rappel : mesuré 4 rappels identiques par RDV et par prise pour 4 générations simultanées | transition conditionnelle (`updateMany` sur `reminderSentAt` / `lastGeneratedOn`) avant la notification, dans une transaction, comme les rappels PEV/CPN ; le RDV doit être encore `CONFIRMED` | `reminders.concurrency.test.ts` (2 tests rouges avant correction) ; captures `avant/apres-rappels-doubles-FR.png` |
| 11 | Signalement ASC vers un médecin **vérifié mais suspendu ou effacé** accepté | la fiche opérationnelle du bénéficiaire (nom, village, message) partait vers un compte fermé | même filtre que l'annuaire et les orientations (compte actif, non effacé), 404 sinon | `asc.test.ts` (1 test rouge avant correction) |

Ajustement de test : `e2e/auth-session-race.spec.ts` simule toute l'API. L'accueil appelle désormais aussi
`/users/me` ; la route est simulée comme `/appointments`. L'appel est autorisé et renvoie un profil vide ; l'accueil
retombe alors sur le numéro, comme le test l'attend déjà.

## 3. Captures (`docs/revue/defauts-2026-12-10/`)

| Fichier | Contenu |
|---|---|
| `avant-accueil-patient-FR.png` | avant : « Bonjour, +229… », tuile « Téléconsultation » coupée |
| `apres-accueil-patient-FR.png` | après : « Bonjour, Awa », tuile coupée proprement (« Téléconsulta-tion ») |
| `avant-accueil-medecin-EN.png` | avant : « Dr » seul, badge « PRC » |
| `apres-accueil-medecin-FR.png` | après : « Dr Kofi Mensah », badge « PRO » entier |
| `apres-badge-pro.png` | badge seul, après |
| `apres-notification-sos-EN.png` | après : accusé SOS stocké en anglais pour un compte anglophone |
| `avant-rappels-doubles-FR.png` | avant : 4 générations simultanées ⇒ 4 rappels de traitement et 4 rappels de RDV identiques |
| `apres-rappels-doubles-FR.png` | après : un rappel de chaque |

## 4. Preuves

| Contrôle | Résultat |
|---|---|
| Tests API (PostgreSQL 16, Redis locaux) | 863 réussis, 105 fichiers (852 avant) |
| Tests web | 178 réussis, 23 fichiers (170 avant) |
| e2e Playwright (pile réelle, Chromium) | 41 réussis (39 avant + 2) |
| Typecheck et lint, API et web | 0 erreur ; 2 avertissements de lint préexistants dans `laboratory.service.ts` |
| `validation:campaign:check` | vert, campagne `L9-2026-12-08B` inchangée |
| `metrics:check` | vert après mise à jour des compteurs (981 tests déclarés : 814 API + 167 web, 38 e2e) |

## 5. Relevés non corrigés

- `/pro/education` et l'accueil médecin appellent la file de relecture et reçoivent 403 pour un médecin non vérifié.
  C'est voulu (« pas concerné »), mais l'appel reste visible dans la console.
- `GET /kyc/me` renvoie 404 tant qu'aucun dossier n'existe : c'est l'état attendu d'un compte neuf.
- Les avis de laboratoire et l'accusé SOS restent en repli FR pour FON/YOR. Les textes FON/YOR demandent une relecture
  native (jamais de traduction automatique).
- Relecture médicale d'un contenu éducatif (`education.service.ts`) : même motif « lire puis écrire » ; fichier figé par la
  campagne L9 active, non modifié. À traiter à l'ouverture d'une nouvelle campagne.
- Limites : aucun écran ouvert sur appareil réel ; la candidate déclarée en L10 sera périmée par la fusion de ce lot.

## 6. Second passage (10 décembre 2026) : espaces ASC et administration, doubles envois

Méthode : comptes ASC et administrateur créés en base e2e (FR et EN), chaque écran ouvert en mobile (390 px) et
desktop (1 366 px), puis contrôle des erreurs API, des clés i18n brutes et des débordements. Revue de code des services
à formulaires (assurance, avis, observance, messagerie) pour les doubles envois.

| # | Défaut | Conséquence | Correction | Test |
|---|---|---|---|---|
| 12 | Double envoi simultané d'un formulaire (déclaration d'assurance, retrait) : contrainte d'unicité Prisma (P2002) ou ligne déjà retirée (P2025) renvoyées en **500** | l'écran affichait une erreur serveur générique pour un double appui ; bruit d'alerte côté exploitation | `mapError` (`lib/http.ts`) traduit P2002 en **409 `CONFLICT`** et P2025 en **404 `NOT_FOUND`**, message générique sans nom de champ ; autres codes Prisma inchangés (500) | `http.test.ts` (4 cas), `insurance.test.ts` (4 POST simultanés ⇒ 201 + 3×409 ; 3 DELETE ⇒ 200 + 2×404, 500 avant correction) |
| 13 | Champ « Téléphone » de l'ajout d'une personne (`/asc`) sans `min-w-0` | le champ sortait de sa carte en mobile et élargissait la page | `min-w-0` sur les deux champs de la ligne | e2e `screen-defects` « ASC mobile » |
| 14 | Lien « Retour » de la fiche bénéficiaire ASC en vert foncé sur l'en-tête vert foncé | lien illisible | même pastille claire que l'historique pharmacie | capture |
| 15 | Langue du compte ignorée à la connexion sur un nouvel appareil | un compte EN (ou FON/YOR) voyait toute l'interface en français tant qu'il ne changeait pas la langue à la main | `accountLangToAdopt` (`i18n/account-lang.ts`) : après vérification de l'OTP, la langue du compte est adoptée **si l'appareil n'a pas déjà un choix enregistré** (le choix de l'appareil prime) | `account-lang.test.ts` (3 tests), e2e `screen-defects` « nouvel appareil » |

Captures (`docs/revue/defauts-2026-12-10/`) :

| Fichier | Contenu |
|---|---|
| `avant-asc-telephone-FR.png` / `apres-asc-telephone-FR.png` | champ téléphone hors de la carte, puis contenu |
| `avant-langue-compte-asc-EN.png` / `apres-langue-compte-asc-EN.png` | compte ASC anglophone : interface française et « Retour » illisible, puis interface anglaise et « Back » lisible |
| `avant-langue-compte-admin-EN.png` / `apres-langue-compte-admin-EN.png` | administrateur anglophone : back-office français, puis anglais |

Preuves :

| Contrôle | Résultat |
|---|---|
| Tests API | 870 réussis, 106 fichiers |
| Tests web | 181 réussis |
| e2e `screen-defects` (pile réelle, Chromium) | 4 réussis, dont les 2 nouveaux ; suite e2e complète rejouée par la CI |
| Typecheck et lint, API et web | 0 erreur ; 2 avertissements préexistants |
| `validation:campaign:check` | vert, aucune source figée touchée, aucune clé i18n ajoutée |
| `metrics:check` | vert (991 tests déclarés : 821 API + 170 web, 40 e2e) |

Relevés non corrigés : double appui sur « pris » dans l'observance (deux prises enregistrées, effet mineur) ; les deux
nouveaux e2e n'ont pas été rejoués sur l'ancien code (l'écart est visible sur les captures « avant »).

## 7. Troisième passage (10 décembre 2026) : espaces diaspora, pharmacie et laboratoire, doubles appuis

Méthode : même exploration (inscription réelle FR, captures mobile 390 px des écrans de chaque espace), puis
recherche des actions à effet unique qui pouvaient être rejouées par deux appuis ou deux onglets simultanés.
Chaque correctif API a été vérifié **rouge sur l'ancien code** (services remis à l'état de `main`), vert ensuite.

| # | Défaut | Conséquence | Correction | Test |
|---|---|---|---|---|
| 16 | Clôture d'une alerte SOS par `update` après une lecture : « Je vais bien » et « Fausse alerte » simultanés passaient tous deux | deux clôtures, deux audits `SOS_RESOLVED`, le statut final dépendait de l'ordre d'arrivée | transition conditionnelle `updateMany` sur `ACTIVE` (400 « déjà clôturée » pour les suivants) | `sos.test.ts` : 3 clôtures simultanées ⇒ 1 succès, 2 refus, un seul audit (3 succès avant correction) |
| 17 | Double appui sur « pris » (observance) : lecture puis création non sérialisées | deux prises enregistrées pour la même dose, pourcentage et série faussés | verrou transactionnel PostgreSQL par patient et ligne d'ordonnance avant la lecture | `adherence.test.ts` : 4 POST simultanés ⇒ une seule prise, les autres `alreadyTaken` |
| 18 | Interprétation d'un résultat de laboratoire enregistrée **avant** l'avis au patient, hors transaction | un échec de l'avis laissait une interprétation enregistrée sans que le patient soit prévenu | interprétation et notification dans une même transaction | `laboratory.interpret.test.ts` : avis impossible ⇒ 500 et résultat inchangé |
| 19 | Double clôture simultanée d'une téléconsultation avec compte rendu | **deux comptes rendus** écrits dans le DMP du patient | verrou Redis `SET NX` (60 s) par consultation, relecture du statut sous le verrou avant l'écriture DMP ; 409 « clôture déjà en cours » | `consultations.test.ts` : 3 clôtures simultanées ⇒ 1 succès, une seule entrée DMP |
| 20 | `CardPagne` ajoutait toujours `bg-white`, qui l'emportait sur le fond demandé | **solde diaspora invisible** (texte blanc sur fond blanc) sur `/diaspora` et `/diaspora/wallet` | `bg-white` seulement si l'appelant ne pose aucun fond (`hasBackgroundColor`, `lib/cn.ts`) | `cn.test.ts` (3 tests), e2e `screen-defects` « diaspora » |
| 21 | Barre du bas alignée en bas : un libellé sur deux lignes (« Mon portefeuille », « File des demandes ») remontait son icône | icônes décalées en diaspora et laboratoire | grille alignée en haut, libellé centré ; le bouton central garde sa position | e2e `screen-defects` « diaspora » (icônes à la même hauteur) |
| 22 | En-tête de l'accueil pharmacie sans retour à la ligne | « Profil & paramètres » sortait de l'écran en mobile | rangée `flex-wrap`, liens sans césure | e2e `screen-defects` « pharmacie mobile » |

Captures (`docs/revue/defauts-2026-12-10/`) :

| Fichier | Contenu |
|---|---|
| `avant-solde-diaspora-FR.png` / `apres-solde-diaspora-FR.png` | carte du solde blanche et vide, puis solde lisible |
| `avant-portefeuille-diaspora-FR.png` / `apres-portefeuille-diaspora-FR.png` | même défaut sur le portefeuille, icône « Mon portefeuille » décalée, puis corrigés |
| `avant-entete-pharmacie-FR.png` / `apres-entete-pharmacie-FR.png` | bouton « Profil & paramètres » coupé, puis rangée repliée |
| `avant-barre-labo-FR.png` / `apres-barre-labo-FR.png` | icône « File des demandes » décalée, puis alignée |

Preuves :

| Contrôle | Résultat |
|---|---|
| Tests API | 874 réussis, 106 fichiers |
| Tests web | 184 réussis, 25 fichiers |
| e2e `screen-defects` (pile réelle, Chromium) | 6 réussis, dont les 2 nouveaux ; suite complète rejouée par la CI |
| Typecheck et lint, API et web | 0 erreur ; 2 avertissements préexistants |
| `validation:campaign:check` | vert, aucune source figée touchée, aucune clé i18n ajoutée |
| `metrics:check` | vert (998 tests déclarés : 825 API + 173 web, 42 e2e) |

Relevés non corrigés :

- *(Relevé infirmé au §8 : le démarrage est déjà sérialisé.)* Double envoi de « Commencer le suivi » (santé maternelle) : la lecture « une grossesse active ? » puis la création ne
  sont pas sérialisées, deux suivis actifs peuvent être créés. Le service maternité est une **source figée** de la
  campagne L9 en cours : correction à faire à l'ouverture de la campagne suivante, sur décision du porteur.
- Le verrou de clôture d'une téléconsultation expire après 60 s ; une clôture plus longue (fournisseur Daily lent)
  pourrait être rejouée, la relecture du statut sous le verrou limite ce cas sans l'exclure.
- Les deux nouveaux e2e d'écran n'ont pas été rejoués sur l'ancien code (l'écart est visible sur les captures « avant »).
- Le relevé « double appui sur pris » du second passage est corrigé ici (n° 17).

## 8. Quatrième passage (10 décembre 2026) : services figés par la campagne L9

Décision du porteur : « ouvre une nouvelle campagne et continuer dans le sens des corrections ». Les services de
maternité, d'éducation et d'ordonnances sont des sources de l'instantané L9 : `L9-2026-12-08B` est archivée et
`L9-2026-12-10` ouverte (fiche `docs/suivi/CAMPAGNE_L9_2026-12-10.md`). Aucun contenu clinique n'est modifié.

**Correction du relevé du §7** : le double envoi de « Commencer le suivi » **n'était pas un défaut**. La route passe par
`mutateOnce`, qui verrouille la ligne de l'utilisateur (`FOR UPDATE`) avant la lecture « grossesse active ? » ; trois
envois simultanés créent une seule grossesse. Un test le fixe désormais. Le défaut réel était sur la fin de suivi.

| # | Défaut | Conséquence | Correction | Test |
|---|---|---|---|---|
| 23 | Fin de suivi de grossesse par lecture puis `update`, hors `mutateOnce` | trois appuis simultanés réussissaient tous et réécrivaient la date de fin | transition conditionnelle `updateMany` sur `endedAt: null` ; 404 pour les suivants | `maternity.test.ts` : barrière sur la lecture ⇒ `[200, 404, 404]` (`[200, 200, 200]` avant) ; envoi triple du démarrage ⇒ une grossesse |
| 24 | Transitions du CMS éducation par lecture puis `update` | « valider » et « renvoyer » simultanés sur un même article réussissaient tous les deux ; l'état final dépendait de l'ordre d'écriture, le relecteur enregistré aussi | transition gardée par l'état lu (`updateMany` sur `status`), refus de transition sinon ; même règle pour soumission et publication | `education.test.ts` : `[200, 400]` et état final = celui du gagnant (`[200, 200]` avant) |
| 25 | Ordonnance créée puis signée (QR) en deux écritures séparées | un échec entre les deux laissait une ordonnance **ACTIVE sans QR**, visible du patient et impossible à délivrer | création et signature dans une transaction | `journeys.test.ts` : échec forcé de la signature ⇒ 500, aucune ordonnance créée (une ordonnance sans QR avant) |
| 26 | `consultationId` d'une ordonnance jamais vérifié | un médecin pouvait rattacher son ordonnance à la consultation d'un autre médecin ou d'un autre patient | la consultation doit être celle du médecin avec ce patient (rendez-vous), 404 sinon | `journeys.test.ts` : consultation d'un autre patient ⇒ 404, rien créé (201 avant) |

Les écrans concernés (maternité, vaccination, prescription, constantes) bloquent déjà le double envoi côté navigateur ;
les corrections portent sur le serveur, seul arbitre entre deux onglets ou deux appareils.

Preuves :

| Contrôle | Résultat |
|---|---|
| Tests API | 879 réussis (5 nouveaux, dont 4 rouges sur l'ancien code ; le 5ᵉ fixe un comportement déjà correct) |
| Tests web | 184 réussis |
| Typecheck et lint, API et web | 0 erreur ; 2 avertissements préexistants |
| `validation:check`, `validation:campaign:check` | verts sur `L9-2026-12-10` ; kit archivé `L9-2026-12-08B` intègre |
| Portées L9 | maternité, prescriptions et éducation changent d'empreinte ; triage, PEV, phrasier, constantes et UI native inchangés |
| `metrics:check` | vert |
