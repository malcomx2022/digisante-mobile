// ─────────────────────────────────────────────────────────────
// Service Rendez-vous : réservation, confirmation, annulation, agenda, triage.
// L'annulation par le médecin signale un remboursement (audit PAYMENT_REFUND) ;
// la logique de remboursement réelle est branchée en Phase 4 (module payments gelé).
// ─────────────────────────────────────────────────────────────
import type { AppointmentType, Lang } from '@digisante/shared';
import { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';

import { badRequest, conflict, forbidden, notFound } from '@/lib/errors.js';
import * as payments from '@/modules/payments/payments.service.js';
import { lockFinance } from '@/modules/payments/finance.effects.js';
import { beninDayStartMs, freeSlots, hasStarted, isFuture, overlaps } from './appointments.rules.js';
import { proDoctorIds } from '@/modules/subscriptions/subscriptions.rights.js';

const fullName = (p: { firstName: string; lastName: string } | null | undefined) =>
  p ? `${p.firstName} ${p.lastName}`.trim() : '—';

/** Résout l'id Patient à partir de l'id User (ou lève). */
async function patientIdOf(app: FastifyInstance, userId: string): Promise<string> {
  const p = await app.prisma.patient.findUnique({ where: { userId }, select: { id: true } });
  if (!p) throw forbidden('Profil patient requis');
  return p.id;
}

/** Résout l'id Doctor à partir de l'id User (ou lève). */
async function doctorIdOf(app: FastifyInstance, userId: string): Promise<string> {
  const d = await app.prisma.doctor.findUnique({ where: { userId }, select: { id: true } });
  if (!d) throw forbidden('Profil médecin requis');
  return d.id;
}

interface BookInput {
  doctorId: string;
  type: AppointmentType;
  scheduledAt: Date;
}

/** Réserve un RDV (PATIENT). Vérifie l'absence de conflit sur le créneau du médecin. */
export async function book(app: FastifyInstance, patientUserId: string, input: BookInput) {
  const patientId = await patientIdOf(app, patientUserId);
  if (!isFuture(input.scheduledAt.getTime(), Date.now())) {
    throw badRequest('La date du rendez-vous doit être dans le futur');
  }

  return app.prisma.$transaction(async (tx) => {
    // Verrou de ligne partagé entre workers PM2 : même si le créneau est encore
    // vide, une seule réservation par médecin contrôle les conflits à la fois.
    // La lecture des RDV et l'insertion doivent rester DANS cette transaction.
    const [doctor] = await tx.$queryRaw<{ id: string; slotDuration: number; consultFee: Prisma.Decimal; verifiedAt: Date | null; status: string; role: string }[]>`
      SELECT d."id", d."slotDuration", d."consultFee", d."verifiedAt", u."status", u."role"
      FROM "doctors" d JOIN "users" u ON u."id" = d."userId"
      WHERE d."id" = ${input.doctorId} FOR UPDATE OF d
    `;
    if (!doctor) throw notFound('Médecin introuvable');
    // Revue M5 (29/11/2026) : on ne réserve qu'auprès d'un médecin vérifié dont le compte est
    // actif. Même message qu'un médecin absent : l'état du compte d'un tiers n'est pas exposé.
    if (!doctor.verifiedAt || doctor.status !== 'ACTIVE' || doctor.role !== 'MEDECIN') {
      throw notFound('Médecin introuvable');
    }
    // Revue M4 : une téléconsultation ne se réserve que chez un médecin PRO courant, seul
    // à pouvoir la démarrer ; sinon le patient payait une consultation impossible à tenir.
    if (input.type === 'TELECONSULTATION' && !(await proDoctorIds(tx, [doctor.id])).has(doctor.id)) {
      throw badRequest('Téléconsultation indisponible chez ce médecin : choisissez une consultation au cabinet');
    }

    // Fenêtre glissante : inclut aussi un RDV qui commence avant minuit et
    // chevauche le jour suivant. Les créneaux exactement adjacents restent libres.
    const reqStart = input.scheduledAt.getTime();
    const durationMs = doctor.slotDuration * 60_000;
    const nearby = await tx.appointment.findMany({
      where: {
        doctorId: doctor.id,
        status: { in: ['PENDING', 'CONFIRMED'] },
        scheduledAt: { gt: new Date(reqStart - durationMs), lt: new Date(reqStart + durationMs) },
      },
      select: { scheduledAt: true },
    });
    if (nearby.some((a) => overlaps(reqStart, doctor.slotDuration, a.scheduledAt.getTime(), doctor.slotDuration))) {
      throw conflict('Créneau indisponible pour ce médecin');
    }

    return tx.appointment.create({
      // Tarif lu sous le verrou de la ligne médecin, figé sur le RDV (revue de code 06/12/2026).
      data: { patientId, doctorId: doctor.id, type: input.type, status: 'PENDING', scheduledAt: input.scheduledAt, fee: doctor.consultFee },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

/** RDV de l'utilisateur courant (patient → les siens ; médecin → les siens). */
export async function listMine(
  app: FastifyInstance,
  user: { sub: string; role: string },
  filters: { page: number; pageSize: number; status?: string },
) {
  const where =
    user.role === 'MEDECIN'
      ? { doctorId: await doctorIdOf(app, user.sub) }
      : { patientId: await patientIdOf(app, user.sub) };
  if (filters.status) Object.assign(where, { status: filters.status });

  const rows = await app.prisma.appointment.findMany({
    where,
    orderBy: { scheduledAt: 'desc' },
    skip: (filters.page - 1) * filters.pageSize,
    take: filters.pageSize,
    include: {
      doctor: { select: { speciality: true, consultFee: true, user: { select: { profile: { select: { firstName: true, lastName: true } } } } } },
      patient: { select: { user: { select: { profile: { select: { firstName: true, lastName: true } } } } } },
      consultation: { select: { id: true, status: true } },
      payment: { select: { id: true, status: true } },
    },
  });

  // DTO enrichi : nom du correspondant (médecin pour le patient, patient pour le médecin).
  return rows.map((a) => ({
    id: a.id,
    type: a.type,
    status: a.status,
    scheduledAt: a.scheduledAt,
    patientId: a.patientId, // réf. technique (sélecteur de patient côté médecin)
    doctorId: a.doctorId, // identifiant d'annuaire (public) : ouvrir le fil de chat depuis un RDV
    doctorName: `Dr ${fullName(a.doctor.user.profile)}`,
    speciality: a.doctor.speciality,
    patientName: fullName(a.patient.user.profile),
    consultationId: a.consultation?.id ?? null,
    consultationStatus: a.consultation?.status ?? null,
    // Paiement de la consultation : tarif du médecin + état (pour le bouton « Payer »).
    fee: (a.fee ?? a.doctor.consultFee).toNumber(),
    paid: a.payment?.status === 'COMPLETED',
    paymentStatus: a.payment?.status ?? null,
    paymentId: a.payment?.id ?? null,
  }));
}

/** Texte du rappel de RDV dans la langue du destinataire (repli FR). */
function appointmentReminderText(lang: Lang, whenLabel: string): { title: string; body: string } {
  if (lang === 'EN') return { title: 'Appointment reminder', body: `You have an appointment on ${whenLabel}` };
  return { title: 'Rappel de rendez-vous', body: `Vous avez un rendez-vous le ${whenLabel}` };
}

/**
 * Génère les rappels de RDV (cron) : pour chaque RDV CONFIRMÉ dans les 24 h à
 * venir sans rappel déjà envoyé, crée une Notification (langue du patient) et
 * marque reminderSentAt. Idempotent.
 */
export async function generateReminders(app: FastifyInstance) {
  const now = new Date();
  const horizon = new Date(now.getTime() + 24 * 3600_000);

  const upcoming = await app.prisma.appointment.findMany({
    where: { status: 'CONFIRMED', reminderSentAt: null, scheduledAt: { gt: now, lte: horizon } },
    include: { patient: { select: { user: { select: { id: true, lang: true } } } } },
  });

  let generated = 0;
  for (const a of upcoming) {
    const lang = a.patient.user.lang;
    const whenLabel = a.scheduledAt.toLocaleString(lang === 'EN' ? 'en-GB' : 'fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
    const { title, body } = appointmentReminderText(lang, whenLabel);
    // Idempotence ATOMIQUE (revue de défauts du 10/12/2026) : la marque est posée par une
    // transition conditionnelle ; seule l'exécution qui la gagne crée la notification. Avant,
    // deux générations qui se chevauchaient envoyaient chacune le rappel. Le statut est
    // recontrôlé : un RDV annulé entre la lecture et l'écriture n'est plus rappelé.
    const created = await app.prisma.$transaction(async (tx) => {
      const claimed = await tx.appointment.updateMany({
        where: { id: a.id, status: 'CONFIRMED', reminderSentAt: null },
        data: { reminderSentAt: now },
      });
      if (claimed.count !== 1) return false;
      await tx.notification.create({
        data: { recipientId: a.patient.user.id, type: 'APPOINTMENT_REMINDER', channel: 'IN_APP', title, body, status: 'PENDING', scheduledAt: now },
      });
      return true;
    });
    if (created) generated += 1;
  }

  app.log.info({ job: 'appointment-reminders', generated }, 'génération des rappels de RDV dus');
  return { generated };
}

/** Charge un RDV en vérifiant que l'utilisateur en est un participant. */
async function loadParticipantAppointment(app: FastifyInstance, user: { sub: string; role: string }, id: string, tx?: Prisma.TransactionClient) {
  const appt = await (tx ?? app.prisma).appointment.findUnique({
    where: { id },
    include: { doctor: { select: { userId: true } }, patient: { select: { userId: true } } },
  });
  if (!appt) throw notFound('Rendez-vous introuvable');
  const isParticipant = appt.patient.userId === user.sub || appt.doctor.userId === user.sub;
  if (!isParticipant) throw forbidden('Accès réservé aux participants du rendez-vous');
  return appt;
}

export async function getOne(app: FastifyInstance, user: { sub: string; role: string }, id: string) {
  return loadParticipantAppointment(app, user, id);
}

/** Confirmation par le médecin propriétaire (PENDING → CONFIRMED). */
export async function confirm(app: FastifyInstance, doctorUserId: string, id: string) {
  const appt = await loadParticipantAppointment(app, { sub: doctorUserId, role: 'MEDECIN' }, id);
  if (appt.doctor.userId !== doctorUserId) throw forbidden('Seul le médecin peut confirmer');
  if (appt.status !== 'PENDING') throw badRequest('Seul un RDV en attente peut être confirmé');
  // Transition conditionnelle : une annulation concurrente ne peut pas être
  // « ressuscitée » en CONFIRMED (jetons de téléconsultation sur un RDV annulé).
  const confirmed = await app.prisma.appointment.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'CONFIRMED' } });
  if (confirmed.count !== 1) throw badRequest('Seul un RDV en attente peut être confirmé');
  return app.prisma.appointment.findUniqueOrThrow({ where: { id } });
}

/** Annulation par un participant. Annulation par le médecin → signal de remboursement. */
export async function cancel(
  app: FastifyInstance,
  user: { sub: string; role: string },
  id: string,
  reason: string,
  ip?: string | null,
) {
  await loadParticipantAppointment(app, user, id);
  // Budget cohérent avec les 25 s de souscription qui peuvent tenir User/Doctor.
  return app.prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.sub} FOR SHARE`;
    const actor = await tx.user.findUnique({ where: { id: user.sub }, select: { status: true, role: true } });
    if (actor?.status !== 'ACTIVE' || actor.role !== user.role) throw forbidden('Participant actif requis');
    // Même ordre que le refund public : finance avant RDV/paiement/wallet/audit.
    await lockFinance(tx);
    await tx.$queryRaw`SELECT id FROM appointments WHERE id = ${id} FOR UPDATE`;
    const appt = await loadParticipantAppointment(app, user, id, tx);
    const cancelled = await tx.appointment.updateMany({
      where: { id, status: { notIn: ['CANCELLED', 'COMPLETED'] } },
      data: { status: 'CANCELLED', cancelReason: reason },
    });
    if (cancelled.count !== 1) throw badRequest('Ce rendez-vous ne peut plus être annulé');
    // Un échec du crédit/ledger/audit annule aussi l'annulation ; les paiements
    // encore en attente restent à rapprocher s'ils sont confirmés plus tard.
    if (appt.doctor.userId === user.sub) {
      const paid = await tx.payment.findFirst({ where: { appointmentId: id, status: 'COMPLETED' }, select: { id: true } });
      if (paid) await payments.refundWithin(tx, paid.id, { actorId: user.sub, ip, source: 'DOCTOR_CANCEL' });
    }
    return tx.appointment.findUniqueOrThrow({ where: { id } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 30_000 });
}

/** Agenda du médecin sur une plage de dates. */
export async function agenda(app: FastifyInstance, doctorUserId: string, range: { from: Date; to: Date }) {
  const doctorId = await doctorIdOf(app, doctorUserId);
  return app.prisma.appointment.findMany({
    where: { doctorId, scheduledAt: { gte: range.from, lte: range.to } },
    orderBy: { scheduledAt: 'asc' },
    include: {
      patient: { select: { user: { select: { profile: { select: { firstName: true, lastName: true } } } } } },
      // Le médecin doit savoir si la salle existe déjà : démarrer vs rejoindre.
      consultation: { select: { id: true, status: true } },
    },
  });
}

/** Triage / priorisation par le médecin. */
export async function setTriage(app: FastifyInstance, doctorUserId: string, id: string, triage: unknown) {
  const appt = await loadParticipantAppointment(app, { sub: doctorUserId, role: 'MEDECIN' }, id);
  if (appt.doctor.userId !== doctorUserId) throw forbidden('Seul le médecin peut trier ce RDV');
  return app.prisma.appointment.update({
    where: { id },
    data: { triage: triage as object },
  });
}

/**
 * Créneaux libres d'un médecin VÉRIFIÉ pour un jour local (AAAA-MM-JJ). Lecture
 * seule : la réservation reste l'arbitre (verrou médecin + contrôle de
 * chevauchement), un créneau affiché libre peut être pris entre-temps (409).
 */
export async function availableSlots(app: FastifyInstance, doctorId: string, date: string) {
  const dayStart = beninDayStartMs(date);
  if (dayStart == null) throw badRequest('Date invalide (AAAA-MM-JJ attendu)');
  const doctor = await app.prisma.doctor.findFirst({
    where: { id: doctorId, verifiedAt: { not: null }, user: { status: 'ACTIVE' } },
    select: { id: true, slotDuration: true },
  });
  if (!doctor) throw notFound('Médecin introuvable');
  const durationMs = doctor.slotDuration * 60_000;
  // Fenêtre élargie d'une durée de chaque côté : un RDV qui déborde sur le jour compte.
  const busy = await app.prisma.appointment.findMany({
    where: {
      doctorId: doctor.id,
      status: { in: ['PENDING', 'CONFIRMED'] },
      scheduledAt: { gt: new Date(dayStart - durationMs), lt: new Date(dayStart + 24 * 3_600_000 + durationMs) },
    },
    select: { scheduledAt: true },
  });
  const slots = freeSlots({
    dayStartMs: dayStart,
    slotDurationMin: doctor.slotDuration,
    busyStartsMs: busy.map((b) => b.scheduledAt.getTime()),
    nowMs: Date.now(),
  });
  // Aucune information sur les patients : seulement des heures libres.
  return { date, slotDuration: doctor.slotDuration, slots: slots.map((ms) => new Date(ms).toISOString()) };
}

/**
 * Clôture d'un RDV par son médecin, après l'heure prévue : COMPLETED (vu) ou
 * NO_SHOW (absent). Transition CONDITIONNELLE depuis CONFIRMED : une annulation
 * concurrente gagne. Une téléconsultation ouverte se clôt par sa salle
 * (`POST /consultations/:id/end`), pas ici. Aucun effet de paiement : le
 * remboursement reste réservé à l'annulation (§5).
 */
export async function closeVisit(app: FastifyInstance, doctorUserId: string, id: string, outcome: 'COMPLETED' | 'NO_SHOW') {
  const appt = await app.prisma.appointment.findUnique({
    where: { id },
    include: { doctor: { select: { userId: true } }, consultation: { select: { status: true } } },
  });
  if (!appt) throw notFound('Rendez-vous introuvable');
  if (appt.doctor.userId !== doctorUserId) throw forbidden('Seul le médecin du rendez-vous peut le clôturer');
  if (appt.status !== 'CONFIRMED') throw badRequest('Seul un rendez-vous confirmé peut être clôturé');
  if (!hasStarted(appt.scheduledAt.getTime(), Date.now())) throw badRequest('Le rendez-vous n’a pas encore commencé');
  if (appt.consultation && appt.consultation.status !== 'COMPLETED' && appt.consultation.status !== 'FAILED') {
    throw badRequest('Téléconsultation en cours : la clôturer depuis la salle');
  }
  const closed = await app.prisma.appointment.updateMany({ where: { id, status: 'CONFIRMED' }, data: { status: outcome } });
  if (closed.count !== 1) throw badRequest('Seul un rendez-vous confirmé peut être clôturé');
  return app.prisma.appointment.findUniqueOrThrow({ where: { id } });
}
