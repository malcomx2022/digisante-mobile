import { describe, expect, it } from 'vitest';

import { cn, hasBackgroundColor } from './cn';

describe('hasBackgroundColor', () => {
  it('détecte une couleur de fond posée par l’appelant', () => {
    expect(hasBackgroundColor('p-5 bg-ocre-900 bogolan-dark text-white')).toBe(true);
    expect(hasBackgroundColor('p-3 bg-sos-50')).toBe(true);
    expect(hasBackgroundColor('bg-white/15')).toBe(true);
    expect(hasBackgroundColor('bg-transparent')).toBe(true);
  });

  it('ignore l’absence de fond, les variantes et les motifs', () => {
    expect(hasBackgroundColor(undefined)).toBe(false);
    expect(hasBackgroundColor('p-4 rotate-1')).toBe(false);
    expect(hasBackgroundColor('hover:bg-stone-50')).toBe(false);
    expect(hasBackgroundColor('bogolan-dark bg-gradient-to-r')).toBe(false);
  });

  it('cn garde l’ordre et ignore les valeurs vides', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b');
  });
});
