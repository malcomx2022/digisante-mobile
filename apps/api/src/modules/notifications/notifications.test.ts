// Tests d'intégration Notifications (via app.inject). Si DB+Redis (CI).
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONE = '+2290189000001';
const SVC = 'svc_token_p42';

describe.skipIf(!HAS_INFRA)('Notifications (intégration)', () => {
  let app: FastifyInstance;
  let token: string;
  let userId: string;
  const ids: string[] = [];

  const auth = (t: string) => ({ authorization: `Bearer ${t}` });

  beforeAll(async () => {
    process.env.RECONCILE_TOKEN = SVC; // jeton de service AVANT chargement env
    const { buildServer } = await import('@/server.js');
    app = await buildServer();
    await app.ready();
    await app.prisma.user.deleteMany({ where: { phone: PHONE } });

    const user = await app.prisma.user.create({
      data: { phone: PHONE, email: 'u@example.bj', role: 'PATIENT', status: 'ACTIVE', lang: 'FON', profile: { create: { firstName: 'K', lastName: 'D' } }, patient: { create: {} } },
    });
    userId = user.id;
    token = app.jwt.sign({ sub: user.id, role: 'PATIENT' }, { expiresIn: '15m' });

    const seed = await app.prisma.notification.createManyAndReturn({
      data: [
        { recipientId: userId, type: 'APPOINTMENT_REMINDER', channel: 'IN_APP', title: 'RDV', body: 'demain', status: 'PENDING' },
        { recipientId: userId, type: 'LAB_RESULT', channel: 'SMS_TWILIO', title: 'Labo', body: 'résultat', status: 'PENDING' },
        { recipientId: userId, type: 'SOS_ALERT', channel: 'PUSH_FCM', title: 'SOS', body: 'urgence', status: 'PENDING' },
      ],
      select: { id: true },
    });
    ids.push(...seed.map((s) => s.id));
  });

  afterAll(async () => {
    if (!app) return;
    await app.prisma.user.deleteMany({ where: { phone: PHONE } });
    await app.close();
  });

  it('dispatch sans jeton de service → 401', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/notifications/dispatch' });
    expect(res.statusCode).toBe(401);
  });

  it('dispatch : traite les PENDING dans la langue du destinataire', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/notifications/dispatch', headers: { 'x-service-token': SVC } });
    expect(res.statusCode).toBe(200);
    expect(res.json().processed).toBeGreaterThanOrEqual(3);

    const after = await app.prisma.notification.findMany({ where: { id: { in: ids } }, select: { id: true, status: true } });
    expect(after.every((n) => n.status !== 'PENDING')).toBe(true);
    // Revue N1 : in-app délivrée ; SMS et push sans fournisseur configuré (stub) ni jeton
    // FCM ne sont PAS délivrés → FAILED, jamais présentés comme envoyés.
    const statusOf = (id: string) => after.find((n) => n.id === id)?.status;
    expect(statusOf(ids[0]!)).toBe('DELIVERED');
    expect(statusOf(ids[1]!)).toBe('FAILED');
    expect(statusOf(ids[2]!)).toBe('FAILED');
  });

  it('dispatch concurrent : une notification n\'est délivrée qu\'une fois (prise atomique)', async () => {
    const n = await app.prisma.notification.create({
      data: { recipientId: userId, type: 'APPOINTMENT_REMINDER', channel: 'IN_APP', title: 'RDV', body: 'concurrence', status: 'PENDING' },
    });
    ids.push(n.id);
    const { dispatchPending } = await import('./notifications.service.js');
    const results = await Promise.all([dispatchPending(app), dispatchPending(app), dispatchPending(app)]);
    expect(results.reduce((sum, r) => sum + r.sent, 0)).toBe(1);
    expect((await app.prisma.notification.findUniqueOrThrow({ where: { id: n.id } })).status).toBe('DELIVERED');
  });

  it('dispatch borné : une alerte SOS créée après des rappels passe dans le lot (sélection par priorité)', async () => {
    const reminders = await app.prisma.notification.createManyAndReturn({
      data: Array.from({ length: 3 }, (_, i) => ({ recipientId: userId, type: 'SYSTEM' as const, channel: 'IN_APP' as const, title: 'R', body: `rappel ${i}`, status: 'PENDING' as const })),
      select: { id: true },
    });
    const sos = await app.prisma.notification.create({
      data: { recipientId: userId, type: 'SOS_ALERT', channel: 'IN_APP', title: 'SOS', body: 'urgence', status: 'PENDING' },
    });
    ids.push(...reminders.map((r) => r.id), sos.id);
    const { dispatchPending } = await import('./notifications.service.js');
    await dispatchPending(app, 1);
    expect((await app.prisma.notification.findUniqueOrThrow({ where: { id: sos.id } })).status).not.toBe('PENDING');
    const stillPending = await app.prisma.notification.count({ where: { id: { in: reminders.map((r) => r.id) }, status: 'PENDING' } });
    expect(stillPending).toBe(3);
    await dispatchPending(app); // vide la file pour les tests suivants
  });

  it('liste + marquage comme lue', async () => {
    const list = await app.inject({ method: 'GET', url: '/api/v1/notifications', headers: auth(token) });
    expect(list.statusCode).toBe(200);
    expect(list.json().length).toBeGreaterThanOrEqual(3);

    const read = await app.inject({ method: 'POST', url: `/api/v1/notifications/${ids[0]}/read`, headers: auth(token) });
    expect(read.statusCode).toBe(200);
    expect(read.json().status).toBe('READ');
  });

  it('marquer « lue » une notification PENDING ne l’empêche pas de partir', async () => {
    const n = await app.prisma.notification.create({
      data: { recipientId: userId, type: 'SYSTEM', channel: 'IN_APP', title: 'Rappel de traitement', body: 'à prendre', status: 'PENDING' },
    });
    ids.push(n.id);
    const read = await app.inject({ method: 'POST', url: `/api/v1/notifications/${n.id}/read`, headers: auth(token) });
    expect(read.statusCode).toBe(200);
    expect(read.json().status).toBe('PENDING'); // toujours due
    expect(read.json().readAt).not.toBeNull(); // lecture conservée (écran des rappels : « pris »)

    const { dispatchPending } = await import('./notifications.service.js');
    await dispatchPending(app);
    const after = await app.prisma.notification.findUniqueOrThrow({ where: { id: n.id } });
    expect(after.status).toBe('DELIVERED');
    expect(after.readAt).not.toBeNull();
  });
});
