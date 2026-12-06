# Revue de code par module — 6 décembre 2026

Base : main `f16ee97` (après #275), candidate déployée en préproduction `bf828cf`. Revue faite à la demande du porteur
avant de poursuivre la recette L10. Cinq relectures parallèles (paiements, comptes et santé, rappels et notifications,
web, DMP), puis vérification de chaque constat dans le code avant correction.

Décision du porteur (06/12/2026, « TOUT ») : corriger l'ensemble, **paiements §5 compris**. Pour §5, la réponse vaut
revue explicite ; les re-tests des webhooks ont été rejoués (suite API complète).

Branche `claude/compassionate-goldberg-5fdh2j`, commits `74e45f1` (API santé, comptes, notifications), `08d3783`
(§5), `704f123` (web), puis clôture (campagne L9, compteurs, documentation).

## 1. Corrections

| Domaine | Constat | Correction | Preuve |
|---|---|---|---|
| Prescriptions | Contrôle d'allergie sensible aux accents (« Ibuprofène » ≠ « Ibuprofene ») et aveugle aux allergies saisies au DMP | Textes normalisés (casse, accents, espaces) ; titres des entrées DMP `ALLERGY` ajoutés au contrôle ; réponse sans nom d'allergie | `prescriptions.rules.test.ts`, `dmp.test.ts` |
| Effacement | Un médecin avec des RDV à venir pouvait être effacé ; fiche d'urgence conservée ; téléphone pharmacie/labo conservé | Refus tant qu'un RDV futur est ouvert (`openAppointments`) ; fiche d'urgence et téléphones vidés | `users.privacy.test.ts` |
| OTP | Vérification d'un code pendant une suspension : activation non gardée ; verrou de source pouvant être compté plusieurs fois | `updateMany` gardé sur `PENDING_VERIFICATION` ; verrou `SET NX` puis compteur | `auth.test.ts` |
| KYC | Deux `POST /kyc` simultanés pouvaient ouvrir deux dossiers ; une pièce pouvait être cochée hors revue, sans audit | Verrou `users` + dossier ouvert réutilisé ; coche réservée à `UNDER_REVIEW`, auditée `KYC_DOCUMENT_VERIFY` | `kyc.test.ts` |
| Annuaire | Fiche détaillée d'un médecin suspendu ou non vérifié encore servie ; tarif 0 ou décimal accepté | Même filtre que l'annuaire ; tarif entier 1…1 000 000 ; erreur métier affichée dans la fiche pro | `professionals.test.ts` |
| Notifications | `take: limit` sans ordre : une alerte SOS pouvait rester hors du lot derrière des rappels ordinaires | Sélection par type, dans l'ordre de priorité | `notifications.test.ts` |
| Rappels | Rappel de traitement réglé entre 23:56 et 23:59 jamais émis (cron toutes les 5 min) | Rattrapage de l'occurrence de la veille dans les 30 min ; `lastGeneratedOn` = heure de l'occurrence | `reminders.medication.test.ts` |
| §5 Tarif | Le prix d'un RDV suivait le tarif courant du médecin, modifiable après la réservation | Migration 39 `appointments.fee`, figé à la réservation ; RDV antérieurs : repli sur le tarif courant | `payments.appointment-review.test.ts` |
| §5 Référence | Depuis M6, plusieurs tentatives sur un même RDV partageaient la même `merchant_reference` | Suffixe aléatoire par tentative | idem |
| §5 Remboursement | Motif libre écrit dans l'audit (lu par l'admin) et dans l'historique du portefeuille ; annulation d'une recharge dépensée = solde négatif silencieux | Plus de motif libre, origine codée ; solde négatif seulement sur choix explicite de l'opérateur | idem, `payments.test.ts` |
| §5 Anomalies | Abonnement payé sans droit PRO (abandon puis confirmation tardive, révocation) invisible | Nouvelle clause d'anomalie si aucune opération REFUND | `finance.review.test.ts` |
| Envoi à un proche | Double appui après réponse perdue = double débit ; notification/audit hors transaction ; verrous en ordre variable | Clé d'idempotence, verrous ordonnés, effets dans la transaction | `beneficiaries.test.ts` |
| Web chat | Accusé de lecture en échec ambigu bloquait l'envoi du message suivant ; erreur en français codé en dur | Accusé jamais mis en file ; `PendingReviewError` traduite | `client.vault.test.ts` |
| Web hors ligne | Coffre fermé : les actions scellées plus anciennes étaient invisibles et un nouvel envoi les doublait | Comptage par métadonnées et refus tant que le coffre est fermé | idem |
| Web téléconsultation | Échec ambigu de la clôture : le médecin restait dans une salle peut-être déjà close | Relecture de l'état avant de rester | revue de code |
| Web push | Un écouteur de premier plan par reprise de session : notification affichée N fois | Écouteur unique par page | revue de code |
| Web recharge | Refus métier remplacé par l'erreur générique | `apiErrorMessage` | revue de code |

## 2. Résultats locaux

- API : 103 fichiers, **837 tests exécutés verts** (PostgreSQL 16 local, Redis), dont les webhooks FedaPay (HMAC
  valide/invalide, idempotence, réconciliation, approbation tardive).
- Web : **166 tests verts** ; typecheck et lint API/web verts.
- `pnpm i18n:check` : EN 100 %, FON/YOR 97 % (35 clés sans texte, 0 critique).
- `pnpm validation:campaign:check`, `pnpm validation:check`, `pnpm preprod:check`, `pnpm metrics:check` verts.
- Compteurs : 39 migrations, 946 tests déclarés (791 API + 155 web) + 36 e2e.

## 3. Conséquences pour la recette

- **Candidate `bf828cf` périmée** (code §5 et migration 39). Après fusion : `preprod:qualify` sur le nouveau SHA,
  redéploiement (sauvegarde avant/après, 39/39 migrations), rejeu des cas d'infrastructure déjà PASS.
- **Campagne L9** : `L9-2026-11-29` archivée, `L9-2026-12-06` ouverte (portées phrasier et prescriptions changées ;
  phrases et rendu de posologie inchangés, contrôle d'allergie à confirmer cliniquement).

## 4. Limites

- Tests contre fournisseurs **simulés** : aucune recette FedaPay réelle (S1–S10) n'est attestée par ce lot.
- Les corrections web sans test unitaire dédié (téléconsultation, push, recharge) sont à vérifier en recette sur appareil.
- Les deux défauts d'outillage notés le 05/12 (`verify-chain.mjs` en session non UTC, mode des fichiers du magasin)
  restent à traiter hors recette : ils changent l'instantané L10.
