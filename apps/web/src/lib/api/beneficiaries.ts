// Diaspora : carnet des proches au Bénin + envoi d'argent vers leur portefeuille
// (écart E3). L'envoi est un mouvement INTERNE au registre : §5 non touché.
import { get, delNow, patchNow, postNow } from './client';

export interface Beneficiary {
  id: string;
  name: string;
  relationship: string | null;
  phone: string | null;
  languagesSpoken: string[];
  notes: string | null;
  createdAt: string;
  /**
   * Le proche a un compte DigiSanté ACTIF au numéro enregistré, donc on peut
   * lui envoyer de l'argent. Booléen SEUL : le serveur ne dit jamais QUI est
   * le compte en face (§4, minimisation).
   */
  canReceive: boolean;
}

export interface SendMoneyResult {
  sent: boolean;
  /** Solde restant de l'expéditeur, après débit. */
  balance: string | number;
  reference: string;
}

export interface BeneficiaryInput {
  name: string;
  relationship?: string;
  phone?: string;
  languagesSpoken?: string[];
  notes?: string;
}

function online<T>(result: T | { queued: true }): T {
  if (result && typeof result === 'object' && 'queued' in result) {
    throw new Error('Connexion réseau requise pour cette action');
  }
  return result as T;
}

export const beneficiariesApi = {
  list: () => get<Beneficiary[]>('/beneficiaries'),
  add: (body: BeneficiaryInput) => postNow<Beneficiary>('/beneficiaries', body).then(online),
  update: (id: string, body: BeneficiaryInput) => patchNow<Beneficiary>(`/beneficiaries/${id}`, body).then(online),
  remove: (id: string) => delNow<{ id: string; deleted: boolean }>(`/beneficiaries/${id}`).then(online),
  // Envoi d'argent : `online` car un transfert ne doit PAS partir en file
  // hors-ligne — le solde serait débité plus tard, sans que l'utilisateur
  // sache si l'envoi a eu lieu.
  // `requestId` : clé stable entre deux tentatives du MÊME envoi (revue de code 06/12/2026) —
  // un nouvel appui après une réponse perdue ne débite pas deux fois.
  send: (id: string, amount: number, requestId: string) =>
    postNow<SendMoneyResult>(`/beneficiaries/${id}/send`, { amount, requestId }).then(online),
};
