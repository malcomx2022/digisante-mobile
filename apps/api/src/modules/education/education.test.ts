// Tests d'intégration Éducation + Admin (via app.inject). Si DB+Redis (CI).
import { ADMIN_PRESETS } from '@digisante/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONES = ['+2290191000001', '+2290191000002', '+2290191000003', '+2290191000004'];

describe.skipIf(!HAS_INFRA)('Éducation & Admin (intégration)', () => {
  let app: FastifyInstance;
  let adminToken: string;
  let doctorToken: string;
  let patientUserId: string;
  let patientToken: string;
  let unverifiedDoctorToken: string;
  const createdContentIds: string[] = [];

  const auth = (t: string) => ({ authorization: `Bearer ${t}` });
  const cleanup = async () => {
    await app.prisma.healthContent.deleteMany({ where: { id: { in: createdContentIds } } });
    await app.prisma.user.deleteMany({ where: { phone: { in: PHONES } } });
  };

  beforeAll(async () => {
    const { buildServer } = await import('@/server.js');
    app = await buildServer();
    await app.ready();
    await cleanup();

    const admin = await app.prisma.user.create({
      data: {
        phone: PHONES[0], role: 'ADMIN', status: 'ACTIVE', lang: 'FR',
        profile: { create: { firstName: 'Adm', lastName: 'In' } },
        adminProfile: { create: { scopes: [...ADMIN_PRESETS.SUPER_ADMIN], preset: 'SUPER_ADMIN' } },
      },
    });
    const doctor = await app.prisma.user.create({ data: { phone: PHONES[1], role: 'MEDECIN', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Dr', lastName: 'V' } }, doctor: { create: { speciality: 'G', licenseNumber: 'BJ-MED-4001', consultFee: 0, verifiedAt: new Date() } } } });
    const patient = await app.prisma.user.create({ data: { phone: PHONES[2], role: 'PATIENT', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'P', lastName: 'A' } }, patient: { create: {} } } });
    // Médecin inscrit mais KYC non approuvé : ne doit voir NI la file NI pouvoir valider (§4).
    const unverified = await app.prisma.user.create({ data: { phone: PHONES[3], role: 'MEDECIN', status: 'ACTIVE', lang: 'FR', profile: { create: { firstName: 'Dr', lastName: 'NV' } }, doctor: { create: { speciality: 'G', licenseNumber: 'BJ-MED-4002', consultFee: 0 } } } });
    unverifiedDoctorToken = app.jwt.sign({ sub: unverified.id, role: 'MEDECIN' }, { expiresIn: '15m' });
    patientUserId = patient.id;
    adminToken = app.jwt.sign({ sub: admin.id, role: 'ADMIN' }, { expiresIn: '15m' });
    doctorToken = app.jwt.sign({ sub: doctor.id, role: 'MEDECIN' }, { expiresIn: '15m' });
    patientToken = app.jwt.sign({ sub: patient.id, role: 'PATIENT' }, { expiresIn: '15m' });
  });

  afterAll(async () => {
    if (!app) return;
    await cleanup();
    await app.close();
  });

  it('Éducation : workflow brouillon → relecture → traduction → publié', async () => {
    const create = await app.inject({ method: 'POST', url: '/api/v1/education', headers: auth(adminToken), payload: { title: 'Prévention paludisme', body: 'Dormez sous moustiquaire.', category: 'PREVENTION' } });
    expect(create.statusCode).toBe(201);
    const id = create.json().id as string;
    createdContentIds.push(id);

    // Publication impossible depuis DRAFT.
    const tooEarly = await app.inject({ method: 'POST', url: `/api/v1/education/${id}/publish`, headers: auth(adminToken) });
    expect(tooEarly.statusCode).toBe(400);

    await app.inject({ method: 'POST', url: `/api/v1/education/${id}/submit-review`, headers: auth(adminToken) });

    const review = await app.inject({ method: 'POST', url: `/api/v1/education/${id}/medical-review`, headers: auth(doctorToken), payload: { approve: true } });
    expect(review.statusCode).toBe(200);
    expect(review.json().status).toBe('TRANSLATION');

    // Jeu partiel de langues (FON seul) accepté : régression zod 4 (`z.record` à clé enum exhaustive).
    const translated = await app.inject({ method: 'PATCH', url: `/api/v1/education/${id}/translations`, headers: auth(adminToken), payload: { translations: { FON: { title: 'Sɔ́…', body: '…' } } } });
    expect(translated.statusCode).toBe(200);

    const publish = await app.inject({ method: 'POST', url: `/api/v1/education/${id}/publish`, headers: auth(adminToken) });
    expect(publish.statusCode).toBe(200);
    expect(publish.json().isPublished).toBe(true);

    // Visible au catalogue (patient).
    const list = await app.inject({ method: 'GET', url: '/api/v1/education?category=PREVENTION', headers: auth(patientToken) });
    expect(list.statusCode).toBe(200);
    expect(list.json().some((c: { id: string }) => c.id === id)).toBe(true);

    // Liste de gestion (admin) : visible avec filtre statut PUBLISHED.
    const manage = await app.inject({ method: 'GET', url: '/api/v1/education/manage?status=PUBLISHED&pageSize=100', headers: auth(adminToken) });
    expect(manage.statusCode).toBe(200);
    expect(manage.json().data.some((c: { id: string }) => c.id === id)).toBe(true);
    // RBAC : un patient (sans education:write) n'accède pas à la gestion.
    const denied = await app.inject({ method: 'GET', url: '/api/v1/education/manage', headers: auth(patientToken) });
    expect(denied.statusCode).toBe(403);
  });

  it('Éducation : relecture médicale réservée aux médecins vérifiés', async () => {
    const create = await app.inject({ method: 'POST', url: '/api/v1/education', headers: auth(adminToken), payload: { title: 'Nutrition', body: 'Mangez équilibré.', category: 'NUTRITION' } });
    const id = create.json().id as string;
    createdContentIds.push(id);
    await app.inject({ method: 'POST', url: `/api/v1/education/${id}/submit-review`, headers: auth(adminToken) });
    // Un patient ne peut pas faire la relecture médicale (RBAC 403).
    const denied = await app.inject({ method: 'POST', url: `/api/v1/education/${id}/medical-review`, headers: auth(patientToken), payload: { approve: true } });
    expect(denied.statusCode).toBe(403);
  });

  // Lot 9 / écart D3 : `/manage` étant réservée à l'admin, le médecin n'avait
  // AUCUN moyen de savoir quel contenu attendait sa validation — le pipeline
  // restait donc bloqué en MEDICAL_REVIEW pour toujours.
  it('Éducation : file de relecture (médecin vérifié) → le contenu en sort une fois validé', async () => {
    const create = await app.inject({ method: 'POST', url: '/api/v1/education', headers: auth(adminToken), payload: { title: 'Hydratation', body: 'Buvez de l’eau potable.', category: 'PREVENTION' } });
    const id = create.json().id as string;
    createdContentIds.push(id);
    await app.inject({ method: 'POST', url: `/api/v1/education/${id}/submit-review`, headers: auth(adminToken) });

    const inQueue = async (token: string) => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/education/review-queue?pageSize=100', headers: auth(token) });
      return res;
    };

    // Le médecin vérifié voit le contenu soumis.
    const queue = await inQueue(doctorToken);
    expect(queue.statusCode).toBe(200);
    expect(queue.json().data.some((c: { id: string }) => c.id === id)).toBe(true);
    // La file ne contient QUE des contenus en attente (pas les brouillons d'autrui).
    expect(queue.json().data.every((c: { status: string }) => c.status === 'MEDICAL_REVIEW')).toBe(true);

    // Médecin NON vérifié : 403 (côté UI, la tuile du tableau de bord est masquée).
    expect((await inQueue(unverifiedDoctorToken)).statusCode).toBe(403);
    // Patient : 403 (RBAC de rôle).
    expect((await inQueue(patientToken)).statusCode).toBe(403);
    // Admin : 403 aussi — §4, l'admin ne valide JAMAIS un contenu médical.
    expect((await inQueue(adminToken)).statusCode).toBe(403);

    // Validation → le contenu quitte la file et avance dans le pipeline.
    const approved = await app.inject({ method: 'POST', url: `/api/v1/education/${id}/medical-review`, headers: auth(doctorToken), payload: { approve: true } });
    expect(approved.json().status).toBe('TRANSLATION');
    const after = await inQueue(doctorToken);
    expect(after.json().data.some((c: { id: string }) => c.id === id)).toBe(false);
  });

  it('Éducation : un refus renvoie le contenu en brouillon (et le sort de la file)', async () => {
    const create = await app.inject({ method: 'POST', url: '/api/v1/education', headers: auth(adminToken), payload: { title: 'Brouillon à revoir', body: 'Texte imprécis.', category: 'PREVENTION' } });
    const id = create.json().id as string;
    createdContentIds.push(id);
    await app.inject({ method: 'POST', url: `/api/v1/education/${id}/submit-review`, headers: auth(adminToken) });

    const rejected = await app.inject({ method: 'POST', url: `/api/v1/education/${id}/medical-review`, headers: auth(doctorToken), payload: { approve: false } });
    expect(rejected.statusCode).toBe(200);
    expect(rejected.json().status).toBe('DRAFT');
    const queue = await app.inject({ method: 'GET', url: '/api/v1/education/review-queue?pageSize=100', headers: auth(doctorToken) });
    expect(queue.json().data.some((c: { id: string }) => c.id === id)).toBe(false);
  });

  it('Éducation : « valider » et « renvoyer » simultanés → une seule relecture appliquée', async () => {
    const create = await app.inject({ method: 'POST', url: '/api/v1/education', headers: auth(adminToken), payload: { title: 'Relecture concurrente', body: 'Lavez-vous les mains.', category: 'PREVENTION' } });
    const id = create.json().id as string;
    createdContentIds.push(id);
    await app.inject({ method: 'POST', url: `/api/v1/education/${id}/submit-review`, headers: auth(adminToken) });
    // Barrière : les deux lectures du contenu (encore en relecture) précèdent toute écriture.
    const original = app.prisma.healthContent.findUnique.bind(app.prisma.healthContent);
    let waiting = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const spy = vi.spyOn(app.prisma.healthContent, 'findUnique').mockImplementation((async (args: Parameters<typeof original>[0]) => {
      const row = await original(args);
      if (waiting < 2 && ++waiting === 2) release();
      await gate;
      return row;
    }) as unknown as typeof original);
    const [approve, reject] = await Promise.all([
      app.inject({ method: 'POST', url: `/api/v1/education/${id}/medical-review`, headers: auth(doctorToken), payload: { approve: true } }),
      app.inject({ method: 'POST', url: `/api/v1/education/${id}/medical-review`, headers: auth(doctorToken), payload: { approve: false } }),
    ]);
    spy.mockRestore();
    const codes = [approve.statusCode, reject.statusCode].sort();
    expect(codes).toEqual([200, 400]);
    const winner = approve.statusCode === 200 ? 'TRANSLATION' : 'DRAFT';
    const stored = await app.prisma.healthContent.findUnique({ where: { id }, select: { status: true } });
    expect(stored?.status).toBe(winner);
  });

  it('Éducation : corriger un article relu ou publié le renvoie en relecture et le dépublie', async () => {
    const mk = await app.inject({ method: 'POST', url: '/api/v1/education', headers: auth(adminToken), payload: { title: 'Hydratation', body: 'Buvez de l’eau.', category: 'PREVENTION' } });
    const id = mk.json().id as string;
    createdContentIds.push(id);
    const edit = (payload: Record<string, unknown>, token = adminToken) => app.inject({ method: 'PATCH', url: `/api/v1/education/${id}`, headers: auth(token), payload });

    // Réservé à l'admin (education:write) ; saisie validée.
    expect((await edit({ title: 'Hydratation', body: 'x' }, doctorToken)).statusCode).toBe(403);
    expect((await edit({ title: 'Hy', body: 'x' })).statusCode).toBe(422);

    // Brouillon : corrigé sur place.
    const draft = await edit({ title: 'Hydratation au quotidien', body: 'Buvez de l’eau potable.' });
    expect(draft.statusCode).toBe(200);
    expect(draft.json()).toMatchObject({ status: 'DRAFT', title: 'Hydratation au quotidien' });

    // Relecture en cours : correction refusée (le médecin validerait un texte qu'il n'a pas lu).
    await app.inject({ method: 'POST', url: `/api/v1/education/${id}/submit-review`, headers: auth(adminToken) });
    expect((await edit({ title: 'Hydratation au quotidien', body: 'Texte changé pendant la relecture.' })).statusCode).toBe(409);
    expect((await app.prisma.healthContent.findUniqueOrThrow({ where: { id } })).body).toBe('Buvez de l’eau potable.');

    // Relu, traduit puis publié.
    await app.inject({ method: 'POST', url: `/api/v1/education/${id}/medical-review`, headers: auth(doctorToken), payload: { approve: true } });
    await app.inject({ method: 'PATCH', url: `/api/v1/education/${id}/translations`, headers: auth(adminToken), payload: { translations: { EN: { title: 'Daily hydration', body: 'Drink safe water.' } } } });
    expect((await app.inject({ method: 'POST', url: `/api/v1/education/${id}/publish`, headers: auth(adminToken) })).json().isPublished).toBe(true);

    // Correction d'un article publié : relecture médicale à refaire, retiré du catalogue.
    const fixed = await edit({ title: 'Hydratation au quotidien', body: 'Buvez 1,5 L d’eau potable par jour.' });
    expect(fixed.statusCode).toBe(200);
    expect(fixed.json()).toMatchObject({ status: 'MEDICAL_REVIEW', isPublished: false, reviewedById: null });
    expect(fixed.json().translations.EN.title).toBe('Daily hydration');
    const feed = await app.inject({ method: 'GET', url: '/api/v1/education?pageSize=100', headers: auth(patientToken) });
    expect((feed.json() as { id: string }[]).some((c) => c.id === id)).toBe(false);
    const queue = await app.inject({ method: 'GET', url: '/api/v1/education/review-queue?pageSize=100', headers: auth(doctorToken) });
    expect((queue.json().data as { id: string }[]).some((c) => c.id === id)).toBe(true);

    // Sans nouvelle relecture, pas de publication.
    expect((await app.inject({ method: 'POST', url: `/api/v1/education/${id}/publish`, headers: auth(adminToken) })).statusCode).toBe(400);

    // Article relu mais pas encore publié : même règle.
    await app.inject({ method: 'POST', url: `/api/v1/education/${id}/medical-review`, headers: auth(doctorToken), payload: { approve: true } });
    expect((await edit({ title: 'Hydratation au quotidien', body: 'Buvez 1,5 L d’eau potable par jour, davantage par forte chaleur.' })).json().status).toBe('MEDICAL_REVIEW');
  });

  it('Éducation : correction et relecture simultanées → jamais un texte modifié marqué relu', async () => {
    const mk = await app.inject({ method: 'POST', url: '/api/v1/education', headers: auth(adminToken), payload: { title: 'Sommeil', body: 'Dormez 8 h.', category: 'PREVENTION' } });
    const id = mk.json().id as string;
    createdContentIds.push(id);
    await app.inject({ method: 'POST', url: `/api/v1/education/${id}/submit-review`, headers: auth(adminToken) });
    await app.inject({ method: 'POST', url: `/api/v1/education/${id}/medical-review`, headers: auth(doctorToken), payload: { approve: true } });

    const [edit, publish] = await Promise.all([
      app.inject({ method: 'PATCH', url: `/api/v1/education/${id}`, headers: auth(adminToken), payload: { title: 'Sommeil', body: 'Dormez 7 à 9 h.' } }),
      app.inject({ method: 'POST', url: `/api/v1/education/${id}/publish`, headers: auth(adminToken) }),
    ]);
    const row = await app.prisma.healthContent.findUniqueOrThrow({ where: { id } });
    if (edit.statusCode === 200 && publish.statusCode === 200) {
      // Publié d'abord puis corrigé : dépublié, relecture à refaire.
      expect(row).toMatchObject({ status: 'MEDICAL_REVIEW', isPublished: false, body: 'Dormez 7 à 9 h.' });
    } else if (edit.statusCode === 200) {
      expect(publish.statusCode).toBe(400);
      expect(row).toMatchObject({ status: 'MEDICAL_REVIEW', isPublished: false, body: 'Dormez 7 à 9 h.' });
    } else {
      expect(edit.statusCode).toBe(409);
      expect(row).toMatchObject({ status: 'PUBLISHED', isPublished: true, body: 'Dormez 8 h.' });
    }
  });

  it('Admin : métriques + suspension d’un utilisateur (audit USER_SUSPEND)', async () => {
    const metrics = await app.inject({ method: 'GET', url: '/api/v1/admin/metrics', headers: auth(adminToken) });
    expect(metrics.statusCode).toBe(200);
    expect(metrics.json().users).toBeDefined();
    expect(typeof metrics.json().uptimeSeconds).toBe('number');

    const before = await app.prisma.auditLog.count({ where: { action: 'USER_SUSPEND' } });
    const suspend = await app.inject({ method: 'POST', url: `/api/v1/admin/users/${patientUserId}/suspend`, headers: auth(adminToken) });
    expect(suspend.statusCode).toBe(200);
    expect(suspend.json().status).toBe('SUSPENDED');
    const after = await app.prisma.auditLog.count({ where: { action: 'USER_SUSPEND' } });
    expect(after).toBe(before + 1);

    // La suspension refuse désormais le JWT avant le contrôle du rôle.
    const forbidden = await app.inject({ method: 'GET', url: '/api/v1/admin/metrics', headers: auth(patientToken) });
    expect(forbidden.statusCode).toBe(401);
  });
});
