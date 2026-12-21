#!/usr/bin/env node
// Crée une nouvelle campagne vierge ; ne réécrit jamais un dossier de retour.
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { buildSnapshot, ROOT, sha256 } from './content.mjs';
import { CLINICAL_SCOPES, contentHash } from './check-l9-gate.mjs';
import { reviewArtifacts } from './prepare-l9.mjs';
import { buildLinguisticReview } from './linguistic-review.mjs';
import { buildClinicalReview } from './clinical-review.mjs';
import { REFERENCES, CONSULTED_ON } from './review-references.mjs';

// Registre des campagnes : une seule ACTIVE (sources courantes figées sur son
// instantané), les autres ARCHIVÉES (intégrité seule, jamais régénérées).
// Une nouvelle campagne = nouvel identifiant, base et instantané fixés ici
// explicitement, sur décision du porteur.
// L9-2026-10-14 : kit archivé le 7 novembre 2026 avec son instantané
// (correctifs pilote : les sources ont changé). Ses retours restent liés à 3e061d52….
// L9-2026-11-15 : kit archivé le 16 novembre 2026 avec son instantané (intégration
// du phrasier FON/YOR, décision du porteur). Ses retours restent liés à 8d0fd9c3….
// L9-2026-11-16 : kit archivé le 16 novembre 2026 avec son instantané (correction
// -C1 du phrasier, décision du porteur). Ses retours restent liés à 470492e2….
// L9-2026-11-17 : kit archivé le 19 novembre 2026 avec son instantané (lot
// export PDF/assurance/libellés admin, décision du porteur). Retours liés à 4d718ebd….
// L9-2026-11-29 : kit archivé le 6 décembre 2026 avec son instantané (lot de correction
// de la revue de code du 06/12, décision du porteur). Retours liés à a6bd7a2f….
// L9-2026-12-06 : kit archivé le 8 décembre 2026 avec son instantané (points restants
// de la revue des écrans du 08/12, décision du porteur). Retours liés à fb9da2d1….
// L9-2026-12-08 : kit archivé le 8 décembre 2026, le jour de son ouverture (abandon d'un paiement
// en attente, §5 autorisé par le porteur : deux clés de paiement ajoutées). Retours liés à 52e9bafa….
// L9-2026-12-08B : kit archivé le 10 décembre 2026 avec son instantané (recherche de défauts : doubles
// appuis sur des services figés, décision du porteur). Retours liés à 8f162397….
// L9-2026-12-10 : kit archivé le 21 décembre 2026 avec son instantané (revue complète : correction
// d'article, valeurs de laboratoire, textes FON retirés, seed ; décision du porteur). Retours liés à cd0e86fb….
export const ARCHIVE_ROOT = resolve(ROOT, 'docs/validation/archive/L9-3e061d52-2026-11-07');
export const ARCHIVE_ROOT_2026_11_15 = resolve(ROOT, 'docs/validation/archive/L9-8d0fd9c3-2026-11-16');
export const ARCHIVE_ROOT_2026_11_16 = resolve(ROOT, 'docs/validation/archive/L9-470492e2-2026-11-17');
export const ARCHIVE_ROOT_2026_11_17 = resolve(ROOT, 'docs/validation/archive/L9-4d718ebd-2026-11-19');
export const ARCHIVE_ROOT_2026_11_19 = resolve(ROOT, 'docs/validation/archive/L9-8119542a-2026-11-29');
export const ARCHIVE_ROOT_2026_11_29 = resolve(ROOT, 'docs/validation/archive/L9-a6bd7a2f-2026-12-06');
export const ARCHIVE_ROOT_2026_12_06 = resolve(ROOT, 'docs/validation/archive/L9-fb9da2d1-2026-12-08');
export const ARCHIVE_ROOT_2026_12_08 = resolve(ROOT, 'docs/validation/archive/L9-52e9bafa-2026-12-08');
export const ARCHIVE_ROOT_2026_12_08B = resolve(ROOT, 'docs/validation/archive/L9-8f162397-2026-12-10');
export const ARCHIVE_ROOT_2026_12_10 = resolve(ROOT, 'docs/validation/archive/L9-cd0e86fb-2026-12-21');
export const CAMPAIGNS = [
  {
    id: 'L9-2026-10-14', status: 'archived',
    baseCommit: '3e2eb7f2f72d9b5d9d4aee2a74d4b7f16ec7c620', baseLabel: 'main après fusion de PR #203',
    snapshot: '3e061d5232d7bc11fe4dc92134a1b2e8d0dc1753b503c38ba261365b514944ed',
    dir: resolve(ARCHIVE_ROOT, 'campaign-2026-10-14'), referenceDossier: resolve(ARCHIVE_ROOT, 'Dossier_Clinique_L9.docx'),
  },
  {
    // Décision du porteur du 15/11/2026 : identifiant et base main courante.
    id: 'L9-2026-11-15', status: 'archived',
    baseCommit: 'ed77d64ee2bbc66b7c461da8e402de7ea6e71a1b', baseLabel: 'main après fusion de PR #254',
    snapshot: '8d0fd9c3f628828092e4bbe659313896c359c4463efcab5f54df708a5cbe139b',
    dir: resolve(ARCHIVE_ROOT_2026_11_15, 'campaign-2026-11-15'), referenceDossier: resolve(ARCHIVE_ROOT_2026_11_15, 'Dossier_Clinique_L9.docx'),
  },
  {
    // Décision du porteur du 16/11/2026 : version qui intègre le phrasier FON/YOR.
    id: 'L9-2026-11-16', status: 'archived',
    baseCommit: '2503d9ccace61d36621fe274a550769166540263', baseLabel: 'phrasier FON/YOR, branche claude/phrasier-fon-yor (PR #257)',
    snapshot: '470492e2e311194981644188c115180c70e7976fdf8a63a0d05b07f1624ea94c',
    dir: resolve(ARCHIVE_ROOT_2026_11_16, 'campaign-2026-11-16'), referenceDossier: resolve(ARCHIVE_ROOT_2026_11_16, 'Dossier_Clinique_L9.docx'),
  },
  {
    // Décision du porteur du 16/11/2026 : version qui intègre la correction -C1 du phrasier.
    id: 'L9-2026-11-17', status: 'archived',
    baseCommit: '9b6a3190ffffda9181bd885526bdcdf685fd26d3', baseLabel: 'correction -C1 du phrasier, branche claude/compassionate-goldberg-5fdh2j',
    snapshot: '4d718ebd78521b5689b1e2f2eacd6c0b623e01c3d2771266dd7eec2fe8fc10bd',
    dir: resolve(ARCHIVE_ROOT_2026_11_17, 'campaign-2026-11-17'), referenceDossier: resolve(ARCHIVE_ROOT_2026_11_17, 'Dossier_Clinique_L9.docx'),
  },
  {
    // Décision du porteur du 19/11/2026 : version du dernier lot de code avant recette.
    id: 'L9-2026-11-19', status: 'archived',
    baseCommit: '780be911ce92bf8801599583489defe6cbd449db', baseLabel: 'export PDF du DMP, assurance déclarée, libellés admin (branche claude/compassionate-goldberg-5fdh2j)',
    snapshot: '8119542a0a194d07e0164534e3a6cb590b215a9246247cccda614166710da4e6',
    dir: resolve(ARCHIVE_ROOT_2026_11_19, 'campaign-2026-11-19'), referenceDossier: resolve(ARCHIVE_ROOT_2026_11_19, 'Dossier_Clinique_L9.docx'),
  },
  {
    // Décision du porteur du 29/11/2026 : lot de correction de la revue fonctionnelle (périmètre b).
    id: 'L9-2026-11-29', status: 'archived',
    baseCommit: '4243457b04dee1da81587299f2e7e1cca13883a9', baseLabel: 'lot de correction de la revue fonctionnelle du 29/11 (branche claude/compassionate-goldberg-5fdh2j)',
    snapshot: 'a6bd7a2f06990eb0c9e0a2de760e9eb09aab03bd9cd0c55af37013cc67fac3e8',
    dir: resolve(ARCHIVE_ROOT_2026_11_29, 'campaign-2026-11-29'), referenceDossier: resolve(ARCHIVE_ROOT_2026_11_29, 'Dossier_Clinique_L9.docx'),
  },
  {
    // Décision du porteur du 06/12/2026 (« TOUT ») : lot de correction de la revue de code.
    id: 'L9-2026-12-06', status: 'archived',
    baseCommit: '704f123adb9bdf53c037fdf094fa1b8eb37f83b3', baseLabel: 'lot de correction de la revue de code du 06/12 (branche claude/compassionate-goldberg-5fdh2j)',
    snapshot: 'fb9da2d19775f93abff69813cb7312e2a9fdb24f6f094eecc62d8106b3b9d508',
    dir: resolve(ARCHIVE_ROOT_2026_12_06, 'campaign-2026-12-06'), referenceDossier: resolve(ARCHIVE_ROOT_2026_12_06, 'Dossier_Clinique_L9.docx'),
  },
  {
    // Décision du porteur du 08/12/2026 : nouvelle campagne pour les points restants de la revue des écrans.
    id: 'L9-2026-12-08', status: 'archived',
    baseCommit: '83548348f067a997c478e59945b503e4da831a86', baseLabel: 'points restants de la revue des écrans du 08/12 (branche claude/adoring-mccarthy-66gss3)',
    snapshot: '52e9bafad69b18ec42d963a2112626c1fb600693789c0364168706029aaf6c77',
    dir: resolve(ARCHIVE_ROOT_2026_12_08, 'campaign-2026-12-08'), referenceDossier: resolve(ARCHIVE_ROOT_2026_12_08, 'Dossier_Clinique_L9.docx'),
  },
  {
    // Décision du porteur du 08/12/2026 (« corrige le paiement PENDING abandonné, j'autorise la revue §5 »).
    id: 'L9-2026-12-08B', status: 'archived',
    baseCommit: '65f87695be9c1e8d2514145fa824b3ad5f11f7b2', baseLabel: 'abandon d’un paiement en attente, §5 autorisé (branche claude/adoring-mccarthy-66gss3)',
    snapshot: '8f162397be0dd3b8cfcdff7b272d61c9d4ca1e1474ebef6e02f4b12477fc47b6',
    dir: resolve(ARCHIVE_ROOT_2026_12_08B, 'campaign-2026-12-08B'), referenceDossier: resolve(ARCHIVE_ROOT_2026_12_08B, 'Dossier_Clinique_L9.docx'),
  },
  {
    // Décision du porteur du 10/12/2026 (« ouvre une nouvelle campagne et continuer dans le sens des corrections »).
    id: 'L9-2026-12-10', status: 'archived',
    baseCommit: '8918b1856d5d912b9694ec209122192e5be51563', baseLabel: 'doubles appuis sur des services figés : grossesse, éducation, ordonnances (branche claude/kind-volta-pfhiqt)',
    snapshot: 'cd0e86fb71229efaef3e897b7b95e3ad1944a8026ef84a965ad51783936b42cf',
    dir: resolve(ARCHIVE_ROOT_2026_12_10, 'campaign-2026-12-10'), referenceDossier: resolve(ARCHIVE_ROOT_2026_12_10, 'Dossier_Clinique_L9.docx'),
  },
  {
    // Décision du porteur du 21/12/2026 (« Ouvrir L9-2026-12-21 » : revue complète, trois fonctions ajoutées).
    id: 'L9-2026-12-21', status: 'active',
    baseCommit: 'e7ee2b127eabcd3027e8a5c780622451e7afd0d4', baseLabel: 'revue complète : correction d’article, valeurs de laboratoire, textes FON retirés (branche claude/zen-darwin-n0gwd0)',
    snapshot: 'b3e22a55cf9b924f786203457ecd87f87979af321187d37dceb7ff5d34bfe14c',
    dir: resolve(ROOT, 'docs/validation/L9/campaign-2026-12-21'), referenceDossier: resolve(ROOT, 'docs/validation/L9/Dossier_Clinique_L9.docx'),
  },
];
export const ACTIVE_CAMPAIGN = CAMPAIGNS.find((campaign) => campaign.status === 'active');
export const ARCHIVED_CAMPAIGNS = CAMPAIGNS.filter((campaign) => campaign.status === 'archived');
export const CAMPAIGN_ID = ACTIVE_CAMPAIGN.id;
export const BASE_COMMIT = ACTIVE_CAMPAIGN.baseCommit;
export const SOURCE_SNAPSHOT = ACTIVE_CAMPAIGN.snapshot;
export const DEFAULT_DIR = ACTIVE_CAMPAIGN.dir;
const ARCHIVE = 'Kit_Relecteurs_L9.zip';
const GENERATOR_SOURCES = ['scripts/validation/prepare-review-campaign.mjs', 'scripts/validation/clinical-review.mjs', 'scripts/validation/linguistic-review.mjs', 'scripts/validation/review-references.mjs', 'scripts/docs/generate-l9-review-kit.cjs'];
const EXTRA_SOURCES = ['apps/web/src/lib/speech.ts', 'apps/web/src/components/chat/PhrasebookPanel.tsx'];
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const cell = (value) => `"${String(value !== null && typeof value === 'object' ? JSON.stringify(value) : value ?? '').replace(/"/g, '""')}"`;
export function objectsCsv(rows) {
  if (!rows.length) throw new Error('Une grille vide ne constitue pas un dossier de revue');
  const keys = Object.keys(rows[0]);
  if (rows.some((row) => JSON.stringify(Object.keys(row)) !== JSON.stringify(keys))) throw new Error('Colonnes incohérentes');
  return [keys, ...rows.map((row) => keys.map((key) => row[key]))].map((row) => row.map(cell).join(',')).join('\n') + '\n';
}

function criticalPriority(stats) {
  const missing = ['fon', 'yor'].map((locale) => stats.locales[locale].missingCritical);
  if (missing.every((count) => count === 0)) return 'aucune n\'est absente en Fɔ̀ngbè ni en Yorùbá, toutes restent à relire en premier';
  return `les clés critiques absentes (${missing[0]} en Fɔ̀ngbè, ${missing[1]} en Yorùbá) sont prioritaires`;
}

function guide(campaign) {
  const s = campaign.stats;
  return `# Campagne de relecture ${CAMPAIGN_ID}

Statut : PREPARED_FOR_REVIEW — dossiers vierges, aucune validation humaine attestée. Les relecteurs sont identifiés par le porteur ; leurs identités, habilitations et disponibilités restent à vérifier dans le circuit privé.

Base du code : ${BASE_COMMIT} (${ACTIVE_CAMPAIGN.baseLabel}). Snapshot SHA256 : ${campaign.sourceSnapshotSha256}. Chaque portée a sa propre empreinte dans campaign.json et les formulaires. Les empreintes supplémentaires du moteur vocal et du panneau phrasier documentent la recette ; elles ne changent pas le contrat L9.

## Documents à remettre

Le ZIP Kit_Relecteurs_L9.zip contient ce guide, les formulaires DOCX, le dossier clinique non signé existant et les grilles CSV. Le guide documentaire à partager est Guide_Relecteurs_L9.docx. Utiliser des copies privées des formulaires et CSV pour les retours ; conserver les modèles publics vierges. Importer les CSV dans le tableur avec encodage UTF-8 et séparateur virgule pour préserver Fɔ̀ngbè, Yorùbá et les diacritiques ; vérifier les caractères avant et après réexport.

| Destinataire | Documents | Retour attendu |
|---|---|---|
| Coordinateur clinique | Dossier_Clinique_L9.docx, Avis_Clinique_L9.docx, clinical-scopes.csv, clinical-cases.csv, references.csv | Avis distinct sur chacune des sept portées ; corrections exactes et références |
| Deux locuteurs Fɔ̀ngbè distincts | Avis_Linguistique_FON_L9.docx, ui.fon.review.csv, phrasebook.fon.review.csv, glossary.fon.csv | Relecture indépendante de tout le corpus, propositions et divergences |
| Deux locuteurs Yorùbá distincts | Avis_Linguistique_YOR_L9.docx, ui.yor.review.csv, phrasebook.yor.review.csv, glossary.yor.csv | Même processus pour Yorùbá |
| Équipe de recette avec public cible | source-questions.csv, usability-sessions.csv, grilles de langue | Sens restitué, erreurs observées, oralité et affichage sur appareils |

Un même binôme peut couvrir UI et phrasier dans sa langue. Une même personne habilitée peut couvrir plusieurs portées cliniques. Les profils suggérés dans clinical-scopes.csv aident à répartir le travail ; le porteur vérifie l'habilitation et la compétence de chaque signataire.

## Étape 1 — Cadrer la séance et figer le candidat

Nommer un coordinateur, attribuer les portées et convenir des dates dans le circuit privé. Avant la séance, fixer population, nombre de participants, appareils, scénarios et critères quantitatifs ; ce kit n'invente aucun seuil d'acceptabilité clinique. Utiliser uniquement des données synthétiques. Ouvrir les sources et écrans correspondant aux clés ; contextRoute et contextDescription sont volontairement vides et doivent être renseignés après observation, sans route inventée.

## Étape 2 — Traiter les réserves prioritaires

clinical-cases.csv présente ${campaign.clinicalCases} cas synthétiques ou constats d'inspection. observedOutput indique EXECUTED_PURE_SOURCE pour les modules purs ou STATIC_SOURCE_INSPECTION pour les constats de code. Ces sorties décrivent le comportement actuel : aucune n'est une recommandation de dose ou une décision clinique acceptée. La recette réelle sur écran, API et voix reste à effectuer.

Les posologies peuvent perdre fractions et unités, transformer une fréquence hebdomadaire en prises quotidiennes ou inverser une négation. Un triage sans réponses retourne HOME. Le calendrier vaccinal doit être confronté au calendrier béninois consolidé actuel : MenA, déploiement du vaccin paludisme, dates, rappels et rattrapage ; HPV requiert un arbitrage de périmètre au-delà des 15 mois actuels. Examiner aussi CPN, auto-mesures, alertes d'allergie et conseils éducatifs. Les options techniques proposées dans les cas sont à discuter, jamais préapprouvées.

## Étape 3 — Clarifier les sources FR/EN

Les ${campaign.sourceQuestions.length} questions SQ relèvent des ambiguïtés de sens, d'unités, d'abréviations, d'état ou d'action. Les résoudre avec le responsable produit et, si clinique, le professionnel compétent, avant traduction définitive. Ne pas choisir silencieusement entre deux intentions. Le glossaire contient des concepts sources et des pièges, avec termes natifs vierges.

## Étape 4 — Première relecture native complète

Chaque langue comprend ${s.ui.total} clés UI : en Fɔ̀ngbè ${s.locales.fon.present} textes existants et ${s.locales.fon.missing} manquants, en Yorùbá ${s.locales.yor.present} existants et ${s.locales.yor.missing} manquants ; le phrasier compte ${s.phrasebook.total} phrases, dont ${s.locales.fon.phrasebookMissing} sans texte Fɔ̀ngbè et ${s.locales.yor.phrasebookMissing} sans texte Yorùbá. Les textes déjà présents doivent aussi être relus : une relecture tracée dans docs/i18n/TRACABILITE_Relectures.md ne remplace pas l'avis d'ensemble demandé ici sur le contenu exact de la portée. P0 regroupe les ${s.ui.critical} clés critiques ; ${criticalPriority(s)}. Les fichiers critical.*.review.csv facilitent ce premier passage, mais seul le fichier ui.*.review.csv fait foi pour l'ensemble ; reporter toute observation P0 dans celui-ci. P1 puis P2 puis P3 suivent ; toutes les clés restent nécessaires. Q0/Q1/Q2 organisent le phrasier sans retirer l'exigence de double relecture.

Remplir proposedNative et primaryNotes. Conserver strictement les variables entre accolades, nombres, unités, négations, acteur, temporalité et degré d'urgence. Employer une orthographe et des diacritiques UTF-8 vérifiés. Aucune traduction automatique native ni texte natif généré n'est fourni par ce kit. Un texte identique au FR peut être un emprunt légitime : le signal sameAsFrench appelle une revue, pas un rejet automatique.

## Étape 5 — Deuxième relecture et contreseing clinique

Le second locuteur doit être une personne distincte. Faire d'abord restituer le sens indépendamment, puis confronter le candidat à la source et au contexte. Consigner divergences et arbitrages ; une réserve reste OPEN, DISPUTED ou TO_CORRECT jusqu'à correction et nouvelle revue. Les statuts de travail possibles sont OPEN, NEEDS_CONTEXT, TO_CORRECT, READY_FOR_SECOND_REVIEW, DISPUTED, ACCEPTED_FOR_IMPORT et REJECTED. ACCEPTED_FOR_IMPORT est un état de travail ; seul un dossier vérifié sur le contenu final autorise l'intégration.

Le professionnel relit questions et résultats du triage, calendriers, posologie et phrasier clinique. Chaque portée reçoit un avis explicite : à corriger, rejeté ou validé, avec périmètre et empreinte exacts. Un avis partiel ne valide pas les sept portées. Aucun champ décision, signature, nom ou date n'est prérempli.

## Étape 6 — Tester compréhension, voix et affichage

Sur appareil, demander : « Que vous demande ce message ? », « Que se passe-t-il si vous appuyez ici ? », « Qu'est-ce qui a été fait et que reste-t-il à faire ? », « À quoi correspondent ce nombre et son unité ? », « Dans quelle langue sera envoyé ce message ? ». Recueillir une restitution spontanée avant toute explication. Consigner erreur, aide nécessaire, action réellement choisie, appareil, langue et référence de version dans usability-sessions.csv ; les identifiants de session doivent être pseudonymes, sans données patient.

Contrôler diacritiques, police agrandie, troncatures, langue de repli, choix de langue cible du phrasier, nombres, unités et mises en garde. Écouter le son réellement produit : speech.ts mappe FON et YOR vers fr-FR. Une validation écrite ne valide pas cette prononciation. Toute confusion liée à urgence, prescription, consentement ou paiement ouvre une réserve, une correction et un nouveau test. Ne pas remplacer le test oral par une reconstruction textuelle du moteur vocal.

## Étape 7 — Appliquer les corrections et renouveler la revue

Ne pas modifier les algorithmes cliniques ou leurs consignes sur la seule base de ce kit. Le contrat L9 exige un diff exact approuvé, des tests pertinents et une nouvelle revue de la version corrigée. Une option à soumettre pour la posologie est de conserver intégralement le texte du prescripteur et de retirer les déductions ambiguës ; le professionnel doit approuver le périmètre et le rendu avant mise en œuvre.

Pour l'éducation, demander l'inventaire réel des articles publiés sur la cible : identifiants, révisions, langues, titres et corps, date d'export, empreinte de l'export. Le seed ne prouve pas le corpus de production. Le contreseing education doit inclure runtimeInventoryRef. Aucun accès à cette base de production n'est attesté dans ce dossier.

## Étape 8 — Recevoir les pièces et préparer l'intégration

Les formulaires remplis, signatures, identités, références nominatives et notes sensibles restent hors dépôt public. Le porteur vérifie identité, compétence, habilitation, deux personnes natives distinctes, dates réelles, portées, empreintes et résolution de toutes les réserves. Les quatre pièces natives portent sur FON/UI, FON/phrasier, YOR/UI et YOR/phrasier ; sept avis cliniques sont nécessaires.

Les grilles review.csv utilisent proposedNative et ne sont pas directement importables. Après vérification, produire un CSV conforme aux modèles source-messages.fon.csv ou source-messages.yor.csv. La revue couvre les ${s.ui.total} clés ; l'import porte seulement sur les ajouts et remplacements effectivement approuvés. Conserver les textes existants relus et acceptés sans les réimporter. L'importeur refuse les nouvelles valeurs identiques au FR ; un emprunt existant inchangé peut être couvert par la revue sans réimport, jamais inventer une reformulation pour contourner ce contrôle.

Exécuter l'import UI avec les identités et références vérifiées, d'abord en --dry-run --require-all sur les lignes sélectionnées pour l'import. Un remplacement demande --overwrite explicite. --require-all exige zéro rejet dans ce CSV, pas une preuve de revue complète ; vérifier séparément la couverture des ${s.ui.total} clés. Le phrasier natif passe par une PR dédiée, pas par cet importeur ; les grilles phrasebook.*.review.csv portent les mêmes phrases que le kit docs/i18n/phrasier, un seul retour par langue suffit. Après intégration, régénérer snapshot et dossier, comparer les empreintes finales et obtenir le contreseing sur le candidat final. Une signature de l'état initial incomplet ne prouve pas les traductions ajoutées ensuite.

Renseigner evidence.json uniquement à partir de pièces effectivement vérifiées, selon ../README.md et ../../../CONTRAT_Validation_L9.md. Le gate contrôle la cohérence des références, sans authentifier signature ni habilitation. Les contrôles techniques verts ne constituent ni validation humaine ni GO de lancement. Les gates L9, L10 et L11 restent distincts.

## Références publiques et limites

Les liens de references.csv ont été consultés le ${CONSULTED_ON}. Ils n'ont pas été reconsultés pour la campagne ${CAMPAIGN_ID} : vérifier leur actualité avant la séance. Les annonces nationales signalent des évolutions du PEV ; aucun calendrier national consolidé de 2026 n'a été obtenu. Demander ce document au référent PEV compétent. Les recommandations OMS sont des références professionnelles dont l'application locale, les populations et les mises à jour doivent être arbitrées ; aucune dose ni modification de sévérité n'est choisie dans ce kit.

## Vérification des modèles par l'équipe de développement

Commande : pnpm validation:campaign:check. Elle compare les sources, toutes les grilles vierges, les empreintes des artefacts et les documents OOXML. Pour une nouvelle copie des modèles de cette campagne, pnpm validation:campaign --output-dir <nouveau-dossier-vide>. La génération refuse un dossier existant pour protéger les retours et refuse un snapshot différent. Une future campagne exige un nouvel identifiant, sa base de code, ses références actualisées et un snapshot explicitement fixé dans l'outillage. Le contrôle du kit n'accorde aucune approbation et ne modifie pas evidence.json. Le ZIP contient les modèles ; sa copie remplie ne doit jamais être commitée.
`;
}

export function buildCampaignArtifacts(snapshot = buildSnapshot()) {
  if (snapshot.sourceSnapshotSha256 !== SOURCE_SNAPSHOT) throw new Error(`Version source différente : préparer explicitement une nouvelle campagne, sans réutiliser les dates ni la base du kit ${CAMPAIGN_ID}.`);
  const linguistic = buildLinguisticReview(snapshot);
  const clinical = buildClinicalReview(snapshot);
  if (JSON.stringify(clinical.scopes.map((row) => row.scope)) !== JSON.stringify(CLINICAL_SCOPES)) throw new Error('Les sept portées doivent rester celles du contrat L9');
  const fingerprint = (path) => ({ path, sha256: sha256(readFileSync(resolve(ROOT, path))) });
  const campaign = {
    schemaVersion: 1, campaignId: CAMPAIGN_ID, status: 'PREPARED_FOR_REVIEW', baseCommitSha: BASE_COMMIT,
    sourceSnapshotSha256: snapshot.sourceSnapshotSha256,
    scopes: clinical.scopes,
    nativeScopes: ['fon', 'yor'].flatMap((locale) => ['ui', 'phrasebook-native'].map((scope) => ({ locale, scope, contentSha256: contentHash(snapshot, scope, locale) }))),
    additionalRecipeSources: EXTRA_SOURCES.map(fingerprint), generatorSources: GENERATOR_SOURCES.map(fingerprint),
    stats: linguistic.stats, sourceQuestions: linguistic.questions, clinicalCases: clinical.cases.length,
    reserves: clinical.reserves, references: REFERENCES.map((row) => ({ ...row, consultedOn: CONSULTED_ON })),
    humanApprovals: [], runtimeEducationInventory: { status: 'NOT_PROVIDED', reference: '' },
  };
  const files = { 'campaign.json': json(campaign), 'README.md': guide(campaign), 'clinical-cases.csv': objectsCsv(clinical.cases),
    'clinical-scopes.csv': objectsCsv(clinical.scopes.map((row) => ({ ...row, reviewStatus: 'OPEN', decision: '', requiredCorrection: '', evidenceRef: '', runtimeInventoryRef: '' }))),
    'source-questions.csv': objectsCsv(linguistic.questions.map((row) => ({ ...row, decision: '', clarification: '', issueRef: '', reviewStatus: 'OPEN' }))),
    'references.csv': objectsCsv(campaign.references),
    'usability-sessions.csv': objectsCsv([{ sessionRef: '', locale: '', scope: '', keyOrCaseId: '', candidateContentSha256: '', deviceAndBrowser: '', scenario: '', spontaneousMeaning: '',observedAction: '', assistanceNeeded: '', errorObserved: '', diacriticsAndDisplay: '', actualSpeechAndVoice: '', result: 'NOT_RUN', issueRef: '', retestRef: '' }]),
  };
  for (const locale of ['fon', 'yor']) {
    files[`ui.${locale}.review.csv`] = objectsCsv(linguistic.uiSheets[locale]);
    files[`critical.${locale}.review.csv`] = objectsCsv(linguistic.uiSheets[locale].filter((row) => row.critical));
    files[`phrasebook.${locale}.review.csv`] = objectsCsv(linguistic.phrasebookSheets[locale]);
    files[`glossary.${locale}.csv`] = objectsCsv(linguistic.glossary.map((row) => ({ locale, ...row })));
  }
  const sourceFiles = Object.fromEntries(Object.entries(reviewArtifacts(snapshot)).filter(([name]) => name !== 'manifest.json').map(([name, data]) => [`source-${name}`, data]));
  Object.assign(files, sourceFiles);
  files['source-manifest.json'] = json({ schemaVersion: 1, sourceSnapshotSha256: snapshot.sourceSnapshotSha256, artifacts: Object.fromEntries(Object.entries(sourceFiles).map(([name, data]) => [name, sha256(data)])) });
  return { campaign, files };
}

export function writeNewCampaign(out, files) {
  if (existsSync(out)) throw new Error('Dossier existant : aucun écrasement autorisé. Utiliser --check ou un nouveau --output-dir.');
  for (const name of Object.keys(files)) if (!/^[a-zA-Z0-9_.-]+$/.test(name) || name === 'manifest.json' || name === ARCHIVE) throw new Error('Nom de fichier non autorisé');
  mkdirSync(out, { recursive: true });
  for (const [name, data] of Object.entries(files)) writeFileSync(join(out, name), data, { flag: 'wx' });
  writeFileSync(join(out, 'manifest.json'), json({ schemaVersion: 1, campaignId: CAMPAIGN_ID, artifacts: Object.fromEntries(Object.entries(files).map(([name, data]) => [name, sha256(data)])) }), { flag: 'wx' });
}

const zipProgram = `import sys,zipfile,json,pathlib
d=pathlib.Path(sys.argv[1]); mode=sys.argv[2]; m=json.loads((d/'manifest.json').read_text()); names=sorted([*m['artifacts'],'manifest.json']); archive=d/'${ARCHIVE}'
if mode=='build':
 with zipfile.ZipFile(archive,'x',compression=zipfile.ZIP_DEFLATED) as z:
  for n in names:
   info=zipfile.ZipInfo(n,(1980,1,1,0,0,0)); info.compress_type=zipfile.ZIP_DEFLATED; info.external_attr=0o100644<<16; z.writestr(info,(d/n).read_bytes())
else:
 with zipfile.ZipFile(archive) as z:
  assert z.namelist()==names, 'Inventaire ZIP différent'
  for n in names: assert z.read(n)==(d/n).read_bytes(), 'Contenu ZIP différent: '+n
`;
function zip(out, mode) {
  const result = spawnSync('python3', ['-c', zipProgram, out, mode], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || 'Échec de vérification du ZIP');
}

export function checkCampaign(out, expectedFiles) {
  const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
  if (manifest.schemaVersion !== 1 || manifest.campaignId !== CAMPAIGN_ID) throw new Error('Manifest de campagne invalide');
  const names = Object.keys(manifest.artifacts ?? {});
  const expectedNames = Object.keys(expectedFiles);
  const docNames = ['Guide_Relecteurs_L9.docx', 'Avis_Clinique_L9.docx', 'Avis_Linguistique_FON_L9.docx', 'Avis_Linguistique_YOR_L9.docx', 'Dossier_Clinique_L9.docx'];
  if (JSON.stringify([...names].sort()) !== JSON.stringify([...expectedNames, ...docNames].sort())) throw new Error('Inventaire de campagne incorrect');
  if (JSON.stringify(readdirSync(out).sort()) !== JSON.stringify([...names, 'manifest.json', ARCHIVE].sort())) throw new Error('Fichier inattendu dans les modèles publics');
  for (const name of names) {
    const data = readFileSync(join(out, name));
    if (sha256(data) !== manifest.artifacts[name]) throw new Error(`Modèle modifié : ${name}`);
    if (name in expectedFiles && !data.equals(Buffer.from(expectedFiles[name]))) throw new Error(`Modèle périmé : ${name}`);
  }
  if (!readFileSync(join(out, 'Dossier_Clinique_L9.docx')).equals(readFileSync(ACTIVE_CAMPAIGN.referenceDossier))) throw new Error('Dossier clinique différent de la référence L9');
  zip(out, 'check');
}

/**
 * Intégrité d'un kit ARCHIVÉ : empreintes du manifeste, inventaire exact,
 * instantané figé, ZIP et dossier clinique identique à celui de l'archive.
 * Ne régénère rien et n'approuve rien.
 */
export function checkArchivedCampaign(out, archivedDossier, campaign = ARCHIVED_CAMPAIGNS[0]) {
  const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
  if (manifest.schemaVersion !== 1 || manifest.campaignId !== campaign.id) throw new Error('Manifest de campagne invalide');
  const names = Object.keys(manifest.artifacts ?? {});
  if (JSON.stringify(readdirSync(out).sort()) !== JSON.stringify([...names, 'manifest.json', ARCHIVE].sort())) throw new Error('Fichier inattendu dans le kit archivé');
  for (const name of names) {
    if (sha256(readFileSync(join(out, name))) !== manifest.artifacts[name]) throw new Error(`Kit archivé modifié : ${name}`);
  }
  const source = JSON.parse(readFileSync(join(out, 'source-snapshot.json'), 'utf8'));
  if (source.sourceSnapshotSha256 !== campaign.snapshot) throw new Error('Kit archivé rattaché à un autre instantané');
  if (!readFileSync(join(out, 'Dossier_Clinique_L9.docx')).equals(readFileSync(archivedDossier))) throw new Error('Dossier clinique différent de celui de l’archive');
  zip(out, 'check');
}

function validateDocx(out) {
  const validator = spawnSync('python3', [resolve(ROOT, 'scripts/docs/validate-l9-review-kit.py'), out], { encoding: 'utf8' });
  if (validator.status !== 0) throw new Error(validator.stderr || validator.stdout || 'DOCX invalide');
  console.log(validator.stdout.trim());
}

export async function main(args = process.argv.slice(2)) {
  if (args.some((arg) => !['--check', '--output-dir'].includes(arg) && args[args.indexOf(arg) - 1] !== '--output-dir')) throw new Error('Argument inconnu');
  const index = args.indexOf('--output-dir');
  if (index >= 0 && (!args[index + 1] || args[index + 1].startsWith('--'))) throw new Error('--output-dir exige un nouveau chemin');
  const check = args.includes('--check');
  const out = resolve(index >= 0 ? args[index + 1] : DEFAULT_DIR);
  if (check) {
    // Kits archivés : intégrité seule, leurs retours restent liés à leur instantané.
    for (const archived of ARCHIVED_CAMPAIGNS) {
      checkArchivedCampaign(archived.dir, archived.referenceDossier, archived);
      validateDocx(archived.dir);
      console.log(`Kit archivé ${archived.id} intègre : ${archived.dir}, snapshot ${archived.snapshot}.`);
    }
  }
  const current = buildSnapshot();
  if (current.sourceSnapshotSha256 !== SOURCE_SNAPSHOT) {
    // Sources modifiées pendant la campagne active : ses avis porteraient sur une
    // autre version. L'archiver (décision du porteur) avant toute fusion.
    throw new Error(`Instantané courant ${current.sourceSnapshotSha256} différent de celui de la campagne active ${CAMPAIGN_ID} (${SOURCE_SNAPSHOT}) : sources modifiées pendant la campagne. Archiver la campagne et en ouvrir une nouvelle, sur décision du porteur.`);
  }
  const { campaign, files } = buildCampaignArtifacts(current);
  if (check) checkCampaign(out, files);
  else {
    if (existsSync(out)) throw new Error('Dossier existant : aucun écrasement autorisé. Utiliser --check ou un nouveau --output-dir.');
    const require = createRequire(import.meta.url);
    const { buildDocuments } = require('../docs/generate-l9-review-kit.cjs');
    const documents = await buildDocuments(campaign, files['README.md']);
    const dossier = readFileSync(ACTIVE_CAMPAIGN.referenceDossier);
    writeNewCampaign(out, { ...files, ...documents, 'Dossier_Clinique_L9.docx': dossier });
    zip(out, 'build');
  }
  validateDocx(out);
  console.log(`${check ? 'Vérifié' : 'Préparé'} : campagne ${CAMPAIGN_ID}, ${out}, snapshot ${campaign.sourceSnapshotSha256} ; aucun avis humain ajouté.`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
