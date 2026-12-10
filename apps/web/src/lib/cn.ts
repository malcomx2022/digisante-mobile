/** Concatène des classes en ignorant les valeurs falsy (sans dépendance externe). */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/**
 * Vrai si les classes posent une couleur de fond SANS variante (`bg-ocre-900`,
 * `bg-sos-50`, `bg-white/15`…). Sert aux composants qui ont un fond par défaut :
 * deux `bg-*` sur un même élément, c'est l'ordre de la feuille générée qui gagne,
 * pas l'ordre des classes.
 */
export function hasBackgroundColor(className?: string | null): boolean {
  return (className ?? '')
    .split(/\s+/)
    .some((c) => /^bg-(white|black|transparent|[a-z]+-\d{2,3})(\/\d+)?$/.test(c));
}
