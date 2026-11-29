// Lecture des droits PRO courants pour l'affichage et la réservation (revue M4, 29/11/2026).
// Même preuve que `requireProWithin` (subscriptions.effects.ts, §5) : une commande liée à un
// paiement d'abonnement COMPLETED, non révoquée, dont la période est en cours. Lecture seule,
// sans verrou ni effet : aucun changement de la logique de paiement.
import type { Prisma, PrismaClient } from '@prisma/client';

/** Médecins (parmi `doctorIds`) ayant un droit PRO courant. */
export async function proDoctorIds(
  db: Prisma.TransactionClient | PrismaClient,
  doctorIds: string[],
  now = new Date(),
): Promise<Set<string>> {
  if (doctorIds.length === 0) return new Set();
  const rows = await db.subscriptionOrder.findMany({
    where: {
      doctorId: { in: doctorIds },
      revokedAt: null,
      startsAt: { lte: now },
      endsAt: { gt: now },
      payment: { status: 'COMPLETED', type: 'SUBSCRIPTION' },
    },
    select: { doctorId: true },
    distinct: ['doctorId'],
  });
  return new Set(rows.map((r) => r.doctorId));
}
