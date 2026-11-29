import { describe, expect, it } from 'vitest';

import { detectCriticalValues } from './laboratory.rules.js';

describe('detectCriticalValues', () => {
  it('détecte une hypoglycémie (LOW)', () => {
    const f = detectCriticalValues({ glucose: 0.3 });
    expect(f).toEqual([{ key: 'glucose', value: 0.3, reason: 'LOW' }]);
  });

  it('détecte une hyperkaliémie (HIGH)', () => {
    const f = detectCriticalValues({ potassium: 7.2 });
    expect(f[0]).toMatchObject({ key: 'potassium', reason: 'HIGH' });
  });

  it('valeurs normales → aucune alerte', () => {
    expect(detectCriticalValues({ glucose: 1, potassium: 4.2, spo2: 98 })).toEqual([]);
  });

  it('ignore les valeurs non numériques ou inconnues', () => {
    expect(detectCriticalValues({ glucose: 'NA', commentaire: 'RAS' })).toEqual([]);
  });
});

// Revue fonctionnelle R2 (29/11/2026) : noms saisis en français, unités de l'écran, virgule.
describe('detectCriticalValues — saisie réelle du laboratoire', () => {
  it('reconnaît « Glycémie » et la virgule décimale (hypoglycémie alertée)', () => {
    expect(detectCriticalValues({ Glycémie: 0.3 })).toEqual([{ key: 'Glycémie', value: 0.3, reason: 'LOW' }]);
    expect(detectCriticalValues({ 'glycémie à jeun': '0,3' })).toEqual([{ key: 'glycémie à jeun', value: 0.3, reason: 'LOW' }]);
  });

  it('créatinine en µmol/L : une valeur normale ne déclenche plus de fausse alerte', () => {
    expect(detectCriticalValues({ creatinine: 90 })).toEqual([]);
    expect(detectCriticalValues({ Créatinine: 600 })).toEqual([{ key: 'Créatinine', value: 600, reason: 'HIGH' }]);
  });

  it('hémoglobine en g/L, kaliémie et natrémie par alias', () => {
    expect(detectCriticalValues({ Hémoglobine: 130, kaliemie: 4.1, natremie: 140 })).toEqual([]);
    expect(detectCriticalValues({ Hémoglobine: 55 })[0]).toMatchObject({ reason: 'LOW' });
    expect(detectCriticalValues({ Kaliémie: '7,2' })[0]).toMatchObject({ reason: 'HIGH' });
  });

  it('texte non numérique ou analyse inconnue : ignoré', () => {
    expect(detectCriticalValues({ Glycémie: 'hémolysé', 'Groupe sanguin': 'O+' })).toEqual([]);
  });
});
