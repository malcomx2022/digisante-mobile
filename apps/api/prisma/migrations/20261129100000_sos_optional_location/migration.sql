-- Revue fonctionnelle R1 (29/11/2026) : une alerte SOS doit pouvoir être créée sans
-- position (géolocalisation refusée, indisponible en intérieur ou trop lente).
-- Purement additif : les colonnes deviennent facultatives, aucune ligne n'est modifiée.
-- AlterTable
ALTER TABLE "sos_alerts" ALTER COLUMN "latitude" DROP NOT NULL,
ALTER COLUMN "longitude" DROP NOT NULL;
