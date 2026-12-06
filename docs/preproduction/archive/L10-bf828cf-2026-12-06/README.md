# Registre L10 conservé — candidat `bf828cf` (archivé le 6 décembre 2026)

Copie **exacte** (octet pour octet) du registre `docs/preproduction/L10/evidence.json` tel que publié sur `main` (dernière
modification `a2fd517`, identique jusqu'à `e00f734`), avant la déclaration de la candidate suivante (`main` après fusion
de la PR #276, lot de correction de la revue de code du 06/12/2026, décision du porteur).

- Candidat : `bf828cf0f188b2386b81a52ccb80cccc942bc592`, CI `main` run 46252210807 ; cible `preprod.digisantemobile.app`
  (VPS IONOS partagé, dérogation du 13/10/2026), déployé le 04/12/2026 (run 47361040085).
- Contenu : 6 records, tous PASS, sur l'instantané L10 `fa6875c41f60468e816459f87556a4826d453e19346a908ca2188f2c9a7b7d40` :
  I3, I4, I5, I7, I8, I9. 100 cas attendus : gate de ce candidat **clos en l'état** (non complet, I6 ouvert).
- Empreinte SHA-256 du fichier : `2323abf111431b6576232caf2f30273409039e54763bd0958c528a9916f8dbd2`.

Ces preuves restent **rattachées à `bf828cf`** : elles ne valent pas pour la candidate suivante, et le gate ne les
transfère pas (code applicatif et paiements §5 modifiés, migration 39). L'infrastructure et l'instantané L10 n'ont pas
changé : les cas d'infrastructure se rejouent à l'identique après redéploiement. Ne pas modifier ce fichier ; toute
rectification se fait par un nouveau record sur la candidate courante. Les pièces privées référencées restent hors dépôt.
