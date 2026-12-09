// ─────────────────────────────────────────────────────────────
// Service Pharmacie : scan QR + vérification d'authenticité, délivrance
// partielle/totale, suggestion de générique, notification patient + médecin.
// ─────────────────────────────────────────────────────────────
import type { PrescriptionItemStatus } from '@digisante/shared';
import type { FastifyInstance } from 'fastify';

import { writeAuditWithin } from '@/lib/audit.js';
import { badRequest, forbidden, notFound } from '@/lib/errors.js';
import { dispenseNotice } from '@/modules/notifications/notifications.templates.js';
import { verifySignature } from '@/modules/prescriptions/prescriptions.service.js';
import { suggestGeneric } from './generics.js';
import { computeDispenseStatus } from './pharmacy.rules.js';

/** Résout l'id de la pharmacie liée à l'utilisateur courant (rôle PHARMACIE). */
export async function pharmacyIdOf(app: FastifyInstance, userId: string): Promise<string> {
  const p = await app.prisma.pharmacy.findUnique({ where: { userId }, select: { id: true } });
  if (!p) throw forbidden('Profil pharmacie requis');
  return p.id;
}

/**
 * Comme `pharmacyIdOf`, mais exige l'habilitation KYC (`verifiedAt`) : scan et
 * délivrance exposent l'identité du patient et ses traitements, ils sont donc
 * réservés à une officine vérifiée (même principe que L2 pour les laboratoires).
 */
export async function verifiedPharmacyIdOf(app: FastifyInstance, userId: string): Promise<string> {
  const p = await app.prisma.pharmacy.findUnique({ where: { userId }, select: { id: true, verifiedAt: true } });
  if (!p) throw forbidden('Profil pharmacie requis');
  if (!p.verifiedAt) throw forbidden('Pharmacie non vérifiée : habilitation KYC requise');
  return p.id;
}

/** État d'habilitation de la pharmacie courante (aucune donnée tierce). */
export async function myPharmacy(app: FastifyInstance, userId: string) {
  const p = await app.prisma.pharmacy.findUnique({ where: { userId }, select: { name: true, verifiedAt: true, geolat: true, geolong: true } });
  if (!p) throw forbidden('Profil pharmacie requis');
  return { name: p.name, verified: p.verifiedAt !== null, verifiedAt: p.verifiedAt, hasLocation: p.geolat !== null && p.geolong !== null };
}

/**
 * Position de l'officine courante (tri « près de moi » côté patient). Adresse
 * publique d'un commerce, pas une donnée de santé ; écrite par la seule pharmacie
 * propriétaire (résolue par le compte, jamais par un identifiant client).
 */
export async function setLocation(app: FastifyInstance, userId: string, pos: { lat: number; lng: number }, ip?: string | null) {
  // Écriture et audit dans la même transaction. L'audit ne porte que l'identifiant de
  // l'officine : jamais les coordonnées (méta d'audit = identifiants et compteurs).
  await app.prisma.$transaction(async (tx) => {
    const pharmacy = await tx.pharmacy.findUnique({ where: { userId }, select: { id: true } });
    if (!pharmacy) throw forbidden('Profil pharmacie requis');
    await tx.pharmacy.update({ where: { id: pharmacy.id }, data: { geolat: pos.lat, geolong: pos.lng } });
    await writeAuditWithin(tx, { action: 'PHARMACY_LOCATION_SET', actorId: userId, targetId: pharmacy.id, ip });
  });
  return { hasLocation: true };
}

/** Scanne un QR d'ordonnance : vérifie l'authenticité et renvoie le contenu. */
export async function scan(app: FastifyInstance, qrCode: string) {
  const presc = await app.prisma.prescription.findUnique({
    where: { qrCode },
    include: {
      items: true,
      doctor: { select: { licenseNumber: true, user: { select: { profile: { select: { firstName: true, lastName: true } } } } } },
      patient: { select: { user: { select: { profile: { select: { firstName: true, lastName: true } } } } } },
    },
  });
  if (!presc) throw notFound('Ordonnance introuvable ou QR invalide');

  const authentic = verifySignature(presc.id, presc.doctor.licenseNumber, qrCode);
  return {
    authentic,
    id: presc.id,
    status: presc.status,
    validUntil: presc.validUntil,
    expired: presc.validUntil.getTime() < Date.now(),
    doctor: presc.doctor.user.profile,
    patient: presc.patient.user.profile,
    items: presc.items.map((it) => ({
      id: it.id,
      medicationName: it.medicationName,
      dosage: it.dosage,
      frequency: it.frequency,
      duration: it.duration,
      status: it.status,
      genericSuggestion: suggestGeneric(it.medicationName),
    })),
  };
}

interface DispenseLine {
  itemId: string;
  status: Extract<PrescriptionItemStatus, 'DISPENSED' | 'PARTIALLY_DISPENSED' | 'UNAVAILABLE'>;
}

/** Délivrance (partielle/totale) : met à jour les lignes + le statut global,
 *  consigne la dispensation (journal de la pharmacie) puis notifie. */
export async function dispense(
  app: FastifyInstance,
  pharmacyId: string,
  prescriptionId: string,
  lines: DispenseLine[],
  qrCode: string,
) {
  return app.prisma.$transaction(async (tx) => {
    // Deux pharmacies/onglets voient un seul état courant, puis un effet complet.
    await tx.$queryRaw`SELECT id FROM prescriptions WHERE id = ${prescriptionId} FOR UPDATE`;
    const presc = await tx.prescription.findUnique({
      where: { id: prescriptionId },
      include: {
        items: { select: { id: true, medicationName: true, status: true } },
        patient: { select: { userId: true, user: { select: { lang: true } } } },
        doctor: { select: { userId: true, licenseNumber: true, user: { select: { lang: true } } } },
      },
    });
    if (!presc) throw notFound('Ordonnance introuvable');
    // La connaissance des IDs ne prouve jamais la présentation de l'ordonnance.
    if (!qrCode || presc.qrCode !== qrCode || !verifySignature(presc.id, presc.doctor.licenseNumber, qrCode)) {
      throw forbidden('QR authentique de cette ordonnance requis');
    }
    if (presc.validUntil.getTime() <= Date.now()) throw badRequest('Ordonnance expirée');
    if (presc.status !== 'ACTIVE' && presc.status !== 'PARTIALLY_DISPENSED') {
      throw badRequest('Ordonnance non délivrable (déjà délivrée, annulée ou expirée)');
    }
    if (!lines.length || new Set(lines.map((line) => line.itemId)).size !== lines.length) {
      throw badRequest('Chaque ligne ne peut être présentée qu’une fois');
    }
    const byId = new Map(presc.items.map((item) => [item.id, item]));
    for (const line of lines) {
      const item = byId.get(line.itemId);
      if (!item) throw badRequest('Une ligne ne correspond pas à cette ordonnance');
      if (item.status === 'DISPENSED') throw badRequest('Cette ligne a déjà été délivrée');
    }
    for (const line of lines) {
      await tx.prescriptionItem.update({ where: { id: line.itemId }, data: { status: line.status } });
    }
    const items = await tx.prescriptionItem.findMany({ where: { prescriptionId }, select: { status: true } });
    const status = computeDispenseStatus(items.map((item) => item.status));
    await tx.prescription.update({ where: { id: prescriptionId }, data: { status } });
    await tx.dispensation.create({
      data: { prescriptionId, pharmacyId, status, lines: lines.map((line) => ({ medicationName: byId.get(line.itemId)!.medicationName, status: line.status })) },
    });
    await tx.notification.createMany({
      // §4 : chaque destinataire reçoit le texte dans SA langue (repli FR), statut lisible.
      data: [presc.patient, presc.doctor].map((recipient) => ({
        recipientId: recipient.userId,
        type: 'PRESCRIPTION_READY' as const,
        channel: 'IN_APP' as const,
        ...dispenseNotice(recipient.user.lang, status),
        status: 'PENDING' as const,
      })),
    });
    return { prescriptionId, status };
  });
}

/** Journal des délivrances effectuées par la pharmacie courante (les siennes uniquement). */
export async function listDispensations(app: FastifyInstance, pharmacyId: string) {
  const rows = await app.prisma.dispensation.findMany({
    where: { pharmacyId },
    select: {
      id: true,
      status: true,
      lines: true,
      dispensedAt: true,
      prescription: {
        select: {
          patient: { select: { user: { select: { profile: { select: { firstName: true, lastName: true } } } } } },
        },
      },
    },
    orderBy: { dispensedAt: 'desc' },
    take: 50,
  });
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    lines: r.lines,
    dispensedAt: r.dispensedAt,
    patient: r.prescription.patient.user.profile,
  }));
}
