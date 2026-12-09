# Revue des écrans par module — 8 décembre 2026

Branche `claude/adoring-mccarthy-66gss3`, depuis main `f16ee97` + lot de la revue de code du 06/12. Demande du porteur : revue complète des écrans, module par module, pour corrections.

## 1. Périmètre et méthode

- **Périmètre** : les 76 pages de `apps/web` et leurs composants, en six lots : patient (23 pages), médecin, pharmacie + laboratoire, diaspora + ASC, administration, socle commun (connexion, inscription, pages légales, navigation, hors-ligne).
- **Grille commune** par écran : parcours et états (chargement, vide, erreur, hors-ligne), actions et leurs refus, cohérence avec l'API, design system « Wax & Terre », accessibilité (focus, libellés), i18n, confidentialité §4.
- **Déroulé** : lecture par lot, vérification de chaque constat dans le code, corrections par lots de fichiers disjoints, relecture du diff.
- **Contraintes respectées** :
  - sources figées par la campagne `L9-2026-12-06` non modifiées (`validation:campaign:check` vert) ;
  - aucune clé i18n ajoutée (`messages.ts` est figé) : seules des clés existantes sont réutilisées ;
  - logique de paiement §5 non modifiée (affichage seulement) ;
  - aucune dépendance ajoutée, aucune migration.

## 2. Corrections appliquées

### 2.1 Serveur et socle (commit `da931a1`)

| Constat | Correction |
|---|---|
| `ConfirmDialog` reprenait le focus à chaque frappe dans un champ enfant (motif de refus, remboursement) | Focus posé à l'ouverture seulement ; nouvelle prop `confirmDisabled` |
| Messagerie : seuls les 50 **premiers** messages d'un fil étaient affichés | `listMessages` : la page 1 porte les plus récents (test ajouté) |
| Le patient ne pouvait pas ouvrir le fil de son médecin depuis un RDV | `doctorId` exposé par `GET /appointments` |

### 2.2 Espace patient

- **Téléconsultation jamais proposée à la réservation** : `teleconsultation` n'était pas transmis à la fenêtre de réservation depuis l'annuaire ni la fiche médecin. Corrigé.
- **Rendez-vous** : un paiement échoué ou annulé redevient payable ; refus de l'API affichés ; double appui sur l'annulation bloqué ; lien « Rejoindre » avec le médecin.
- **SOS** : un seul envoi à la fois (un double appui créait deux alertes et deux SMS) ; échec de clôture affiché ; plus de numéro factice `+2290100000000` quand `NEXT_PUBLIC_SOS_NUMBER` est vide.
- **DMP** : détail d'une entrée lisible par le patient ; partage désactivé tant que le profil n'est pas chargé ; révocation et ré-octroi protégés du double appui.
- **Rappels** : l'état « pris » est repris du serveur au rechargement, et annulé si l'envoi échoue.
- **Observance, pharmacie, assurance, fiche d'urgence, profil, résultats, pièces jointes, partage DMP, vie privée** : erreurs de chargement visibles, refus de l'API affichés, gardes de double appui, anneaux de focus, `aria-pressed`.
- **Tableau de bord** : tuile téléconsultation vers les rendez-vous, tuile messagerie, erreur des RDV affichée.

### 2.3 Espace médecin (commit `ded911a`)

- **Dossier partagé** : le médecin ne voyait que le **titre** des entrées partagées. Il lit désormais le contenu et les pièces jointes, dans la portée consentie (jeton de partage envoyé en en-tête).
- **Résultats de laboratoire** : pastille « Normal » retirée quand aucune valeur surveillée n'est reconnue.
- **Agenda** : bouton de confirmation d'un RDV en attente, lien vers le patient, statut calculé.
- **Téléconsultation, orientations, relecture éducative, statistiques, revenus, fiche professionnelle** : erreurs affichées, gardes de double appui, focus.

### 2.4 Pharmacie, laboratoire, diaspora, ASC (commit `ded911a`)

- **Pharmacie** : le scan affiche posologie, prescripteur et statut ; prix du stock validé ; suppression sous `ConfirmDialog` ; le dossier KYC annonce les deux pièces exigées.
- **Laboratoire** : un résultat vide n'est plus publiable ; garde de double envoi.
- **Diaspora** : une recharge saisie « 10,50 » ne devient plus 1 050 ; « Envoyer de l'argent » mène au carnet de proches.
- **ASC** : virgule décimale acceptée (la mesure était perdue en silence) ; erreurs affichées ; retrait d'un bénéficiaire.

### 2.5 Administration

- **Support** : la fiche du compte précédent ne reste plus affichée pendant le chargement du suivant ; note vidée à la sélection.
- **KYC** : approbation et rejet sous confirmation ; « Approuver » exige pour une pharmacie, comme pour un laboratoire, les deux pièces cochées (règle serveur).
- **Effacements, administrateurs, intégrations, éducation, campagnes** : actions sensibles sous `ConfirmDialog`, erreurs affichées dans le dialogue ou sous la ligne, pagination de l'éducation.
- **Utilisateurs** : pas d'action de suspension sur une ligne administrateur ; rôles et statuts traduits.
- **Finances** : affichage seul (erreur de remboursement dans le dialogue, erreur de webhook affichée).
- **Tableau de bord** : l'erreur remplace les zéros ; bloc KYC masqué sans le droit correspondant.

### 2.6 Socle commun

- **Déconnexion** : confirmation seulement s'il reste des actions hors-ligne non synchronisées, que la déconnexion efface.
- **Langue** : le changement est enregistré sur le compte (langue des SMS et notifications), sans bloquer.
- **Acceptation des conditions** : l'écran propose la déconnexion et le choix de langue.
- **Connexion et inscription** : retour à l'étape du numéro, « Renvoyer » désactivé pendant l'envoi.
- **Navigation basse** à trois entrées (ASC, laboratoire) centrée ; page 404 dans le design system ; anneaux de focus manquants.

## 3. Preuves

| Contrôle | Résultat |
|---|---|
| `pnpm --filter @digisante/web typecheck` | 0 erreur |
| `pnpm --filter @digisante/web lint` | 0 erreur |
| Tests web | 166 réussis |
| Tests API (PostgreSQL 16 et Redis locaux) | 838 réussis, 103 fichiers |
| `pnpm validation:campaign:check`, `validation:check` | verts, instantané `fb9da2d1…` inchangé |
| `pnpm i18n:check` | EN 100 %, FON/YOR 97 % (inchangé) |
| `pnpm metrics:check` | vert après mise à jour (792 tests API déclarés, 947 au total) |

**Limites** :

- aucun écran n'a été ouvert dans un navigateur ni sur appareil ; les e2e n'ont pas été lancés ;
- la CI de la PR ne démarre pas : GitHub refuse les jobs pour un motif de facturation du compte ;
- PostgreSQL local en version 16, pas 18.

## 4. Constats laissés ouverts

### 4.1 Textes Fɔ̀ngbè corrompus (à traiter en priorité)

17 textes FON et 1 texte YOR de `messages.ts` sont illisibles (caractères cyrilliques mal encodés, restes du premier jet machine). Un locuteur voit une suite de symboles.

- FON : `subscriptions.pending`, `subscriptions.confirmed`, `subscriptions.confirm`, `subscriptions.cancel_pending`, `legal.gate_desc`, `deletions.execute`, `revenue.definition`, `revenue.refunds`, `vault.erase_unowned`, `vault.resume`, `labkyc.save`, `labkyc.documents`, `dmpdoc.delete`, `referrals.cancel`, `referrals.cancel_title`, `proprofile.save`.
- FON `offline.sos_active` : une syllabe répétée sur toute la ligne.
- YOR : `subscriptions.cancel_pending`.

`messages.ts` est figé par la campagne L9 et ces textes exigent une relecture native : non corrigés ici. Le repli FR ne joue pas, puisqu'un texte existe.

### 4.2 Dans des fichiers figés par la campagne L9

- **Triage** : résultat « domicile » possible sans aucune réponse.
- **Maternité, vaccinations** : échecs d'enregistrement non affichés ; date maximale calculée en UTC.
- **Messagerie** (`ChatRoom`) : l'erreur d'envoi n'est jamais rendue ; focus et libellés. Panneau du phrasier : anneaux de focus (correction préparée puis retirée, le fichier est figé).
- **Prescription** : envoi possible avec des lignes incomplètes ; sélecteur de patient limité à 100 RDV.
- **Ordonnances patient** : statut de délivrance non affiché.
- **Constantes** : tension saisie à moitié acceptée.

### 4.3 Exigent une nouvelle clé i18n

- annulation par le patient d'un RDV payé : aucun avertissement sur le remboursement ;
- interprétation du médecin absente de `/patient/results` (aucun libellé adapté) ;
- message propre à `requiresNewShare` ; textes des dialogues de confirmation (titre seul aujourd'hui) ;
- titre de la page 404 ; libellé du mode audio ; « voir plus » dans l'annuaire ;
- tarif hors borne à l'inscription d'un médecin : valeur ignorée sans message.

### 4.4 Serveur ou paiement (§5) — décision requise

- un paiement `PENDING` abandonné bloque le RDV jusqu'à la réconciliation ;
- opérations financières : l'administrateur doit saisir l'identifiant interne du médecin ;
- notification de délivrance : texte français en dur dans `pharmacy.service.ts` ;
- `GET /reminders` renvoie tous les types de notifications programmées ; marquer « lue » une notification `PENDING` annule son envoi ;
- échéance d'assurance à minuit UTC ;
- `Pharmacy.geolat/geolong` jamais renseignés : le tri « près de moi » ne trie rien ;
- aucun écran pour modifier le corps d'un article ; catalogue d'assureurs présent seulement dans le seed ;
- `sw.js` : constante de version jamais incrémentée.

### 4.5 Produit et confidentialité

- le jeton de partage DMP figure dans l'URL de `/pro/patient` (§4 : à sortir de l'URL) ;
- les notifications ne portent aucun lien vers l'écran concerné ;
- `NEXT_PUBLIC_SOS_NUMBER` est vide dans les modèles préprod et prod : la ligne d'appel du contact d'urgence est masquée tant qu'elle n'est pas renseignée ;
- thème de l'espace ASC (bloc indigo, hors palette de l'espace) ;
- ouverture d'une pièce après un `await` (`window.open`) à vérifier sur iOS.

## 5. Suite

1. Décision du porteur sur une nouvelle campagne L9 pour corriger les points 4.1 à 4.3 (ils touchent tous `messages.ts` ou une source figée).
2. Arbitrage des points 4.4 et 4.5.
3. Recette sur appareil des écrans corrigés, puis nouvelle candidate.

## 6. Second lot — nouvelle campagne L9 et points restants (8 décembre 2026)

Décision du porteur du 08/12 : ouvrir une nouvelle campagne L9 et corriger les points restants. Campagne
`L9-2026-12-08` (base `8354834`, instantané `52e9bafa…`, fiche `docs/suivi/CAMPAGNE_L9_2026-12-08.md`) ; `L9-2026-12-06`
archivée à l'identique. Aucune migration, aucune dépendance, logique de paiement §5 non modifiée.

**Rectificatif du §4.1** : 17 textes FON étaient illisibles, aucun texte YOR. Le texte YOR de
`subscriptions.cancel_pending` est lisible et conservé.

### 6.1 Corrigés

| Point | Correction |
|---|---|
| 4.1 Textes FON illisibles | les 17 textes sont retirés : le français s'affiche jusqu'à la relecture native (aucune traduction automatique) |
| 4.2 Triage | pas de résultat sans toutes les réponses, sauf urgence dès qu'un signe rouge est coché |
| 4.2 Maternité, vaccinations | échecs affichés, gardes de double appui, date du jour en heure locale |
| 4.2 Messagerie, phrasier | erreur d'envoi affichée ; focus et libellés |
| 4.2 Prescription | ligne incomplète bloquante ; sélecteur de patient lisant jusqu'à 20 pages de RDV |
| 4.2 Ordonnances patient, constantes | statut de délivrance affiché ; tension incomplète refusée |
| 4.3 Clés nouvelles (26, FR/EN) | avertissement d'annulation d'un RDV payé, interprétation du médecin, `requiresNewShare`, textes des confirmations, page 404, mode audio, « voir plus », tarif hors borne |
| 4.4 Avis de délivrance | texte par gabarit, dans la langue du patient |
| 4.4 Rappels et notifications | `GET /reminders` ne renvoie que les rappels de traitement ; lire une notification en attente n'annule plus son envoi |
| 4.4 Assurance | couverture jusqu'à la fin du jour d'échéance à Porto-Novo |
| 4.4 Position des pharmacies | `PUT /pharmacy/location` et carte « position » sur le profil pharmacie : le tri « près de moi » peut trier |
| 4.5 Jeton de partage DMP | sorti de l'URL : fragment dans le lien, mémoire dans l'écran, URL nettoyée |
| 4.5 Thème ASC | bloc de signalement aligné sur le vert de l'espace |
| 4.5 Ouverture d'une pièce | lien de téléchargement, ou onglet ouvert avant l'attente (aperçu KYC admin) |

Le constat « `sw.js` : version jamais incrémentée » était infondé : rien à corriger.

### 6.2 Non corrigés

| Point | Raison |
|---|---|
| Paiement `PENDING` abandonné qui bloque le RDV jusqu'à la réconciliation | **corrigé ensuite, §7** (autorisation §5 du porteur) |
| Opérations financières : saisie de l'identifiant interne du médecin | exige une évolution de l'API admin ou finance |
| Notifications sans lien vers l'écran concerné | choix produit, modèle de données à étendre |
| Aucun écran pour modifier le corps d'un article ; assureurs seulement dans le seed | fonctions à spécifier |
| `NEXT_PUBLIC_SOS_NUMBER` vide dans les modèles préprod et prod | valeur à fournir par le porteur |

### 6.3 Écarts introduits ou relevés

- Un rappel créé par `POST /reminders` avec un titre libre n'apparaît plus dans `GET /reminders` ; le distinguer
  proprement demande une colonne, donc une migration.
- L'écriture de la position d'une pharmacie n'est pas auditée.
- `/pro/patient` ouvert sans jeton ne charge rien, même avec un consentement actif (antérieur à ce lot).
- Ordonnance émise hors ligne : l'écran annonce « signée et émise » alors qu'elle est en file (relevé, non vérifié).

### 6.4 Preuves du second lot

| Contrôle | Résultat |
|---|---|
| Typecheck et lint web | 0 erreur |
| Tests web | 166 réussis |
| Tests API (PostgreSQL 16 et Redis locaux) | 845 réussis, 103 fichiers |
| `pnpm i18n:check` | EN 100 %, FON 93 % (78 sans texte), YOR 95 % (61), 1 critique par langue |
| `validation:check`, `validation:campaign:check` | verts ; les sept kits archivés sont intègres |
| Dossier clinique L9 | régénéré, validation OOXML et concordance des empreintes |
| `pnpm metrics:check` | vert (195 endpoints, 954 tests déclarés) |

Limites inchangées : aucun écran ouvert dans un navigateur ni sur appareil, e2e non lancés (le scénario
`dmp-share-navigation` a été modifié sans être exécuté), CI de la PR bloquée par la facturation du compte GitHub.

## 7. Paiement en attente abandonné (§5, autorisé par le porteur le 8 décembre 2026)

**Constat** : un patient qui fermait la page FedaPay sans payer laissait un paiement `PENDING`. Le RDV restait
impayable tant que FedaPay ne clôturait pas la transaction, ce qui peut ne jamais arriver.

**Correction** : `POST /payments/:id/abandon`, et un bouton « Abandonner ce paiement en attente » sous confirmation sur
`/patient/appointments`.

| Règle | Détail |
|---|---|
| Qui | le payeur seul (404 pour tout autre compte, administrateur compris) |
| Quoi | un paiement de consultation rattaché à un RDV, en `PENDING` ou `PROCESSING` ; recharge : 400 ; paiement déjà réglé : 409 |
| Contrôle fournisseur | FedaPay est interrogé avant toute écriture ; un paiement approuvé est confirmé, jamais abandonné ; un refus amont est appliqué ; état illisible : 502, rien ne change |
| Écriture | transition conditionnelle vers `CANCELLED` et audit `PAYMENT_ABANDONED` dans une même transaction |
| Suite | le RDV redevient payable par le détachement existant ; une approbation ultérieure est signalée aux anomalies finance (D-10), sans effet automatique |

**Inchangé** : vérification HMAC, idempotence du webhook, crédit du portefeuille, capture, remboursement, réconciliation.

**Preuves** : 6 tests ajoutés (`payments.appointment-review.test.ts`), dont abandons simultanés (une seule transition)
et abandon concurrent d'une approbation (une seule issue). Re-tests des webhooks : suite API complète, 851 tests
réussis, 103 fichiers. FedaPay est simulé dans ces tests.

**Limites** :

- non rejoué en bac à sable FedaPay réel : à ajouter à la recette L10 (abandon, puis nouveau paiement ; abandon d'un
  paiement réglé entre-temps) ;
- si le patient règle l'ancienne page après l'abandon puis paie de nouveau, il est débité deux fois : le premier
  paiement est signalé aux anomalies et le remboursement reste manuel. L'écran en avertit avant l'abandon ;
- l'abandon ne couvre ni les recharges ni les abonnements (une recharge en attente ne bloque rien).

**Campagne L9** : les deux textes ajoutés (`appt.pay_abandon`, `appt.pay_abandon_confirm`) sont des clés critiques ;
`L9-2026-12-08` est archivée et `L9-2026-12-08B` lui succède (`docs/suivi/CAMPAGNE_L9_2026-12-08.md`). Compteurs :
196 endpoints, 960 tests déclarés.

## 8. CI et e2e (8 décembre 2026, après déblocage de la facturation GitHub)

La CI a démarré après le troisième lot. Sur la tête `2aa27cd` : `build-and-test` et `e2e` réussis (39 scénarios).
Les limites « e2e non lancés » et « CI bloquée » des §3 et §6.4 ne valent plus pour cette tête.

Les e2e ont révélé cinq écarts dus à la revue des écrans :

| Scénario | Cause | Traitement |
|---|---|---|
| `laboratory-kyc` | l'approbation KYC passe par une confirmation | scénario adapté |
| `post-l10-fixes` C1 | bouton de paiement en « FCFA » au lieu de « XOF » | scénario adapté |
| `private-teleconsultation` | bandeau « Mode audio » au lieu de « (AUDIO) » | scénario adapté |
| `conversation-privacy` | le bouton « Retour » nomme la conversation | scénario adapté |
| `private-teleconsultation` | en mode messagerie, le bandeau répétait le texte de la carte | **défaut corrigé** dans `ConsultationRoom` : pas de bandeau dans ce mode |

Les échecs de CI sur les commits intermédiaires de la branche (instantané L9 pas encore régénéré, scénarios pas
encore adaptés) sont sans objet. En local, le scénario `idempotent-sync` à deux onglets échoue de façon répétée
alors qu'il réussit en CI : cause locale non identifiée.

Reste non fait : aucun écran ouvert sur appareil ; abandon d'un paiement non rejoué en bac à sable FedaPay.

## 9. Troisième lot — points restants (9 décembre 2026)

Demande du porteur du 09/12 : corriger les points restants. Ce lot ne touche aucune source figée par la campagne
`L9-2026-12-08B` (aucune clé i18n ajoutée), n'ajoute ni migration ni dépendance et ne modifie pas la logique de
paiement §5. Un endpoint de lecture est ajouté.

### 9.1 Corrigés

| Point | Correction |
|---|---|
| Opérations financières : identifiant interne du médecin à saisir (§6.2) | `GET /admin/finance/doctors?q=` (scope `finance:read`, 2 caractères au moins, 10 résultats au plus) : recherche par nom ou téléphone parmi les comptes médecin non effacés ; réponse limitée à l'identifiant, au nom, à la spécialité, à l'habilitation et au statut du compte (ni téléphone ni e-mail). L'écran propose une recherche et remplit l'identifiant ; le champ d'identifiant reste utilisable |
| Notifications sans lien vers l'écran concerné (§6.2) | la carte ouvre l'écran déduit du type et du rôle (`lib/notification-target.ts`) : patient → RDV, ordonnances, résultats, SOS ; médecin → résultats de laboratoire. Aucun champ ajouté au modèle, donc aucune migration. `SYSTEM` et les couples non listés gardent le seul marquage « lue » |
| Position d'une pharmacie non auditée (§6.3) | écriture et audit `PHARMACY_LOCATION_SET` dans une même transaction ; l'audit ne porte que l'identifiant de l'officine, jamais les coordonnées |

### 9.2 Constat levé

- « Ordonnance émise hors ligne annoncée comme signée » (§6.3) : **infondé**. `POST /prescriptions` n'est pas une route
  rejouable ; hors ligne, le client lève une erreur avant tout envoi et l'écran n'affiche pas le succès.

### 9.3 Restent ouverts, avec ce qu'il faut pour les fermer

| Point | Ce qui manque |
|---|---|
| `/pro/patient` ouvert sans jeton ne charge rien, même avec un consentement actif | le serveur sait répondre sans jeton, mais chaque lecture sans consentement écrit un refus `DMP_DENIED` : charger d'office polluerait le journal à chaque visite de la fiche. Il faut soit un bouton explicite (nouvelle clé i18n, donc nouvelle campagne L9), soit une lecture « ai-je un partage actif ? » non auditée (`dmp.routes.ts` est une source figée) |
| Rappel créé par `POST /reminders` avec un titre libre absent de `GET /reminders` | une colonne distinguant l'origine du rappel, donc une migration |
| Modifier le corps d'un article | aucun endpoint de mise à jour ; `education.service.ts` est une source figée et la règle de retour en relecture médicale après modification est à spécifier |
| Catalogue d'assureurs seulement dans le seed | écran et API d'administration à spécifier (qui peut créer, que devient une couverture déclarée chez un assureur retiré) |
| `NEXT_PUBLIC_SOS_NUMBER` vide en préproduction et production | valeur à fournir par le porteur |

Relevé en passant, non traité : les notifications de résultat de laboratoire et d'alerte SOS ont un titre et un texte
en français en dur dans `laboratory.service.ts` et `sos.service.ts`, quelle que soit la langue du destinataire (§4).
Les passer par un gabarit, comme l'avis de délivrance, demande des textes FON/YOR relus.

### 9.4 Preuves

| Contrôle | Résultat |
|---|---|
| Typecheck et lint, API et web | 0 erreur |
| Tests API (PostgreSQL 16 et Redis locaux) | 852 réussis, 103 fichiers |
| Tests web | 170 réussis, 22 fichiers |
| `validation:campaign:check` | vert, campagne `L9-2026-12-08B` inchangée |
| `pnpm metrics:check` | vert (197 endpoints, 965 tests déclarés) |

Limites : aucun écran ouvert dans un navigateur ni sur appareil ; e2e non lancés en local (la CI les exécute). La
candidate `c52526a`, déclarée le 09/12, sera périmée par la fusion de ce lot.

