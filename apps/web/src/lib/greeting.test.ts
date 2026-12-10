import { describe, expect, it } from 'vitest';

import { doctorTitle, greetingName } from './greeting';

describe('greetingName', () => {
  it('salue par le prénom du profil, pas par le numéro', () => {
    expect(greetingName({ firstName: 'Awa' }, '+2290112345678')).toBe('Awa');
  });
  it('ignore un prénom vide ou blanc', () => {
    expect(greetingName({ firstName: '   ' }, '+2290112345678')).toBe('+2290112345678');
  });
  it('repli sur le numéro sans profil (hors ligne), chaîne vide sans rien', () => {
    expect(greetingName(null, '+2290112345678')).toBe('+2290112345678');
    expect(greetingName(undefined, undefined)).toBe('');
  });
});

describe('doctorTitle', () => {
  it('« Dr » suivi du nom du profil', () => {
    expect(doctorTitle('Dr', { firstName: 'Kofi', lastName: 'Mensah' })).toBe('Dr Kofi Mensah');
  });
  it('sans profil : le préfixe seul', () => {
    expect(doctorTitle('Dr', null)).toBe('Dr');
    expect(doctorTitle('Dr', { firstName: ' ', lastName: '' })).toBe('Dr');
  });
});
