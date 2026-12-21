import { describe, expect, it } from 'vitest';

import { canTransition, statusAfterEdit } from './education.rules.js';

describe('canTransition (workflow éditorial)', () => {
  it('chemin nominal', () => {
    expect(canTransition('DRAFT', 'MEDICAL_REVIEW')).toBe(true);
    expect(canTransition('MEDICAL_REVIEW', 'TRANSLATION')).toBe(true);
    expect(canTransition('TRANSLATION', 'PUBLISHED')).toBe(true);
  });

  it('retours autorisés', () => {
    expect(canTransition('MEDICAL_REVIEW', 'DRAFT')).toBe(true);
    expect(canTransition('TRANSLATION', 'MEDICAL_REVIEW')).toBe(true);
  });

  it('transitions interdites', () => {
    expect(canTransition('DRAFT', 'PUBLISHED')).toBe(false);
    expect(canTransition('DRAFT', 'TRANSLATION')).toBe(false);
    expect(canTransition('PUBLISHED', 'DRAFT')).toBe(false);
  });
});

describe('statusAfterEdit (correction du texte source)', () => {
  it('brouillon corrigé sur place ; relu ou publié → relecture médicale', () => {
    expect(statusAfterEdit('DRAFT')).toBe('DRAFT');
    expect(statusAfterEdit('TRANSLATION')).toBe('MEDICAL_REVIEW');
    expect(statusAfterEdit('PUBLISHED')).toBe('MEDICAL_REVIEW');
  });

  it('refusée pendant une relecture médicale', () => {
    expect(statusAfterEdit('MEDICAL_REVIEW')).toBeNull();
  });
});
