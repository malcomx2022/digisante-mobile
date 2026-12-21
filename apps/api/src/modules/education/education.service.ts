// ─────────────────────────────────────────────────────────────
// Service Éducation (CMS) : workflow Brouillon → Relecture médicale →
// Traductions → Publié. La relecture médicale exige un professionnel VÉRIFIÉ.
// Publication par langue via le champ translations (Json).
// ─────────────────────────────────────────────────────────────
import type { ContentCategory, Lang } from '@digisante/shared';
import { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';

import { badRequest, conflict, forbidden, notFound } from '@/lib/errors.js';
import { canTransition, statusAfterEdit, type ContentStatus } from './education.rules.js';

/** Crée un article en brouillon (admin). */
export async function create(
  app: FastifyInstance,
  input: { title: string; body: string; category: ContentCategory; tags?: string[] },
) {
  return app.prisma.healthContent.create({
    data: { title: input.title, body: input.body, category: input.category, tags: input.tags ?? [], status: 'DRAFT' },
  });
}

async function load(app: FastifyInstance, id: string) {
  const content = await app.prisma.healthContent.findUnique({ where: { id } });
  if (!content) throw notFound('Contenu introuvable');
  return content;
}

function move(current: string, to: ContentStatus) {
  if (!canTransition(current as ContentStatus, to)) {
    throw badRequest(`Transition ${current} → ${to} non autorisée`);
  }
}

/**
 * Transition conditionnelle : l'écriture n'a lieu que si le contenu est toujours dans
 * l'état lu. Deux relectures simultanées (valider ∥ renvoyer) ou une double publication
 * ne passent donc qu'une fois ; la suivante reçoit le refus de transition.
 */
async function transition(
  app: FastifyInstance,
  id: string,
  to: ContentStatus,
  data: Prisma.HealthContentUpdateManyMutationInput = {},
) {
  const c = await load(app, id);
  move(c.status, to);
  const moved = await app.prisma.healthContent.updateMany({ where: { id, status: c.status }, data: { ...data, status: to } });
  if (moved.count !== 1) {
    const current = await load(app, id);
    move(current.status, to);
    throw badRequest(`Transition ${current.status} → ${to} non autorisée`);
  }
  return load(app, id);
}

/**
 * Corrige le texte source d'un article (admin). Un article déjà relu ou publié
 * repart en relecture médicale et quitte la publication : le texte validé par le
 * médecin n'existe plus. Refusé pendant une relecture (le médecin validerait un
 * texte qu'il n'a pas lu). Écriture conditionnelle sur l'état lu : une relecture ou
 * une publication concurrente fait échouer la correction (409).
 * Les traductions sont conservées ; elles se reprennent à l'étape TRANSLATION.
 */
export async function updateContent(app: FastifyInstance, id: string, input: { title: string; body: string }) {
  const c = await load(app, id);
  const from = c.status as ContentStatus;
  const to = statusAfterEdit(from);
  if (to === null) throw conflict('Relecture médicale en cours : attendez la décision du médecin');
  const moved = await app.prisma.healthContent.updateMany({
    where: { id, status: from },
    data: {
      title: input.title,
      body: input.body,
      ...(to !== from ? { status: to, isPublished: false, reviewedById: null } : {}),
    },
  });
  if (moved.count !== 1) throw conflict('Le contenu a changé d’état : rechargez avant de le modifier');
  return load(app, id);
}

/** Soumet un brouillon à la relecture médicale (admin). */
export async function submitForReview(app: FastifyInstance, id: string) {
  return transition(app, id, 'MEDICAL_REVIEW');
}

/**
 * Garde « professionnel vérifié » (§4) — la validation d'un contenu médical est
 * réservée aux médecins dont le KYC est approuvé, jamais à l'admin.
 * Partagée par la file de relecture et la relecture elle-même : sans ça, un
 * médecin non vérifié verrait une file sur laquelle chaque action ferait 403.
 */
async function assertVerifiedDoctor(app: FastifyInstance, userId: string) {
  const doctor = await app.prisma.doctor.findUnique({ where: { userId }, select: { id: true, verifiedAt: true } });
  if (!doctor) throw forbidden('Profil médecin requis');
  if (!doctor.verifiedAt) throw forbidden('Seul un professionnel vérifié peut valider un contenu médical');
  return doctor;
}

/**
 * File de relecture médicale (médecin vérifié) : les contenus en attente.
 * Modèle « pool » comme les demandes de laboratoire (`lab/orders/available`) —
 * aucun contenu n'est assigné à un médecin en particulier, le premier disponible
 * relit. La liste de gestion `/manage` reste réservée à l'admin : le médecin n'a
 * pas à voir les brouillons ni l'état d'avancement éditorial.
 */
export async function listForReview(
  app: FastifyInstance,
  reviewerUserId: string,
  params: { page: number; pageSize: number },
) {
  await assertVerifiedDoctor(app, reviewerUserId);
  return listForAdmin(app, { status: 'MEDICAL_REVIEW', page: params.page, pageSize: params.pageSize });
}

/** Relecture médicale par un professionnel VÉRIFIÉ (approbation/rejet). */
export async function medicalReview(app: FastifyInstance, reviewerUserId: string, id: string, approve: boolean) {
  const doctor = await assertVerifiedDoctor(app, reviewerUserId);

  const to: ContentStatus = approve ? 'TRANSLATION' : 'DRAFT';
  return transition(app, id, to, { reviewedById: doctor.id });
}

/** Renseigne/MAJ les traductions par langue (admin). */
export async function setTranslations(app: FastifyInstance, id: string, translations: Partial<Record<Lang, { title: string; body: string }>>) {
  await load(app, id);
  return app.prisma.healthContent.update({
    where: { id },
    data: { translations: translations as Prisma.InputJsonValue },
  });
}

/** Publication (admin) : exige l'état TRANSLATION. */
export async function publish(app: FastifyInstance, id: string) {
  return transition(app, id, 'PUBLISHED', { isPublished: true });
}

/** Liste de gestion (admin) : TOUS les contenus, filtre statut/catégorie, paginé. */
export async function listForAdmin(
  app: FastifyInstance,
  params: { status?: ContentStatus; category?: ContentCategory; page: number; pageSize: number },
) {
  const where: Prisma.HealthContentWhereInput = {
    ...(params.status ? { status: params.status } : {}),
    ...(params.category ? { category: params.category } : {}),
  };
  const [data, total] = await Promise.all([
    app.prisma.healthContent.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    app.prisma.healthContent.count({ where }),
  ]);
  return { data, total, page: params.page, pageSize: params.pageSize };
}

/** Liste des contenus publiés (public), filtre catégorie. */
export async function listPublished(app: FastifyInstance, params: { category?: ContentCategory; page: number; pageSize: number }) {
  const where: Prisma.HealthContentWhereInput = { isPublished: true, ...(params.category ? { category: params.category } : {}) };
  return app.prisma.healthContent.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    skip: (params.page - 1) * params.pageSize,
    take: params.pageSize,
  });
}
