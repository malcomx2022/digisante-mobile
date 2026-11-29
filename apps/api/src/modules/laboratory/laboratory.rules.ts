// ─────────────────────────────────────────────────────────────
// Détection de VALEURS CRITIQUES (pure, testable). Une valeur critique
// déclenche une alerte prioritaire au prescripteur (LAB_CRITICAL).
// Seuils indicatifs — à affiner avec un référentiel biologique validé.
//
// Revue fonctionnelle R2 (29/11/2026) : l'écran du laboratoire fait saisir l'analyse en
// TEXTE LIBRE, en français, et guide vers des unités usuelles (créatinine en µmol/L,
// hémoglobine en g/L). Les règles ne reconnaissaient que des clés anglaises exactes avec
// d'autres unités : une hypoglycémie saisie « Glycémie » n'était jamais alertée, une
// créatinine normale en µmol/L déclenchait une fausse alerte critique. Désormais :
// - la clé est normalisée (casse, accents, espaces) puis rapprochée par alias FR/EN ;
// - les unités sont CELLES DE L'ÉCRAN (`labo/page.tsx`, PLAUSIBLE_MAX). Les seuils
//   hémoglobine et créatinine sont les seuils d'avant convertis, pas de nouveaux seuils :
//   7–20 g/dL = 70–200 g/L ; 30 mg/L × 8,84 = 265 µmol/L (arrondi) ;
// - une valeur saisie avec une virgule décimale (« 0,3 ») est lue comme un nombre.
// Le choix des seuils reste à valider cliniquement (docs/VALIDATION_Clinique.md).
// ─────────────────────────────────────────────────────────────
export interface CriticalRange {
  min: number;
  max: number;
  unit: string;
}

export const CRITICAL_RANGES: Record<string, CriticalRange> = {
  glucose: { min: 0.5, max: 4, unit: 'g/L' },
  potassium: { min: 3.0, max: 6.0, unit: 'mmol/L' },
  sodium: { min: 120, max: 160, unit: 'mmol/L' },
  hemoglobin: { min: 70, max: 200, unit: 'g/L' },
  spo2: { min: 90, max: 100, unit: '%' },
  creatinine: { min: 0, max: 265, unit: 'µmol/L' },
};

/** Noms saisis (normalisés) → analyse canonique. */
const ALIASES: Record<string, keyof typeof CRITICAL_RANGES> = {
  glucose: 'glucose',
  glycemie: 'glucose',
  'glycemie a jeun': 'glucose',
  potassium: 'potassium',
  kaliemie: 'potassium',
  k: 'potassium',
  sodium: 'sodium',
  natremie: 'sodium',
  na: 'sodium',
  hemoglobin: 'hemoglobin',
  hemoglobine: 'hemoglobin',
  hb: 'hemoglobin',
  hgb: 'hemoglobin',
  spo2: 'spo2',
  saturation: 'spo2',
  creatinine: 'creatinine',
  creatininemie: 'creatinine',
};

/** Normalise un nom d'analyse : minuscules, sans accents, sans ponctuation ni espaces superflus. */
export function normalizeAnalyteKey(key: string): string {
  return key
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Analyse canonique reconnue pour un nom saisi, ou null. */
export function canonicalAnalyte(key: string): keyof typeof CRITICAL_RANGES | null {
  const normalized = normalizeAnalyteKey(key);
  return ALIASES[normalized] ?? ALIASES[normalized.replace(/ /g, '')] ?? null;
}

/** Lit une valeur numérique saisie : nombre, ou chaîne « 0,3 » / « 0.3 ». Sinon null. */
export function numericValue(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  const text = raw.trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

export interface CriticalFinding {
  /** Nom tel que saisi par le laboratoire (affiché au prescripteur). */
  key: string;
  value: number;
  reason: 'LOW' | 'HIGH';
}

/** Renvoie les analyses hors plage critique parmi les valeurs fournies. */
export function detectCriticalValues(values: Record<string, unknown>): CriticalFinding[] {
  const findings: CriticalFinding[] = [];
  for (const [key, raw] of Object.entries(values)) {
    const analyte = canonicalAnalyte(key);
    if (!analyte) continue;
    const value = numericValue(raw);
    if (value === null) continue;
    const range = CRITICAL_RANGES[analyte]!;
    if (value < range.min) findings.push({ key, value, reason: 'LOW' });
    else if (value > range.max) findings.push({ key, value, reason: 'HIGH' });
  }
  return findings;
}
