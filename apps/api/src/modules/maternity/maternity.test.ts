// Tests d'intégration Santé maternelle (grossesse + CPN + rappels). CI (DB+Redis).
import { ANC_SCHEDULE } from '@digisante/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONE = '+2290195600001';
const TOKEN = 'maternity_service_token';

describe.skipIf(!HAS_INFRA)('Santé maternelle (intégration)', () => {
  let app: FastifyInstance;
  let token: string;
  const auth = (t: string) => ({ authorization: `Bearer ${t}` });

  const cleanup = async () => {
    await app.prisma.notification.deleteMany({ where: { recipient: { phone: PHONE } } });
    await app.prisma.user.deleteMany({ where: { phone: { in: [PHONE, '+2290195600002'] } } });
  };

  beforeAll(async () => {
    process.env.RECONCILE_TOKEN = TOKEN;
    const { buildServer } = await import('@/server.js');
    app = await buildServer();
    await app.ready();
    await cleanup();
    const user = await app.prisma.user.create({
      data: { phone: PHONE, role: 'PATIENT', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Maman', lastName: 'T' } }, patient: { create: {} } },
    });
    token = app.jwt.sign({ sub: user.id, role: 'PATIENT' }, { expiresIn: '15m' });
  });

  afterAll(async () => {
    if (!app) return;
    await cleanup();
    await app.close();
  });

  // Dates relatives au jour d'exécution : le générateur ne rappelle que les échéances
  // dans [aujourd'hui − 30 j ; aujourd'hui + 7 j] (revue fonctionnelle E1).
  const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 3600_000).toISOString().slice(0, 10);

  it('refuse une date des dernières règles future ou trop ancienne (422)', async () => {
    for (const lmpDate of [daysAgo(-5), daysAgo(400)]) {
      const res = await app.inject({ method: 'POST', url: '/api/v1/maternity', headers: auth(token), payload: { lmpDate } });
      expect(res.statusCode).toBe(422);
    }
  });

  it('démarre un suivi et génère les 8 CPN (terme calculé)', async () => {
    // LMP à J−137 : la CPN n°2 (20 SA, J+140) échoit dans 3 jours, donc rappelable même
    // après que la n°1 a été marquée faite ci-dessous.
    const res = await app.inject({ method: 'POST', url: '/api/v1/maternity', headers: auth(token), payload: { lmpDate: daysAgo(137) } });
    expect(res.statusCode).toBe(201);
    expect(res.json().visits.length).toBe(ANC_SCHEDULE.length);
    expect(res.json().dueDate).toBeTruthy();
  });

  it('refuse une deuxième grossesse active (400)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/maternity', headers: auth(token), payload: { lmpDate: daysAgo(90) } });
    expect(res.statusCode).toBe(400);
  });

  it('marque une CPN comme faite', async () => {
    const active = await app.inject({ method: 'GET', url: '/api/v1/maternity', headers: auth(token) });
    const visitId = active.json().visits[0].id as string;
    const done = await app.inject({ method: 'POST', url: `/api/v1/maternity/visits/${visitId}/done`, headers: auth(token), payload: { done: true } });
    expect(done.statusCode).toBe(200);
    expect(done.json().doneAt).not.toBeNull();
  });

  it('génère les rappels CPN dus — idempotent par jour', async () => {
    const gen1 = await app.inject({ method: 'POST', url: '/api/v1/maternity/reminders/generate', headers: { 'x-service-token': TOKEN } });
    expect(gen1.statusCode).toBe(200);
    expect(gen1.json().generated).toBeGreaterThanOrEqual(1);
    const gen2 = await app.inject({ method: 'POST', url: '/api/v1/maternity/reminders/generate', headers: { 'x-service-token': TOKEN } });
    expect(gen2.json().generated).toBe(0);
  });

  it('ne rappelle plus une CPN en retard de plus de 30 jours (revue E1)', async () => {
    const active = await app.inject({ method: 'GET', url: '/api/v1/maternity', headers: auth(token) });
    const visit = active.json().visits.find((v: { doneAt: string | null }) => !v.doneAt) as { id: string };
    // Échéance 45 jours dans le passé, jamais notifiée : hors fenêtre de rappel.
    await app.prisma.antenatalVisit.update({ where: { id: visit.id }, data: { dueDate: new Date(daysAgo(45)), lastNotifiedOn: null } });
    await app.inject({ method: 'POST', url: '/api/v1/maternity/reminders/generate', headers: { 'x-service-token': TOKEN } });
    expect((await app.prisma.antenatalVisit.findUniqueOrThrow({ where: { id: visit.id } })).lastNotifiedOn).toBeNull();
  });

  it('cloisonnement §4 : marquer la CPN d’une autre patiente → 404', async () => {
    const other = await app.prisma.user.create({
      data: { phone: '+2290195600002', role: 'PATIENT', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Autre', lastName: 'M' } }, patient: { create: {} } },
      include: { patient: true },
    });
    const preg = await app.prisma.pregnancy.create({
      data: { patientId: other.patient!.id, lmpDate: new Date('2026-01-01'), dueDate: new Date('2026-10-08'), visits: { create: [{ contactNumber: 1, dueDate: new Date('2026-03-26') }] } },
      select: { visits: { select: { id: true } } },
    });
    const res = await app.inject({ method: 'POST', url: `/api/v1/maternity/visits/${preg.visits[0].id}/done`, headers: auth(token), payload: { done: true } });
    expect(res.statusCode).toBe(404);
  });

  it('clôt la grossesse ; une nouvelle peut alors démarrer', async () => {
    const end = await app.inject({ method: 'POST', url: '/api/v1/maternity/end', headers: auth(token) });
    expect(end.statusCode).toBe(200);
    expect(end.json().ended).toBe(true);
    const active = await app.inject({ method: 'GET', url: '/api/v1/maternity', headers: auth(token) });
    expect(active.json()).toBeNull();
    const restart = await app.inject({ method: 'POST', url: '/api/v1/maternity', headers: auth(token), payload: { lmpDate: daysAgo(60) } });
    expect(restart.statusCode).toBe(201);
  });
  it('double appui « fin de suivi » : une seule clôture, la date n’est pas réécrite', async () => {
    const before = await app.prisma.pregnancy.findFirst({ where: { patient: { user: { phone: PHONE } }, endedAt: null }, select: { id: true } });
    expect(before).toBeTruthy();
    // Barrière : les trois lectures de la grossesse active se font avant toute écriture.
    const original = app.prisma.pregnancy.findFirst.bind(app.prisma.pregnancy);
    let waiting = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const spy = vi.spyOn(app.prisma.pregnancy, 'findFirst').mockImplementation((async (args: Parameters<typeof original>[0]) => {
      const row = await original(args);
      if (++waiting === 3) release();
      await gate;
      return row;
    }) as unknown as typeof original);
    const results = await Promise.all([0, 1, 2].map(() => app.inject({ method: 'POST', url: '/api/v1/maternity/end', headers: auth(token) })));
    spy.mockRestore();
    const codes = results.map((r) => r.statusCode).sort();
    expect(codes).toEqual([200, 404, 404]);
  });

  it('double appui « commencer le suivi » : une seule grossesse active', async () => {
    const results = await Promise.all([0, 1, 2].map(() => app.inject({ method: 'POST', url: '/api/v1/maternity', headers: auth(token), payload: { lmpDate: daysAgo(40) } })));
    expect(results.filter((r) => r.statusCode === 201)).toHaveLength(1);
    const active = await app.prisma.pregnancy.count({ where: { patient: { user: { phone: PHONE } }, endedAt: null } });
    expect(active).toBe(1);
  });
});
