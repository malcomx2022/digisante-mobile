# Revue complète — fonctionnalités et écrans — 21 décembre 2026

Branche `claude/zen-darwin-n0gwd0`, depuis main `d9a813f`. Demande du porteur : refaire une revue complète du projet
pour finaliser ce qui reste, côté fonctionnalités et côté écrans.

## 1. Méthode

- **Base de référence** avant toute modification : lint, typecheck, 879 tests API, 184 tests web, parité i18n,
  compteurs, intégrité de la campagne L9 — tout vert.
- **Appariement automatique** des routes de l'API (198) aux appels du web, des liens internes aux pages (76) et
  recherche de chaînes en dur. Résultat : aucun endpoint métier sans écran, aucun appel web sans route, aucun lien
  cassé, aucune page inatteignable.
- **Parcours réel dans Chromium** sur la pile complète (web compilé, API, PostgreSQL, Redis, données du seed) :
  67 écrans mobiles des six rôles du seed, l'espace ASC, puis les écrans d'administration en format bureau. Pour
  chaque écran : erreurs console, exceptions, réponses d'API en erreur, clés i18n brutes, débordement horizontal,
  capture.
- Chaque correction de comportement est accompagnée d'un test.

## 2. Défauts corrigés

| # | Défaut | Conséquence | Correction | Preuve |
|---|---|---|---|---|
| 1 | Résultat de laboratoire : `values` accepté sans contrôle de forme (`z.unknown()`) | un objet `{ value, unit }` s'affichait « [object Object] » chez le patient et le médecin, était lu tel quel par la lecture vocale, et **échappait à la détection de valeur critique** | contrat serveur : chaque valeur est un nombre ou un texte court (422 sinon) ; `formatLabValue` rend lisibles les anciens résultats | `laboratory.sealing.test.ts` ; `lab-values.test.ts` ; captures `avant/apres-resultats-patient.png` |
| 2 | État vide, erreur ou chargement placé en tête de page | le texte chevauchait la barre kente de l'en-tête (notifications de tous les espaces, rappels, relecture, effacements, intégrations) | classe `state-block` sur `Loading`/`ErrorState`/`Empty` + règle CSS unique | e2e `screen-defects` (état vide sous l'en-tête) |
| 3 | Intertitre en tête de page (RDV patient, Ops admin) | même chevauchement | marge haute sur le premier bloc | captures `avant/apres-admin-ops-mobile.png` |
| 4 | Espace admin sur mobile | la barre de navigation basse flottait au milieu de l'écran sur les pages courtes | coquille `AdminShell` en colonne sur mobile | parcours |
| 5 | Badge de statut étiré en hauteur (ordonnances) | pastille déformée à côté d'un titre sur deux lignes | `h-fit` dans `Badge` | parcours |
| 6 | Salle de téléconsultation sans session | bouton « Terminer la consultation » affiché alors qu'aucune consultation n'est ouverte | bouton conditionné à la session | parcours |
| 7 | Formulaire ASC : village et téléphone côte à côte sur mobile | placeholder du téléphone tronqué | champs empilés sous `sm` | e2e existant |
| 8 | Seed : profil SUPER_ADMIN à 14 scopes, résultat de labo en objets | sur une base de démonstration, Veille sanitaire et Intégrations répondaient 403 ; le résultat s'affichait « [object Object] » | seed aligné sur les 17 scopes et sur le contrat des valeurs | re-parcours admin sur base neuve : plus aucun 403 (`apres-admin-campagnes.png`) |
| 9 | Cinq textes Fɔ̀ngbè illisibles (répétitions du brouillon machine) : `vault.unsupported`, `vault.limits`, `vault.snapshot_scope`, `pharmacie.not_verified`, `dmpdoc.title` | texte incompréhensible à l'écran | retirés : le repli français joue jusqu'à la relecture native (jamais de traduction machine) | `pnpm i18n:check` |

## 3. Fonctions ajoutées (décision du porteur du 21/12/2026)

### 3.1 Ouvrir un dossier déjà partagé (médecin)

Sur la vue 360° patient, le médecin devait rescanner le QR à chaque visite, même avec un partage encore actif.
Bouton **« Ouvrir le dossier partagé avec moi »** : lecture sans jeton, que le serveur n'accorde que pour les entrées
d'un partage actif. La lecture n'est **jamais lancée d'office** (un refus est journalisé `DMP_DENIED`) ; sans partage
actif, l'écran l'explique et laisse la saisie du jeton. Aucune modification du serveur.
Preuve : e2e `dmp-share-navigation` (aucun appel avant le clic, lecture après, refus expliqué).

### 3.2 Corriger un article d'éducation (admin)

`PATCH /education/:id` (scope `education:write`), bouton « Modifier » sur `/admin/education`.

- Brouillon : corrigé sur place.
- Article **relu ou publié** : il repart en relecture médicale, quitte la publication, et le relecteur précédent est
  effacé. Sans nouvelle relecture, pas de republication.
- **Pendant une relecture : refusé (409)**. Sinon le médecin validerait un texte qu'il n'a pas lu.
- Écriture conditionnelle sur l'état lu : une publication ou une relecture concurrente fait échouer la correction.
- Les traductions sont conservées ; l'écran rappelle de les mettre à jour (étape Traduction).

Preuve : `education.rules.test.ts`, `education.test.ts` (parcours complet et concurrence correction ∥ publication).

### 3.3 Catalogue des assureurs (admin)

Écran `/admin/insurers` et routes `/api/v1/admin/insurers` (liste, ajout, désactivation, réactivation), scope
`admin:manage`. Migration additive `20261221092205_insurance_disabled_at`.

- **Jamais de suppression.** Un assureur désactivé n'est plus proposé et n'accepte plus de déclaration ; les
  couvertures déjà déclarées restent visibles par leurs titulaires.
- Transitions gardées par l'état d'origine (un double appel : 409, un seul audit). Audits `INSURANCE_CREATE`,
  `INSURANCE_DISABLE`, `INSURANCE_ENABLE` : identifiants seulement.
- §4 : l'admin ne voit qu'un **nombre** de couvertures par assureur, aucune donnée patient.
- Le cache du catalogue est invalidé à chaque écriture.

Preuve : `admin.insurance.test.ts` (droits, validation, désactivation, audit, absence de route de suppression).

## 4. Résultats

| Contrôle | Résultat |
|---|---|
| Lint, typecheck | verts |
| Tests API | 888 exécutés, 888 réussis (107 fichiers) |
| Tests web | 187 réussis (26 fichiers) |
| e2e (pile réelle) | 47 réussis |
| i18n | EN 100 % ; FON 1113/1217 ; YOR 1135/1217 ; 3 clés critiques sans texte par langue (inchangé) |
| Compteurs | 202 endpoints REST, 77 pages, 40 migrations (`pnpm metrics:check` vert) |

§5 (paiements) : non touché. Aucune dépendance ajoutée.

## 5. Captures (`docs/revue/complete-2026-12-21/`)

`avant/apres-resultats-patient.png`, `avant/apres-admin-ops-mobile.png`, `apres-admin-campagnes.png`,
`nouveau-assureurs-mobile.png`, `nouveau-assureurs-bureau.png`, `nouveau-assureurs-confirmation.png`,
`nouveau-article-modifier.png`, `nouveau-dossier-partage-bouton.png`, `nouveau-dossier-partage-refus.png`.

## 6. Limites et points ouverts

- Aucun appareil réel : tout est vérifié dans Chromium, format mobile et bureau. Safari iOS non vérifié.
- **Relecture native** : 104 clés FON et 82 clés YOR sans texte (repli français), dont 3 critiques par langue. Les 19
  nouvelles clés de ce lot en font partie. Trois textes douteux laissés à la relecture : FON `vault.legacy` et
  `finance_ops.anomalies_notice`, YOR `finance_ops.manual`.
- **Contreseing clinique** : nouvelle campagne `L9-2026-12-21` ; les portées touchées sont à faire relire.
- Articles du seed : identifiants non conformes (`seed-content-N`), donc non modifiables ni publiables par l'API
  (422). Données de démonstration seulement ; un article créé par l'écran n'est pas concerné.
- `PATCH /education/:id/translations` reste accepté quel que soit l'état de l'article (comportement antérieur) :
  l'écran ne le propose qu'à l'étape Traduction. À restreindre côté serveur si le porteur le souhaite.
- `POST /reminders` avec un titre libre : aucun écran ne l'appelle, et un tel rappel n'apparaît pas dans
  `GET /reminders`. Laissé en l'état.
- `NEXT_PUBLIC_SOS_NUMBER` : à fournir par le porteur ; sans lui, aucun numéro d'urgence n'est affiché.
- La candidate précédente est périmée (migration 39 → 40) : nouvelle candidate à déclarer après fusion.
