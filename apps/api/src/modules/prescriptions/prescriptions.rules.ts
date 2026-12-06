// ─────────────────────────────────────────────────────────────
// Règles pures des prescriptions (testables) : détection de conflits d'allergies.
// ─────────────────────────────────────────────────────────────

/**
 * Normalise un nom de médicament ou d'allergie pour la comparaison : minuscules, sans
 * accents, espaces réduits. Revue de code du 06/12/2026 : sans retrait des accents, une
 * allergie « Pénicilline » ne bloquait pas une prescription « Penicilline V ».
 */
export function normalizeAllergyText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Renvoie les médicaments en conflit avec les allergies connues du patient. */
export function findAllergyConflicts(
  items: { medicationName: string }[],
  allergies: string[],
): string[] {
  const known = allergies.map(normalizeAllergyText).filter(Boolean);
  const conflicts = new Set<string>();
  for (const item of items) {
    const med = normalizeAllergyText(item.medicationName);
    if (!med) continue;
    if (known.some((a) => med.includes(a) || a.includes(med))) {
      conflicts.add(item.medicationName);
    }
  }
  return [...conflicts];
}
