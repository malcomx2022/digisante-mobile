// Pharmacie : scan d'ordonnance, délivrance granulaire, journal de dispensation,
// stock & disponibilité (« médicament près de moi »).
import { get, delNow, postNow, putNow } from './client';

export type LineStatus = 'DISPENSED' | 'PARTIALLY_DISPENSED' | 'UNAVAILABLE';

export interface ScanItem {
  id: string;
  medicationName: string;
  dosage: string;
  frequency: string;
  duration: string;
  status: string;
  genericSuggestion: string | null;
}

export interface ScanResult {
  authentic: boolean;
  id: string;
  status: string;
  validUntil: string;
  expired: boolean;
  doctor: { firstName: string; lastName: string } | null;
  patient: { firstName: string; lastName: string } | null;
  items: ScanItem[];
}

export interface Dispensation {
  id: string;
  status: string;
  lines: { medicationName: string; status: LineStatus }[];
  dispensedAt: string;
  patient: { firstName: string; lastName: string } | null;
}

function online<T>(result: T | { queued: true }): T {
  if (result && typeof result === 'object' && 'queued' in result) {
    throw new Error('Connexion réseau requise pour cette action');
  }
  return result as T;
}

export type StockStatus = 'IN_STOCK' | 'LOW' | 'OUT';

export interface StockItem {
  id: string;
  displayName: string;
  status: StockStatus;
  price: number | null;
  updatedAt: string;
}
export interface AvailabilityItem {
  id: string;
  displayName: string;
  status: StockStatus;
  price: number | null;
  updatedAt: string;
  pharmacy: { id: string; name: string; address: string; phone: string };
  distanceKm: number | null;
}

export interface PharmacyStatus {
  name: string;
  verified: boolean;
  verifiedAt: string | null;
  /** Une position est enregistrée (tri « près de moi » côté patient). */
  hasLocation: boolean;
}

export const pharmacyApi = {
  // Habilitation de l'officine courante (scan/délivrance fermés tant que non vérifiée).
  me: () => get<PharmacyStatus>('/pharmacy/me'),
  // Position de l'officine : effet immédiat, jamais mis en file.
  setLocation: (pos: { lat: number; lng: number }) => putNow<{ hasLocation: boolean }>('/pharmacy/location', pos).then(online),
  scan: (qrCode: string) => postNow<ScanResult>('/pharmacy/scan', { qrCode }).then(online),
  dispense: (prescriptionId: string, items: { itemId: string; status: LineStatus }[], qrCode: string) =>
    postNow<{ prescriptionId: string; status: string }>(`/pharmacy/prescriptions/${prescriptionId}/dispense`, { items, qrCode }).then(online),
  dispensations: () => get<Dispensation[]>('/pharmacy/dispensations'),
  // Stock (pharmacie) + disponibilité (patient).
  listStock: () => get<StockItem[]>('/pharmacy/stock'),
  saveStock: (body: { displayName: string; status?: StockStatus; price?: number | null }) => postNow<StockItem>('/pharmacy/stock', body).then(online),
  removeStock: (id: string) => delNow<{ removed: boolean }>(`/pharmacy/stock/${id}`).then(online),
  availability: (q: string, pos?: { lat: number; lng: number }) => {
    const params = new URLSearchParams({ q });
    if (pos) {
      params.set('lat', String(pos.lat));
      params.set('lng', String(pos.lng));
    }
    return get<{ items: AvailabilityItem[] }>(`/pharmacy/availability?${params.toString()}`);
  },
};
