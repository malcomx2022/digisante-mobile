// Tests d'intégration RBAC admin (profilage par scopes). Exécutés si DB+Redis (CI).
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { otpIpTag, otpRedisKeys } from '@/modules/auth/auth.otp.js';
import { resetOtpState } from '@/test/otp-fixture.js';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONES = ['+2290196500001', '+2290196500002'];

const SUPER = [
  'admin:manage', 'users:read', 'users:write', 'kyc:review', 'ops:read',
  'finance:read', 'finance:write', 'support:write', 'otp:write',
  'webhooks:read', 'webhooks:replay', 'audit:read', 'audit:export', 'education:write',
];

describe.skipIf(!HAS_INFRA)('Admin RBAC (intégration)', () => {
  let app: FastifyInstance;
  let superToken: string;
  let promotedUserId: string;

  const auth = (t: string) => ({ authorization: `Bearer ${t}` });

  const cleanup = async () => {
    await app.prisma.user.deleteMany({ where: { phone: { in: PHONES } } }); // cascade adminProfile + supportNotes
    await resetOtpState(app, ...PHONES);
  };

  beforeAll(async () => {
    const { buildServer } = await import('@/server.js');
    app = await buildServer();
    await app.ready();
    await cleanup();

    const superAdmin = await app.prisma.user.create({
      data: {
        phone: PHONES[0], role: 'ADMIN', status: 'ACTIVE', lang: 'FR',
        profile: { create: { firstName: 'Sup', lastName: 'Admin' } },
        adminProfile: { create: { scopes: SUPER, preset: 'SUPER_ADMIN' } },
      },
    });
    const futureAdmin = await app.prisma.user.create({
      data: { phone: PHONES[1], role: 'PATIENT', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Mod', lastName: 'X' } }, patient: { create: {} } },
    });
    promotedUserId = futureAdmin.id;
    superToken = app.jwt.sign({ sub: superAdmin.id, role: 'ADMIN' }, { expiresIn: '15m' });
  });

  afterAll(async () => {
    if (!app) return;
    await cleanup();
    await app.close();
  });

  it('expose les scopes de l\'appelant via /admin/me', async () => {
    const me = await app.inject({ method: 'GET', url: '/api/v1/admin/me', headers: auth(superToken) });
    expect(me.statusCode).toBe(200);
    expect(me.json().scopes).toContain('admin:manage');
  });

  it('promotion d\'un compte en admin (preset MODERATION) + scopes restreints appliqués', async () => {
    const create = await app.inject({
      method: 'POST', url: '/api/v1/admin/admins', headers: auth(superToken),
      payload: { phone: PHONES[1], preset: 'MODERATION' },
    });
    expect(create.statusCode).toBe(201);
    expect(create.json().user.id).toBe(promotedUserId);

    // Le compte promu a désormais le rôle ADMIN et le jeu de scopes MODERATION.
    const modToken = app.jwt.sign({ sub: promotedUserId, role: 'ADMIN' }, { expiresIn: '15m' });
    const me = await app.inject({ method: 'GET', url: '/api/v1/admin/me', headers: auth(modToken) });
    expect(me.json().scopes).toEqual(expect.arrayContaining(['kyc:review', 'users:write', 'audit:read']));
    expect(me.json().scopes).not.toContain('users:read');

    // Enforcement : MODERATION n'a pas `users:read` → 403 sur la liste des users…
    const users = await app.inject({ method: 'GET', url: '/api/v1/admin/users', headers: auth(modToken) });
    expect(users.statusCode).toBe(403);
    // …mais a `audit:read` → 200 sur l'audit.
    const audit = await app.inject({ method: 'GET', url: '/api/v1/admin/audit', headers: auth(modToken) });
    expect(audit.statusCode).toBe(200);
    // …et n'a pas `admin:manage` → 403 sur la gestion des admins.
    const admins = await app.inject({ method: 'GET', url: '/api/v1/admin/admins', headers: auth(modToken) });
    expect(admins.statusCode).toBe(403);
  });

  it('anti-verrouillage : un super-admin ne peut pas retirer son propre admin:manage', async () => {
    const list = await app.inject({ method: 'GET', url: '/api/v1/admin/admins', headers: auth(superToken) });
    const selfId = list.json().data.find((a: { user: { phone: string }; id: string }) => a.user.phone === PHONES[0]).id as string;
    const patch = await app.inject({
      method: 'PATCH', url: `/api/v1/admin/admins/${selfId}`, headers: auth(superToken),
      payload: { preset: 'CONTENT' }, // CONTENT n'a pas admin:manage
    });
    expect(patch.statusCode).toBe(400);
  });

  it('filtre la liste utilisateurs par rôle et recherche (serveur)', async () => {
    const has = (r: { json: () => { data: { phone: string }[] } }, phone: string) => r.json().data.some((u) => u.phone === phone);

    const byRole = await app.inject({ method: 'GET', url: '/api/v1/admin/users?role=ADMIN&pageSize=100', headers: auth(superToken) });
    expect(byRole.statusCode).toBe(200);
    expect(has(byRole, PHONES[0])).toBe(true); // le super-admin (rôle ADMIN)

    // Recherche par prénom ("Sup Admin") → trouve le super-admin.
    const byName = await app.inject({ method: 'GET', url: '/api/v1/admin/users?q=Sup&pageSize=100', headers: auth(superToken) });
    expect(has(byName, PHONES[0])).toBe(true);

    // Filtre rôle PATIENT + recherche "Sup" → exclut le super-admin.
    const byOther = await app.inject({ method: 'GET', url: '/api/v1/admin/users?role=PATIENT&q=Sup&pageSize=100', headers: auth(superToken) });
    expect(has(byOther, PHONES[0])).toBe(false);
  });

  it('support : verrou OTP → déverrouillage (audit OTP_RESET) + note interne', async () => {
    // Pose un verrou OTP (couple numéro + IP) et un compteur global sur le compte super-admin.
    const tag = otpIpTag('203.0.113.9');
    const epoch = (await app.redis.get(otpRedisKeys.epoch(PHONES[0]))) ?? '0';
    await app.redis.set(otpRedisKeys.lock(PHONES[0], epoch, tag), '1');
    await app.redis.set(otpRedisKeys.attempts(PHONES[0], epoch, tag), '5');
    await app.redis.set(otpRedisKeys.lockedSources(PHONES[0], epoch), '1');
    await app.redis.set(otpRedisKeys.global(PHONES[0]), '5');

    const list = await app.inject({ method: 'GET', url: '/api/v1/admin/admins?pageSize=100', headers: auth(superToken) });
    const selfUserId = list.json().data.find((a: { user: { phone: string; id: string } }) => a.user.phone === PHONES[0]).user.id as string;

    const acc = await app.inject({ method: 'GET', url: `/api/v1/admin/support/account/${selfUserId}`, headers: auth(superToken) });
    expect(acc.statusCode).toBe(200);
    expect(acc.json().lockout).toMatchObject({ locked: true, attempts: 5, lockedSources: 1 });
    // Aucune IP ni étiquette d'IP n'est exposée à l'admin.
    expect(acc.body).not.toContain(tag);

    const unlock = await app.inject({ method: 'POST', url: `/api/v1/admin/support/account/${selfUserId}/unlock`, headers: auth(superToken) });
    expect(unlock.statusCode).toBe(200);
    // Déverrouillage sans énumération (pas de SCAN sous l'ACL Valkey) : nouvelle époque,
    // les clés de l'ancienne époque ne sont plus consultées et expirent d'elles-mêmes.
    expect(await app.redis.get(otpRedisKeys.epoch(PHONES[0]))).toBe(String(Number(epoch) + 1));
    expect(await app.redis.get(otpRedisKeys.global(PHONES[0]))).toBeNull();
    const after = await app.inject({ method: 'GET', url: `/api/v1/admin/support/account/${selfUserId}`, headers: auth(superToken) });
    expect(after.json().lockout).toMatchObject({ locked: false, attempts: 0, lockedSources: 0 });
    expect(await app.prisma.auditLog.count({ where: { action: 'OTP_RESET' } })).toBeGreaterThanOrEqual(1);

    const note = await app.inject({ method: 'POST', url: `/api/v1/admin/support/account/${selfUserId}/notes`, headers: auth(superToken), payload: { body: 'Appel client OK' } });
    expect(note.statusCode).toBe(200);

    const acc2 = await app.inject({ method: 'GET', url: `/api/v1/admin/support/account/${selfUserId}`, headers: auth(superToken) });
    expect(acc2.json().lockout.locked).toBe(false);
    expect(acc2.json().notes.some((n: { body: string }) => n.body === 'Appel client OK')).toBe(true);
  });

  it('finances : aperçu lecture seule (scope finance:read) + journal webhooks (webhooks:read)', async () => {
    const overview = await app.inject({ method: 'GET', url: '/api/v1/admin/finance/overview?days=7', headers: auth(superToken) });
    expect(overview.statusCode).toBe(200);
    const body = overview.json();
    expect(body.periodDays).toBe(7);
    expect(body.currency).toBe('XOF');
    expect(Array.isArray(body.payments.byStatus)).toBe(true);
    expect(Array.isArray(body.payments.byMethod)).toBe(true);
    expect(typeof body.reconciliation.backlog).toBe('number');
    expect(typeof body.wallets.count).toBe('number');

    // La supervision doit afficher aussi PROCESSING après un webhook pending,
    // et exclure les paiements terminaux, récents ou sans identifiant fournisseur.
    const old = new Date(Date.now() - 2 * 3600_000);
    const fixtures = await Promise.all([
      { status: 'PENDING' as const, createdAt: old, fedapayId: 'admin-l0-pending' },
      { status: 'PROCESSING' as const, createdAt: old, fedapayId: 'admin-l0-processing' },
      { status: 'COMPLETED' as const, createdAt: old, fedapayId: 'admin-l0-terminal' },
      { status: 'PROCESSING' as const, createdAt: new Date(), fedapayId: 'admin-l0-recent' },
      { status: 'PROCESSING' as const, createdAt: old, fedapayId: null },
    ].map((data) => app.prisma.payment.create({
      data: { userId: promotedUserId, type: 'CONSULTATION', method: 'MTN_MOMO', amount: 100, ...data },
      select: { id: true },
    })));
    try {
      const refreshed = await app.inject({ method: 'GET', url: '/api/v1/admin/finance/overview', headers: auth(superToken) });
      expect(refreshed.statusCode).toBe(200);
      const reconciliation = refreshed.json().reconciliation;
      expect(reconciliation.backlog).toBe(body.reconciliation.backlog + 2);
      const shown = reconciliation.oldest.map((payment: { id: string }) => payment.id);
      expect(shown).toEqual(expect.arrayContaining(fixtures.slice(0, 2).map((payment) => payment.id)));
      expect(shown.some((id: string) => fixtures.slice(2).some((payment) => payment.id === id))).toBe(false);
    } finally {
      await app.prisma.payment.deleteMany({ where: { id: { in: fixtures.map((payment) => payment.id) } } });
    }

    const webhooks = await app.inject({ method: 'GET', url: '/api/v1/admin/finance/webhooks', headers: auth(superToken) });
    expect(webhooks.statusCode).toBe(200);
    expect(Array.isArray(webhooks.json().data)).toBe(true);

    // Enforcement : MODERATION (promu plus haut) n'a pas finance:read/webhooks:read → 403.
    const modToken = app.jwt.sign({ sub: promotedUserId, role: 'ADMIN' }, { expiresIn: '15m' });
    const denied = await app.inject({ method: 'GET', url: '/api/v1/admin/finance/overview', headers: auth(modToken) });
    expect(denied.statusCode).toBe(403);
    const deniedWh = await app.inject({ method: 'GET', url: '/api/v1/admin/finance/webhooks', headers: auth(modToken) });
    expect(deniedWh.statusCode).toBe(403);
  });

  it('finances : liste des paiements tous statuts, REFUNDED inclus et filtrable (recette L10 C6)', async () => {
    const [refunded, completed] = await Promise.all(['REFUNDED', 'COMPLETED'].map((status) => app.prisma.payment.create({
      data: { userId: promotedUserId, type: 'CONSULTATION', method: 'WALLET', amount: 700, currency: 'XOF', status: status as 'REFUNDED' | 'COMPLETED' },
      select: { id: true },
    })));
    try {
      const all = await app.inject({ method: 'GET', url: '/api/v1/admin/finance/payments?pageSize=100', headers: auth(superToken) });
      expect(all.statusCode).toBe(200);
      const ids = all.json().data.map((p: { id: string }) => p.id);
      expect(ids).toEqual(expect.arrayContaining([refunded!.id, completed!.id]));

      const onlyRefunded = await app.inject({ method: 'GET', url: '/api/v1/admin/finance/payments?status=REFUNDED&pageSize=100', headers: auth(superToken) });
      expect(onlyRefunded.statusCode).toBe(200);
      const rows = onlyRefunded.json().data as { id: string; status: string }[];
      expect(rows.map((p) => p.id)).toContain(refunded!.id);
      expect(rows.every((p) => p.status === 'REFUNDED')).toBe(true);
      expect(onlyRefunded.json().total).toBeGreaterThanOrEqual(1);
      // Minimisation : aucune identité du payeur dans la ligne.
      expect(Object.keys(rows[0]!).sort()).toEqual(['amount', 'createdAt', 'currency', 'fedapayId', 'id', 'method', 'status', 'type']);

      expect((await app.inject({ method: 'GET', url: '/api/v1/admin/finance/payments?status=PAID', headers: auth(superToken) })).statusCode).toBe(422);
      const modToken = app.jwt.sign({ sub: promotedUserId, role: 'ADMIN' }, { expiresIn: '15m' });
      expect((await app.inject({ method: 'GET', url: '/api/v1/admin/finance/payments', headers: auth(modToken) })).statusCode).toBe(403);
    } finally {
      await app.prisma.payment.deleteMany({ where: { id: { in: [refunded!.id, completed!.id] } } });
    }
  });

  it('remboursement admin (finance:write) : 200 + REFUNDED ; MODERATION → 403', async () => {
    const pay = await app.prisma.payment.create({
      data: { userId: promotedUserId, type: 'CONSULTATION', method: 'MTN_MOMO', amount: '2000', currency: 'XOF', status: 'COMPLETED' },
      select: { id: true },
    });

    // SUPER (finance:write) → remboursement effectif.
    const ok = await app.inject({ method: 'POST', url: `/api/v1/admin/finance/payments/${pay.id}/refund`, headers: auth(superToken), payload: { reason: 'admin_test' } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().status).toBe('REFUNDED');

    // MODERATION (sans finance:write) → 403.
    const modToken = app.jwt.sign({ sub: promotedUserId, role: 'ADMIN' }, { expiresIn: '15m' });
    const denied = await app.inject({ method: 'POST', url: `/api/v1/admin/finance/payments/${pay.id}/refund`, headers: auth(modToken), payload: {} });
    expect(denied.statusCode).toBe(403);
  });

  it('ops : santé système (scope ops:read) + enforcement', async () => {
    const health = await app.inject({ method: 'GET', url: '/api/v1/admin/ops/health', headers: auth(superToken) });
    expect(health.statusCode).toBe(200);
    const body = health.json();
    expect(body.infra.redis).toBe('up'); // Redis présent en CI
    expect(body.infra.db).toBe('up');
    expect(typeof body.infra.uptimeSeconds).toBe('number');
    expect(typeof body.notifications.pending).toBe('number');
    expect(Array.isArray(body.events24h)).toBe(true);
    expect(body.events24h.length).toBeGreaterThan(0);

    // Revue fonctionnelle A5 (29/11) : même périmètre que la réconciliation et que Finances.
    // Un PROCESSING ancien (webhook final manquant) compte ; un récent ou sans id fournisseur, non.
    const old = new Date(Date.now() - 2 * 3600_000);
    const fixtures = await Promise.all([
      { status: 'PROCESSING' as const, createdAt: old, fedapayId: 'ops-a5-processing' },
      { status: 'PENDING' as const, createdAt: old, fedapayId: 'ops-a5-pending' },
      { status: 'PROCESSING' as const, createdAt: new Date(), fedapayId: 'ops-a5-recent' },
    ].map((data) => app.prisma.payment.create({
      data: { userId: promotedUserId, type: 'CONSULTATION', method: 'MTN_MOMO', amount: 100, ...data },
      select: { id: true },
    })));
    try {
      const refreshed = await app.inject({ method: 'GET', url: '/api/v1/admin/ops/health', headers: auth(superToken) });
      expect(refreshed.json().jobs.reconciliationBacklog).toBe(body.jobs.reconciliationBacklog + 2);
    } finally {
      await app.prisma.payment.deleteMany({ where: { id: { in: fixtures.map((p) => p.id) } } });
    }

    // MODERATION n'a pas ops:read → 403.
    const modToken = app.jwt.sign({ sub: promotedUserId, role: 'ADMIN' }, { expiresIn: '15m' });
    const denied = await app.inject({ method: 'GET', url: '/api/v1/admin/ops/health', headers: auth(modToken) });
    expect(denied.statusCode).toBe(403);
  });

  it('métriques : agrégats mis en cache Redis, uptime vivant hors cache', async () => {
    // Assertions insensibles aux suites parallèles : on ne fige pas les comptes,
    // on vérifie le mécanisme (clé amorcée + contenu = réponse sans l'uptime).
    await app.redis.del('admin:metrics');
    const res = await app.inject({ method: 'GET', url: '/api/v1/admin/metrics', headers: auth(superToken) });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(typeof body.uptimeSeconds).toBe('number');

    const cached = await app.redis.get('admin:metrics');
    expect(cached).not.toBeNull();
    const parsed = JSON.parse(cached!);
    // L'uptime n'est PAS mis en cache (donnée vivante, propre au worker).
    expect(parsed.uptimeSeconds).toBeUndefined();
    const expected = { ...body };
    delete expected.uptimeSeconds;
    expect(parsed).toEqual(expected);
  });
});
