/**
 * Nom affiché dans l'accueil (« Bonjour, {name} »).
 *
 * La session ne porte que le téléphone (cache non sensible) : l'accueil
 * saluait donc l'utilisateur par son NUMÉRO. Le prénom vient du profil
 * (`GET /users/me`) ; le numéro ne reste qu'un repli (hors ligne, profil absent).
 */
export function greetingName(
  profile: { firstName?: string | null } | null | undefined,
  phone: string | null | undefined,
): string {
  const first = profile?.firstName?.trim();
  return first || phone || '';
}

/**
 * Sous-titre de l'en-tête médecin : « Dr » suivi du nom du profil. L'en-tête
 * n'affichait que « Dr », sans nom. Sans profil (hors ligne) : « Dr » seul.
 */
export function doctorTitle(
  prefix: string,
  profile: { firstName?: string | null; lastName?: string | null } | null | undefined,
): string {
  const name = [profile?.firstName?.trim(), profile?.lastName?.trim()].filter(Boolean).join(' ');
  return name ? `${prefix} ${name}` : prefix;
}
