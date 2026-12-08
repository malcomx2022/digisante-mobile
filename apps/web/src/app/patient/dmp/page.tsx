'use client';

import Link from 'next/link';
import { useState } from 'react';

import { DmpShareDialog } from '@/components/patient/DmpShareDialog';
import { OfflineMedicalLink } from '@/components/offline/OfflineMedicalLink';
import { PatientHeader } from '@/components/patient/PatientHeader';
import { RecordDocuments } from '@/components/patient/RecordDocuments';
import { CardPagne } from '@/components/ui';
import { Empty, ErrorState , SkeletonCards } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { get } from '@/lib/api/client';
import { dmpApi, type DmpConsent, type DmpRecord } from '@/lib/api/dmp';
import { usersApi, type MeFull } from '@/lib/api/users';
import { useApi } from '@/lib/api/useApi';
import { formatDate } from '@/i18n/format';
import { printableFields } from '@/lib/dmp-print';

// Couleur de la barre latérale selon le type d'entrée (cf. D-04).
const BAR: Record<string, string> = {
  LAB_RESULT: 'bg-indigo-500',
  VACCINATION: 'bg-ocre-400',
  DIAGNOSIS: 'bg-sante-500',
  VITAL_SIGNS: 'bg-sante-500',
};

// D-04 — Dossier médical (DMP).
export default function DmpPage() {
  const { t } = useLocale();
  const [sharing, setSharing] = useState<DmpRecord | null>(null);
  const [revokeTick, setRevokeTick] = useState(0);
  // §4 : un échec d'action de sécurité (révocation/ré-octroi/export) DOIT être visible.
  const [actionError, setActionError] = useState(false);
  const { data, loading, error } = useApi<DmpRecord[]>(() => dmpApi.myRecords(), []);
  const { data: me, error: meError } = useApi<MeFull>(() => usersApi.me(), []);
  // Entrées dont le contenu est déplié, action de consentement en cours, ré-octrois sans lien attribuable.
  const [openRecords, setOpenRecords] = useState<Set<string>>(new Set());
  const [consentBusy, setConsentBusy] = useState<string | null>(null);
  const [needsShare, setNeedsShare] = useState<Set<string>>(new Set());
  const { data: consents, error: consentsError } = useApi<DmpConsent[]>(() => dmpApi.listConsents(), [revokeTick]);

  async function revoke(granteeId: string) {
    if (consentBusy) return;
    setConsentBusy(granteeId);
    setActionError(false);
    try {
      await dmpApi.revokeConsent(granteeId);
      setRevokeTick((n) => n + 1);
    } catch {
      setActionError(true);
    } finally {
      setConsentBusy(null);
    }
  }

  async function regrant(granteeId: string) {
    if (consentBusy) return;
    setConsentBusy(granteeId);
    setActionError(false);
    try {
      // Sans lien attribuable (`requiresNewShare`), la ligne reste « partage plus
      // valide » : un nouveau partage de l'entrée concernée est nécessaire.
      const res = await dmpApi.regrantConsent(granteeId);
      setNeedsShare((s) => {
        const n = new Set(s);
        if (res.requiresNewShare) n.add(granteeId);
        else n.delete(granteeId);
        return n;
      });
      setRevokeTick((n) => n + 1);
    } catch {
      setActionError(true);
    } finally {
      setConsentBusy(null);
    }
  }

  function toggleRecord(id: string) {
    setOpenRecords((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function exportFhir() {
    setActionError(false);
    try {
      const bundle = await get<unknown>('/dmp/export');
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/fhir+json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dmp-export.fhir.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setActionError(true);
    }
  }

  return (
    <>
      <PatientHeader title={t('dmp.title')} />
      <main className="px-6 -mt-10 relative z-20 space-y-4 pb-6 lg:max-w-2xl lg:mx-auto lg:w-full">
        <OfflineMedicalLink />
        <Link
          href="/patient/vitals"
          className="flex items-center gap-2 bg-white card-pagne pagne-focus border border-stone-200 px-4 py-3 font-display font-bold text-[0.875rem] text-sante-700"
        >
          <span aria-hidden>📈</span> {t('vitals.title')}
        </Link>

        <CardPagne className="p-4">
          <button
            type="button"
            onClick={exportFhir}
            className="w-full text-center text-[0.8125rem] font-display font-bold text-sante-700 underline decoration-dotted underline-offset-4"
          >
            {t('dmp.export')}
          </button>
          <Link
            href="/print/dmp"
            className="mt-2 block w-full text-center text-[0.8125rem] font-display font-bold text-sante-700 underline decoration-dotted underline-offset-4"
          >
            {t('dmp.print')}
          </Link>
        </CardPagne>

        {(actionError || meError) && <ErrorState label={t('auth.error')} />}

        {/* Échec de chargement ≠ « aucun accès accordé » : le patient ne doit pas
            croire qu'aucun soignant ne lit son dossier quand la liste n'a pas chargé. */}
        {consentsError && (
          <CardPagne className="p-4">
            <p className="font-display font-extrabold text-[0.8125rem] text-stone-700">{t('dmp.access_section_title')}</p>
            <ErrorState label={t('auth.error')} />
          </CardPagne>
        )}

        {!consentsError && (consents?.length ?? 0) > 0 && (
          <CardPagne className="p-4">
            <p className="font-display font-extrabold text-[0.8125rem] text-stone-700">{t('dmp.access_section_title')}</p>
            <div className="mt-2 space-y-2">
              {(consents ?? []).map((c) => (
                <div key={c.granteeId} className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-display font-bold text-[0.8125rem] text-stone-800 truncate">
                      {c.name}
                      {c.speciality ? ` · ${c.speciality}` : ''}
                    </p>
                    {/* L1 : « inactif » ≠ « révoqué ». Seul `revokedAt` bloque les
                        réclamations futures ; un lien expiré ou historique reste
                        révocable, sinon le patient se croit protégé à tort. */}
                    <p className="text-[0.6875rem] text-stone-400">
                      {c.revokedAt
                        ? t('dmp.revoked_label')
                        : c.active
                          ? t('dmp.share_expires', { date: formatDate(c.expiresAt, { dateStyle: 'medium' }) })
                          : t('dmp.revoked_desc')}
                    </p>
                    {/* Ré-octroi sans lien attribuable : un nouveau partage de l'entrée est nécessaire. */}
                    {needsShare.has(c.granteeId) && (c.revokedAt || c.active) && (
                      <p className="text-[0.6875rem] text-ocre-600 font-bold" role="status">{t('dmp.revoked_desc')}</p>
                    )}
                  </div>
                  {!c.revokedAt && (
                    <button
                      type="button"
                      onClick={() => revoke(c.granteeId)}
                      disabled={consentBusy !== null}
                      className="shrink-0 card-pagne pagne-focus bg-sos-50 text-sos-700 font-display font-extrabold text-[0.6875rem] px-3 py-1.5 disabled:opacity-50"
                    >
                      {t('dmp.revoke')}
                    </button>
                  )}
                  {!c.active && (
                    <button
                      type="button"
                      onClick={() => regrant(c.granteeId)}
                      disabled={consentBusy !== null}
                      className="shrink-0 card-pagne pagne-focus bg-sante-50 text-sante-700 font-display font-extrabold text-[0.6875rem] px-3 py-1.5 disabled:opacity-50"
                    >
                      {t('dmp.regrant')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </CardPagne>
        )}

        {loading && <SkeletonCards label={t('common.loading')} />}
        {error && <ErrorState label={t('auth.error')} />}
        {!loading && !error && (data?.length ?? 0) === 0 && <Empty label={t('common.empty')} />}

        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
          {(data ?? []).map((r) => {
            const fields = printableFields(r.data);
            const open = openRecords.has(r.id);
            return (
            <CardPagne key={r.id} className="p-4 flex gap-3">
              <span className={`w-1.5 rounded-full ${BAR[r.type] ?? 'bg-stone-300'}`} />
              <div className="flex-1 min-w-0">
                <p className="font-display font-bold text-[0.875rem] text-stone-800">{r.title}</p>
                <p className="text-[0.75rem] text-stone-400">
                  {t(`record.${r.type}`)} · {formatDate(r.createdAt, { dateStyle: 'medium' })}
                </p>
                {fields.length > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleRecord(r.id)}
                    aria-expanded={open}
                    className="mt-1 text-[0.75rem] font-display font-bold text-sante-700 underline decoration-dotted underline-offset-4"
                  >
                    {t('home.details')}
                  </button>
                )}
                {/* Contenu brut de l'entrée (libellé : valeur), comme la version imprimable. */}
                {open && (
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[0.8125rem]">
                    {fields.map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-stone-500">{k}</dt>
                        <dd className="whitespace-pre-wrap break-words text-stone-700">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <RecordDocuments recordId={r.id} initialCount={r.documentCount ?? 0} />
              </div>
              <button
                type="button"
                onClick={() => setSharing(r)}
                disabled={!me?.patient?.id}
                className="self-center shrink-0 card-pagne pagne-focus bg-sante-50 text-sante-700 font-display font-extrabold text-[0.6875rem] px-3 py-1.5 disabled:opacity-50"
              >
                {t('dmp.share')}
              </button>
            </CardPagne>
            );
          })}
        </div>
      </main>

      {sharing && (
        <DmpShareDialog
          recordId={sharing.id}
          recordTitle={sharing.title}
          patientId={me?.patient?.id}
          onClose={() => setSharing(null)}
        />
      )}
    </>
  );
}
