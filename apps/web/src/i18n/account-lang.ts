import { LANGS, type Lang } from '@digisante/shared';

/**
 * Langue à adopter à la connexion (revue de défauts du 10/12/2026).
 *
 * Avant, l'interface ne lisait que le choix de l'appareil : un compte anglophone,
 * fon ou yoruba qui se connectait sur un appareil neuf voyait tout en français,
 * alors que ses notifications et SMS partaient dans sa langue.
 *
 * Règle : un choix déjà fait sur l'appareil (sélecteur de langue) prime ; sinon
 * on adopte la langue du compte. Renvoie `null` quand il n'y a rien à changer.
 */
export function accountLangToAdopt(stored: string | null, accountLang: string | null | undefined): Lang | null {
  if (stored) return null;
  if (!accountLang || !(LANGS as readonly string[]).includes(accountLang)) return null;
  return accountLang as Lang;
}
