// ─────────────────────────────────────────────────────────────
// Gabarits de notification multilingues (pur, testable).
// Chaque message part dans la langue de l'utilisateur ; à défaut de gabarit
// pour la langue, repli sur le français (FR), puis sur le contenu stocké.
// Les traductions FON/YOR seront fournies par les traducteurs (P5.2) ;
// en attendant, repli FR pour éviter des messages médicaux erronés.
// ─────────────────────────────────────────────────────────────
import type { Lang, NotificationType, PrescriptionStatus } from '@digisante/shared';

type Template = { title: string; body: string };

const TEMPLATES: Partial<Record<NotificationType, Partial<Record<Lang, Template>>>> = {
  APPOINTMENT_REMINDER: {
    FR: { title: 'Rappel de rendez-vous', body: 'Vous avez un rendez-vous à venir.' },
    EN: { title: 'Appointment reminder', body: 'You have an upcoming appointment.' },
  },
  CONSULTATION_START: {
    FR: { title: 'Téléconsultation', body: 'Votre téléconsultation va commencer.' },
    EN: { title: 'Teleconsultation', body: 'Your teleconsultation is about to start.' },
  },
  PRESCRIPTION_READY: {
    FR: { title: 'Ordonnance', body: 'Votre ordonnance a été mise à jour.' },
    EN: { title: 'Prescription', body: 'Your prescription has been updated.' },
  },
  LAB_RESULT: {
    FR: { title: 'Résultat de laboratoire', body: 'Un résultat important est disponible.' },
    EN: { title: 'Lab result', body: 'An important result is available.' },
  },
  SOS_ALERT: {
    FR: { title: 'Alerte SOS', body: 'Une alerte d’urgence a été déclenchée.' },
    EN: { title: 'SOS alert', body: 'An emergency alert has been triggered.' },
  },
  PAYMENT_CONFIRMED: {
    FR: { title: 'Paiement confirmé', body: 'Votre paiement a été confirmé.' },
    EN: { title: 'Payment confirmed', body: 'Your payment has been confirmed.' },
  },
};

/**
 * Renvoie le contenu localisé pour un type + une langue.
 * Repli : langue demandée → FR → contenu stocké (fallback).
 */
export function localize(
  type: NotificationType,
  lang: Lang,
  fallback: Template,
): Template {
  const byLang = TEMPLATES[type];
  return byLang?.[lang] ?? byLang?.FR ?? fallback;
}

/**
 * Notification de délivrance, écrite dans la langue du destinataire (§4) avec un
 * statut lisible. Le texte est STOCKÉ (centre de notifications) : il ne peut pas
 * dépendre du seul gabarit appliqué à l'envoi. FON/YOR : repli FR.
 */
const DISPENSE: Record<'FR' | 'EN', Record<'FULL' | 'PARTIAL' | 'NONE', Template>> = {
  FR: {
    FULL: { title: 'Ordonnance délivrée', body: 'L’ordonnance a été délivrée en totalité.' },
    PARTIAL: { title: 'Ordonnance délivrée en partie', body: 'L’ordonnance a été délivrée en partie.' },
    NONE: { title: 'Ordonnance non délivrée', body: 'La pharmacie n’a pas pu délivrer les médicaments de l’ordonnance.' },
  },
  EN: {
    FULL: { title: 'Prescription dispensed', body: 'The prescription has been fully dispensed.' },
    PARTIAL: { title: 'Prescription partly dispensed', body: 'The prescription has been partly dispensed.' },
    NONE: { title: 'Prescription not dispensed', body: 'The pharmacy could not dispense the medicines on the prescription.' },
  },
};

export function dispenseNotice(lang: Lang, status: PrescriptionStatus): Template {
  const outcome = status === 'FULLY_DISPENSED' ? 'FULL' : status === 'PARTIALLY_DISPENSED' ? 'PARTIAL' : 'NONE';
  return DISPENSE[lang === 'EN' ? 'EN' : 'FR'][outcome];
}

/**
 * Texte du MIROIR push d'une notification in-app (§4, minimisation).
 * Un push transite par FCM et s'affiche sur l'écran verrouillé : il ne porte
 * jamais le contenu libre d'une notification SYSTEM (nom de médicament,
 * signalement ASC, motif…). Les types à gabarit sont déjà génériques ; les
 * autres reçoivent un texte neutre, le détail restant dans l'application.
 */
const MIRROR: Partial<Record<Lang, Template>> = {
  FR: { title: 'DigiSanté', body: 'Vous avez une nouvelle notification. Ouvrez l’application pour la consulter.' },
  EN: { title: 'DigiSanté', body: 'You have a new notification. Open the app to view it.' },
};

export function pushMirrorText(type: NotificationType, lang: Lang): Template {
  const generic = MIRROR[lang] ?? MIRROR.FR!;
  const byLang = TEMPLATES[type];
  return byLang?.[lang] ?? byLang?.FR ?? generic;
}

/**
 * Avis de laboratoire STOCKÉS (centre de notifications) dans la langue du
 * destinataire (§4). Seul l'avis CRITIQUE au prescripteur porte le détail
 * (analyse + sens), comme avant ; le miroir push et le SMS passent par le gabarit
 * générique `LAB_RESULT`. FON/YOR : repli FR (relecture native à venir).
 */
export type LabNoticeKind = 'READY' | 'CRITICAL' | 'INTERPRETED';

const LAB_NOTICE: Record<'FR' | 'EN', Record<LabNoticeKind, Template>> = {
  FR: {
    READY: { title: 'Résultat d’analyse disponible', body: 'Votre résultat de laboratoire est prêt.' },
    CRITICAL: { title: 'Résultat de laboratoire CRITIQUE', body: 'Valeurs critiques :' },
    INTERPRETED: { title: 'Résultat interprété', body: 'Votre médecin a commenté votre résultat d’analyse.' },
  },
  EN: {
    READY: { title: 'Lab result available', body: 'Your laboratory result is ready.' },
    CRITICAL: { title: 'CRITICAL lab result', body: 'Critical values:' },
    INTERPRETED: { title: 'Result interpreted', body: 'Your doctor has commented on your lab result.' },
  },
};

export function labNotice(lang: Lang, kind: LabNoticeKind, detail?: string): Template {
  const t = LAB_NOTICE[lang === 'EN' ? 'EN' : 'FR'][kind];
  return detail ? { title: t.title, body: `${t.body} ${detail}` } : t;
}

/** Accusé d'alerte SOS stocké pour le patient, dans sa langue. FON/YOR : repli FR. */
const SOS_NOTICE: Record<'FR' | 'EN', Record<'NOTIFIED' | 'NOT_NOTIFIED', Template>> = {
  FR: {
    NOTIFIED: { title: 'Alerte SOS', body: "Une alerte d'urgence a été déclenchée et un SMS a été transmis à vos contacts." },
    NOT_NOTIFIED: { title: 'Alerte SOS', body: "Une alerte d'urgence a été déclenchée, mais aucun contact n'a pu être prévenu. Appelez les secours." },
  },
  EN: {
    NOTIFIED: { title: 'SOS alert', body: 'An emergency alert was triggered and a text message was sent to your contacts.' },
    NOT_NOTIFIED: { title: 'SOS alert', body: 'An emergency alert was triggered, but no contact could be reached. Call emergency services.' },
  },
};

export function sosNotice(lang: Lang, notified: boolean): Template {
  return SOS_NOTICE[lang === 'EN' ? 'EN' : 'FR'][notified ? 'NOTIFIED' : 'NOT_NOTIFIED'];
}
