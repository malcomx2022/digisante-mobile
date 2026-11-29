# Revue fonctionnelle D — module admin (main dbf8342, lecture seule)

Périmètre : `apps/api/src/modules/admin/*.routes.ts` (préfixe `/api/v1/admin`, enregistré `apps/api/src/server.ts:164-166`), pages `apps/web/src/app/admin/**`, clients `apps/web/src/lib/api/{admins,support,finance,ops,campaigns,integrations}.ts`, `components/spaces/AdminShell.tsx`, `components/admin/FinanceOperations.tsx`.
Préfixe implicite `/api/v1/admin` pour tous les chemins ci-dessous. **43 routes revues.**

Gardes communes (vérifiées) :
- `adminGuards` (`admin.shared.ts:51-57`) : `withScope` = `authenticate` + `requireRole('ADMIN')` + `requireScope(...)`. `requireScope` refuse un profil suspendu et exige tous les scopes (`lib/rbac.ts:52-60`). Garde `admin` = profil actif avec au moins un scope (`rbac.ts:67-73`).
- `campaigns.routes.ts:50-52` et `integrations.routes.ts:141-143` reconstruisent la même chaîne localement : c'est équivalent.
- `authenticate` relit `User.status` à chaque requête (`plugins/authenticate.ts:12-22`) : un compte SUSPENDED reçoit un 401.
- Erreurs : `zParse` renvoie 422 et `badRequest`/`notFound`/`forbidden` renvoient `{code,message}`. C'est normalisé partout.
- Client web : les routes admin ne sont pas dans `REPLAYABLE_ROUTES` (`packages/shared/src/sync.ts:6-15`). `post`/`patch` partent donc toujours en direct et lèvent `OfflineError` hors ligne (`client.ts:259-260`). Pas de mise en file.

## 1. Tableau par sous-module

Légende Test : ✅ = test d'intégration dédié · ~ = couvert indirectement · ✗ = aucun.

### Tableau de bord (`admin.dashboard.routes.ts`)
| Méthode | Chemin | Scope | Validation | §4/secrets | Audit | Page web | Test | Remarque |
|---|---|---|---|---|---|---|---|---|
| GET | /me | `admin` (profil actif) | — | ok | n/a | AdminShell, /admin/menu | ✅ admin.test:54 | Si l'appel échoue (suspendu, sans profil), la nav reste « optimiste » et affiche tout (`AdminShell.tsx:136`, `menu/page.tsx:33`). |
| GET | /metrics | `admin` | — | agrégats seuls | n/a | /admin (`page.tsx:39`) | ✅ :257 | Le volume des paiements COMPLETED est visible sans `finance:read` (ex. preset CONTENT). |

### Audit (`admin.audit.routes.ts`)
| GET | /audit | audit:read | pagination + `action` (string, sans borne de taille) | `redactAuditMetaForAdmin` (:28) | n/a | /admin/audit | ✅ :78 + release-audit (masquage) | Le filtre `action` n'existe pas dans l'UI. Le scope `audit:export` n'a aucune route (scope mort). |

### Utilisateurs (`admin.users.routes.ts`)
| GET | /users | users:read | q ≤ 120, enums rôle/statut/langue | identité seule | n/a | /admin/users, /admin/support (recherche) | ✅ :95 | Pas de filtre `lang` dans l'UI. Les comptes effacés apparaissent (`phone=deleted:<id>`). |
| POST | /users/:id/suspend | users:write | cuid | ok | USER_SUSPEND (hors tx) | /admin/users + ConfirmDialog | ✅ release-audit:257 | Refuse ADMIN et soi-même (:47). |
| POST | /users/:id/activate | users:write | cuid | ok | USER_ACTIVATE | idem | ✅ kyc.suspension:85 | **Ne vérifie pas `deletedAt`** (🟠 D-1). Aucun contrôle de l'état précédent. |

### Administrateurs (`admin.admins.routes.ts`)
| GET | /admins | admin:manage | pagination | téléphone + nom | n/a | /admin/admins | ~ admin.test:81 | |
| POST | /admins | admin:manage | phone ≥ 6, preset enum | ok | ADMIN_CREATE (preset, scopes) | /admin/admins, **sans confirmation** | ✅ :60 | Passe `User.role` en ADMIN quel que soit le rôle d'origine (🟠 D-3). L'upsert permet de se rétrograder soi-même (🟠 D-2). |
| PATCH | /admins/:id | admin:manage | preset OU scopes | ok | ADMIN_SCOPE_CHANGE | select preset, sans confirmation | ✅ :85 (anti-verrouillage) | Liste `scopes` explicite sans écran. Accorde `integrations:write` hors SUPER_ADMIN (🟡 D-10). |
| POST | /admins/:id/suspend | admin:manage | cuid | ok | ADMIN_SUSPEND | ConfirmDialog | ✗ | Pas d'auto-suspension (:51). Le refus du profil suspendu n'est testé que sur finance (`finance.test.ts:171`). |
| POST | /admins/:id/activate | admin:manage | cuid | ok | ADMIN_ACTIVATE | ConfirmDialog | ✗ | |

### Support / OTP (`admin.support.routes.ts`)
| GET | /support/account/:id | support:write | cuid | identité, verrou, activité (action/ip/date), notes | n/a | /admin/support | ✅ :111 | Lecture placée sous un scope d'écriture. La recherche dépend en plus de `users:read`. |
| POST | /support/account/:id/unlock | otp:write | cuid | ok | OTP_RESET, meta `{phone}` | ConfirmDialog | ✅ :111 | Le bouton n'est pas masqué sans `otp:write`. Téléphone en clair dans l'audit (🟡 D-13). |
| POST | /support/account/:id/notes | support:write | 1..2000 | texte libre opérationnel | **aucun** | /admin/support | ✅ :111 | 🟡 D-12. |

### Finances (`admin.finance.routes.ts`, logique dans `payments/finance.service.ts`, §5)
| GET | /finance/operations | finance:read | pagination | aucune identité | n/a | FinanceOperations:20 | ✅ finance.test:168 | |
| GET | /finance/anomalies | finance:read | pagination | ok | n/a | FinanceOperations:21 | ✅ finance.review:123 | |
| GET | /finance/eligible | finance:read | doctorId cuid | ok | n/a | FinanceOperations:22 | ✅ :245 | |
| POST | /finance/payments/:id/external-refund | finance:write | cuid | ok | dans le service | FinanceOperations:33 + ConfirmDialog | ✅ :189 | |
| POST | /finance/payouts | finance:write | payoutSchema | ok | service | FinanceOperations:31 | ✅ :39/170 | |
| POST | /finance/operations/:id/start | finance:write | cuid | ok | service | ConfirmDialog | ✅ :38 | |
| POST | /finance/operations/:id/cancel | finance:write | cuid | ok | service | ConfirmDialog | ✅ :38 | |
| POST | /finance/operations/:id/complete | finance:write | proofSchema | ok | service | ConfirmDialog | ✅ :38 | |
| GET | /finance/payments | finance:read | pagination + statut enum | sans payeur | n/a | /admin/finance | ✅ admin.test:195 | |
| GET | /finance/overview | finance:read | days 1..365 | agrégats | n/a | /admin/finance | ✅ :147 | |
| POST | /finance/payments/:id/refund | finance:write | reason ≤ 200 | ok | PAYMENT_REFUND (service) | /admin/finance + ConfirmDialog + apiErrorMessage, gated `canRefund` | ✅ :223 | |
| GET | /finance/webhooks | webhooks:read | pagination | ip, fedapayId | n/a | /admin/finance (nav gated `finance:read`) | ✅ :147 | Compte aussi les paiements WALLET comme « webhooks acceptés » (🟡 D-9). Aucun état d'erreur affiché. |

### Ops (`admin.ops.routes.ts`)
| GET | /ops/health | ops:read | — | compteurs seuls (DMP_DENIED/SOS_ALERT/LAB_CRITICAL en nombres) | n/a | /admin/ops | ✅ :240 | Backlog sur PENDING seul, alors que la source unique est `reconciliationWhere` (🟠 D-5). Seuls 2 générateurs sur 5 sont suivis (🟡). |

### Effacement APDP (`admin.deletions.routes.ts`, service `users.privacy.ts`)
| GET | /deletion-requests | users:read | statut enum | téléphone/nom masqués si effacé | n/a | /admin/deletions | ✅ users.privacy.test:95 | `take: 100` sans pagination (`users.privacy.ts:65`). Aucun filtre statut dans l'UI. |
| POST | /deletion-requests/:id/execute | users:write | cuid | ok | ACCOUNT_DELETION_* en tx, compteurs | ConfirmDialog | ✅ :97/118 | Ne révoque pas l'allowlist de refresh (voir D-1). L'UI affiche une erreur générique. |
| POST | /deletion-requests/:id/reject | users:write | motif 3..500 | motif hors audit | ACCOUNT_DELETION_REJECT `{requestId}` | ConfirmDialog + champ | ✅ :78 | |

### Campagnes (`campaigns.routes.ts`, `campaigns.service.ts`)
| GET | /campaigns | campaigns:write | — | non médical | n/a | /admin/campaigns | ~ | take 100 sans pagination. |
| GET | /campaigns/audience | campaigns:write | enums | compte | n/a | formulaire (aperçu de portée) | ✅ :64 | |
| GET | /campaigns/:id | campaigns:write | cuid | ok | n/a | **aucun appelant** (`campaignsApi.get` jamais utilisé) | ✗ | Orpheline. |
| POST | /campaigns | campaigns:write | strict FR+EN/FON/YOR, canal enum | ok | **aucun** | formulaire | ✅ | 🟡 D-12. |
| PUT | /campaigns/:id | campaigns:write | idem, CAS sur DRAFT | ok | aucun | **aucun appelant** | ✅ :113/204 | Orpheline : impossible de corriger un brouillon. |
| DELETE | /campaigns/:id | campaigns:write | CAS DRAFT | ok | aucun | **aucun appelant** | ✅ :113 | Orpheline : impossible de supprimer un brouillon. |
| POST | /campaigns/:id/send | campaigns:write | cuid | contenu hors audit | CAMPAIGN_SENT en tx (métadonnées) | ConfirmDialog | ✅ :71/180/192 | Erreur générique `campaigns.send_error`. |

### Intégrations (`integrations.routes.ts`)
| GET | /integrations | integrations:read | — | masqué | n/a | /admin/integrations | ✅ :65/75 | |
| GET | /integrations/:provider | integrations:read | enum | masqué | n/a | aucun appelant (`integrationsApi.detail` inutilisé) | ~ | Orpheline côté web, sans gravité. |
| PUT | /integrations/:provider | integrations:write | clés connues, forme, webhookUrl HTTPS | jamais en clair, relu en base | INTEGRATION_UPDATE (noms de clés) en tx | formulaire write-only | ✅ nombreux | Commentaire d'en-tête périmé (:96 « FedaPay refusé »). |
| PATCH | /integrations/:provider | integrations:write | enabled bool | ok | INTEGRATION_TOGGLE en tx | bouton, **sans confirmation** | ✅ :148/380 | 🟠 D-6. |
| POST | /integrations/:provider/test | integrations:write | enum | readiness | INTEGRATION_TEST (hors tx) | bouton Tester | ✅ :163 | |
| GET | /integrations/:provider/webhooks | integrations:read | enum + pagination | meta sans secret, non masqué | n/a | carte, section webhooks | ✅ :198/215 | |

Pages admin servies par d'autres modules (hors périmètre route) : `/admin/kyc` (`/kyc/submissions*`, `kyc:review`) et `/admin/education` (`/education/manage`, `education:write`). Les scopes de nav correspondent. Le cas du tableau de bord est traité en D-4.

## 2. Constats

### 🔴 Bloquant
Aucun constat bloquant établi.

### 🟠 Majeur

**D-1 — Réactivation d'un compte effacé (APDP).**
- **Code :** `admin.users.routes.ts:71-84`. `/users/:id/activate` passe `status: 'ACTIVE'` sans tester `deletedAt`. La fermeture d'un compte effacé ne repose que sur `status: 'SUSPENDED'` (`users.privacy.ts:152` ; `authenticate.ts:18` ne regarde que `status`). `executeDeletion` ne purge pas `refresh:<jti>` de Redis (aucun appel redis dans `users.privacy.ts`). `refresh()` relit seulement statut et rôle (`auth.service.ts:394-420`).
- **Scénario :** un admin `users:write` filtre les SUSPENDED (le compte effacé apparaît en `deleted:<id>`) et clique « Activer ».
- **Effet :**
  - L'appareil de l'ancien titulaire peut renouveler sa session tant que son refresh est valide (30 j par défaut) et rouvrir un compte anonymisé.
  - Le compte redevient destinataire des campagnes (`campaigns.service.ts:60` filtre `status: 'ACTIVE'` seulement).
  - L'effacement devient réversible, ce qui contredit le contrat « irréversible ».
- **Correctifs à envisager :** refuser `activate` (et `suspend`) si `deletedAt` est posé, révoquer les refresh à l'effacement, et masquer les comptes effacés de la liste ou du bouton.

**D-2 — Contournement de l'anti-verrouillage via `POST /admins`.**
- **Code :** `admin.admins.routes.ts:113-128`. L'upsert par téléphone (`update: { scopes, preset, suspendedAt: null }`) ne reprend pas la garde de `PATCH` (:139). Un super-admin qui saisit son propre numéro avec le preset SUPPORT perd `admin:manage`.
- **Effet :** possible perte du dernier `admin:manage`, l'invariant §1 n'étant plus garanti. Le même chemin réactive silencieusement un admin suspendu (audit ADMIN_CREATE au lieu d'ADMIN_ACTIVATE) et écrase ses scopes.
- **Test :** aucun.

**D-3 — La promotion change le rôle de n'importe quel compte, sans confirmation.**
- **Code :** `admin.admins.routes.ts:119` (`if (user.role !== 'ADMIN') … role: 'ADMIN'`). L'UI (`admins/page.tsx:39-51`) envoie directement, sans ConfirmDialog et sans afficher le rôle actuel du compte.
- **Scénario :** saisie du numéro d'un médecin ou d'un patient (faute de frappe, numéro recyclé).
- **Effet :** le compte perd son espace (RDV, ordonnances, rôle de soignant inaccessibles). Aucune route ne permet de rétrograder un ADMIN vers son rôle d'origine.
- **Erreurs :** le message est générique (`admin.add_admin_error`), alors que le 404 « le compte doit déjà exister » est utile ; `apiErrorMessage` n'est pas utilisé.

**D-4 — Décision KYC en un clic depuis le tableau de bord.**
- **Code :** `app/admin/page.tsx:45-54` et :109-110 / :136-137.
- **Problèmes :**
  - Les boutons Approuver/Refuser sont sans ConfirmDialog.
  - Pour un médecin, l'approbation se fait sans ouvrir le dossier ni les pièces : le serveur n'exige les pièces vérifiées que pour PHARMACIE et LABORATOIRE (`kyc.service.ts:247-251`).
  - Les erreurs sont avalées (`.catch(() => {})`). Une pharmacie dont les pièces ne sont pas cochées reste en file sans message.
  - Les motifs sont codés en dur en français (`'Non conforme'`, `'OK'`, qui devient `rejectionReason` montré au professionnel, quelle que soit sa langue).
  - La file est chargée pour tout admin : sans `kyc:review`, le 403 s'affiche comme « vide » (`queue.error` jamais rendu, :94-95) et les boutons restent présents.
- **Effet :** habilitation d'un médecin (droit de prescrire, accès DMP consenti) sans revue des pièces.

**D-5 — Backlog de réconciliation divergent entre Ops et Finances.**
- **Code :** `admin.ops.routes.ts:32` compte `status: 'PENDING'` seul. CLAUDE.md §8 impose `reconciliationWhere` (PENDING **et** PROCESSING, `payments.service.ts:405-411`) comme source unique, et `/finance/overview` l'utilise (:36).
- **Effet :** un paiement passé PROCESSING par un webhook `pending`, dont le webhook final manque (exactement le cas que §8 décrit), est invisible dans Ops (« 0 en attente », pas d'alerte) mais visible dans Finances.

**D-6 — Désactivation d'une intégration en un clic.**
- **Code :** `integrations/page.tsx:113-124` et :195-198. Le PATCH `enabled:false` part sans ConfirmDialog.
- **Effet :** désactiver TWILIO fait retomber le service en stub, donc plus d'OTP SMS ni de SOS SMS, et plus aucune connexion par OTP en production. Désactiver FEDAPAY coupe les paiements. C'est une action réversible mais à fort impact, sans confirmation.

**D-7 — Campagnes : les traductions FON/YOR ne peuvent pas être saisies, et les brouillons ne peuvent être ni corrigés ni supprimés.**
- **Traductions :** l'API accepte FR/EN/FON/YOR (`campaigns.routes.ts:22-29`), mais le formulaire n'envoie que FR et EN (`campaigns/page.tsx:171-175`). Tout destinataire FON/YOR reçoit donc le français, alors que §8 demande « dans SA langue ».
- **Brouillons :** `PUT` et `DELETE /campaigns/:id` et `GET /campaigns/:id` n'ont aucun appelant (`campaignsApi.update/remove/get` inutilisés). Un brouillon erroné reste dans la liste à vie, avec un bouton « Diffuser » actif.
- **Commentaire périmé :** `campaigns/page.tsx:18-21` dit « pas de clé `role.ADMIN` », alors que la clé existe (`messages.ts:1034`).

### 🟡 Mineur
- **D-8 — Messages d'erreur génériques.** La règle §8 « refus métier 4xx via `apiErrorMessage` » n'est pas appliquée dans :
  - `users/page.tsx:108-109` ;
  - `admins/page.tsx:46-47, 58-59, 71-72` (le refus anti-verrouillage s'affiche « erreur ») ;
  - `support/page.tsx:69-70, 85-86` ;
  - `deletions/page.tsx:45-46` (le 400 « Compte déjà effacé » est masqué) ;
  - `campaigns/page.tsx:85-86, 183-184`.

  Finance et FinanceOperations le font correctement ; Integrations utilise `e.message`.
- **D-9 — Journal « webhooks FedaPay » pollué.** `admin.finance.routes.ts:113` prend tout `PAYMENT_CONFIRMED`, y compris les paiements portefeuille (`payments.service.ts:273-274`, `source:'wallet'`), affichés « accepted ». Le journal ne gère pas d'état d'erreur (`finance/page.tsx:216-230`).
- **D-10 — Scopes réservés.** `PATCH /admins/:id {scopes}` accepte n'importe quel ensemble. Un admin non SUPER_ADMIN peut ainsi recevoir `integrations:write` (§3.6 : réservé SUPER_ADMIN). La liste explicite n'a pas d'écran. À confirmer : intention ou garde manquante.
- **D-11 — Nav et boutons non gated.**
  - Nav : si `/admin/me` échoue, toute la nav s'affiche (`AdminShell.tsx:136`).
  - Boutons qui partent en 403 faute de scope :
    - suspendre/activer (`users:write`) ;
    - déverrouiller (`otp:write`) ;
    - Éditer/Tester/Désactiver (`integrations:write`).
  - La recherche support exige `users:read` alors que la nav est gated sur `support:write`.
  - Le serveur refuse correctement dans tous ces cas.
- **D-12 — Actions d'administration non auditées.** Sont concernées la création d'une note de support (`admin.support.routes.ts:60-65`) et la création, la modification et la suppression d'un brouillon de campagne (`campaigns.routes.ts:67-81`). Seule la diffusion est auditée.
- **D-13 — Téléphone en méta d'audit.** `OTP_RESET` porte `meta: { phone }` (`admin.support.routes.ts:55`, comme `AUTH_FAIL`). Ce n'est pas masqué pour l'admin (`ADMIN_HIDDEN_META_KEYS`, `audit.ts:118`). Le registre étant immuable, l'effacement APDP laisse ce numéro en clair. À arbitrer avec D-8 conservation.
- **D-14 — Métriques sans scope finance.** `/metrics` expose le volume encaissé à tout admin actif (`admin.dashboard.routes.ts:30,38`).
- **D-15 — Ops : rappels incomplets.** Seuls les rappels traitement et RDV sont suivis (`admin.ops.routes.ts:36-37`). Les générateurs PEV et CPN, et la purge de conservation, n'apparaissent pas.
- **D-16 — Listes et filtres incomplets.**
  - Listes non paginées : `/deletion-requests` (take 100), `/campaigns` (take 100).
  - Filtres API non exposés : audit `action`, users `lang`, deletions `status`.
  - `ROLE_BADGE` sans ASC (`users/page.tsx:37-44`).
- **D-17 — Scopes morts.** `audit:export` et `webhooks:replay` n'ont aucune route.
- **D-18 — Commentaires périmés.** `integrations.routes.ts:96` et `integrations/page.tsx:25-26` disent « FedaPay lecture seule / refusé », alors que FedaPay est gérable depuis le Lot E.
- **D-19 — Écritures d'audit hors transaction.** Pour users, admins, OTP et le test d'intégration, la mutation et l'audit ne sont pas dans la même transaction : un échec d'audit après une mutation réussie la laisse sans trace. C'est acceptable hors L8, à noter.
- **D-20 — Couverture de tests manquante.**
  - `POST /admins/:id/suspend` et `/activate` : aucun test.
  - Refus d'un admin suspendu sur les routes admin génériques : aucun test (seulement sur finance).
  - Les cas D-1 et D-2 ne sont pas couverts.
