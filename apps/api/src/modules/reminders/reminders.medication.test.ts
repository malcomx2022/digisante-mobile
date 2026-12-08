// Test d'intégration des rappels horaires d'observance. CI uniquement.
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { linkCare } from '@/test/care-fixture.js';
import { REGISTER_TERMS } from '@/test/terms-fixture.js';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONE_PATIENT = '+2290195200001';
const PHONE_DOCTOR = '+2290195200002';
const ALL = [PHONE_PATIENT, PHONE_DOCTOR];
const TOKEN = 'med_reminder_test_token';

describe.skipIf(!HAS_INFRA)('Rappels horaires d’observance (intégration)', () => {
  let app: FastifyInstance;
  let patientToken: string;
  let doctorToken: string;
  let patientUserId: string;
  let itemId: string;
  let reminderId: string;
  const auth = (t: string) => ({ authorization: `Bearer ${t}` });

  async function registerAndLogin(payload: Record<string, unknown>) {
    const reg = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { ...REGISTER_TERMS, ...payload } });
    const devCode = reg.json().otp.devCode as string;
    const verify = await app.inject({
      method: 'POST', url: '/api/v1/auth/otp/verify', payload: { phone: payload.phone, code: devCode },
    });
    return { userId: reg.json().user.id as string, token: verify.json().accessToken as string };
  }

  beforeAll(async () => {
    process.env.RECONCILE_TOKEN = TOKEN;
    const { buildServer } = await import('@/server.js');
    app = await buildServer();
    await app.ready();
    await app.prisma.user.deleteMany({ where: { phone: { in: ALL } } });

    const patient = await registerAndLogin({ phone: PHONE_PATIENT, role: 'PATIENT', lang: 'FR', firstName: 'Rem', lastName: 'Patient' });
    patientToken = patient.token;
    patientUserId = patient.userId;
    const patientId = (await app.prisma.patient.findUniqueOrThrow({ where: { userId: patient.userId }, select: { id: true } })).id;

    const doctor = await registerAndLogin({
      phone: PHONE_DOCTOR, role: 'MEDECIN', lang: 'FR', firstName: 'Dr', lastName: 'R',
      speciality: 'Généraliste', licenseNumber: 'BJ-MED-9201', consultFee: 3000,
    });
    doctorToken = doctor.token;
    await linkCare(app, doctor.userId, patientId);

    const validUntil = new Date(Date.now() + 60 * 24 * 3600_000).toISOString();
    const presc = await app.inject({
      method: 'POST', url: '/api/v1/prescriptions', headers: auth(doctorToken),
      payload: { patientId, validUntil, items: [{ medicationName: 'Metformine', dosage: '850mg', frequency: '2x/j', duration: '30j' }] },
    });
    itemId = presc.json().items[0].id as string;
  });

  afterAll(async () => {
    if (!app) return;
    await app.prisma.user.deleteMany({ where: { phone: { in: ALL } } });
    await app.close();
  });

  it('le patient crée un rappel horaire et le retrouve', async () => {
    const add = await app.inject({
      method: 'POST', url: '/api/v1/reminders/medication', headers: auth(patientToken),
      payload: { itemId, medicationName: 'Metformine', time: '00:00' }, // heure passée → due aujourd'hui
    });
    expect(add.statusCode).toBe(201);
    reminderId = add.json().id as string;

    const list = await app.inject({ method: 'GET', url: '/api/v1/reminders/medication', headers: auth(patientToken) });
    expect(list.json().some((r: { id: string }) => r.id === reminderId)).toBe(true);
  });

  it('le générateur crée une notification due, puis est idempotent le même jour', async () => {
    const gen1 = await app.inject({ method: 'POST', url: '/api/v1/reminders/generate', headers: { 'x-service-token': TOKEN } });
    expect(gen1.statusCode).toBe(200);
    expect(gen1.json().generated).toBeGreaterThanOrEqual(1);

    const notif = await app.prisma.notification.findFirst({
      where: { recipientId: patientUserId, type: 'SYSTEM', body: { contains: 'Metformine' } },
    });
    expect(notif).not.toBeNull();
    expect(notif?.status).toBe('PENDING');

    // Idempotence : pas de doublon le même jour.
    const gen2 = await app.inject({ method: 'POST', url: '/api/v1/reminders/generate', headers: { 'x-service-token': TOKEN } });
    expect(gen2.json().generated).toBe(0);
  });

  it('GET /reminders ne renvoie que les rappels de traitement, pas les autres notifications programmées', async () => {
    const now = new Date();
    const others = await app.prisma.notification.createManyAndReturn({
      data: [
        { recipientId: patientUserId, type: 'APPOINTMENT_REMINDER', channel: 'IN_APP', title: 'Rappel de rendez-vous', body: 'demain', status: 'PENDING', scheduledAt: now },
        { recipientId: patientUserId, type: 'SYSTEM', channel: 'IN_APP', title: 'Vaccination', body: 'dose à prévoir', status: 'PENDING', scheduledAt: now },
        { recipientId: patientUserId, type: 'SYSTEM', channel: 'IN_APP', title: 'Campagne', body: 'santé publique', status: 'PENDING', scheduledAt: now },
      ],
      select: { id: true },
    });
    const res = await app.inject({ method: 'GET', url: '/api/v1/reminders', headers: auth(patientToken) });
    expect(res.statusCode).toBe(200);
    const list = res.json() as { id: string; title: string; body: string }[];
    expect(list.some((r) => r.body.includes('Metformine'))).toBe(true);
    expect(list.every((r) => r.title === 'Rappel de traitement')).toBe(true);
    expect(list.some((r) => others.some((o) => o.id === r.id))).toBe(false);
    await app.prisma.notification.deleteMany({ where: { id: { in: others.map((o) => o.id) } } });
  });

  it('rattrape après minuit un rappel de 23:58, sans masquer l’occurrence du soir (revue 06/12)', async () => {
    const patientId = (await app.prisma.patient.findUniqueOrThrow({ where: { userId: patientUserId }, select: { id: true } })).id;
    const late = await app.prisma.medicationReminder.create({ data: { patientId, medicationName: 'Tardif', time: '23:58' } });
    const { generateDueReminders } = await import('./reminders.medication.js');
    const at = (d: number, h: number, m: number) => { const x = new Date(2027, 0, d, h, m, 0, 0); return x; };
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(at(10, 0, 3)); // le cron de 23:55 est passé avant l'heure, celui de 00:00 après minuit
      await generateDueReminders(app);
      const first = await app.prisma.notification.findMany({ where: { recipientId: patientUserId, body: { contains: 'Tardif' } } });
      expect(first.map((n) => n.scheduledAt?.getTime())).toEqual([at(9, 23, 58).getTime()]);

      vi.setSystemTime(at(10, 0, 8)); // cron suivant : pas de doublon
      await generateDueReminders(app);
      vi.setSystemTime(at(10, 23, 59)); // le soir même : occurrence du jour émise
      await generateDueReminders(app);
      const all = await app.prisma.notification.findMany({ where: { recipientId: patientUserId, body: { contains: 'Tardif' } }, orderBy: { scheduledAt: 'asc' } });
      expect(all.map((n) => n.scheduledAt?.getTime())).toEqual([at(9, 23, 58).getTime(), at(10, 23, 58).getTime()]);
    } finally {
      vi.useRealTimers();
      await app.prisma.medicationReminder.delete({ where: { id: late.id } });
    }
  });

  it('rejette le générateur sans jeton de service (401)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/reminders/generate' });
    expect(res.statusCode).toBe(401);
  });

  it('le patient supprime son rappel', async () => {
    const del = await app.inject({ method: 'DELETE', url: `/api/v1/reminders/medication/${reminderId}`, headers: auth(patientToken) });
    expect(del.statusCode).toBe(200);
    const list = await app.inject({ method: 'GET', url: '/api/v1/reminders/medication', headers: auth(patientToken) });
    expect(list.json().some((r: { id: string }) => r.id === reminderId)).toBe(false);
  });

  it('réservé au patient : un médecin est refusé (403)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/reminders/medication', headers: auth(doctorToken) });
    expect(res.statusCode).toBe(403);
  });
});
