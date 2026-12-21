'use client';

import { useState } from 'react';
import Link from 'next/link';

import { PatientHeader } from '@/components/patient/PatientHeader';
import { Badge, Button, CardPagne } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Empty, ErrorState, SkeletonCards } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { appointmentsApi, type PatientAppointment } from '@/lib/api/appointments';
import { post, postNow } from '@/lib/api/client';
import { apiErrorMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/useApi';
import { paymentOutcome, paymentStatusView, type PaymentTone } from '@/lib/payments';
import { PaymentReceipt } from '@/components/ui/PaymentReceipt';
import { formatDateTime, formatNumber } from '@/i18n/format';

// Moyens de paiement d'une consultation (le montant est imposé par le serveur = tarif médecin).
//
// « Wallet » RÉTABLI au lot 8 (19/08/2026) : `payments.initiate` débite désormais
// réellement le portefeuille (débit atomique + `Payment` COMPLETED dans la MÊME
// transaction). Il avait été retiré le 18/08 parce qu'il n'ouvrait qu'un checkout
// FedaPay sans jamais toucher au solde — et verrouillait le RDV au passage.
const PAY_METHODS: { method: string; label: string; cls: string }[] = [
  { method: 'MTN_MOMO', label: 'MTN MoMo', cls: 'bg-sante-600 text-white' },
  { method: 'MOOV_MONEY', label: 'Moov Money', cls: 'bg-indigo-600 text-white' },
  { method: 'WALLET', label: 'Wallet 🇫🇷', cls: 'bg-ocre-400 text-stone-900' },
];

// Présentation de l'état du paiement (C1) : la couleur double le texte, jamais seule.
const PAYMENT_TONE: Record<PaymentTone, { cls: string; icon: string }> = {
  ok: { cls: 'text-sante-700', icon: '✓' },
  wait: { cls: 'text-ocre-600', icon: '⏳' },
  off: { cls: 'text-stone-600', icon: '↩' },
  error: { cls: 'text-sos-600', icon: '✕' },
};

// Mes rendez-vous — liste (à venir / passés), annulation, rejoindre la téléconsult.
export default function AppointmentsPage() {
  const { t } = useLocale();
  const [tick, setTick] = useState(0);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  // Paiement de consultation (montant imposé serveur) : sélecteur de moyen + états.
  const [payOpen, setPayOpen] = useState<string | null>(null);
  const [payBusy, setPayBusy] = useState<string | null>(null);
  const [paidLocal, setPaidLocal] = useState<Set<string>>(new Set());
  const [queuedLocal, setQueuedLocal] = useState<Set<string>>(new Set());
  const [payError, setPayError] = useState<Set<string>>(new Set());
  const [payErrorMsg, setPayErrorMsg] = useState<Record<string, string>>({});
  // Abandon d'un paiement resté en attente (page de paiement fermée sans payer).
  const [abandoning, setAbandoning] = useState<string | null>(null);
  const [abandonBusy, setAbandonBusy] = useState(false);
  const [abandonError, setAbandonError] = useState<string | null>(null);
  const { data, loading, error } = useApi<PatientAppointment[]>(() => appointmentsApi.listMine(), [tick]);

  // Le montant N'EST PAS envoyé : le serveur impose le tarif du médecin du RDV (§5).
  async function pay(id: string, method: string) {
    if (payBusy) return;
    setPayBusy(id);
    setPayError((s) => {
      const n = new Set(s);
      n.delete(id);
      return n;
    });
    try {
      const res = await post<{ paymentUrl: string | null }>('/payments', {
        type: 'CONSULTATION',
        method,
        appointmentId: id,
      });
      const outcome = paymentOutcome(res);
      if (outcome.kind === 'queued') {
        setQueuedLocal((s) => new Set(s).add(id));
        return;
      }
      // Mobile Money / carte : le paiement n'est PAS acquis ici, il l'est sur la
      // page hébergée FedaPay, puis confirmé par webhook. Rediriger est l'étape
      // qui manquait : sans elle le patient voyait « payé » alors que sa
      // transaction restait PENDING et qu'il n'avait jamais rien réglé.
      if (outcome.kind === 'redirect') {
        window.location.href = outcome.url;
        return;
      }
      // Portefeuille : débité côté serveur, paiement terminal immédiatement.
      setPaidLocal((s) => new Set(s).add(id));
      setPayOpen(null);
    } catch (e) {
      // Refus métier (solde insuffisant…) : message de l'API plutôt qu'un « échec » opaque.
      setPayErrorMsg((s) => ({ ...s, [id]: apiErrorMessage(e, t('appt.pay_error')) }));
      setPayError((s) => new Set(s).add(id));
    } finally {
      setPayBusy(null);
    }
  }

  // Le serveur interroge FedaPay avant d'abandonner : un paiement déjà réglé est confirmé,
  // jamais abandonné. Dans tous les cas la liste est relue pour afficher l'état réel.
  async function confirmAbandon(paymentId: string) {
    if (abandonBusy) return;
    setAbandonBusy(true);
    setAbandonError(null);
    try {
      await postNow<{ status: string; abandoned: boolean }>(`/payments/${paymentId}/abandon`);
      setAbandoning(null);
      setTick((n) => n + 1);
    } catch (e) {
      setAbandonError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setAbandonBusy(false);
    }
  }

  async function confirmCancel(id: string) {
    if (cancelBusy) return;
    setCancelBusy(true);
    setCancelError(null);
    try {
      await appointmentsApi.cancel(id, reason.trim() || t('appt.cancel_default'));
      setCancelling(null);
      setReason('');
      setTick((n) => n + 1);
    } catch (e) {
      // L'annulation a échoué : on garde le formulaire ouvert avec un message visible.
      setCancelError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setCancelBusy(false);
    }
  }

  const all = data ?? [];
  const now = Date.now();
  const upcoming = all
    .filter((a) => new Date(a.scheduledAt).getTime() > now && !['CANCELLED', 'COMPLETED'].includes(a.status))
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
  const past = all
    .filter((a) => !upcoming.includes(a))
    .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());

  const card = (a: PatientAppointment) => {
    const future = new Date(a.scheduledAt).getTime() > now;
    const cancellable = future && (a.status === 'PENDING' || a.status === 'CONFIRMED');
    const joinable = a.status === 'CONFIRMED' && a.type === 'TELECONSULTATION' && a.consultationId;
    // Un paiement en cours ou abouti verrouille le RDV côté serveur : afficher son état plutôt
    // qu'un bouton voué à l'échec. Un paiement FAILED/CANCELLED est détaché du RDV par le serveur
    // (29/11/2026) : l'état reste affiché ET le RDV redevient payable.
    const payment = paymentStatusView(paidLocal.has(a.id) ? null : a.paymentStatus, paidLocal.has(a.id));
    const retryable = !paidLocal.has(a.id) && ['FAILED', 'CANCELLED'].includes(a.paymentStatus ?? '');
    const payable = (!payment || retryable) && (a.status === 'PENDING' || a.status === 'CONFIRMED');
    return (
      <CardPagne key={a.id} className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="font-display font-bold text-[0.9375rem] text-stone-800 truncate">{a.doctorName}</p>
            <p className="text-[0.75rem] text-stone-500">{a.speciality}</p>
            <p className="text-[0.75rem] text-stone-400 mt-0.5">
              {formatDateTime(a.scheduledAt, { dateStyle: 'medium', timeStyle: 'short' })}
              {a.type === 'TELECONSULTATION' ? ` · ${t('booking.type_teleconsult')}` : ` · ${t('booking.type_physical')}`}
            </p>
          </div>
          <Badge variant={a.status === 'CONFIRMED' ? 'normal' : a.status === 'CANCELLED' ? 'eleve' : 'priorite'}>
            {t(`appt.status.${a.status}`)}
          </Badge>
        </div>

        {(cancellable || joinable) && (
          <div className="mt-3 flex items-center gap-2">
            {joinable && (
              <Link href={`/patient/teleconsult?id=${a.consultationId}${a.doctorId ? `&doctor=${encodeURIComponent(a.doctorId)}` : ''}`} className="card-pagne pagne-focus bg-sante-600 text-white font-display font-extrabold text-[0.75rem] px-3 py-1.5">
                {t('home.join')}
              </Link>
            )}
            {cancellable && cancelling !== a.id && (
              <button type="button" onClick={() => { setCancelling(a.id); setReason(''); setCancelError(null); }} className="card-pagne bg-sos-50 text-sos-700 font-display font-extrabold text-[0.75rem] px-3 py-1.5 pagne-focus">
                {t('appt.cancel')}
              </button>
            )}
          </div>
        )}

        {cancelling === a.id && (
          <div className="mt-3">
            <div className="flex items-center gap-2">
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('appt.reason')}
                aria-label={t('appt.reason')}
                maxLength={500}
                className="flex-1 bg-white card-pagne border border-stone-300 px-3 py-2 text-base pagne-focus focus:outline-none focus:border-sos-600"
              />
              <Button variant="sos" className="text-[0.75rem] px-3 py-2" disabled={cancelBusy} onClick={() => confirmCancel(a.id)}>
                {t('appt.confirm_cancel')}
              </Button>
            </div>
            {/* L'annulation par le patient ne rembourse rien côté serveur (seule celle du médecin le fait). */}
            {(paidLocal.has(a.id) || a.paymentStatus === 'COMPLETED') && (
              <p className="text-ocre-600 font-bold text-[0.75rem] mt-2" role="note">
                <span aria-hidden="true">⚠️</span> {t('appt.pay_cancel_no_refund')}
              </p>
            )}
            {cancelError && <p className="text-sos-600 font-bold text-[0.75rem] mt-2" role="alert">{cancelError}</p>}
          </div>
        )}

        {/* Paiement de la consultation — montant imposé par le serveur (tarif du médecin). */}
        {a.paymentId && ['COMPLETED', 'REFUNDED'].includes(a.paymentStatus ?? '') && <PaymentReceipt paymentId={a.paymentId} />}
        {payment && (
          <p className={`mt-3 text-[0.75rem] font-bold ${PAYMENT_TONE[payment.tone].cls}`} data-payment-status={a.paymentStatus ?? 'COMPLETED'}>
            <span aria-hidden="true">{PAYMENT_TONE[payment.tone].icon}</span> {t(payment.key)}
          </p>
        )}
        {a.paymentId && !paidLocal.has(a.id) && ['PENDING', 'PROCESSING'].includes(a.paymentStatus ?? '') && (
          <button
            type="button"
            onClick={() => { setAbandoning(a.paymentId); setAbandonError(null); }}
            className="mt-2 card-pagne pagne-focus bg-white border border-stone-300 text-stone-700 font-display font-extrabold text-[0.75rem] px-3 py-1.5"
          >
            {t('appt.pay_abandon')}
          </button>
        )}
        {payment && !retryable ? null : queuedLocal.has(a.id) ? (
          <p className="mt-3 text-[0.75rem] text-ocre-600 font-bold"><span aria-hidden="true">⏳</span> {t('prescriptions.payment_queued')}</p>
        ) : payable ? (
          payOpen === a.id ? (
            <div className="mt-3">
              <div className="grid grid-cols-3 gap-2">
                {PAY_METHODS.map((m) => (
                  <button
                    key={m.method}
                    type="button"
                    onClick={() => pay(a.id, m.method)}
                    disabled={payBusy === a.id}
                    className={`card-pagne pagne-focus ${m.cls} font-display font-bold text-[0.6875rem] py-2 px-1 disabled:opacity-50`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {payError.has(a.id) && (
                <p className="mt-2 text-[0.75rem] text-sos-600 font-bold" role="alert">
                  {payErrorMsg[a.id] ?? t('appt.pay_error')}
                </p>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => { setPayOpen(a.id); setPayError((s) => { const n = new Set(s); n.delete(a.id); return n; }); }}
              className="mt-3 card-pagne pagne-focus bg-sante-600 text-white font-display font-extrabold text-[0.75rem] px-3 py-1.5"
            >
              {t('appt.pay')} · {formatNumber(a.fee)} {t('common.fcfa')}
            </button>
          )
        ) : null}
      </CardPagne>
    );
  };

  return (
    <>
      <ConfirmDialog
        open={abandoning !== null}
        title={t('appt.pay_abandon')}
        message={t('appt.pay_abandon_confirm')}
        confirmLabel={t('appt.pay_abandon')}
        busy={abandonBusy}
        onConfirm={() => { if (abandoning) void confirmAbandon(abandoning); }}
        onCancel={() => { if (!abandonBusy) { setAbandoning(null); setAbandonError(null); } }}
      >
        {abandonError && <p className="text-sos-600 font-bold text-[0.75rem]" role="alert">{abandonError}</p>}
      </ConfirmDialog>
      <PatientHeader title={t('appt.title')} wide />
      <main className="px-6 -mt-10 relative z-20 space-y-3 pb-6">
        {loading && <SkeletonCards label={t('common.loading')} />}
        {error && <ErrorState label={t('auth.error')} />}
        {!loading && !error && all.length === 0 && <Empty label={t('appt.empty')} />}

        {upcoming.length > 0 && (
          <>
            <p className="first:pt-12 font-display font-extrabold text-[0.8125rem] text-stone-700">{t('appt.upcoming')}</p>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">{upcoming.map(card)}</div>
          </>
        )}
        {past.length > 0 && (
          <>
            <p className="font-display font-extrabold text-[0.8125rem] text-stone-700 pt-2 first:pt-12">{t('appt.past')}</p>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">{past.map(card)}</div>
          </>
        )}
      </main>
    </>
  );
}
