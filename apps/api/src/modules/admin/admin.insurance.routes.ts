// ─────────────────────────────────────────────────────────────
// Catalogue des assureurs — gestion admin (préfixe /api/v1/admin).
// Référentiel de la plateforme : réservé au scope `admin:manage`. Ajout,
// désactivation, réactivation ; JAMAIS de suppression (les couvertures déjà
// déclarées restent rattachées). §4 : aucune donnée patient, seulement un compteur.
// ─────────────────────────────────────────────────────────────
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { zParse } from '@/lib/validation.js';
import * as insurance from '@/modules/insurance/insurance.service.js';
import { adminGuards, idParams } from './admin.shared.js';

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{1,19}$/),
  coverageTypes: z.array(z.enum(insurance.COVERAGE_TYPES)).min(1).max(insurance.COVERAGE_TYPES.length),
});

export default async function adminInsuranceRoutes(app: FastifyInstance) {
  const { withScope } = adminGuards(app);

  app.get('/insurers', withScope('admin:manage'), async () => insurance.listCatalog(app));

  app.post('/insurers', withScope('admin:manage'), async (request, reply) => {
    const body = zParse(createSchema, request.body);
    reply.code(201);
    return insurance.createProvider(app, request.user.sub, body, request.ip);
  });

  app.post('/insurers/:id/disable', withScope('admin:manage'), async (request) => {
    const { id } = zParse(idParams, request.params);
    return insurance.setProviderEnabled(app, request.user.sub, id, false, request.ip);
  });

  app.post('/insurers/:id/enable', withScope('admin:manage'), async (request) => {
    const { id } = zParse(idParams, request.params);
    return insurance.setProviderEnabled(app, request.user.sub, id, true, request.ip);
  });
}
