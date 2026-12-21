// Catalogue des assureurs — gestion admin (scope admin:manage). Jamais de
// suppression : un assureur désactivé n'est plus proposé, les couvertures déjà
// déclarées restent. Aucune donnée patient (§4) : seulement un compteur.
import { get, postNow } from './client';

export const COVERAGE_TYPES = ['CONSULTATION', 'PHARMACIE', 'HOSPITALISATION', 'LABORATOIRE', 'MATERNITE'] as const;
export type CoverageType = (typeof COVERAGE_TYPES)[number];

export interface Insurer {
  id: string;
  name: string;
  code: string;
  coverageTypes: string[];
  disabledAt: string | null;
  coverageCount: number;
}

export const insurersApi = {
  list: () => get<Insurer[]>('/admin/insurers'),
  create: (input: { name: string; code: string; coverageTypes: CoverageType[] }) => postNow<Insurer>('/admin/insurers', input),
  setEnabled: (id: string, enabled: boolean) =>
    postNow<{ id: string; enabled: boolean }>(`/admin/insurers/${id}/${enabled ? 'enable' : 'disable'}`),
};
