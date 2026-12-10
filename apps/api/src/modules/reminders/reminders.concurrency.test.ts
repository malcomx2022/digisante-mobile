// Revue de défauts du 10/12/2026 — générateurs de rappels lancés en parallèle (deux crons qui se
// chevauchent, deux workers PM2). Avant, chaque exécution lisait la ligne « non encore rappelée »
// puis écrivait sans condition : le patient recevait le même rappel plusieurs fois. CI (DB+Redis).
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONES = ['+2290196100001', '+2290196100002']; // patient, médecin

describe.skipIf(!HAS_INFRA)('Générateurs de rappels concurrents (intégration)', () => {
  let app: FastifyInstance;
  let patientUserId: string;
  let patientId: string;
  let doctorId: string;

  const cleanup = () => app.prisma.user.deleteMany({ where: { phone: { in: PHONES } } });

  beforeAll(async () => {
    const { buildServer } = await import('@/server.js');
    app = await buildServer();
    await app.ready();
    await cleanup();
    const pat = await app.prisma.user.create({
      data: { phone: PHONES[0], role: 'PATIENT', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Ri', lastName: 'Ppel' } }, patient: { create: {} } },
      include: { patient: true },
    });
    const doc = await app.prisma.user.create({
      data: {
        phone: PHONES[1], role: 'MEDECIN', status: 'ACTIVE', lang: 'FR',
        profile: { create: { firstName: 'Dr', lastName: 'C' } },
        doctor: { create: { speciality: 'G', licenseNumber: 'BJ-MED-9611', consultFee: 1000, verifiedAt: new Date() } },
      },
      include: { doctor: true },
    });
    patientUserId = pat.id;
    patientId = pat.patient!.id;
    doctorId = doc.doctor!.id;
  });

  afterAll(async () => {
    if (!app) return;
    await cleanup();
    await app.close();
  });

  it('rappel de RDV : quatre générations simultanées ⇒ une seule notification', async () => {
    const { generateReminders } = await import('@/modules/appointments/appointments.service.js');
    await app.prisma.appointment.create({
      data: { patientId, doctorId, type: 'PHYSICAL', status: 'CONFIRMED', scheduledAt: new Date(Date.now() + 3 * 3600_000) },
    });
    await Promise.all([1, 2, 3, 4].map(() => generateReminders(app)));
    const count = await app.prisma.notification.count({ where: { recipientId: patientUserId, type: 'APPOINTMENT_REMINDER' } });
    expect(count).toBe(1);
  });

  it('rappel de traitement : quatre générations simultanées ⇒ une seule notification', async () => {
    const { generateDueReminders } = await import('@/modules/reminders/reminders.medication.js');
    await app.prisma.medicationReminder.create({ data: { patientId, medicationName: 'Paracétamol', time: '00:00' } });
    await Promise.all([1, 2, 3, 4].map(() => generateDueReminders(app)));
    const count = await app.prisma.notification.count({ where: { recipientId: patientUserId, type: 'SYSTEM', body: { contains: 'Paracétamol' } } });
    expect(count).toBe(1);
  });
});
