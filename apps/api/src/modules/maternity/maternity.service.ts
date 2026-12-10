// ─────────────────────────────────────────────────────────────
// Santé maternelle — suivi de grossesse + consultations prénatales (CPN). Depuis
// la LMP on calcule le terme et on génère les 8 contacts CPN (OMS 2016). Rappels
// multilingues (§4) via le générateur cron (Notification PENDING), idempotents
// par jour (lastNotifiedOn). Une seule grossesse ACTIVE (endedAt null) à la fois.
// Cloisonnement §4 : une patiente ne voit/modifie QUE sa propre grossesse.
// ─────────────────────────────────────────────────────────────
import { buildAntenatalSchedule, computeDueDate, type Lang } from '@digisante/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';

import { badRequest, forbidden, notFound } from '@/lib/errors.js';

type MutationDb = PrismaClient | Prisma.TransactionClient;

async function patientIdOf(app: FastifyInstance, userId: string, db: MutationDb = app.prisma): Promise<string> {
  const p = await db.patient.findUnique({ where: { userId }, select: { id: true } });
  if (!p) throw forbidden('Profil patient requis');
  return p.id;
}

/** Retard maximal (jours) au-delà duquel une échéance n'est plus rappelée. */
export const OVERDUE_REMINDER_DAYS = 30;

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

const pregnancySelect = {
  id: true,
  lmpDate: true,
  dueDate: true,
  endedAt: true,
  visits: {
    orderBy: { dueDate: 'asc' as const },
    select: { id: true, contactNumber: true, dueDate: true, doneAt: true },
  },
} as const;

/** Grossesse ACTIVE de la patiente (avec ses CPN), ou null. */
export async function getActive(app: FastifyInstance, userId: string) {
  const patientId = await patientIdOf(app, userId);
  return app.prisma.pregnancy.findFirst({
    where: { patientId, endedAt: null },
    orderBy: { createdAt: 'desc' },
    select: pregnancySelect,
  });
}

/** Démarre un suivi de grossesse (une seule active) et génère les CPN. */
export async function startPregnancy(app: FastifyInstance, userId: string, input: { lmpDate: Date }, db: MutationDb = app.prisma) {
  const patientId = await patientIdOf(app, userId, db);
  const existing = await db.pregnancy.findFirst({ where: { patientId, endedAt: null }, select: { id: true } });
  if (existing) throw badRequest('Une grossesse est déjà en cours de suivi');
  const dueDate = computeDueDate(input.lmpDate);
  const visits = buildAntenatalSchedule(input.lmpDate);
  return db.pregnancy.create({
    data: {
      patientId,
      lmpDate: input.lmpDate,
      dueDate,
      visits: { create: visits.map((v) => ({ contactNumber: v.contactNumber, dueDate: v.dueDate })) },
    },
    select: pregnancySelect,
  });
}

/** Clôt la grossesse active (accouchement / fin de suivi). */
export async function endPregnancy(app: FastifyInstance, userId: string) {
  const patientId = await patientIdOf(app, userId);
  const active = await app.prisma.pregnancy.findFirst({ where: { patientId, endedAt: null }, select: { id: true } });
  if (!active) throw notFound('Aucune grossesse en cours');
  // Transition conditionnelle : un double appui ne réécrit pas la date de fin.
  const closed = await app.prisma.pregnancy.updateMany({ where: { id: active.id, endedAt: null }, data: { endedAt: new Date() } });
  if (closed.count !== 1) throw notFound('Aucune grossesse en cours');
  return { ended: true };
}

/** Marque une CPN comme faite (ou l'annule) — propriétaire uniquement. */
export async function setVisitDone(
  app: FastifyInstance,
  userId: string,
  visitId: string,
  input: { done: boolean; doneAt?: Date },
  db: MutationDb = app.prisma,
) {
  const patientId = await patientIdOf(app, userId, db);
  const visit = await db.antenatalVisit.findFirst({
    where: { id: visitId, pregnancy: { patientId } },
    select: { id: true },
  });
  if (!visit) throw notFound('Consultation prénatale introuvable');
  return db.antenatalVisit.update({
    where: { id: visitId },
    data: { doneAt: input.done ? input.doneAt ?? new Date() : null },
    select: { id: true, doneAt: true },
  });
}

function reminderText(lang: Lang, contactNumber: number, dueDate: Date): { title: string; body: string } {
  const en = lang === 'EN';
  const date = dueDate.toLocaleDateString(en ? 'en-GB' : 'fr-FR');
  return en
    ? { title: 'Antenatal visit reminder', body: `Antenatal visit #${contactNumber} due on ${date}.` }
    : { title: 'Rappel consultation prénatale', body: `Consultation prénatale n°${contactNumber} prévue le ${date}.` };
}

/**
 * Génère les rappels CPN dus (cron) : pour chaque CPN NON faite d'une grossesse
 * ACTIVE dont l'échéance est ≤ aujourd'hui + 7 j (retards inclus) et non notifiée
 * aujourd'hui : crée une Notification PENDING (langue du destinataire) et marque
 * lastNotifiedOn. Idempotent par jour. Protégé par jeton de service (routes).
 */
export async function generateDueReminders(app: FastifyInstance) {
  const now = new Date();
  const startToday = startOfDay(now);
  const horizon = new Date(startToday);
  horizon.setDate(horizon.getDate() + 7);
  // Borne basse (revue fonctionnelle E1, 29/11/2026) : au-delà de OVERDUE_REMINDER_DAYS de
  // retard, plus de rappel quotidien. Sans elle, un calendrier ancien (sujet adulte, grossesse
  // jamais close) relançait chaque échéance passée, chaque jour, indéfiniment.
  const oldest = new Date(startToday);
  oldest.setDate(oldest.getDate() - OVERDUE_REMINDER_DAYS);

  const due = await app.prisma.antenatalVisit.findMany({
    where: {
      doneAt: null,
      dueDate: { gte: oldest, lte: horizon },
      pregnancy: { endedAt: null },
      OR: [{ lastNotifiedOn: null }, { lastNotifiedOn: { lt: startToday } }],
    },
    select: {
      id: true,
      contactNumber: true,
      dueDate: true,
      pregnancy: { select: { patient: { select: { userId: true, user: { select: { lang: true } } } } } },
    },
  });

  let generated = 0;
  for (const v of due) {
    const { title, body } = reminderText(v.pregnancy.patient.user.lang, v.contactNumber, v.dueDate);
    // Idempotence ATOMIQUE : la marque du jour est posée par une transition conditionnelle ;
    // seule l'exécution qui la gagne crée la notification (deux crons qui se chevauchent
    // ne produisent plus de doublon).
    const created = await app.prisma.$transaction(async (tx) => {
      const claimed = await tx.antenatalVisit.updateMany({
        where: { id: v.id, OR: [{ lastNotifiedOn: null }, { lastNotifiedOn: { lt: startToday } }] },
        data: { lastNotifiedOn: now },
      });
      if (claimed.count !== 1) return false;
      await tx.notification.create({
        data: {
          recipientId: v.pregnancy.patient.userId,
          type: 'SYSTEM',
          channel: 'IN_APP',
          title,
          body,
          status: 'PENDING',
          scheduledAt: now,
        },
      });
      return true;
    });
    if (created) generated += 1;
  }

  app.log.info({ job: 'antenatal-reminders', generated }, 'génération des rappels CPN dus');
  return { generated };
}
