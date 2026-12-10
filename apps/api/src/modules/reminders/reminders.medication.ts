// ─────────────────────────────────────────────────────────────
// Rappels horaires de traitement (observance). Le patient définit des heures
// (« 08:00 ») par traitement ; un générateur (cron) matérialise les rappels dus
// du jour en Notification PENDING (envoyée par le dispatch). Idempotent via
// lastGeneratedOn (un rappel = une notification par jour max).
// ─────────────────────────────────────────────────────────────
import type { Lang } from '@digisante/shared';
import type { FastifyInstance } from 'fastify';

import { forbidden, notFound } from '@/lib/errors.js';

async function patientIdOf(app: FastifyInstance, userId: string): Promise<string> {
  const p = await app.prisma.patient.findUnique({ where: { userId }, select: { id: true } });
  if (!p) throw forbidden('Profil patient requis');
  return p.id;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Fenêtre de rattrapage de l'occurrence de la veille (> intervalle du cron, 5 min). */
const CATCH_UP_MS = 30 * 60 * 1000;

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

const TITLE = { FR: 'Rappel de traitement', EN: 'Treatment reminder' } as const;
/**
 * Titres des rappels de traitement. Sans colonne dédiée (aucune migration), c'est la
 * seule marque qui les distingue des autres notifications SYSTEM programmées
 * (PEV, CPN, campagnes) : `listTreatmentReminders` filtre dessus.
 */
export const MEDICATION_REMINDER_TITLES: string[] = Object.values(TITLE);

/** Texte du rappel dans la langue du destinataire (repli FR). */
function reminderText(lang: Lang, medicationName: string): { title: string; body: string } {
  if (lang === 'EN') return { title: TITLE.EN, body: `Time to take: ${medicationName}` };
  return { title: TITLE.FR, body: `Pensez à prendre : ${medicationName}` };
}

/** Rappels de traitement émis pour le compte (écran « Rappels de traitement »). */
export async function listTreatmentReminders(app: FastifyInstance, userId: string) {
  return app.prisma.notification.findMany({
    where: { recipientId: userId, type: 'SYSTEM', scheduledAt: { not: null }, title: { in: MEDICATION_REMINDER_TITLES } },
    orderBy: { scheduledAt: 'asc' },
  });
}

/** Liste les rappels horaires du patient. */
export async function listMedicationReminders(app: FastifyInstance, userId: string) {
  const patientId = await patientIdOf(app, userId);
  const reminders = await app.prisma.medicationReminder.findMany({
    where: { patientId },
    orderBy: { time: 'asc' },
    select: { id: true, itemId: true, medicationName: true, time: true },
  });
  return reminders;
}

/** Ajoute un rappel horaire (heure « HH:mm »). */
export async function addMedicationReminder(
  app: FastifyInstance,
  userId: string,
  input: { medicationName: string; time: string; itemId?: string },
) {
  const patientId = await patientIdOf(app, userId);
  if (input.itemId) {
    const item = await app.prisma.prescriptionItem.findFirst({
      where: { id: input.itemId, prescription: { patientId } },
      select: { id: true },
    });
    if (!item) throw notFound('Médicament introuvable dans vos traitements');
  }
  return app.prisma.medicationReminder.create({
    data: { patientId, itemId: input.itemId ?? null, medicationName: input.medicationName, time: input.time },
    select: { id: true, itemId: true, medicationName: true, time: true },
  });
}

/** Supprime un rappel horaire (du patient propriétaire). */
export async function removeMedicationReminder(app: FastifyInstance, userId: string, id: string) {
  const patientId = await patientIdOf(app, userId);
  const { count } = await app.prisma.medicationReminder.deleteMany({ where: { id, patientId } });
  if (count === 0) throw notFound('Rappel introuvable');
  return { removed: true };
}

/**
 * Génère les rappels dus du jour (cron). Pour chaque rappel dont l'heure est
 * passée et qui n'a pas encore été généré aujourd'hui : crée une Notification
 * PENDING (dans la langue du patient) et marque lastGeneratedOn.
 */
export async function generateDueReminders(app: FastifyInstance) {
  const now = new Date();
  const startToday = startOfDay(now);

  const reminders = await app.prisma.medicationReminder.findMany({
    include: { patient: { select: { userId: true, user: { select: { lang: true } } } } },
  });

  let generated = 0;
  for (const r of reminders) {
    const [h, m] = r.time.split(':').map((x) => Number(x));
    const dueToday = new Date(startToday);
    dueToday.setHours(h, m, 0, 0);
    // Occurrence à émettre : celle d'aujourd'hui si l'heure est passée ; sinon, RATTRAPAGE de
    // celle d'hier si elle tombe dans les CATCH_UP_MS précédents (revue de code du 06/12/2026 :
    // un rappel réglé entre 23:56 et 23:59 n'était jamais émis, le cron des 5 min passant
    // le jour suivant). `lastGeneratedOn` porte l'heure de l'occurrence émise, de sorte que le
    // rattrapage d'hier ne masque pas l'occurrence de ce soir.
    let due: Date | null = null;
    if (now >= dueToday) due = dueToday;
    else {
      const dueYesterday = new Date(dueToday.getTime() - DAY_MS);
      if (now.getTime() - dueYesterday.getTime() <= CATCH_UP_MS) due = dueYesterday;
    }
    if (!due) continue;
    if (r.lastGeneratedOn && r.lastGeneratedOn >= startOfDay(due)) continue; // occurrence déjà émise

    const { title, body } = reminderText(r.patient.user.lang, r.medicationName);
    // Idempotence ATOMIQUE (revue de défauts du 10/12/2026) : même transition conditionnelle que
    // les rappels PEV/CPN. Avant, deux générations qui se chevauchaient émettaient chacune la prise.
    const dueDayStart = startOfDay(due);
    const created = await app.prisma.$transaction(async (tx) => {
      const claimed = await tx.medicationReminder.updateMany({
        where: { id: r.id, OR: [{ lastGeneratedOn: null }, { lastGeneratedOn: { lt: dueDayStart } }] },
        data: { lastGeneratedOn: due },
      });
      if (claimed.count !== 1) return false;
      await tx.notification.create({
        data: {
          recipientId: r.patient.userId,
          type: 'SYSTEM',
          channel: 'IN_APP',
          title,
          body,
          status: 'PENDING',
          scheduledAt: due,
        },
      });
      return true;
    });
    if (created) generated += 1;
  }

  app.log.info({ job: 'medication-reminders', generated }, 'génération des rappels de traitement dus');
  return { generated };
}
