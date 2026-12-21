// Catalogue des assureurs géré par l'admin (intégration). CI uniquement.
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONES = ['+2290195420001', '+2290195420002', '+2290195420003'];
const CODES = ['TEST-CAT-1', 'TEST-CAT-2'];

describe.skipIf(!HAS_INFRA)('Catalogue des assureurs (admin)', () => {
  let app: FastifyInstance;
  let superToken: string;
  let contentToken: string;
  let patientToken: string;
  let superId: string;
  const auth = (t: string) => ({ authorization: `Bearer ${t}` });

  async function cleanup() {
    await app.prisma.user.deleteMany({ where: { phone: { in: PHONES } } });
    await app.prisma.insurance.deleteMany({ where: { code: { in: CODES } } });
  }

  beforeAll(async () => {
    const { buildServer } = await import('@/server.js');
    app = await buildServer();
    await app.ready();
    await cleanup();
    const base = { status: 'ACTIVE' as const, lang: 'FR' as const };
    const sup = await app.prisma.user.create({
      data: { ...base, phone: PHONES[0], role: 'ADMIN', profile: { create: { firstName: 'Cat', lastName: 'Super' } }, adminProfile: { create: { scopes: ['admin:manage'], preset: null } } },
    });
    const content = await app.prisma.user.create({
      data: { ...base, phone: PHONES[1], role: 'ADMIN', profile: { create: { firstName: 'Cat', lastName: 'Content' } }, adminProfile: { create: { scopes: ['education:write'], preset: null } } },
    });
    const patient = await app.prisma.user.create({
      data: { ...base, phone: PHONES[2], role: 'PATIENT', profile: { create: { firstName: 'Cat', lastName: 'Patient' } }, patient: { create: {} } },
    });
    superId = sup.id;
    superToken = app.jwt.sign({ sub: sup.id, role: 'ADMIN' }, { expiresIn: '15m' });
    contentToken = app.jwt.sign({ sub: content.id, role: 'ADMIN' }, { expiresIn: '15m' });
    patientToken = app.jwt.sign({ sub: patient.id, role: 'PATIENT' }, { expiresIn: '15m' });
  });

  afterAll(async () => {
    if (!app) return;
    await cleanup();
    await app.close();
  });

  const providerCodes = async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/insurance/providers', headers: auth(patientToken) });
    return (res.json() as { code: string }[]).map((p) => p.code);
  };

  it('réservé au scope admin:manage (403 pour un autre admin et pour un patient)', async () => {
    for (const token of [contentToken, patientToken]) {
      const list = await app.inject({ method: 'GET', url: '/api/v1/admin/insurers', headers: auth(token) });
      expect(list.statusCode).toBe(403);
      const add = await app.inject({ method: 'POST', url: '/api/v1/admin/insurers', headers: auth(token), payload: { name: 'Refusé', code: CODES[1], coverageTypes: ['CONSULTATION'] } });
      expect(add.statusCode).toBe(403);
    }
    expect(await app.prisma.insurance.count({ where: { code: CODES[1] } })).toBe(0);
  });

  it('refuse une saisie invalide (422) et un code déjà pris (409)', async () => {
    for (const payload of [
      { name: 'A', code: CODES[0], coverageTypes: ['CONSULTATION'] },
      { name: 'Mutuelle test', code: 'a b', coverageTypes: ['CONSULTATION'] },
      { name: 'Mutuelle test', code: CODES[0], coverageTypes: [] },
      { name: 'Mutuelle test', code: CODES[0], coverageTypes: ['DENTAIRE'] },
    ]) {
      const res = await app.inject({ method: 'POST', url: '/api/v1/admin/insurers', headers: auth(superToken), payload });
      expect(res.statusCode).toBe(422);
    }
    const ok = await app.inject({ method: 'POST', url: '/api/v1/admin/insurers', headers: auth(superToken), payload: { name: 'Mutuelle test', code: 'test-cat-1', coverageTypes: ['CONSULTATION', 'PHARMACIE'] } });
    expect(ok.statusCode).toBe(201);
    expect(ok.json()).toMatchObject({ code: CODES[0], disabledAt: null, coverageCount: 0 });
    const dup = await app.inject({ method: 'POST', url: '/api/v1/admin/insurers', headers: auth(superToken), payload: { name: 'Autre', code: CODES[0], coverageTypes: ['CONSULTATION'] } });
    expect(dup.statusCode).toBe(409);
    expect(await providerCodes()).toContain(CODES[0]);
  });

  it('désactiver : plus proposé ni déclarable, la couverture déjà déclarée reste ; réactiver le repropose', async () => {
    const insurer = await app.prisma.insurance.findUniqueOrThrow({ where: { code: CODES[0] } });
    const declared = await app.inject({ method: 'POST', url: '/api/v1/insurance/me', headers: auth(patientToken), payload: { insuranceId: insurer.id, memberNumber: 'CAT-1' } });
    expect(declared.statusCode).toBe(201);

    const off = await app.inject({ method: 'POST', url: `/api/v1/admin/insurers/${insurer.id}/disable`, headers: auth(superToken) });
    expect(off.statusCode).toBe(200);
    const again = await app.inject({ method: 'POST', url: `/api/v1/admin/insurers/${insurer.id}/disable`, headers: auth(superToken) });
    expect(again.statusCode).toBe(409);

    expect(await providerCodes()).not.toContain(CODES[0]);
    const mine = await app.inject({ method: 'GET', url: '/api/v1/insurance/me', headers: auth(patientToken) });
    expect(mine.json()).toHaveLength(1);
    expect(mine.json()[0].insurance.code).toBe(CODES[0]);

    // Nouvelle déclaration refusée tant que l'assureur est désactivé.
    await app.inject({ method: 'DELETE', url: `/api/v1/insurance/me/${declared.json().id}`, headers: auth(patientToken) });
    const refused = await app.inject({ method: 'POST', url: '/api/v1/insurance/me', headers: auth(patientToken), payload: { insuranceId: insurer.id, memberNumber: 'CAT-2' } });
    expect(refused.statusCode).toBe(404);

    const catalog = await app.inject({ method: 'GET', url: '/api/v1/admin/insurers', headers: auth(superToken) });
    const row = (catalog.json() as { code: string; disabledAt: string | null }[]).find((r) => r.code === CODES[0]);
    expect(row?.disabledAt).not.toBeNull();

    const on = await app.inject({ method: 'POST', url: `/api/v1/admin/insurers/${insurer.id}/enable`, headers: auth(superToken) });
    expect(on.statusCode).toBe(200);
    expect(await providerCodes()).toContain(CODES[0]);

    // Un audit par transition réussie, identifiants seulement.
    const audits = await app.prisma.auditLog.findMany({ where: { actorId: superId, targetId: insurer.id }, orderBy: { createdAt: 'asc' } });
    expect(audits.map((a) => a.action)).toEqual(['INSURANCE_CREATE', 'INSURANCE_DISABLE', 'INSURANCE_ENABLE']);
    expect(audits.every((a) => a.meta === null)).toBe(true);
  });

  it('assureur inconnu : 404 ; aucune route de suppression', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/admin/insurers/cjld2cjxh0000qzrmn831i7rn/disable', headers: auth(superToken) });
    expect(res.statusCode).toBe(404);
    const insurer = await app.prisma.insurance.findUniqueOrThrow({ where: { code: CODES[0] } });
    const del = await app.inject({ method: 'DELETE', url: `/api/v1/admin/insurers/${insurer.id}`, headers: auth(superToken) });
    expect(del.statusCode).toBe(404);
  });
});
