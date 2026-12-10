import { describe, expect, it } from 'vitest';

import { accountLangToAdopt } from './account-lang';

describe('accountLangToAdopt', () => {
  it('adopte la langue du compte sur un appareil sans choix enregistré', () => {
    expect(accountLangToAdopt(null, 'EN')).toBe('EN');
    expect(accountLangToAdopt(null, 'YOR')).toBe('YOR');
  });

  it('le choix déjà fait sur l’appareil prime', () => {
    expect(accountLangToAdopt('FR', 'EN')).toBeNull();
  });

  it('langue de compte absente ou inconnue : rien à changer', () => {
    expect(accountLangToAdopt(null, undefined)).toBeNull();
    expect(accountLangToAdopt(null, 'BARIBA')).toBeNull();
  });
});
