// ─────────────────────────────────────────────────────────────
// Couverture d'assurance santé du patient : catalogue des assureurs (ARCH/AMU,
// CNSS, mutuelles, assureurs privés) + déclaration des couvertures du patient.
// Aide à la prise en charge des frais (consultation, pharmacie, labo, hospi).
// Le statut effectif (EXPIRED) est calculé à la lecture selon expiresAt.
// ─────────────────────────────────────────────────────────────
import type { FastifyInstance } from 'fastify';

import { writeAuditWithin } from '@/lib/audit.js';
import { getCached, invalidateCache } from '@/lib/cache.js';
import { conflict, forbidden, notFound } from '@/lib/errors.js';
import { BENIN_UTC_OFFSET_MIN } from '@/modules/appointments/appointments.rules.js';

// Référentiel assureurs = données PUBLIQUES et NON personnelles (§4-safe),
// quasi statiques (peuplées au seed). Bonne cible de cache read-through pour
// épargner à la DB une lecture à chaque ouverture de l'espace assurance.
export const PROVIDERS_CACHE_KEY = 'insurance:providers';
const PROVIDERS_CACHE_TTL = 300; // 5 min

async function patientIdOf(app: FastifyInstance, userId: string): Promise<string> {
  const p = await app.prisma.patient.findUnique({ where: { userId }, select: { id: true } });
  if (!p) throw forbidden('Profil patient requis');
  return p.id;
}

/**
 * Fin de validité : l'échéance est une DATE (saisie « AAAA-MM-JJ », stockée à minuit
 * UTC). La couverture vaut jusqu'à la fin de ce jour à Porto-Novo (UTC+1 fixe), soit
 * 23:00 UTC ; comparée telle quelle, elle expirait le jour même à 1 h du matin.
 */
export function coverageEndMs(expiresAt: Date): number {
  const nextDayUtc = Date.UTC(expiresAt.getUTCFullYear(), expiresAt.getUTCMonth(), expiresAt.getUTCDate() + 1);
  return nextDayUtc - BENIN_UTC_OFFSET_MIN * 60_000;
}

/** Statut effectif : EXPIRED une fois le jour d'échéance terminé, sinon le statut stocké. */
export function effectiveStatus(status: string, expiresAt: Date | null, now: Date): string {
  if (status === 'ACTIVE' && expiresAt && now.getTime() >= coverageEndMs(expiresAt)) return 'EXPIRED';
  return status;
}

/** Catalogue des assureurs PROPOSÉS (actifs seulement ; référentiel public, trié par nom). */
export async function listProviders(app: FastifyInstance) {
  return getCached(app, PROVIDERS_CACHE_KEY, PROVIDERS_CACHE_TTL, () =>
    app.prisma.insurance.findMany({
      where: { disabledAt: null },
      select: { id: true, name: true, code: true, coverageTypes: true },
      orderBy: { name: 'asc' },
    }),
  );
}

/**
 * Invalide le cache du référentiel assureurs. À appeler après TOUTE écriture du
 * catalogue (seed, gestion admin). Sans cela, une modification resterait masquée
 * jusqu'au TTL.
 */
export async function invalidateProviders(app: FastifyInstance) {
  await invalidateCache(app, PROVIDERS_CACHE_KEY);
}

/** Couvertures déclarées par le patient courant (assureur joint, statut effectif). */
export async function listMine(app: FastifyInstance, userId: string) {
  const patientId = await patientIdOf(app, userId);
  const now = new Date();
  const rows = await app.prisma.patientInsurance.findMany({
    where: { patientId },
    select: {
      id: true,
      memberNumber: true,
      status: true,
      expiresAt: true,
      createdAt: true,
      insurance: { select: { id: true, name: true, code: true, coverageTypes: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((r) => ({
    id: r.id,
    memberNumber: r.memberNumber,
    status: effectiveStatus(r.status, r.expiresAt, now),
    expiresAt: r.expiresAt,
    insurance: r.insurance,
  }));
}

/** Déclare une couverture pour le patient. Une seule par assureur (contrainte unique). */
export async function addMine(
  app: FastifyInstance,
  userId: string,
  input: { insuranceId: string; memberNumber: string; expiresAt?: Date },
) {
  const patientId = await patientIdOf(app, userId);

  // Un assureur désactivé n'est plus proposé : aucune nouvelle déclaration.
  const insurance = await app.prisma.insurance.findFirst({
    where: { id: input.insuranceId, disabledAt: null },
    select: { id: true },
  });
  if (!insurance) throw notFound('Assureur introuvable');

  const already = await app.prisma.patientInsurance.findUnique({
    where: { patientId_insuranceId: { patientId, insuranceId: input.insuranceId } },
    select: { id: true },
  });
  if (already) throw conflict('Couverture déjà déclarée pour cet assureur');

  return app.prisma.patientInsurance.create({
    data: {
      patientId,
      insuranceId: input.insuranceId,
      memberNumber: input.memberNumber,
      expiresAt: input.expiresAt ?? null,
    },
    select: { id: true, memberNumber: true, status: true, expiresAt: true },
  });
}

/** Supprime une couverture du patient (propriété vérifiée). */
export async function removeMine(app: FastifyInstance, userId: string, id: string) {
  const patientId = await patientIdOf(app, userId);
  const row = await app.prisma.patientInsurance.findFirst({
    where: { id, patientId },
    select: { id: true },
  });
  if (!row) throw notFound('Couverture introuvable');
  await app.prisma.patientInsurance.delete({ where: { id: row.id } });
  return { id: row.id, deleted: true };
}

// ─── Gestion du catalogue (admin) ────────────────────────────
// Jamais de suppression : désactiver retire l'assureur des choix proposés, les
// couvertures déjà déclarées restent lisibles par leurs titulaires. Aucune
// donnée patient ici (§4) : seulement le nombre de couvertures déclarées.

export const COVERAGE_TYPES = ['CONSULTATION', 'PHARMACIE', 'HOSPITALISATION', 'LABORATOIRE', 'MATERNITE'] as const;

/** Catalogue complet (actifs et désactivés), avec le nombre de couvertures déclarées. */
export async function listCatalog(app: FastifyInstance) {
  const rows = await app.prisma.insurance.findMany({
    select: {
      id: true,
      name: true,
      code: true,
      coverageTypes: true,
      disabledAt: true,
      _count: { select: { patientInsurances: true } },
    },
    orderBy: { name: 'asc' },
  });
  return rows.map(({ _count, ...r }) => ({ ...r, coverageCount: _count.patientInsurances }));
}

/** Ajoute un assureur au catalogue. Code unique (409 sinon). */
export async function createProvider(
  app: FastifyInstance,
  adminId: string,
  input: { name: string; code: string; coverageTypes: string[] },
  ip?: string,
) {
  const created = await app.prisma.$transaction(async (tx) => {
    const taken = await tx.insurance.findUnique({ where: { code: input.code }, select: { id: true } });
    if (taken) throw conflict('Un assureur porte déjà ce code');
    const row = await tx.insurance.create({
      data: { name: input.name, code: input.code, coverageTypes: [...new Set(input.coverageTypes)] },
      select: { id: true, name: true, code: true, coverageTypes: true, disabledAt: true },
    });
    await writeAuditWithin(tx, { action: 'INSURANCE_CREATE', actorId: adminId, targetId: row.id, ip });
    return row;
  });
  await invalidateProviders(app);
  return { ...created, coverageCount: 0 };
}

/**
 * Active ou désactive un assureur. Transition gardée par l'état d'origine : un
 * double appel ne produit ni second audit ni changement de date.
 */
export async function setProviderEnabled(app: FastifyInstance, adminId: string, id: string, enabled: boolean, ip?: string) {
  await app.prisma.$transaction(async (tx) => {
    const { count } = await tx.insurance.updateMany({
      where: { id, disabledAt: enabled ? { not: null } : null },
      data: { disabledAt: enabled ? null : new Date() },
    });
    if (count === 0) {
      const exists = await tx.insurance.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw notFound('Assureur introuvable');
      throw conflict(enabled ? 'Assureur déjà actif' : 'Assureur déjà désactivé');
    }
    await writeAuditWithin(tx, { action: enabled ? 'INSURANCE_ENABLE' : 'INSURANCE_DISABLE', actorId: adminId, targetId: id, ip });
  });
  await invalidateProviders(app);
  return { id, enabled };
}
