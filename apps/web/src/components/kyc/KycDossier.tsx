'use client';

import { KYC_DOCUMENT_TYPES } from '@digisante/shared';
import { useRef, useState } from 'react';

import { Badge, Button, CardPagne } from '@/components/ui';
import { ErrorState, Loading } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { ApiRequestError, get, getBlob, post } from '@/lib/api/client';
import { apiErrorMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/useApi';
import { fileToBase64 } from '@/lib/file';

interface Submission {
  id: string;
  status: string;
  documents: { id: string; type: string; verified: boolean; fileName?: string | null }[];
  /** Motif d'un refus (REJECTED). */
  rejectionReason?: string | null;
  /** Revues, la plus récente d'abord : la note d'une demande de correction s'affiche. */
  reviews?: { decision: string; notes: string | null }[];
  /** Habilitation courante du compte (badge `verifiedAt`), indépendante du dernier dossier. */
  accountVerified?: boolean;
}

// Extension d'après le type servi : le nom d'origine n'est pas toujours connu.
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const FILL: Record<string, string> = {
  NOT_SUBMITTED: 'w-1/4',
  UNDER_REVIEW: 'w-2/3',
  APPROVED: 'w-full',
  REJECTED: 'w-1/3',
  NEEDS_REVISION: 'w-1/2',
};

// Upload réel (P1) : ≤ 5 Mo, image/PDF — chiffré côté serveur (§4).
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

// Thème par espace (§5, jamais mélangés) : médecin indigo, pharmacie ocre.
const THEME = {
  indigo: { fill: 'fill-tisse-indigo', link: 'text-indigo-700', focus: 'focus:border-indigo-600', button: 'indigo' as const },
  ocre: { fill: 'fill-tisse-or', link: 'text-ocre-600', focus: 'focus:border-ocre-500', button: 'ocre' as const },
};

/**
 * Dossier KYC du compte courant (D-19), partagé médecin / pharmacie :
 * progression tissée + upload réel des pièces (chiffrées côté serveur, §4).
 * `docTypes` borne les pièces proposées au métier ; la revue reste admin.
 */
export function KycDossier({
  accent = 'indigo',
  docTypes = KYC_DOCUMENT_TYPES,
  requiredTypes,
}: {
  accent?: keyof typeof THEME;
  docTypes?: readonly string[];
  /** Pièces sans lesquelles le dossier ne peut pas être soumis (facultatif). */
  requiredTypes?: string[];
}) {
  const theme = THEME[accent];
  const { t } = useLocale();
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [docType, setDocType] = useState<string>(docTypes[0] ?? 'NATIONAL_ID');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { data, loading, error } = useApi<Submission>(async () => {
    try {
      return await get<Submission>('/kyc/me');
    } catch (e) {
      // Ne créer un dossier QUE si aucun n'existe (404) — surtout pas sur une
      // erreur réseau/serveur (5xx) qui créerait des dossiers fantômes / masquerait
      // l'incident. Toute autre erreur est propagée à l'état d'erreur de useApi.
      if (e instanceof ApiRequestError && e.status === 404) {
        return (await post<Submission>('/kyc')) as Submission;
      }
      throw e;
    }
  }, [tick]);

  // Le dossier n'est éditable qu'avant soumission (aligné sur le serveur).
  const editable = data ? ['NOT_SUBMITTED', 'NEEDS_REVISION'].includes(data.status) : false;
  const missingRequired = (requiredTypes ?? []).some((ty) => !data?.documents.some((d) => d.type === ty));

  async function upload(file: File) {
    if (busy) return;
    setUploadError(null);
    if (!ACCEPTED_MIMES.includes(file.type)) {
      setUploadError(t('kyc.bad_format'));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setUploadError(t('kyc.too_big'));
      return;
    }
    setBusy(true);
    try {
      const dataBase64 = await fileToBase64(file);
      await post('/kyc/documents', { type: docType, mimeType: file.type, fileName: file.name, dataBase64 });
      setTick((x) => x + 1);
    } catch (e) {
      setUploadError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  // Aperçu de sa propre pièce (blob authentifié — jamais d'URL publique, §4).
  async function view(docId: string, fileName?: string | null) {
    try {
      const blob = await getBlob(`/kyc/documents/${docId}/file`);
      const url = URL.createObjectURL(blob);
      // Lien créé puis cliqué : un `window.open` après un `await` est bloqué par
      // Safari iOS (hors geste utilisateur), sans aucune erreur.
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || `piece-${docId}.${EXT[blob.type] ?? 'bin'}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setUploadError(t('auth.error'));
    }
  }

  async function submit() {
    if (busy) return; // anti-double-clic
    setBusy(true);
    setUploadError(null);
    try {
      await post('/kyc/submit');
      setTick((x) => x + 1);
    } catch (e) {
      setUploadError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setBusy(false);
    }
  }

  // Nouveau dossier (revue K1, 29/11/2026) : après un refus, ou quand un dossier approuvé
  // avant la vérification des officines ne vaut plus habilitation. Le serveur crée un
  // dossier vierge (POST /kyc) que `GET /kyc/me` renvoie ensuite (le plus récent).
  async function reopen() {
    if (busy) return;
    setBusy(true);
    setUploadError(null);
    try {
      await post('/kyc');
      setTick((x) => x + 1);
    } catch (e) {
      setUploadError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
        {loading && <Loading label={t('common.loading')} />}
        {error && <ErrorState label={t('auth.error')} />}
        {!loading && !error && data && (
          <>
            <CardPagne className="p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="font-display font-extrabold text-[0.8125rem] text-stone-700">{t('pro.kyc_status')}</p>
                <Badge variant={data.status === 'APPROVED' ? 'normal' : 'eleve'}>{t(`kyc.status.${data.status}`)}</Badge>
              </div>
              {/* Progression tissée */}
              <div className="h-3 card-pagne bg-stone-200 overflow-hidden">
                <div className={`h-full ${theme.fill} ${FILL[data.status] ?? 'w-1/4'}`} />
              </div>
              <p className="text-[0.6875rem] text-stone-400 mt-2">{t('kyc.review_delay')}</p>
              {data.status === 'REJECTED' && data.rejectionReason && (
                <p className="text-[0.75rem] text-sos-600 font-bold mt-2">{t('kyc.reason', { reason: data.rejectionReason })}</p>
              )}
              {data.status === 'NEEDS_REVISION' && data.reviews?.[0]?.notes && (
                <p className="text-[0.75rem] text-ocre-600 font-bold mt-2">{t('kyc.reason', { reason: data.reviews[0].notes })}</p>
              )}
              {(data.status === 'REJECTED' || (data.status === 'APPROVED' && data.accountVerified === false)) && (
                <div className="mt-3 space-y-2">
                  {data.status === 'APPROVED' && <p className="text-[0.75rem] text-ocre-600 font-bold">{t('kyc.reopen_needed')}</p>}
                  <Button variant={theme.button} full onClick={() => void reopen()} disabled={busy}>
                    {t('kyc.reopen')}
                  </Button>
                </div>
              )}
            </CardPagne>

            <CardPagne className="p-4 space-y-2">
              {data.documents.length === 0 ? (
                <p className="text-[0.8125rem] text-stone-400">{t('kyc.no_docs')}</p>
              ) : (
                data.documents.map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-2 text-[0.8125rem] border-b border-dashed border-stone-200 py-1.5">
                    <span className="min-w-0 truncate">{t(`kyc.doc.${d.type}`)}</span>
                    <span className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => view(d.id, d.fileName)}
                        className={`text-[0.75rem] ${theme.link} font-display font-bold underline decoration-dotted underline-offset-4`}
                      >
                        {t('kyc.view')}
                      </button>
                      <span aria-label={d.verified ? t('kyc.doc_verified') : t('kyc.doc_pending')}>
                        <span aria-hidden="true">{d.verified ? '✓' : '⏳'}</span>
                      </span>
                    </span>
                  </div>
                ))
              )}

              {editable && (
                <div className="pt-2 space-y-2">
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    aria-label={t('kyc.doc_type')}
                    className={`w-full bg-white card-pagne border border-stone-300 px-3 py-2 text-base pagne-focus focus:outline-none ${theme.focus}`}
                  >
                    {docTypes.map((ty) => (
                      <option key={ty} value={ty}>{t(`kyc.doc.${ty}`)}</option>
                    ))}
                  </select>
                  <input
                    ref={fileRef}
                    type="file"
                    accept={ACCEPTED_MIMES.join(',')}
                    aria-label={t('pro.kyc_add_doc')}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload(f);
                    }}
                    className="hidden"
                  />
                  <Button variant="outline" className="w-full text-[0.8125rem]" onClick={() => fileRef.current?.click()} disabled={busy}>
                    {busy ? t('kyc.uploading') : `+ ${t('pro.kyc_add_doc')}`}
                  </Button>
                  <p className="text-[0.6875rem] text-stone-400">{t('kyc.upload_hint')}</p>
                </div>
              )}
              {uploadError && <p className="text-[0.75rem] text-sos-600 font-bold">{uploadError}</p>}
            </CardPagne>

            <Button variant={theme.button} full onClick={submit} disabled={busy || data.documents.length === 0 || !editable || missingRequired}>
              {t('pro.kyc_submit')}
            </Button>
          </>
        )}
    </>
  );
}
