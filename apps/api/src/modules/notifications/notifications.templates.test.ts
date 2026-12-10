import { describe, expect, it } from 'vitest';

import { dispenseNotice, labNotice, localize, sosNotice } from './notifications.templates.js';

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

describe('labNotice / sosNotice (texte STOCKÉ dans la langue du destinataire)', () => {
  it('EN reçoit de l’anglais, FR du français', () => {
    expect(labNotice('EN', 'READY').title).toBe('Lab result available');
    expect(labNotice('FR', 'READY').title).toBe('Résultat d’analyse disponible');
    expect(labNotice('EN', 'INTERPRETED').body).toBe('Your doctor has commented on your lab result.');
    expect(sosNotice('EN', false).body).toMatch(/no contact could be reached/);
    expect(sosNotice('FR', true).body).toMatch(/SMS a été transmis/);
  });

  it('avis critique : détail ajouté après le libellé localisé', () => {
    expect(labNotice('EN', 'CRITICAL', 'potassium HIGH').body).toBe('Critical values: potassium HIGH');
    expect(labNotice('FR', 'CRITICAL', 'potassium HIGH').body).toBe('Valeurs critiques : potassium HIGH');
  });

  it('FON/YOR : repli FR (aucun texte inventé)', () => {
    for (const kind of ['READY', 'CRITICAL', 'INTERPRETED'] as const) {
      expect(labNotice('FON', kind)).toEqual(labNotice('FR', kind));
      expect(labNotice('YOR', kind)).toEqual(labNotice('FR', kind));
    }
    expect(sosNotice('YOR', true)).toEqual(sosNotice('FR', true));
  });
});
