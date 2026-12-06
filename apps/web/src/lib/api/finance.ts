// Admin : tableau de bord Finances. Consultation + remboursement (§5, finance:write).
import { get, postNow } from './client';

export interface PaymentBucket {
  status?: string;
  method?: string;
  count: number;
  volume: string | number;
}
export interface ReconItem {
  id: string;
  amount: string | number;
  method: string;
  type: string;
  fedapayId: string | null;
  createdAt: string;
}
export interface WalletMove {
  id: string;
  type: string;
  amount: string | number;
  reference: string | null;
  createdAt: string;
}
export interface CompletedPayment {
  id: string;
  amount: string | number;
  method: string;
  type: string;
  createdAt: string;
}
/** Ligne de la liste des paiements, tous statuts (recette L10 C6). */
export interface AdminPayment {
  id: string;
  amount: string | number;
  currency: string;
  method: string;
  type: string;
  status: string;
  fedapayId: string | null;
  createdAt: string;
}
export interface FinanceOverview {
  periodDays: number;
  currency: string;
  payments: {
    byStatus: PaymentBucket[];
    byMethod: PaymentBucket[];
    recentCompleted: CompletedPayment[];
  };
  reconciliation: { backlog: number; oldest: ReconItem[] };
  wallets: { totalBalance: string | number; count: number; active: number; recentMovements: WalletMove[] };
}

export interface WebhookEntry {
  id: string;
  action: string;
  outcome: 'accepted' | 'rejected';
  source: string | null;
  fedapayId: string | null;
  ip: string | null;
  createdAt: string;
}
export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const financeApi = {
  overview: (days = 30) => get<FinanceOverview>(`/admin/finance/overview?days=${days}`),
  webhooks: (page = 1, pageSize = 20) => get<Paginated<WebhookEntry>>(`/admin/finance/webhooks?page=${page}&pageSize=${pageSize}`),
  payments: (status: string | null, page = 1, pageSize = 10) =>
    get<Paginated<AdminPayment>>(`/admin/finance/payments?page=${page}&pageSize=${pageSize}${status ? `&status=${encodeURIComponent(status)}` : ''}`),
  // Revue de code du 06/12/2026 : plus de motif libre ; forcer un solde négatif est un choix explicite.
  refund: (id: string, allowNegativeBalance = false) =>
    postNow<{ status: string }>(`/admin/finance/payments/${id}/refund`, { allowNegativeBalance }),
};

export interface FinanceOperation {
  id: string; requestId: string; kind: 'PAYOUT' | 'REFUND'; state: 'REQUESTED' | 'EXECUTING' | 'EXECUTED' | 'CANCELLED';
  doctorId: string | null; amount: string; executingBy: string | null; proofRef: string | null;
  createdAt: string; executedAt: string | null; items: { paymentId: string; providerReference: string | null; amount: string }[];
}
export interface EligiblePayments {
  doctorId: string; balance: { available: string }; page: number; hasMore: boolean;
  data: { paymentId: string; gross: string; net: string }[];
}
