'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { ConsultationRoom, ConsultationRoomFallback } from '@/components/consult/ConsultationRoom';
import { ConfirmDialog } from '@/components/ui';
import { useLocale } from '@/i18n/LocaleProvider';
import { ApiRequestError, get, postNow } from '@/lib/api/client';
import { apiErrorMessage } from '@/lib/api/errors';

// D-06 (PRO) — Téléconsultation côté MÉDECIN. Même salle que le patient ; en plus,
// la clôture (`POST /consultations/:id/end`, médecin uniquement) qui passe la
// consultation en COMPLETED et le rendez-vous avec.
function ProTeleconsult() {
  const { t } = useLocale();
  const router = useRouter();
  const consultationId = useSearchParams().get('id');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [busy, setBusy] = useState(false);
  // Compte rendu facultatif : enregistré côté serveur comme entrée DMP chiffrée
  // (auteur = médecin authentifié), seulement si le patient a partagé son dossier.
  const [report, setReport] = useState('');
  const [endError, setEndError] = useState<string | null>(null);

  async function end() {
    if (!consultationId || busy) return;
    setBusy(true);
    setEndError(null);
    const text = report.trim();
    try {
      // Effet immédiat, jamais mis en file (clôture + écriture clinique).
      await postNow(`/consultations/${consultationId}/end`, text ? { report: text } : {});
      router.push('/pro/agenda');
    } catch (e) {
      // Revue de code du 06/12/2026 : un échec AMBIGU (réseau, 5xx, réponse perdue) ne dit pas
      // si la clôture a eu lieu. On relit l'état : consultation plus active ⇒ l'agenda
      // (qui montre l'état réel) ; toujours active ⇒ on reste, texte conservé.
      const ambiguous = !(e instanceof ApiRequestError) || e.status >= 500;
      if (ambiguous) {
        try {
          await get(`/consultations/${consultationId}/session`);
        } catch (check) {
          if (check instanceof ApiRequestError && check.status >= 400 && check.status < 500 && check.status !== 401) {
            router.push('/pro/agenda');
            return;
          }
        }
      }
      setBusy(false);
      // 403 avec un compte rendu = pas de partage DMP : clore sans. Autre refus métier : tel quel.
      setEndError(text && e instanceof ApiRequestError && e.status === 403 ? t('teleconsult.report_denied') : apiErrorMessage(e, t('auth.error')));
    }
  }

  return (
    <>
      <ConsultationRoom
        consultationId={consultationId}
        homePath="/pro/agenda"
        chatPath="/pro/messages"
        onEnd={() => setConfirmEnd(true)}
        endLabel={t('teleconsult.end')}
        endBusy={busy}
      />
      <ConfirmDialog
        open={confirmEnd}
        title={t('teleconsult.end')}
        message={t('teleconsult.end_confirm')}
        confirmLabel={t('teleconsult.end')}
        busy={busy}
        onConfirm={() => void end()}
        onCancel={() => setConfirmEnd(false)}
      >
        <label className="block">
          <span className="block font-display font-bold text-[0.75rem] text-stone-600 mb-1">{t('teleconsult.report_label')}</span>
          <textarea
            value={report}
            onChange={(e) => setReport(e.target.value)}
            maxLength={5000}
            rows={4}
            className="w-full bg-white card-pagne border border-stone-300 px-3 py-2 text-base pagne-focus focus:outline-none focus:border-indigo-600"
          />
        </label>
        {endError && <p className="mt-2 text-[0.75rem] text-sos-600 font-bold" role="alert">{endError}</p>}
      </ConfirmDialog>
    </>
  );
}

export default function ProTeleconsultPage() {
  return (
    <Suspense fallback={<ConsultationRoomFallback />}>
      <ProTeleconsult />
    </Suspense>
  );
}
