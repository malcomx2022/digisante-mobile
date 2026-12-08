'use client';

import { useState } from 'react';

import { Badge, Button, CardPagne, ConfirmDialog, Nkyinkyim } from '@/components/ui';
import { SpaceHeader } from '@/components/ui/SpaceHeader';
import { Empty, ErrorState, Loading , SkeletonCards } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { adminKycApi, type KycDetail, type KycQueueItem } from '@/lib/api/adminKyc';
import { getBlob } from '@/lib/api/client';
import { apiErrorMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/useApi';

// Extension d'après le type servi : le nom d'origine n'est pas toujours connu.
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// D-25b — Admin : file KYC enrichie (pièces justificatives + checklist + décision).
export default function AdminKycPage() {
  const { t } = useLocale();
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  const queue = useApi(() => adminKycApi.queue(), [tick]);
  const items: KycQueueItem[] = queue.data?.data ?? [];

  return (
    <>
      <SpaceHeader title={t('adminkyc.title')} subtitle={t('adminkyc.sub')} headerClass="bg-indigo-950" profileHref="/admin/profile" wide />
      <main className="px-6 -mt-10 relative z-20 space-y-4 pb-6 lg:max-w-5xl lg:mx-auto lg:w-full">
        {selected ? (
          <KycDetailPanel
            id={selected}
            onBack={() => setSelected(null)}
            onDone={() => {
              setSelected(null);
              setTick((n) => n + 1);
            }}
          />
        ) : (
          <>
            {queue.loading && <SkeletonCards label={t('common.loading')} />}
            {queue.error && <ErrorState label={t('auth.error')} />}
            {!queue.loading && !queue.error && items.length === 0 && <Empty label={t('adminkyc.empty')} />}
            {/* Mobile : cartes */}
            <div className="lg:hidden grid gap-4 grid-cols-1 sm:grid-cols-2">
              {items.map((k) => (
                <CardPagne key={k.id} className="p-4 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-display font-bold text-[0.875rem] truncate">
                      {k.user.lab?.name ?? (k.user.profile ? `${k.user.profile.firstName} ${k.user.profile.lastName}` : k.user.phone)}
                    </p>
                    <p className="text-[0.75rem] text-stone-400">{t(`role.${k.user.role}`)}</p>
                  </div>
                  <Button variant="indigo" className="text-[0.75rem] px-3 py-1.5 shrink-0" onClick={() => setSelected(k.id)}>
                    {t('adminkyc.review')}
                  </Button>
                </CardPagne>
              ))}
            </div>

            {/* Desktop : table */}
            {items.length > 0 && (
              <div className="hidden lg:block bg-white card-pagne border border-stone-200 overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-creme">
                      <th className="text-left px-5 py-2.5 text-[0.625rem] font-extrabold text-stone-400 uppercase tracking-wide">{t('admin.col_user')}</th>
                      <th className="text-left px-3 py-2.5 text-[0.625rem] font-extrabold text-stone-400 uppercase tracking-wide">{t('admin.col_role')}</th>
                      <th className="text-left px-3 py-2.5 text-[0.625rem] font-extrabold text-stone-400 uppercase tracking-wide">{t('admin.col_status')}</th>
                      <th className="text-right px-5 py-2.5 text-[0.625rem] font-extrabold text-stone-400 uppercase tracking-wide">{t('admin.col_action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {items.map((k) => (
                      <tr key={k.id} className="hover:bg-creme cursor-pointer" onClick={() => setSelected(k.id)}>
                        <td className="px-5 py-2.5 font-bold text-[0.8125rem] text-stone-900">
                          {k.user.lab?.name ?? (k.user.profile ? `${k.user.profile.firstName} ${k.user.profile.lastName}` : k.user.phone)}
                        </td>
                        <td className="px-3 py-2.5"><span className="px-2 py-0.5 card-pagne bg-indigo-50 text-indigo-600 text-[0.59375rem] font-extrabold">{t(`role.${k.user.role}`)}</span></td>
                        <td className="px-3 py-2.5"><Badge variant="eleve">{t(`kyc.status.${k.status}`)}</Badge></td>
                        <td className="px-5 py-2.5 text-right">
                          <Button variant="indigo" className="text-[0.6875rem] px-2.5 py-1" onClick={() => setSelected(k.id)}>{t('adminkyc.review')}</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}

function KycDetailPanel({ id, onBack, onDone }: { id: string; onBack: () => void; onDone: () => void }) {
  const { t } = useLocale();
  const [tick, setTick] = useState(0);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const { data, loading, error } = useApi<KycDetail>(() => adminKycApi.detail(id), [id, tick]);

  async function toggleDoc(docId: string, verified: boolean) {
    setActionError(null);
    try {
      await adminKycApi.verifyDocument(docId, verified);
      setTick((n) => n + 1);
    } catch (e) {
      setActionError(apiErrorMessage(e, t('auth.error')));
    }
  }

  // Aperçu de la pièce (déchiffrée côté serveur, blob authentifié — §4).
  async function viewDoc(docId: string) {
    setActionError(null);
    // Onglet ouvert AVANT l'attente : après un `await`, Safari iOS bloque `window.open` sans erreur.
    // Aperçu plutôt que téléchargement : une pièce d'identité ne doit pas rester dans les téléchargements du poste.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    try {
      const blob = await getBlob(`/kyc/documents/${docId}/file`);
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.href = url;
      else {
        const a = document.createElement('a');
        a.href = url;
        a.download = `piece-${docId}.${EXT[blob.type] ?? 'bin'}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      setActionError(apiErrorMessage(e, t('auth.error')));
    }
  }

  async function decide(decision: 'APPROVED' | 'REJECTED' | 'NEEDS_REVISION') {
    setBusy(true);
    setActionError(null);
    try {
      await adminKycApi.review(id, { decision, notes: notes.trim() || undefined });
      setConfirm(null);
      onDone();
    } catch (e) {
      setActionError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setBusy(false);
    }
  }

  const allVerified = (data?.documents.length ?? 0) > 0 && (data?.documents ?? []).every((d) => d.verified);
  // Même règle que le serveur pour laboratoire ET pharmacie : les deux pièces, toutes cochées.
  const role = data?.user.role;
  const piecesMissing =
    (role === 'LABORATOIRE' || role === 'PHARMACIE') &&
    (!allVerified || !['NATIONAL_ID', 'PRACTICE_LICENSE'].every((type) => (data?.documents ?? []).some((d) => d.type === type)));
  const approveBlocked = piecesMissing || (role === 'LABORATOIRE' && !data?.labIdentity);

  return (
    <div className="space-y-4 lg:max-w-2xl lg:mx-auto">
      <button type="button" onClick={onBack} className="text-[0.8125rem] text-indigo-700 font-display font-bold">
        <span aria-hidden="true">← </span>{t('common.back')}
      </button>

      {loading && <Loading label={t('common.loading')} />}
      {error && <ErrorState label={t('auth.error')} />}

      {data && (
        <>
          <CardPagne stitch="indigo" className="p-4">
            <p className="font-display font-extrabold text-[0.9375rem] text-stone-800">
              {data.user.profile ? `${data.user.profile.firstName} ${data.user.profile.lastName}` : data.user.phone}
            </p>
            <p className="text-[0.75rem] text-stone-400">{t(`role.${data.user.role}`)} · {data.user.phone}</p>
            {data.labIdentity && <dl className="mt-3 space-y-1 text-sm">
              {(['name', 'address', 'phone', 'licenseNumber'] as const).map((key) => <div key={key}><dt className="font-bold">{t(`labkyc.${key}`)}</dt><dd>{data.labIdentity![key]}</dd></div>)}
            </dl>}
            {data.user.doctor && (
              <p className="text-[0.75rem] mt-1">
                {t('adminkyc.license')} : <span className="font-mono">{data.user.doctor.licenseNumber}</span>{' '}
                <Badge variant={data.cnom?.verified ? 'normal' : 'pro'}>
                  {data.cnom?.verified ? t('adminkyc.cnom_ok') : t('adminkyc.cnom_ko')}
                </Badge>
              </p>
            )}
          </CardPagne>

          {/* Pièces justificatives + checklist de vérification */}
          <CardPagne className="p-4">
            <p className="font-display font-extrabold text-[0.8125rem] text-stone-700">{t('adminkyc.documents')}</p>
            <Nkyinkyim className="my-3" />
            <div className="space-y-2">
              {data.documents.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2">
                  {/* Pièce servie par endpoint authentifié (blob) — fileUrl n'est PAS une URL (§4). */}
                  <button
                    type="button"
                    onClick={() => viewDoc(d.id)}
                    className="text-[0.8125rem] text-indigo-700 underline decoration-dotted underline-offset-4 truncate text-left"
                  >
                    {t(`kycdoc.${d.type}`)}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleDoc(d.id, !d.verified)}
                    aria-pressed={d.verified}
                    className={`shrink-0 card-pagne pagne-focus px-2.5 py-1 text-[0.6875rem] font-display font-bold border ${d.verified ? 'bg-terre-500 text-white border-stone-900' : 'bg-white text-stone-500 border-stone-300'}`}
                  >
                    {d.verified ? `✓ ${t('adminkyc.verified')}` : t('adminkyc.to_verify')}
                  </button>
                </div>
              ))}
              {data.documents.length === 0 && <p className="text-[0.8125rem] text-stone-400">{t('adminkyc.no_docs')}</p>}
            </div>
          </CardPagne>

          {/* Décision */}
          <CardPagne className="p-4">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('adminkyc.notes')}
              aria-label={t('adminkyc.notes')}
              rows={2}
              className="w-full bg-white card-pagne border border-stone-300 px-3 py-2 text-base pagne-focus focus:outline-none focus:border-indigo-600"
            />
            {!allVerified && <p className="text-[0.75rem] text-ocre-600 mt-1"><span aria-hidden="true">⚠ </span>{t('adminkyc.warn_unverified')}</p>}
            {actionError && !confirm && <p className="text-[0.75rem] text-sos-600 font-bold mt-1" role="alert">{actionError}</p>}
            <div className="grid grid-cols-3 gap-2 mt-3">
              <Button variant="terre" className="text-[0.75rem] px-2 py-2" onClick={() => { setActionError(null); setConfirm('APPROVED'); }} disabled={busy || approveBlocked}>
                {t('admin.approve')}
              </Button>
              <Button variant="ocre" className="text-[0.75rem] px-2 py-2" onClick={() => decide('NEEDS_REVISION')} disabled={busy}>
                {t('adminkyc.revision')}
              </Button>
              <Button variant="sos" className="text-[0.75rem] px-2 py-2" onClick={() => { setActionError(null); setConfirm('REJECTED'); }} disabled={busy}>
                {t('admin.reject')}
              </Button>
            </div>
          </CardPagne>
        </>
      )}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'REJECTED' ? t('admin.reject') : t('admin.approve')}
        confirmLabel={confirm === 'REJECTED' ? t('admin.reject') : t('admin.approve')}
        danger={confirm === 'REJECTED'}
        busy={busy}
        onConfirm={() => confirm && void decide(confirm)}
        onCancel={() => { setConfirm(null); setActionError(null); }}
      >
        {actionError && <p className="text-[0.75rem] text-sos-600 font-bold" role="alert">{actionError}</p>}
      </ConfirmDialog>
    </div>
  );
}
