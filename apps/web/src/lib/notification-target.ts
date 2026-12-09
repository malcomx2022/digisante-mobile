// Écran concerné par une notification, déduit de son type et du rôle du destinataire
// (revue des écrans du 08/12/2026 : les notifications ne menaient nulle part).
// Aucune donnée n'est ajoutée à la notification : le lien ne révèle rien de plus que
// son type. SYSTEM (rappels, campagnes, messages libres) et tout couple inconnu
// n'ont pas de cible : la carte reste un simple « marquer comme lue ».
const TARGETS: Record<string, Record<string, string>> = {
  PATIENT: {
    APPOINTMENT_REMINDER: '/patient/appointments',
    CONSULTATION_START: '/patient/appointments',
    PRESCRIPTION_READY: '/patient/prescriptions',
    LAB_RESULT: '/patient/results',
    SOS_ALERT: '/patient/sos',
  },
  MEDECIN: {
    LAB_RESULT: '/pro/results',
  },
};

export function notificationTarget(type: string, role: string | null | undefined): string | null {
  if (!role) return null;
  const byRole = Object.hasOwn(TARGETS, role) ? TARGETS[role]! : null;
  return byRole && Object.hasOwn(byRole, type) ? byRole[type]! : null;
}
