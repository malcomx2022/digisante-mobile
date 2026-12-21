// Affichage d'une valeur de résultat de laboratoire.
//
// Le contrat est « nombre ou texte » (`POST /lab/orders/:id/result`). Des résultats plus
// anciens, ou écrits hors de l'écran du laboratoire, portent un objet `{ value, unit }` :
// `String(v)` affichait alors « [object Object] » au patient et au médecin. On en tire la
// valeur et l'unité quand elles sont lisibles ; sinon un tiret, jamais un objet brut.
function scalar(v: unknown): string | null {
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : null;
  if (typeof v === 'string') return v.trim() || null;
  return null;
}

export function formatLabValue(raw: unknown): string {
  const direct = scalar(raw);
  if (direct !== null) return direct;
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>;
    const value = scalar(o.value);
    if (value !== null) {
      const unit = scalar(o.unit);
      return unit ? `${value} ${unit}` : value;
    }
  }
  return '—';
}
