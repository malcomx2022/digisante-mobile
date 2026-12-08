'use client';

import { PAYMENT_STATUSES } from '@digisante/shared';
import { useState } from 'react';

import { Button, CardPagne, ConfirmDialog } from '@/components/ui';
import { SpaceHeader } from '@/components/ui/SpaceHeader';
import { ErrorState, SkeletonCards } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { adminsApi } from '@/lib/api/admins';
import { apiErrorMessage } from '@/lib/api/errors';
import { financeApi, type AdminPayment, type FinanceOverview, type WebhookEntry } from '@/lib/api/finance';
import { useApi } from '@/lib/api/useApi';
import { cn } from '@/lib/cn';
import FinanceOperations from '@/components/admin/FinanceOperations';
import { formatDateTime, formatNumber } from '@/i18n/format';

function xof(v: string | number): string {
  return formatNumber(v);
}
function dt(s: string): string {
  return formatDateTime(s, { dateStyle: 'short', timeStyle: 'short' });
}

// D-25e — Finances (back-office) : volumes paiements, réconciliation, wallets,
// journal webhooks et opérations manuelles L7. Modifications §5 revues/testées.
export default function AdminFinance() {
  const { t } = useLocale();
  const [tick, setTick] = useState(0);
  const ov = useApi<FinanceOverview>(() => financeApi.overview(30), [tick]);
  const wh = useApi<{ data: WebhookEntry[]; total: number }>(() => financeApi.webhooks(1, 20), []);
  const me = useApi(() => adminsApi.me(), []);
  // Liste des paiements TOUS statuts (C6) : un paiement remboursé reste retrouvable.
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [paymentsPage, setPaymentsPage] = useState(1);
  const pays = useApi(() => financeApi.payments(statusFilter || null, paymentsPage, 10), [statusFilter, paymentsPage, tick]);
  const canRefund = me.data?.scopes?.includes('finance:write') ?? false;
  const data = ov.data;

  const [target, setTarget] = useState<AdminPayment | null>(null);
  const [allowNegative, setAllowNegative] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function doRefund() {
    if (!target) return;
    setBusy(true);
    setErr(null);
    try {
      await financeApi.refund(target.id, target.type === 'WALLET_TOPUP' && allowNegative);
      setTarget(null);
      setAllowNegative(false);
      setTick((x) => x + 1);
    } catch (e) {
      // Refus métier (ex. paiement déjà réservé) affiché tel quel ; générique en repli.
      setErr(apiErrorMessage(e, t('auth.error')));
    } finally {
      setBusy(false);
    }
  }

  const totalVolume = data?.payments.byStatus.reduce((a, b) => a + Number(b.volume), 0) ?? 0;
  const completed = data?.payments.byStatus.find((b) => b.status === 'COMPLETED');

  // [valeur, libellé, accent]
  const kpis: [string | number, string, string][] = [
    [xof(totalVolume), t('finance.kpi_volume'), 'text-terre-600'],
    [xof(completed?.volume ?? 0), t('finance.kpi_completed'), 'text-sante-700'],
    [data?.reconciliation.backlog ?? 0, t('finance.kpi_backlog'), 'text-ocre-500'],
    [xof(data?.wallets.totalBalance ?? 0), t('finance.kpi_wallets'), 'text-indigo-700'],
  ];

  return (
    <>
      <SpaceHeader title={t('admin.finance')} subtitle={t('finance.subtitle')} headerClass="bg-indigo-950" wide />
      <main className="px-6 -mt-10 relative z-20 pb-6 lg:max-w-5xl lg:mx-auto lg:w-full space-y-5">
        <FinanceOperations canWrite={Boolean(canRefund)} tick={tick} refresh={() => setTick((x) => x + 1)} />
        {ov.error && <ErrorState label={t('auth.error')} />}
        {ov.loading && !data && <SkeletonCards count={4} label={t('common.loading')} />}

        {data && (
          <>
            {/* KPI */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
              {kpis.map(([val, label, accent], i) => (
                <CardPagne key={i} stitch={i === 0 ? 'indigo' : false} className={cn('p-4', i % 2 ? 'lg:rotate-0 -rotate-1' : 'lg:rotate-0 rotate-1')}>
                  <p className="text-[0.625rem] text-stone-400 font-extrabold uppercase tracking-wide mb-1">{label}</p>
                  <p className={cn('font-display font-extrabold text-2xl lg:text-[1.625rem] leading-none', accent)}>{val}</p>
                </CardPagne>
              ))}
            </div>
            <p className="text-[0.6875rem] text-stone-400 -mt-2">{t('finance.period', { days: String(data.periodDays) })} · {data.currency}</p>

            {/* Répartition par statut & méthode */}
            <div className="lg:grid lg:grid-cols-2 lg:gap-5 space-y-5 lg:space-y-0">
              <Breakdown
                title={t('finance.by_status')}
                rows={data.payments.byStatus.map((b) => ({ label: b.status ?? '—', count: b.count, volume: b.volume }))}
                t={t}
              />
              <Breakdown
                title={t('finance.by_method')}
                rows={data.payments.byMethod.map((b) => ({ label: b.method ?? '—', count: b.count, volume: b.volume }))}
                t={t}
              />
            </div>

            {/* File de réconciliation */}
            <section>
              <h2 className="font-display font-extrabold text-[0.875rem] text-stone-700 mb-2">
                {t('finance.reconciliation')} {data.reconciliation.backlog ? `(${data.reconciliation.backlog})` : ''}
              </h2>
              {data.reconciliation.oldest.length === 0 ? (
                <p className="text-[0.8125rem] text-sante-700 font-bold"><span aria-hidden="true">✓ </span>{t('finance.recon_clear')}</p>
              ) : (
                <CardPagne stitch="sos" className="p-0 overflow-hidden">
                  <ul className="divide-y divide-stone-100">
                    {data.reconciliation.oldest.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[0.75rem]">
                        <span className="font-mono text-stone-500 truncate">{r.fedapayId ?? r.id}</span>
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <span className="px-2 py-0.5 card-pagne bg-ocre-50 text-ocre-600 text-[0.59375rem] font-extrabold">{r.method}</span>
                          <span className="font-bold text-stone-900">{xof(r.amount)}</span>
                          <span className="text-stone-400">{dt(r.createdAt)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardPagne>
              )}
            </section>

            {/* Wallets diaspora */}
            <section>
              <h2 className="font-display font-extrabold text-[0.875rem] text-stone-700 mb-2">{t('finance.wallets')}</h2>
              <div className="grid grid-cols-3 gap-3 mb-3">
                <Mini label={t('finance.wallet_total')} value={xof(data.wallets.totalBalance)} />
                <Mini label={t('finance.wallet_count')} value={data.wallets.count} />
                <Mini label={t('finance.wallet_active')} value={data.wallets.active} />
              </div>
              {data.wallets.recentMovements.length > 0 && (
                <CardPagne className="p-0 overflow-hidden">
                  <ul className="divide-y divide-stone-100">
                    {data.wallets.recentMovements.map((mv) => (
                      <li key={mv.id} className="flex items-center justify-between gap-2 px-4 py-2 text-[0.75rem]">
                        <span className="px-2 py-0.5 card-pagne bg-indigo-50 text-indigo-600 text-[0.59375rem] font-extrabold">{mv.type}</span>
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <span className="font-bold text-stone-900">{xof(mv.amount)}</span>
                          <span className="text-stone-400">{dt(mv.createdAt)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardPagne>
              )}
            </section>

            {/* Paiements — TOUS statuts, filtrables (recette L10 C6) ; remboursement
                (finance:write) proposé seulement sur un paiement COMPLETED. */}
            <section aria-label={t('admin.finance')}>
              <div className="flex items-center justify-end gap-2 mb-2">
                <label className="flex items-center gap-2 text-[0.75rem] text-stone-500">
                  <span>{t('admin.col_status')}</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => { setStatusFilter(e.target.value); setPaymentsPage(1); }}
                    className="bg-white card-pagne border border-stone-300 px-2 py-1 text-base pagne-focus focus:outline-none focus:border-indigo-600"
                  >
                    <option value="">{t('admin.all_statuses')}</option>
                    {PAYMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>{t(`subscriptions.payment_${s.toLowerCase()}`)}</option>
                    ))}
                  </select>
                </label>
              </div>
              {pays.loading && !pays.data && <SkeletonCards count={2} label={t('common.loading')} />}
              {pays.error && <ErrorState label={t('common.load_error')} />}
              {pays.data && pays.data.data.length === 0 && <p className="text-[0.8125rem] text-stone-400">{t('common.empty')}</p>}
              {pays.data && pays.data.data.length > 0 && (
                <CardPagne className="p-0 overflow-hidden">
                  <ul className="divide-y divide-stone-100">
                    {pays.data.data.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[0.75rem]" data-payment-status={p.status}>
                        <span className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 card-pagne bg-indigo-50 text-indigo-600 text-[0.59375rem] font-extrabold">{p.type}</span>
                          <span className={cn('px-2 py-0.5 card-pagne text-[0.59375rem] font-extrabold', p.status === 'COMPLETED' ? 'bg-sante-50 text-sante-700' : p.status === 'REFUNDED' ? 'bg-stone-100 text-stone-600' : 'bg-ocre-50 text-ocre-600')}>
                            {t(`subscriptions.payment_${p.status.toLowerCase()}`)}
                          </span>
                          <span className="text-stone-400">{p.method}</span>
                          <span className="font-bold text-stone-900">{xof(p.amount)}</span>
                          <span className="font-mono text-stone-500 break-all">{t('subscriptions.reference', { id: p.id })}</span>
                          {p.fedapayId && <span className="font-mono text-stone-400 break-all">{t('finance_ops.provider', { id: p.fedapayId })}</span>}
                        </span>
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <span className="text-stone-400">{dt(p.createdAt)}</span>
                          {canRefund && p.status === 'COMPLETED' && (
                            <Button variant="sos" className="text-[0.6875rem] px-2.5 py-1" onClick={() => { setErr(null); setAllowNegative(false); setTarget(p); }}>
                              {t('finance.refund')}
                            </Button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardPagne>
              )}
              {pays.data && pays.data.total > 10 && (
                <div className="flex gap-2 mt-2">
                  <Button variant="outline" className="text-[0.75rem] px-3 py-1.5" disabled={paymentsPage === 1} onClick={() => setPaymentsPage((n) => n - 1)}>{t('finance_ops.previous')}</Button>
                  <Button variant="outline" className="text-[0.75rem] px-3 py-1.5" disabled={paymentsPage * 10 >= pays.data.total} onClick={() => setPaymentsPage((n) => n + 1)}>{t('finance_ops.next')}</Button>
                </div>
              )}
            </section>

            {/* Journal des webhooks FedaPay (dérivé de l'audit) */}
            <section>
              <h2 className="font-display font-extrabold text-[0.875rem] text-stone-700 mb-2">{t('finance.webhooks')}</h2>
              {wh.loading && !wh.data && <SkeletonCards count={2} label={t('common.loading')} />}
              {wh.error && <ErrorState label={t('common.load_error')} />}
              {wh.data && wh.data.data.length === 0 && <p className="text-[0.8125rem] text-stone-400">{t('common.empty')}</p>}
              {wh.data && wh.data.data.length > 0 && (
                <CardPagne className="p-0 overflow-hidden">
                  <ul className="divide-y divide-stone-100">
                    {wh.data.data.map((w) => (
                      <li key={w.id} className="flex items-center justify-between gap-2 px-4 py-2 text-[0.71875rem]">
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={cn(
                              'px-2 py-0.5 card-pagne text-[0.59375rem] font-extrabold',
                              w.outcome === 'rejected' ? 'bg-sos-50 text-sos-600' : 'bg-sante-50 text-sante-700',
                            )}
                          >
                            {w.outcome === 'rejected' ? t('finance.wh_rejected') : t('finance.wh_accepted')}
                          </span>
                          {w.source && <span className="text-stone-400">{w.source}</span>}
                          {w.fedapayId && <span className="font-mono text-stone-500 truncate">{w.fedapayId}</span>}
                        </span>
                        <span className="text-stone-400 whitespace-nowrap">{dt(w.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                </CardPagne>
              )}
            </section>
          </>
        )}
      </main>

      <ConfirmDialog
        open={target !== null}
        busy={busy}
        danger
        title={t('finance.refund')}
        message={target ? t('finance.refund_confirm', { amount: xof(target.amount) }) : ''}
        confirmLabel={t('finance.refund')}
        onConfirm={doRefund}
        onCancel={() => { setTarget(null); setAllowNegative(false); setErr(null); }}
      >
        {target?.type === 'WALLET_TOPUP' && (
          // Annuler une recharge déjà dépensée rend le solde négatif : choix explicite (revue 06/12).
          <label className="flex items-start gap-2 text-[0.875rem] text-stone-700">
            <input
              type="checkbox"
              checked={allowNegative}
              onChange={(e) => setAllowNegative(e.target.checked)}
              className="mt-1 h-4 w-4"
            />
            <span>{t('finance.refund_allow_negative')}</span>
          </label>
        )}
        {err && <p className="mt-2 text-[0.75rem] text-sos-600 font-bold" role="alert">{err}</p>}
      </ConfirmDialog>
    </>
  );
}

function Mini({ label, value }: { label: string; value: string | number }) {
  return (
    <CardPagne className="p-3">
      <p className="text-[0.5625rem] text-stone-400 font-extrabold uppercase tracking-wide mb-1">{label}</p>
      <p className="font-display font-extrabold text-[1.125rem] text-stone-900 leading-none">{value}</p>
    </CardPagne>
  );
}

function Breakdown({
  title,
  rows,
  t,
}: {
  title: string;
  rows: { label: string; count: number; volume: string | number }[];
  t: (k: string) => string;
}) {
  return (
    <section>
      <h2 className="font-display font-extrabold text-[0.875rem] text-stone-700 mb-2">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-[0.8125rem] text-stone-400">{t('common.empty')}</p>
      ) : (
        <CardPagne className="p-0 overflow-hidden">
          <ul className="divide-y divide-stone-100">
            {rows.map((r) => (
              <li key={r.label} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[0.8125rem]">
                <span className="font-bold text-stone-700">{r.label}</span>
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <span className="text-stone-400">{r.count}</span>
                  <span className="font-display font-extrabold text-stone-900">{xof(r.volume)}</span>
                </span>
              </li>
            ))}
          </ul>
        </CardPagne>
      )}
    </section>
  );
}
