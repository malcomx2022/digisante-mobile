// Non-régression (revue des défauts du 10/12/2026) : les avis de laboratoire et
// l'accusé SOS étaient STOCKÉS en français en dur, quelle que soit la langue du
// destinataire (§4). Le centre de notifications affiche le texte stocké : un
// patient ou un médecin anglophone lisait du français. CI uniquement.
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { linkCare } from '@/test/care-fixture.js';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONES = ['+2290193210001', '+2290193210002', '+2290193210003'];

describe.skipIf(!HAS_INFRA)('Avis stockés dans la langue du destinataire (labo, SOS)', () => {
  let app: FastifyInstance;
  let patientUserId: string;
  let doctorUserId: string;
  let patientToken: string;
  const auth = (t: string) => ({ authorization: `Bearer ${t}` });

  const cleanup = async () => {
    await app.prisma.labOrder.deleteMany({ where: { patient: { user: { phone: { in: PHONES } } } } });
    await app.prisma.sos.deleteMany({ where: { patient: { user: { phone: { in: PHONES } } } } });
    await app.prisma.user.deleteMany({ where: { phone: { in: PHONES } } });
  };
  const titles = async (userId: string) =>
    (await app.prisma.notification.findMany({ where: { recipientId: userId }, orderBy: { createdAt: 'asc' } }))
      .map((n) => ({ type: n.type, title: n.title, body: n.body }));

  beforeAll(async () => {
    const { buildServer } = await import('@/server.js');
    app = await buildServer();
    await app.ready();
    await cleanup();

    const patient = await app.prisma.user.create({
      data: { phone: PHONES[0], role: 'PATIENT', status: 'ACTIVE', lang: 'EN', profile: { create: { firstName: 'Ann', lastName: 'E' } }, patient: { create: {} } },
      include: { patient: true },
    });
    const doctor = await app.prisma.user.create({
      data: { phone: PHONES[1], role: 'MEDECIN', status: 'ACTIVE', lang: 'EN', profile: { create: { firstName: 'Dr', lastName: 'En' } }, doctor: { create: { speciality: 'Bio', licenseNumber: 'BJ-MED-8101', consultFee: 3000, verifiedAt: new Date() } } },
    });
    const lab = await app.prisma.user.create({
      data: { phone: PHONES[2], role: 'LABORATOIRE', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Lab', lastName: 'Y' } }, lab: { create: { name: 'Labo Y', address: 'Cotonou', phone: PHONES[2], servicesOffered: [], verifiedAt: new Date(), licenseNumber: 'L2-FIXTURE-LANG' } } },
    });
    patientUserId = patient.id;
    doctorUserId = doctor.id;
    patientToken = app.jwt.sign({ sub: patient.id, role: 'PATIENT' }, { expiresIn: '15m' });
    const doctorToken = app.jwt.sign({ sub: doctor.id, role: 'MEDECIN' }, { expiresIn: '15m' });
    const labToken = app.jwt.sign({ sub: lab.id, role: 'LABORATOIRE' }, { expiresIn: '15m' });
    await linkCare(app, doctor.id, patient.patient!.id);

    const order = await app.inject({ method: 'POST', url: '/api/v1/lab/orders', headers: auth(doctorToken), payload: { patientId: patient.patient!.id, testType: 'Kaliémie' } });
    const orderId = order.json().id as string;
    await app.inject({ method: 'POST', url: `/api/v1/lab/orders/${orderId}/claim`, headers: auth(labToken) });
    await app.inject({ method: 'POST', url: `/api/v1/lab/orders/${orderId}/advance`, headers: auth(labToken) });
    const res = await app.inject({ method: 'POST', url: `/api/v1/lab/orders/${orderId}/result`, headers: auth(labToken), payload: { values: { potassium: 6.8 } } });
    expect(res.statusCode).toBeLessThan(300);
    const interp = await app.inject({ method: 'POST', url: `/api/v1/lab/orders/${orderId}/interpret`, headers: auth(doctorToken), payload: { interpretation: 'Recheck' } });
    expect(interp.statusCode).toBe(200);
  });

  afterAll(async () => {
    if (!app) return;
    await cleanup();
    await app.close();
  });

  it('patient anglophone : résultat prêt puis interprété, en anglais', async () => {
    const lab = (await titles(patientUserId)).filter((n) => n.type === 'LAB_RESULT');
    expect(lab.map((n) => n.title)).toEqual(['Lab result available', 'Result interpreted']);
  });

  it('prescripteur anglophone : alerte critique en anglais, avec le détail', async () => {
    const crit = (await titles(doctorUserId)).filter((n) => n.type === 'LAB_RESULT');
    expect(crit).toHaveLength(2); // PUSH_FCM + SMS_TWILIO
    for (const n of crit) {
      expect(n.title).toBe('CRITICAL lab result');
      expect(n.body).toBe('Critical values: potassium HIGH');
    }
  });

  it('accusé SOS du patient anglophone en anglais (aucun SMS livré sans Twilio)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/sos', headers: auth(patientToken), payload: {} });
    expect(res.statusCode).toBe(201);
    const sos = (await titles(patientUserId)).filter((n) => n.type === 'SOS_ALERT');
    expect(sos).toHaveLength(1);
    expect(sos[0]!.title).toBe('SOS alert');
    expect(sos[0]!.body).toMatch(/no contact could be reached/);
  });
});
