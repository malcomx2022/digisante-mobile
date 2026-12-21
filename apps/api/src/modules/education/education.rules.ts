// ─────────────────────────────────────────────────────────────
// Workflow éditorial des contenus de santé (pur, testable).
// DRAFT → MEDICAL_REVIEW → TRANSLATION → PUBLISHED (avec retours possibles).
// ─────────────────────────────────────────────────────────────
export const CONTENT_STATUSES = ['DRAFT', 'MEDICAL_REVIEW', 'TRANSLATION', 'PUBLISHED'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

const FLOW: Record<ContentStatus, ContentStatus[]> = {
  DRAFT: ['MEDICAL_REVIEW'],
  MEDICAL_REVIEW: ['TRANSLATION', 'DRAFT'], // approuvé → traduction ; rejeté → brouillon
  TRANSLATION: ['PUBLISHED', 'MEDICAL_REVIEW'],
  PUBLISHED: [],
};

/** Transition autorisée dans le workflow éditorial ? */
export function canTransition(from: ContentStatus, to: ContentStatus): boolean {
  return FLOW[from]?.includes(to) ?? false;
}

/**
 * État d'un contenu après correction de son texte source (titre ou corps), ou
 * `null` si la correction est refusée.
 * · Brouillon : corrigé sur place.
 * · Relecture en cours : refusé — le médecin validerait un texte qu'il n'a pas lu.
 * · Relu (TRANSLATION) ou publié : le texte validé n'existe plus, retour en
 *   relecture médicale.
 */
export function statusAfterEdit(from: ContentStatus): ContentStatus | null {
  if (from === 'MEDICAL_REVIEW') return null;
  return from === 'DRAFT' ? 'DRAFT' : 'MEDICAL_REVIEW';
}
