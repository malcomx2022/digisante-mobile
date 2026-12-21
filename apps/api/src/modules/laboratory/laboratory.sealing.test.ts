// Revue fonctionnelle R3 (29/11/2026) : résultats de laboratoire et interprétations
// scellés au repos (AES-256-GCM, comme le DMP). Clé posée AVANT le chargement du serveur :
// fichier isolé, pour ne pas changer le mode des autres suites.
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { linkCare } from '@/test/care-fixture.js';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONES = ['+2290193300001', '+2290193300002', '+2290193300003'];

describe.skipIf(!HAS_INFRA)('Résultats de laboratoire scellés au repos (R3)', () => {
  let app: FastifyInstance;
  let doctorToken: string;
  let labToken: string;
  let patientToken: string;
  let orderId: string;
  const auth = (t: string) => ({ authorization: `Bearer ${t}` });

  const cleanup = async () => {
    await app.prisma.labOrder.deleteMany({ where: { patient: { user: { phone: { in: PHONES } } } } });
    await app.prisma.user.deleteMany({ where: { phone: { in: PHONES } } });
  };

  beforeAll(async () => {
    process.env.HEALTH_ENCRYPTION_KEY = 'r3-sealing-test-key-0123456789abcdef0123';
    const { buildServer } = await import('@/server.js');
    app = await buildServer();
    await app.ready();
    await cleanup();

    const patient = await app.prisma.user.create({
      data: { phone: PHONES[0], role: 'PATIENT', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Sena', lastName: 'R' } }, patient: { create: {} } },
      include: { patient: true },
    });
    const doctor = await app.prisma.user.create({
      data: { phone: PHONES[1], role: 'MEDECIN', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Dr', lastName: 'Seal' } }, doctor: { create: { speciality: 'Bio', licenseNumber: 'BJ-MED-8301', consultFee: 3000, verifiedAt: new Date() } } },
    });
    const labTech = await app.prisma.user.create({
      data: { phone: PHONES[2], role: 'LABORATOIRE', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Lab', lastName: 'S' } }, lab: { create: { name: 'Labo S', address: 'Cotonou', phone: PHONES[2], servicesOffered: [], verifiedAt: new Date(), licenseNumber: 'L2-R3-SEAL' } } },
    });
    doctorToken = app.jwt.sign({ sub: doctor.id, role: 'MEDECIN' }, { expiresIn: '15m' });
    labToken = app.jwt.sign({ sub: labTech.id, role: 'LABORATOIRE' }, { expiresIn: '15m' });
    patientToken = app.jwt.sign({ sub: patient.id, role: 'PATIENT' }, { expiresIn: '15m' });
    await linkCare(app, doctor.id, patient.patient!.id);

    const order = await app.inject({ method: 'POST', url: '/api/v1/lab/orders', headers: auth(doctorToken), payload: { patientId: patient.patient!.id, testType: 'Glycémie' } });
    orderId = order.json().id as string;
    await app.inject({ method: 'POST', url: `/api/v1/lab/orders/${orderId}/claim`, headers: auth(labToken) });
    await app.inject({ method: 'POST', url: `/api/v1/lab/orders/${orderId}/advance`, headers: auth(labToken) });
  });

  afterAll(async () => {
    if (!app) return;
    await cleanup();
    await app.close();
    delete process.env.HEALTH_ENCRYPTION_KEY;
  });

  it('refuse une valeur qui n’est ni un nombre ni un texte (objet, tableau, booléen)', async () => {
    // Un objet `{ value, unit }` était accepté : illisible à l'écran (« [object Object] ») et
    // ignoré par la détection des valeurs critiques (0,3 g/L de glycémie sans alerte).
    for (const values of [{ Glycémie: { value: 0.3, unit: 'g/L' } }, { Glycémie: [0.3] }, { Glycémie: true }, { Glycémie: '' }]) {
      const res = await app.inject({ method: 'POST', url: `/api/v1/lab/orders/${orderId}/result`, headers: auth(labToken), payload: { values } });
      expect(res.statusCode).toBe(422);
    }
    expect(await app.prisma.labResult.count({ where: { labOrderId: orderId } })).toBe(0);
  });

  it('les valeurs publiées sont stockées chiffrées, jamais en clair', async () => {
    const res = await app.inject({ method: 'POST', url: `/api/v1/lab/orders/${orderId}/result`, headers: auth(labToken), payload: { values: { Glycémie: 0.3 } } });
    expect(res.statusCode).toBe(201);
    // Réponse au laboratoire : contenu lisible, sans colonne scellée.
    expect(res.json().result.values).toEqual({ Glycémie: 0.3 });
    expect(res.json().result).not.toHaveProperty('encryptedValues');
    expect(res.json().critical).toEqual([{ key: 'Glycémie', value: 0.3, reason: 'LOW' }]);

    const row = await app.prisma.labResult.findUniqueOrThrow({ where: { labOrderId: orderId } });
    expect(row.values).toBeNull();
    expect(row.encryptedValues).toBeTruthy();
    expect(row.encryptedValues).not.toContain('Glyc');
  });

  it('interprétation scellée ; médecin et patient lisent le clair', async () => {
    const interpret = await app.inject({ method: 'POST', url: `/api/v1/lab/orders/${orderId}/interpret`, headers: auth(doctorToken), payload: { interpretation: 'Hypoglycémie sévère, rappeler la patiente' } });
    expect(interpret.statusCode).toBe(200);
    expect(interpret.json().interpretation).toBe('Hypoglycémie sévère, rappeler la patiente');

    const row = await app.prisma.labResult.findUniqueOrThrow({ where: { labOrderId: orderId } });
    expect(row.interpretation).toBeNull();
    expect(row.encryptedInterpretation).toBeTruthy();

    const doctorView = await app.inject({ method: 'GET', url: '/api/v1/lab/results', headers: auth(doctorToken) });
    const mine = doctorView.json().find((r: { id: string }) => r.id === orderId);
    expect(mine.values).toEqual({ Glycémie: 0.3 });
    expect(mine.interpretation).toBe('Hypoglycémie sévère, rappeler la patiente');
    expect(mine.critical.map((c: { key: string }) => c.key)).toEqual(['Glycémie']);

    const patientView = await app.inject({ method: 'GET', url: '/api/v1/lab/orders', headers: auth(patientToken) });
    const order = patientView.json().find((o: { id: string }) => o.id === orderId);
    expect(order.result.values).toEqual({ Glycémie: 0.3 });
    expect(order.result.interpretation).toBe('Hypoglycémie sévère, rappeler la patiente');
    expect(order.result).not.toHaveProperty('encryptedInterpretation');
  });

  it('héritage en clair d’avant la migration : toujours lisible', async () => {
    const row = await app.prisma.labResult.findUniqueOrThrow({ where: { labOrderId: orderId } });
    await app.prisma.labResult.update({ where: { id: row.id }, data: { values: { glucose: 1 }, encryptedValues: null, interpretation: 'RAS', encryptedInterpretation: null } });
    const doctorView = await app.inject({ method: 'GET', url: '/api/v1/lab/results', headers: auth(doctorToken) });
    const mine = doctorView.json().find((r: { id: string }) => r.id === orderId);
    expect(mine.values).toEqual({ glucose: 1 });
    expect(mine.interpretation).toBe('RAS');
  });
});
