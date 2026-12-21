import { describe, expect, it } from 'vitest';

import { formatLabValue } from './lab-values';

describe('formatLabValue', () => {
  it('affiche tel quel un nombre ou un texte', () => {
    expect(formatLabValue(0.3)).toBe('0.3');
    expect(formatLabValue(' 1,2 g/L ')).toBe('1,2 g/L');
  });

  it('tire valeur et unité d’un objet hérité, jamais « [object Object] »', () => {
    expect(formatLabValue({ value: 2.1, unit: 'g/L', ref: '< 2.0' })).toBe('2.1 g/L');
    expect(formatLabValue({ value: 'positif' })).toBe('positif');
  });

  it('rend un tiret pour ce qui n’est pas lisible', () => {
    for (const v of [null, undefined, true, [1], {}, { unit: 'g/L' }, Number.NaN, '  ']) expect(formatLabValue(v)).toBe('—');
  });
});
