import { describe, expect, it } from 'vitest';

import { dispenseNotice, localize } from './notifications.templates.js';

const fallback = { title: 'stocké', body: 'corps stocké' };

describe('localize', () => {
  it('renvoie le gabarit de la langue demandée', () => {
    expect(localize('SOS_ALERT', 'EN', fallback).title).toBe('SOS alert');
  });

  it('repli sur FR si la langue n’a pas de gabarit (FON)', () => {
    expect(localize('SOS_ALERT', 'FON', fallback).title).toBe('Alerte SOS');
  });

  it('repli sur le contenu stocké si aucun gabarit pour le type', () => {
    expect(localize('SYSTEM', 'FR', fallback)).toEqual(fallback);
  });
});

describe('dispenseNotice', () => {
  it('statut lisible dans la langue du destinataire, jamais l’enum brut', () => {
    expect(dispenseNotice('FR', 'FULLY_DISPENSED').body).toBe('L’ordonnance a été délivrée en totalité.');
    expect(dispenseNotice('EN', 'PARTIALLY_DISPENSED').body).toBe('The prescription has been partly dispensed.');
    expect(dispenseNotice('EN', 'ACTIVE').title).toBe('Prescription not dispensed');
    for (const status of ['FULLY_DISPENSED', 'PARTIALLY_DISPENSED', 'ACTIVE'] as const) {
      for (const lang of ['FR', 'EN', 'FON', 'YOR'] as const) {
        const { title, body } = dispenseNotice(lang, status);
        expect(`${title} ${body}`).not.toMatch(/DISPENSED|ACTIVE/);
      }
    }
  });

  it('FON/YOR : repli FR (aucun texte inventé)', () => {
    expect(dispenseNotice('FON', 'FULLY_DISPENSED')).toEqual(dispenseNotice('FR', 'FULLY_DISPENSED'));
    expect(dispenseNotice('YOR', 'PARTIALLY_DISPENSED')).toEqual(dispenseNotice('FR', 'PARTIALLY_DISPENSED'));
  });
});
