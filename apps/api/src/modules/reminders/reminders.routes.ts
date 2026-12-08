// ─────────────────────────────────────────────────────────────
// Routes Rappels de traitement (préfixe /api/v1/reminders).
// Note schéma : pas de modèle Reminder (26 verrouillés) → on planifie une
// Notification (scheduledAt). L'envoi multicanal dans la langue du destinataire
// est branché en P4.2 (module notifications). L'observance s'appuiera sur readAt.
// ─────────────────────────────────────────────────────────────
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { writeAudit } from '@/lib/audit.js';
import { forbidden, unauthorized } from '@/lib/errors.js';
import { requireRole } from '@/lib/rbac.js';
import { zParse } from '@/lib/validation.js';
import { isValidServiceToken } from '@/lib/service-token.js';
import { assertCareRelationship } from '@/lib/care.js';
import * as med from './reminders.medication.js';

const createSchema = z.object({
  recipientId: z.string().cuid().optional(), // par défaut : soi-même
  // Revue fonctionnelle E3 (29/11/2026) : un rappel programmé porte un texte LIBRE.
  // - type SYSTEM seul : un type à gabarit (PAYMENT_CONFIRMED, SOS_ALERT, LAB_RESULT…)
  //   ferait afficher un message officiel (« Paiement confirmé ») que personne n'a émis ;
  // - canal IN_APP seul : en PUSH_FCM le texte libre s'afficherait en clair sur l'écran
  //   verrouillé (§4). La notification in-app reçoit déjà le miroir push GÉNÉRIQUE.
  type: z.literal('SYSTEM').default('SYSTEM'),
  channel: z.literal('IN_APP').default('IN_APP'),
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(1000),
  scheduledAt: z.coerce.date(),
});

const addMedSchema = z.object({
  medicationName: z.string().trim().min(1).max(200),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure « HH:mm » attendue'),
  itemId: z.string().cuid().optional(),
});
const idParams = z.object({ id: z.string().cuid() });

export default async function remindersRoutes(app: FastifyInstance) {
  const authed = { preHandler: [app.authenticate] };
  const patientOnly = { preHandler: [app.authenticate, requireRole('PATIENT')] };

  // Programmer un rappel. Pour un autre destinataire : réservé aux médecins.
  app.post('/', authed, async (request, reply) => {
    const input = zParse(createSchema, request.body);
    const recipientId = input.recipientId ?? request.user.sub;
    const forOther = recipientId !== request.user.sub;
    if (forOther) {
      if (request.user.role !== 'MEDECIN') throw forbidden('Seul un médecin peut programmer un rappel pour autrui');
      // Pour autrui : médecin vérifié, destinataire = UN DE SES PATIENTS.
      const patient = await app.prisma.patient.findUnique({ where: { userId: recipientId }, select: { id: true } });
      if (!patient) throw forbidden('Rappel pour autrui réservé aux patients suivis');
      await assertCareRelationship(app, request.user.sub, patient.id);
    }
    const reminder = await app.prisma.notification.create({
      data: {
        recipientId,
        type: input.type,
        channel: input.channel,
        title: input.title,
        body: input.body,
        status: 'PENDING',
        scheduledAt: input.scheduledAt,
      },
    });
    // Rappel pour un patient : acte du médecin traçé (identifiants seulement, jamais le texte).
    if (forOther) {
      await writeAudit(app.prisma, { action: 'REMINDER_CREATE', actorId: request.user.sub, targetId: recipientId, ip: request.ip, meta: { notificationId: reminder.id } });
    }
    return reply.code(201).send(reminder);
  });

  // Mes rappels de traitement. Les autres notifications programmées (RDV, PEV, CPN,
  // campagnes) restent dans le centre de notifications (`GET /notifications`).
  app.get('/', authed, async (request) => med.listTreatmentReminders(app, request.user.sub));

  // ── Rappels horaires RÉCURRENTS d'observance (patient) ──
  app.get('/medication', patientOnly, async (request) => med.listMedicationReminders(app, request.user.sub));

  app.post('/medication', patientOnly, async (request, reply) => {
    const input = zParse(addMedSchema, request.body);
    return reply.code(201).send(await med.addMedicationReminder(app, request.user.sub, input));
  });

  app.delete('/medication/:id', patientOnly, async (request) => {
    const { id } = zParse(idParams, request.params);
    return med.removeMedicationReminder(app, request.user.sub, id);
  });

  // Générateur des rappels dus du jour (cron interne) — jeton de service requis.
  app.post('/generate', async (request) => {
    const token = request.headers['x-service-token'];
    if (!isValidServiceToken(token)) {
      throw unauthorized('Jeton de service invalide');
    }
    return med.generateDueReminders(app);
  });
}
