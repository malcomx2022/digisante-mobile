'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import { useAuth } from '@/auth/AuthProvider';
import { ProHeader } from '@/components/pro/ProHeader';
import { Badge, Button, CardPagne, Nkyinkyim } from '@/components/ui';
import { QrScanner } from '@/components/ui/QrScanner';
import { Empty , SkeletonCards } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { dmpApi, shareTokenMemory, type DmpDocument, type DmpRecord } from '@/lib/api/dmp';
import { apiErrorMessage } from '@/lib/api/errors';
import { labApi } from '@/lib/api/laboratory';
import { useApi } from '@/lib/api/useApi';
import { printableFields } from '@/lib/dmp-print';
import { formatDate } from '@/i18n/format';

const BAR: Record<string, string> = {
  LAB_RESULT: 'bg-indigo-500',
  VACCINATION: 'bg-ocre-400',
  DIAGNOSIS: 'bg-indigo-400',
  VITAL_SIGNS: 'bg-indigo-300',
  ALLERGY: 'bg-sos-500',
};

// D-16 — Vue 360° patient (espace MÉDECIN PRO). L'accès au DMP passe par un
// partage consenti actif (CLAUDE.md §4) : le médecin présente le jeton du patient
// dans l'en-tête x-share-token. patientId + token sont fournis par le lien/QR de
// partage, scanné ou collé. Le jeton reste en mémoire (`shareTokenMemory`) : l'URL
// de la page ne porte que le patientId. AUCUNE donnée codée en dur.
function Patient360Inner({ patientId, initialToken, ownerId }: { patientId: string | null; initialToken: string; ownerId: string }) {
  const { t } = useLocale();
  const router = useRouter();

  const [token, setToken] = useState(initialToken);
  const [linkInput, setLinkInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  // Partage déjà actif : lecture SANS jeton, sur demande explicite du médecin
  // seulement (une lecture sans consentement est refusée et journalisée).
  const [direct, setDirect] = useState(false);
  const access = Boolean(token) || direct;

  const [reloadTick, setReloadTick] = useState(0);
  const { data, loading, error, errorStatus } = useApi<DmpRecord[]>(
    () => (patientId && access ? dmpApi.recordsForPatient(patientId, token || undefined) : Promise.resolve([])),
    [patientId, token, direct, reloadTick],
  );

  /** Traite un lien de partage (collé OU scanné) contenant patientId + token. */
  function handleSharePayload(raw: string) {
    setParseError(null);
    const value = raw.trim();
    if (!value) return;
    try {
      const url = new URL(value, window.location.origin);
      const pid = url.searchParams.get('patientId');
      const tok = url.searchParams.get('token') ?? new URLSearchParams(url.hash.slice(1)).get('token');
      if (pid && tok) {
        // Le jeton passe par la mémoire, jamais par l'URL (historique, journaux, Referer).
        shareTokenMemory.remember(ownerId, pid, tok);
        setLinkInput('');
        router.push(`/pro/patient?patientId=${encodeURIComponent(pid)}`);
        return;
      }
    } catch {
      /* lien non parsable → message ci-dessous */
    }
    setParseError(t('pro.invalid_link'));
  }

  // ── Aucun patient : invite à scanner/coller le lien de partage ──
  if (!patientId) {
    return (
      <>
        <ProHeader title={t('pro.patient360')} />
        <main className="px-6 -mt-10 relative z-20 space-y-4 pb-6 lg:max-w-2xl lg:mx-auto">
          <CardPagne stitch="indigo" className="p-5">
            <p className="font-display font-extrabold text-[0.9375rem] text-stone-800 text-center">{t('pro.no_patient_title')}</p>
            <p className="text-[0.8125rem] text-stone-500 mt-2 text-center">{t('pro.no_patient_desc')}</p>
            <Nkyinkyim className="my-4" />
            <Button variant="indigo" full onClick={() => setScanning(true)}>
              <span aria-hidden="true">📷</span> {t('pro.scan_share')}
            </Button>
            <p className="text-[0.75rem] text-stone-400 my-3 text-center">{t('scan.or_paste')}</p>
            <input
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder={t('pro.paste_link')}
              aria-label={t('pro.paste_link')}
              autoComplete="off"
              className="w-full bg-white card-pagne border border-stone-300 px-3 py-2 text-base pagne-focus focus:outline-none focus:border-indigo-600"
            />
            {parseError && <p className="text-sos-600 font-bold text-[0.75rem] mt-2">{parseError}</p>}
            <Button variant="indigo" full className="mt-3" onClick={() => handleSharePayload(linkInput)}>
              {t('pro.open_share')}
            </Button>
          </CardPagne>
          <ConsentNote />
        </main>
        {scanning && (
          <QrScanner
            title={t('pro.scan_share')}
            onResult={(v) => {
              setScanning(false);
              handleSharePayload(v);
            }}
            onClose={() => setScanning(false)}
          />
        )}
      </>
    );
  }

  // 403 → partage absent/expiré. Le statut HTTP (errorStatus) est désormais la
  // source PRIMAIRE (point 3, exposé par useApi via ApiRequestError.status). On
  // conserve le parsing du message en REPLI pour les cas où le statut ne remonte
  // pas (variantes API DMP : NO_CONSENT « partage consenti », NOT_OWNER « propre
  // dossier », FORBIDDEN « accès refusé/interdit »).
  const msg = error?.toLowerCase() ?? '';
  const isForbidden =
    errorStatus === 403 ||
    (errorStatus === undefined &&
      (msg.includes('consent') ||
        msg.includes('partage') ||
        msg.includes('propre dossier') ||
        msg.includes('accès limité') ||
        msg.includes('refusé') ||
        msg.includes('interdit') ||
        msg.includes('forbidden') ||
        msg.includes('403')));

  return (
    <>
      <ProHeader title={t('pro.patient360')} />
      <main className="px-6 -mt-10 relative z-20 space-y-4 pb-6 lg:max-w-2xl lg:mx-auto">
        {/* La messagerie ne dépend pas du partage DMP : joignable dès qu'on a le patient. */}
        <div className="grid grid-cols-2 gap-2">
          <Link
            href={`/pro/messages?patient=${encodeURIComponent(patientId)}`}
            className="flex items-center justify-center gap-2 bg-indigo-600 text-white card-pagne pagne-focus px-4 py-2.5 font-display font-bold text-[0.875rem]"
          >
            <span aria-hidden>💬</span> {t('pro.message_patient')}
          </Link>
          {/* Pré-remplit le patient dans le formulaire d'ordonnance (point 6a). */}
          <Link
            href={`/pro/prescribe?patientId=${encodeURIComponent(patientId)}`}
            className="flex items-center justify-center gap-2 bg-white border border-indigo-600 text-indigo-700 card-pagne pagne-focus px-4 py-2.5 font-display font-bold text-[0.875rem]"
          >
            <span aria-hidden>℞</span> {t('pro.prescribe')}
          </Link>
          {/* Orienter vers un confrère : ne dépend pas non plus du partage DMP —
              seul le patientId est requis, et l'orientation n'ouvre aucun dossier. */}
          <Link
            href={`/pro/referrals?patientId=${encodeURIComponent(patientId)}`}
            className="col-span-2 flex items-center justify-center gap-2 bg-white border border-indigo-600 text-indigo-700 card-pagne pagne-focus px-4 py-2.5 font-display font-bold text-[0.875rem]"
          >
            <span aria-hidden>↗</span> {t('referrals.refer')}
          </Link>
        </div>

        {/* Prescription d'analyse (revue R4, 29/11/2026) : aucun écran n'appelait POST /lab/orders.
            Comme l'orientation, elle ne dépend pas du partage DMP ; le serveur exige médecin
            vérifié + relation de soin. Sans laboratoire désigné, la demande va au pool anonymisé. */}
        <LabOrderForm patientId={patientId} />

        {/* Partage requis (pas de jeton) OU refusé (jeton invalide/expiré) → saisie du jeton. */}
        {(!access || (!loading && error && isForbidden)) && (
          <CardPagne stitch="indigo" className="p-5">
            <p className="font-display font-extrabold text-[0.875rem] text-stone-800 text-center">
              {token ? t('pro.access_denied_title') : t('pro.need_token_title')}
            </p>
            <p className="text-[0.8125rem] text-stone-500 mt-2 text-center" role={access ? 'alert' : undefined}>
              {token ? t('pro.access_denied_desc') : direct ? t('pro.open_shared_none') : t('pro.need_token_desc')}
            </p>
            <Nkyinkyim className="my-4" />
            <input
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder={t('pro.paste_token')}
              aria-label={t('pro.paste_token')}
              autoComplete="off"
              className="w-full bg-white card-pagne border border-stone-300 px-3 py-2 text-base font-mono pagne-focus focus:outline-none focus:border-indigo-600"
            />
            <Button
              variant="indigo"
              full
              className="mt-3"
              onClick={() => {
                const value = tokenInput.trim();
                if (!value) return;
                shareTokenMemory.remember(ownerId, patientId, value);
                setToken(value);
                setTokenInput('');
              }}
            >
              {t('pro.apply_token')}
            </Button>
            {/* Dossier déjà partagé avec ce médecin : pas besoin de rescanner le QR. */}
            {!access && (
              <>
                <p className="text-[0.75rem] text-stone-400 my-3 text-center">{t('pro.open_shared_hint')}</p>
                <Button variant="outline" full onClick={() => setDirect(true)}>
                  {t('pro.open_shared')}
                </Button>
              </>
            )}
          </CardPagne>
        )}

        {access && loading && <SkeletonCards label={t('common.loading')} />}

        {access && !loading && error && !isForbidden && (
          <CardPagne stitch="indigo" className="p-5 text-center">
            <p className="font-display font-extrabold text-[0.875rem] text-stone-800">{t('common.empty')}</p>
            <p className="text-[0.8125rem] text-stone-500 mt-2">{t('pro.load_error')}</p>
            <Button variant="outline" className="mt-3" onClick={() => setReloadTick((n) => n + 1)}>
              {t('common.retry')}
            </Button>
          </CardPagne>
        )}

        {access && !loading && !error && (data?.length ?? 0) === 0 && <Empty label={t('pro.empty_dmp')} />}

        {access && !loading && !error && (data?.length ?? 0) > 0 && (
          <CardPagne stitch="indigo" className="p-4">
            <p className="font-display font-extrabold text-[0.8125rem] text-stone-700">{t('pro.dmp_records')}</p>
            <Nkyinkyim className="my-3" />
            <div className="space-y-3">
              {(data ?? []).map((r) => (
                <div key={r.id} className="flex gap-3">
                  <span className={`w-1.5 rounded-full ${BAR[r.type] ?? 'bg-stone-300'}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-display font-bold text-[0.875rem] text-stone-800">{r.title}</p>
                      <Badge variant="indigo">{t(`record.${r.type}`)}</Badge>
                    </div>
                    <p className="text-[0.75rem] text-stone-400">
                      {formatDate(r.createdAt, { dateStyle: 'medium' })}
                    </p>
                    {/* Contenu partagé, tel que saisi : ni interprété ni traduit. */}
                    {printableFields(r.data).map(([label, value], i) => (
                      <p key={i} className="text-[0.8125rem] text-stone-700 whitespace-pre-wrap break-words mt-1">
                        {label && <span className="font-bold">{label} : </span>}
                        {value}
                      </p>
                    ))}
                    {(r.documentCount ?? 0) > 0 && <SharedDocuments recordId={r.id} token={token || undefined} count={r.documentCount ?? 0} />}
                  </div>
                </div>
              ))}
            </div>
          </CardPagne>
        )}

        {/* Écriture d'une entrée : seulement avec un partage consenti actif (le
            serveur le revérifie). L'entrée rédigée n'entre pas dans la portée de
            lecture du médecin (L1) : elle n'apparaît pas forcément ci-dessus. */}
        {access && !loading && !error && patientId && <AddEntryForm patientId={patientId} onSaved={() => setReloadTick((n) => n + 1)} />}

        <ConsentNote />
      </main>
    </>
  );
}

const ENTRY_TYPES = ['DIAGNOSIS', 'ALLERGY', 'CHRONIC_DISEASE', 'OTHER'] as const;

function AddEntryForm({ patientId, onSaved }: { patientId: string; onSaved: () => void }) {
  const { t } = useLocale();
  const [type, setType] = useState<(typeof ENTRY_TYPES)[number]>('DIAGNOSIS');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (busy || !title.trim() || !note.trim()) return;
    setError(null);
    setBusy(true);
    setStatus('idle');
    try {
      await dmpApi.createForPatient(patientId, { type, title: title.trim(), note: note.trim() });
      setTitle('');
      setNote('');
      setStatus('saved');
      onSaved();
    } catch (e) {
      setError(apiErrorMessage(e, t('auth.error')));
      setStatus('error');
    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full bg-white card-pagne border border-stone-300 px-3 py-2 text-base pagne-focus focus:outline-none focus:border-indigo-600';
  return (
    <CardPagne stitch="indigo" className="p-4 space-y-2">
      <p className="font-display font-extrabold text-[0.8125rem] text-stone-700">{t('pro.add_entry')}</p>
      <select value={type} onChange={(e) => setType(e.target.value as (typeof ENTRY_TYPES)[number])} aria-label={t('pro.entry_type')} className={field}>
        {ENTRY_TYPES.map((ty) => <option key={ty} value={ty}>{t(`record.${ty}`)}</option>)}
      </select>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={t('pro.entry_title')} aria-label={t('pro.entry_title')} className={field} />
      <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={5000} rows={4} placeholder={t('pro.entry_note')} aria-label={t('pro.entry_note')} className={field} />
      <Button variant="indigo" full disabled={busy || !title.trim() || !note.trim()} onClick={() => void save()}>
        {t('pro.entry_save')}
      </Button>
      {status === 'saved' && <p className="text-[0.75rem] text-sante-700 font-bold" role="status">{t('pro.entry_saved')}</p>}
      {status === 'error' && <p className="text-[0.75rem] text-sos-600 font-bold" role="alert">{error ?? t('auth.error')}</p>}
    </CardPagne>
  );
}

// Pièces jointes d'une entrée partagée, en lecture seule : noms chargés à la demande
// (un appel par entrée seulement si le médecin l'ouvre).
function SharedDocuments({ recordId, token, count }: { recordId: string; token?: string; count: number }) {
  const { t } = useLocale();
  const [docs, setDocs] = useState<DmpDocument[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    if (busy || docs) return;
    setBusy(true);
    setError(null);
    try {
      setDocs((await dmpApi.recordForPatient(recordId, token)).documents);
    } catch (e) {
      setError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setBusy(false);
    }
  }

  // Téléchargement par lien créé puis cliqué : un `window.open` après un `await`
  // est bloqué par Safari iOS (hors geste utilisateur), sans aucune erreur.
  async function download(doc: DmpDocument) {
    setError(null);
    try {
      const url = URL.createObjectURL(await dmpApi.documentBlob(doc.id, token));
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(apiErrorMessage(e, t('auth.error')));
    }
  }

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => void load()}
        disabled={busy}
        aria-expanded={docs !== null}
        className="text-indigo-700 underline decoration-dotted underline-offset-4 text-[0.75rem] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
      >
        <span aria-hidden>📎</span> {t('dmpdoc.title')} ({count})
      </button>
      {docs && docs.length === 0 && <p className="text-[0.75rem] text-stone-400">{t('dmpdoc.empty')}</p>}
      {docs && docs.length > 0 && (
        <ul className="mt-1 space-y-0.5">
          {docs.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                onClick={() => void download(d)}
                className="text-left text-[0.75rem] text-indigo-700 underline decoration-dotted underline-offset-4 break-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                {d.filename}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-[0.75rem] text-sos-600 font-bold" role="alert">{error}</p>}
    </div>
  );
}

function LabOrderForm({ patientId }: { patientId: string }) {
  const { t } = useLocale();
  const [testType, setTestType] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const test = testType.trim();
    if (busy || test.length < 2) return;
    setBusy(true);
    setSent(false);
    setError(null);
    try {
      await labApi.order(patientId, test);
      setTestType('');
      setSent(true);
    } catch (e) {
      setError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full bg-white card-pagne border border-stone-300 px-3 py-2 text-base pagne-focus focus:outline-none focus:border-indigo-600';
  return (
    <CardPagne stitch="indigo" className="p-4 space-y-2">
      <p className="font-display font-extrabold text-[0.8125rem] text-stone-700"><span aria-hidden>🧪</span> {t('pro.lab_order_title')}</p>
      <input value={testType} onChange={(e) => setTestType(e.target.value)} maxLength={160} placeholder={t('pro.lab_order_test')} aria-label={t('pro.lab_order_test')} className={field} />
      <Button variant="indigo" full disabled={busy || testType.trim().length < 2} onClick={() => void submit()}>
        {t('pro.lab_order_submit')}
      </Button>
      {sent && <p className="text-[0.75rem] text-sante-700 font-bold" role="status">{t('pro.lab_order_sent')}</p>}
      {error && <p className="text-[0.75rem] text-sos-600 font-bold" role="alert">{error}</p>}
    </CardPagne>
  );
}

function ConsentNote() {
  const { t } = useLocale();
  return (
    <CardPagne className="p-4">
      <p className="font-display font-extrabold text-[0.8125rem] text-stone-700">{t('pro.access_section')}</p>
      <p className="text-[0.75rem] text-stone-500 mt-1">{t('pro.access_note')}</p>
    </CardPagne>
  );
}

function Patient360Route() {
  const params = useSearchParams();
  const router = useRouter();
  const ownerId = useAuth().user?.id ?? '';
  const patientId = params.get('patientId');
  const urlToken = params.get('token');
  const [, setAbsorbed] = useState(0);
  // Lien de partage ouvert directement (appareil photo, ancien lien) : le jeton
  // est repris en mémoire puis retiré de l'URL, sans entrée d'historique.
  useEffect(() => {
    if (!ownerId) return;
    const target = patientId ? `/pro/patient?patientId=${encodeURIComponent(patientId)}` : '/pro/patient';
    if (urlToken) {
      if (patientId) shareTokenMemory.remember(ownerId, patientId, urlToken);
      router.replace(target);
      return;
    }
    const hashToken = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (hashToken) {
      if (patientId) shareTokenMemory.remember(ownerId, patientId, hashToken);
      window.history.replaceState(window.history.state, '', target);
      setAbsorbed((n) => n + 1);
    }
  }, [ownerId, patientId, urlToken, router]);
  const initialToken = urlToken ?? (patientId ? shareTokenMemory.recall(ownerId, patientId) : '');
  // Next conserve la page lors d'une navigation entre deux liens de partage.
  // Repartir de la paire courante évite de présenter le jeton ou les saisies du
  // patient précédent, y compris au retour arrière ou à la suppression du lien.
  return <Patient360Inner key={JSON.stringify([patientId, initialToken])} patientId={patientId} initialToken={initialToken} ownerId={ownerId} />;
}

export default function Patient360Page() {
  return (
    <Suspense fallback={null}>
      <Patient360Route />
    </Suspense>
  );
}
