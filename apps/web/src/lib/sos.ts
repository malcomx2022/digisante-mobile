// ─────────────────────────────────────────────────────────────
// SOS — doit fonctionner HORS-LIGNE (CLAUDE.md §3/§4). En ligne : appel API.
// Hors-ligne : repli SMS direct vers le numéro d'urgence (lien sms:).
// ─────────────────────────────────────────────────────────────
import { isOnline } from '@/lib/offline/online';

/**
 * Numéro d'urgence (à configurer via NEXT_PUBLIC_SOS_NUMBER). Vide si non configuré
 * (variable absente OU vide) : jamais de numéro factice, l'écran masque alors la ligne
 * d'appel et le SMS de secours part sans destinataire prérempli (`sms:?body=`).
 */
export const SOS_NUMBER = (process.env.NEXT_PUBLIC_SOS_NUMBER || '').trim();

/**
 * Construit un lien SMS pré-rempli (repli hors-ligne).
 * §4 : `message` DOIT être fourni traduit dans la langue de l'utilisateur par l'appelant
 * (clé i18n). Le repli FR ci-dessous n'est qu'un dernier recours si aucun message n'est passé.
 */
export function buildSosSmsLink(opts: { latitude?: number; longitude?: number; message?: string } = {}): string {
  const parts = [opts.message ?? 'URGENCE DigiSanté — besoin d’aide.'];
  if (opts.latitude != null && opts.longitude != null) {
    parts.push(`Position: ${opts.latitude.toFixed(5)},${opts.longitude.toFixed(5)}`);
  }
  const body = encodeURIComponent(parts.join(' '));
  return `sms:${SOS_NUMBER}?body=${body}`;
}

/** Indique le canal SOS à utiliser selon l'état réseau. */
export function sosChannel(): 'API' | 'SMS' {
  return isOnline() ? 'API' : 'SMS';
}
