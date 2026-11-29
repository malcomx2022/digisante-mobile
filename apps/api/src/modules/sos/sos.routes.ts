// ─────────────────────────────────────────────────────────────
// Routes SOS (préfixe /api/v1/sos). Alerte d'urgence géolocalisée du patient.
// Le repli SMS hors-ligne est géré côté frontend (CLAUDE.md §3).
// ─────────────────────────────────────────────────────────────
import { geoPointSchema } from '@digisante/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { forbidden } from '@/lib/errors.js';
import { requireRole } from '@/lib/rbac.js';
import { zParse } from '@/lib/validation.js';
import { resolveSos, triggerSos } from './sos.service.js';

const idParams = z.object({ id: z.string().cuid() });
const resolveSchema = z.object({ falseAlarm: z.boolean().default(false) });
// Les deux coordonnées ensemble, ou aucune (alerte sans position).
const sosTriggerSchema = z.union([geoPointSchema, z.object({}).strict()]).transform((v) =>
  'latitude' in v ? v : { latitude: null, longitude: null },
);

export default async function sosRoutes(app: FastifyInstance) {
  const patient = { preHandler: [app.authenticate, requireRole('PATIENT')] };

  async function patientId(userId: string): Promise<string> {
    const p = await app.prisma.patient.findUnique({ where: { userId }, select: { id: true } });
    if (!p) throw forbidden('Profil patient requis');
    return p.id;
  }

  // Déclenche une alerte SOS géolocalisée (en ligne).
  app.post('/', patient, async (request, reply) => {
    // Position FACULTATIVE (revue R1, 29/11/2026) : refuser une alerte sans GPS empêchait
    // tout SOS au patient qui refuse la géolocalisation. Les deux coordonnées vont ensemble.
    const { latitude, longitude } = zParse(sosTriggerSchema, request.body ?? {});
    // La logique (création + alerte SMS/notification/audit) vit dans le service.
    const alert = await triggerSos(app, {
      patientId: await patientId(request.user.sub),
      latitude,
      longitude,
    });
    return reply.code(201).send(alert);
  });

  // Mes alertes SOS.
  app.get('/', patient, async (request) => {
    return app.prisma.sos.findMany({
      where: { patientId: await patientId(request.user.sub) },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  });

  // Clôture par le patient (« je vais bien » / « fausse alerte »). Sans elle,
  // `status` et `resolvedAt` n'étaient JAMAIS écrits : toute alerte restait
  // ACTIVE pour toujours (écart D6).
  app.post('/:id/resolve', patient, async (request) => {
    const { id } = zParse(idParams, request.params);
    const { falseAlarm } = zParse(resolveSchema, request.body);
    return resolveSos(
      app,
      { patientId: await patientId(request.user.sub), userId: request.user.sub, ip: request.ip },
      id,
      falseAlarm,
    );
  });
}
