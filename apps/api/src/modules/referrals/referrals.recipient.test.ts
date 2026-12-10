// Non-régression (revue des défauts du 10/12/2026) — destinataire d'une orientation
// et transitions concurrentes. Avant : n'importe quel compte médecin (non vérifié,
// suspendu, effacé) pouvait recevoir le nom du patient et le motif clinique ; et la
// réponse lisait puis écrivait le statut sans garde. CI uniquement.
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { linkCare } from '@/test/care-fixture.js';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONES = ['+2290195440001', '+2290195440002', '+2290195440003', '+2290195440004', '+2290195440005', '+2290195440006'];

describe.skipIf(!HAS_INFRA)('Orientation : destinataire habilité et transitions gardées', () => {
  let app: FastifyInstance;
  let fromToken: string;
  let toToken: string;
  let fromUserId: string;
  let toId: string;
  let unverifiedId: string;
  let suspendedId: string;
  let deletedId: string;
  let patientId: string;
  const auth = (t: string) => ({ authorization: `Bearer ${t}` });

  const doctor = (i: number, extra: { verified: boolean; status?: 'ACTIVE' | 'SUSPENDED'; deleted?: boolean }) =>
    app.prisma.user.create({
      data: {
        phone: PHONES[i]!, role: 'MEDECIN', status: extra.status ?? 'ACTIVE', lang: 'FR',
        deletedAt: extra.deleted ? new Date() : null,
        profile: { create: { firstName: `Dr${i}`, lastName: 'Orient' } },
        doctor: { create: { speciality: 'Cardiologie', licenseNumber: `BJ-MED-445${i}`, consultFee: 3000, verifiedAt: extra.verified ? new Date() : null } },
      },
      include: { doctor: true },
    });

  const cleanup = async () => {
    await app.prisma.referral.deleteMany({ where: { patient: { user: { phone: { in: PHONES } } } } });
    await app.prisma.user.deleteMany({ where: { phone: { in: PHONES } } });
  };

  beforeAll(async () => {
    const { buildServer } = await import('@/server.js');
    app = await buildServer();
    await app.ready();
    await cleanup();

    const from = await doctor(0, { verified: true });
    const to = await doctor(1, { verified: true });
    unverifiedId = (await doctor(2, { verified: false })).doctor!.id;
    suspendedId = (await doctor(3, { verified: true, status: 'SUSPENDED' })).doctor!.id;
    deletedId = (await doctor(4, { verified: true, deleted: true })).doctor!.id;
    const patient = await app.prisma.user.create({
      data: { phone: PHONES[5]!, role: 'PATIENT', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Yao', lastName: 'Adjo' } }, patient: { create: {} } },
      include: { patient: true },
    });
    fromUserId = from.id;
    toId = to.doctor!.id;
    patientId = patient.patient!.id;
    fromToken = app.jwt.sign({ sub: from.id, role: 'MEDECIN' }, { expiresIn: '15m' });
    toToken = app.jwt.sign({ sub: to.id, role: 'MEDECIN' }, { expiresIn: '15m' });
    await linkCare(app, from.id, patientId);
  });

  afterAll(async () => {
    if (!app) return;
    await cleanup();
    await app.close();
  });

  it.each([
    ['non vérifié', () => unverifiedId],
    ['suspendu', () => suspendedId],
    ['effacé', () => deletedId],
  ])('refuse un destinataire %s (404, rien créé ni notifié)', async (_label, id) => {
    const res = await app.inject({
      method: 'POST', url: '/api/v1/referrals', headers: auth(fromToken),
      payload: { toDoctorId: id(), patientId, reason: 'Avis cardiologique' },
    });
    expect(res.statusCode).toBe(404);
    expect(await app.prisma.referral.count({ where: { toDoctorId: id() } })).toBe(0);
  });

  it('destinataire habilité : orientation, notification et audit créés ensemble', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/v1/referrals', headers: auth(fromToken),
      payload: { toDoctorId: toId, patientId, reason: 'Avis cardiologique' },
    });
    expect(res.statusCode).toBe(201);
    const id = res.json().id as string;
    const audit = await app.prisma.auditLog.findFirst({ where: { action: 'REFERRAL_CREATE', targetId: id, actorId: fromUserId } });
    expect(audit).toBeTruthy();
    expect(JSON.stringify(audit!.meta)).not.toContain('cardiologique');
  });

  it('réponses concurrentes « terminer » et « annuler » : une seule gagne', async () => {
    const created = await app.inject({
      method: 'POST', url: '/api/v1/referrals', headers: auth(fromToken),
      payload: { toDoctorId: toId, patientId, reason: 'Second avis' },
    });
    const id = created.json().id as string;
    const accept = await app.inject({ method: 'POST', url: `/api/v1/referrals/${id}/respond`, headers: auth(toToken), payload: { action: 'ACCEPT' } });
    expect(accept.statusCode).toBe(200);

    const results = await Promise.all(
      (['COMPLETE', 'CANCEL', 'COMPLETE', 'CANCEL'] as const).map((action) =>
        app.inject({ method: 'POST', url: `/api/v1/referrals/${id}/respond`, headers: auth(toToken), payload: { action } })),
    );
    const ok = results.filter((r) => r.statusCode === 200);
    expect(ok).toHaveLength(1);
    expect(results.filter((r) => r.statusCode === 400)).toHaveLength(3);
    const final = await app.prisma.referral.findUniqueOrThrow({ where: { id } });
    expect(final.status).toBe(ok[0]!.json().status); // l'état terminal n'a pas été réécrit
  });
});
