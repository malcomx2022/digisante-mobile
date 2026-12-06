-- Revue de code du 06/12/2026 : tarif figé sur le rendez-vous à la réservation.
-- Additive et sans reprise : les RDV existants gardent NULL (repli sur le tarif courant
-- du médecin, comportement antérieur) ; aucun tarif historique n'est reconstruit.
ALTER TABLE "appointments" ADD COLUMN "fee" DECIMAL(12,2);
