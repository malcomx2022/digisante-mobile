import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { notificationTarget } from './notification-target';

describe('notificationTarget', () => {
  it('mène le patient vers l’écran concerné', () => {
    expect(notificationTarget('APPOINTMENT_REMINDER', 'PATIENT')).toBe('/patient/appointments');
    expect(notificationTarget('CONSULTATION_START', 'PATIENT')).toBe('/patient/appointments');
    expect(notificationTarget('PRESCRIPTION_READY', 'PATIENT')).toBe('/patient/prescriptions');
    expect(notificationTarget('LAB_RESULT', 'PATIENT')).toBe('/patient/results');
    expect(notificationTarget('SOS_ALERT', 'PATIENT')).toBe('/patient/sos');
  });

  it('mène le médecin vers ses résultats de laboratoire', () => {
    expect(notificationTarget('LAB_RESULT', 'MEDECIN')).toBe('/pro/results');
  });

  it('ne donne aucune cible pour SYSTEM, un type inconnu, un autre rôle ou sans session', () => {
    expect(notificationTarget('SYSTEM', 'PATIENT')).toBeNull();
    expect(notificationTarget('INCONNU', 'PATIENT')).toBeNull();
    expect(notificationTarget('LAB_RESULT', 'LABORATOIRE')).toBeNull();
    expect(notificationTarget('APPOINTMENT_REMINDER', 'ADMIN')).toBeNull();
    expect(notificationTarget('LAB_RESULT', null)).toBeNull();
    // Une clé héritée d'Object.prototype ne doit pas passer pour un rôle ou un type.
    expect(notificationTarget('toString', 'PATIENT')).toBeNull();
    expect(notificationTarget('LAB_RESULT', 'constructor')).toBeNull();
  });

  it('chaque cible est une page existante de son espace', () => {
    const pairs: [string, string][] = [
      ['APPOINTMENT_REMINDER', 'PATIENT'], ['CONSULTATION_START', 'PATIENT'], ['PRESCRIPTION_READY', 'PATIENT'],
      ['LAB_RESULT', 'PATIENT'], ['SOS_ALERT', 'PATIENT'], ['LAB_RESULT', 'MEDECIN'],
    ];
    for (const [type, role] of pairs) {
      const target = notificationTarget(type, role)!;
      expect(existsSync(resolve(__dirname, `../app${target}/page.tsx`)), target).toBe(true);
    }
  });
});
