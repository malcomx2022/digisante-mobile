-- Revue fonctionnelle R3 (29/11/2026) : les résultats de laboratoire et leur
-- interprétation étaient stockés EN CLAIR (§4 : données de santé chiffrées au repos),
-- alors que le DMP est scellé. Colonnes chiffrées ajoutées, même scellement que le DMP
-- (AES-256-GCM, clé HEALTH_ENCRYPTION_KEY). Migration additive : `values` devient
-- facultatif (une ligne scellée ne garde que `encryptedValues`). Aucune ligne existante
-- n'est modifiée en SQL (la clé n'est pas disponible ici) : les éventuelles lignes
-- historiques en clair restent lisibles et sont à resceller par le script dédié.
-- AlterTable
ALTER TABLE "lab_results" ALTER COLUMN "values" DROP NOT NULL,
ADD COLUMN     "encryptedValues" TEXT,
ADD COLUMN     "encryptedInterpretation" TEXT;
