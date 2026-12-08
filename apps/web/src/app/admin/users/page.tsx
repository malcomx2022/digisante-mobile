'use client';

import { ROLES } from '@digisante/shared';
import { useEffect, useState } from 'react';

import { Badge, Button, CardPagne, ConfirmDialog } from '@/components/ui';
import { SpaceHeader } from '@/components/ui/SpaceHeader';
import { Empty, ErrorState, SkeletonCards } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { get, post } from '@/lib/api/client';
import { apiErrorMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/useApi';
import { cn } from '@/lib/cn';
import { formatDate } from '@/i18n/format';

interface User {
  id: string;
  phone: string;
  email?: string | null;
  role: string;
  status: string;
  lang?: string | null;
  createdAt: string;
  profile: { firstName: string; lastName: string } | null;
}
interface Paginated {
  data: User[];
  total: number;
  page: number;
  pageSize: number;
}

const PAGE_SIZE = 20;
// Statuts filtrables (même liste que le filtre serveur `status`).
const USER_STATUSES = ['ACTIVE', 'SUSPENDED', 'PENDING_KYC', 'PENDING_VERIFICATION'] as const;

// Couleur du badge de rôle (cohérent avec les thèmes par espace).
const ROLE_BADGE: Record<string, string> = {
  PATIENT: 'bg-sante-50 text-sante-700',
  MEDECIN: 'bg-indigo-50 text-indigo-600',
  PHARMACIE: 'bg-ocre-50 text-ocre-600',
  LABORATOIRE: 'bg-ocre-50 text-ocre-600',
  DIASPORA: 'bg-ocre-50 text-ocre-600',
  ADMIN: 'bg-stone-100 text-stone-600',
};

function fullName(u: User): string {
  return u.profile ? `${u.profile.firstName} ${u.profile.lastName}` : u.phone;
}
function initials(u: User): string {
  if (!u.profile) return u.phone.slice(-2);
  return `${u.profile.firstName[0] ?? ''}${u.profile.lastName[0] ?? ''}`.toUpperCase();
}

// D-25 (part 1) — Gestion des utilisateurs (SANS contenu médical, cf. §4).
// Desktop : table dense + panneau détail + pagination. Mobile : cartes.
export default function AdminUsers() {
  const { t } = useLocale();
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, setPending] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  // Filtres serveur (recherche debouncée + rôle + statut).
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [role, setRole] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q.trim()), 300); // réseaux 2G/rural
    return () => clearTimeout(id);
  }, [q]);
  // Un changement de filtre repart à la page 1.
  useEffect(() => setPage(1), [debouncedQ, role, status]);

  const { data, loading, error } = useApi<Paginated>(() => {
    const p = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (debouncedQ) p.set('q', debouncedQ);
    if (role) p.set('role', role);
    if (status) p.set('status', status);
    return get(`/admin/users?${p.toString()}`);
  }, [page, tick, debouncedQ, role, status]);

  const users = data?.data ?? [];
  const total = data?.total ?? 0;
  const selected = users.find((u) => u.id === selectedId) ?? null;
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const hasPrev = page > 1;
  const hasNext = page * PAGE_SIZE < total;

  // Action sensible (journalisée USER_SUSPEND) → confirmation via dialogue stylé.
  function toggle(u: User) {
    setActionError(null);
    setPending(u);
  }

  async function confirmPending() {
    if (!pending) return;
    const action = pending.status === 'SUSPENDED' ? 'activate' : 'suspend';
    setBusy(true);
    setActionError(null);
    try {
      await post(`/admin/users/${pending.id}/${action}`);
      setPending(null);
      setTick((x) => x + 1);
    } catch (e) {
      setActionError(apiErrorMessage(e, t('auth.error')));
      setPending(null);
    } finally {
      setBusy(false);
    }
  }

  function statusBadge(status: string) {
    return <Badge variant={status === 'SUSPENDED' ? 'eleve' : 'normal'}>{t(`admin.user_status.${status}`)}</Badge>;
  }

  function Pagination() {
    if (total <= PAGE_SIZE) return null;
    return (
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.6875rem] text-stone-400">{t('admin.results_range', { from, to, total })}</span>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={!hasPrev}
            className="card-pagne bg-white border border-stone-200 text-stone-600 text-[0.75rem] font-display font-bold px-4 py-2.5 disabled:opacity-40 pagne-focus"
          >
            <span aria-hidden="true">‹ </span>{t('admin.prev')}
          </button>
          <button
            type="button"
            onClick={() => setPage((p) => p + 1)}
            disabled={!hasNext}
            className="card-pagne bg-white border border-stone-200 text-stone-600 text-[0.75rem] font-display font-bold px-4 py-2.5 disabled:opacity-40 pagne-focus"
          >
            {t('admin.next')}<span aria-hidden="true"> ›</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <SpaceHeader title={t('admin.users')} headerClass="bg-indigo-950" wide />
      <main className="px-6 -mt-10 relative z-20 pb-6 lg:max-w-5xl lg:mx-auto lg:w-full space-y-3">
        {/* Filtres serveur : recherche + rôle + statut */}
        <CardPagne className="p-3 space-y-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('admin.search_users')}
            aria-label={t('admin.search_users')}
            className="w-full bg-white card-pagne border border-stone-300 px-3 py-2 font-body text-base pagne-focus focus:outline-none focus:border-indigo-600"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRole(null)}
              aria-pressed={role === null}
              className={cn('card-pagne pagne-focus px-2.5 py-1 text-[0.6875rem] font-display font-bold', role === null ? 'bg-indigo-600 text-white' : 'bg-creme-deep text-stone-600')}
            >
              {t('admin.all')}
            </button>
            {ROLES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r === role ? null : r)}
                aria-pressed={r === role}
                className={cn('card-pagne pagne-focus px-2.5 py-1 text-[0.6875rem] font-display font-bold', r === role ? 'bg-indigo-600 text-white' : 'bg-creme-deep text-stone-600')}
              >
                {t(`role.${r}`)}
              </button>
            ))}
            <select
              aria-label={t('admin.col_status')}
              value={status ?? ''}
              onChange={(e) => setStatus(e.target.value || null)}
              className="ml-auto card-pagne bg-white border border-stone-300 text-base font-display font-bold px-2 py-1 pagne-focus focus:outline-none focus:border-indigo-600"
            >
              <option value="">{t('admin.all_statuses')}</option>
              {USER_STATUSES.map((s) => (
                <option key={s} value={s}>{t(`admin.user_status.${s}`)}</option>
              ))}
            </select>
          </div>
        </CardPagne>

        <p className="text-[0.75rem] text-stone-400">{t('admin.no_medical')}</p>
        {loading && <SkeletonCards label={t('common.loading')} />}
        {error && <ErrorState label={t('auth.error')} />}
        {actionError && <p className="text-[0.75rem] text-sos-600 font-bold" role="alert">{actionError}</p>}
        {!loading && !error && total === 0 && <Empty label={t('common.empty')} />}

        {/* ── Mobile : cartes ── */}
        <div className="lg:hidden space-y-3">
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            {users.map((u) => (
              <CardPagne key={u.id} stitch={u.status === 'SUSPENDED' ? 'sos' : false} className="p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display font-bold text-[0.875rem] truncate">{fullName(u)}</p>
                  <p className="text-[0.75rem] text-stone-400 truncate">
                    {t(`role.${u.role}`)} · {u.phone}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {statusBadge(u.status)}
                  {/* Les administrateurs se gèrent depuis /admin/admins (le serveur refuse ici). */}
                  {u.role !== 'ADMIN' && (
                    <Button variant={u.status === 'SUSPENDED' ? 'sante' : 'sos'} className="text-[0.6875rem] px-2.5 py-1" onClick={() => toggle(u)}>
                      {u.status === 'SUSPENDED' ? t('admin.activate') : t('admin.suspend')}
                    </Button>
                  )}
                </div>
              </CardPagne>
            ))}
          </div>
          <Pagination />
        </div>

        {/* ── Desktop : table dense + panneau détail ── */}
        <div className="hidden lg:grid grid-cols-3 gap-5 items-start">
          <div className="col-span-2 bg-white card-pagne border border-stone-200 overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-creme">
                  {['admin.col_user', 'admin.col_role', 'admin.col_lang', 'admin.col_joined', 'admin.col_status'].map((k, i) => (
                    <th key={k} className={cn('text-left py-2.5 text-[0.625rem] font-extrabold text-stone-400 uppercase tracking-wide', i === 0 ? 'px-5' : 'px-3')}>
                      {t(k)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {users.map((u) => (
                  <tr
                    key={u.id}
                    onClick={() => setSelectedId(u.id)}
                    className={cn(
                      'cursor-pointer transition-colors',
                      selectedId === u.id ? 'bg-indigo-50/60' : u.status === 'SUSPENDED' ? 'bg-sos-50/40 hover:bg-sos-50/60' : 'hover:bg-creme',
                    )}
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className={cn('w-9 h-9 card-pagne flex items-center justify-center font-display font-extrabold text-[0.6875rem] rotate-1 shrink-0', ROLE_BADGE[u.role] ?? 'bg-stone-200 text-stone-600')}>
                          {initials(u)}
                        </div>
                        <div className="min-w-0">
                          {/* Sélection au clavier : la ligne seule n'est pas focalisable. */}
                          <button
                            type="button"
                            onClick={() => setSelectedId(u.id)}
                            aria-pressed={selectedId === u.id}
                            className="block max-w-full text-left font-bold text-[0.8125rem] text-stone-900 truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          >
                            {fullName(u)}
                          </button>
                          <p className="text-[0.625rem] text-stone-400 truncate">{u.phone}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className={cn('px-2 py-0.5 card-pagne text-[0.59375rem] font-extrabold whitespace-nowrap', ROLE_BADGE[u.role] ?? 'bg-stone-100 text-stone-500')}>{t(`role.${u.role}`)}</span>
                    </td>
                    <td className="px-3 py-3 text-[0.75rem] font-bold text-stone-700 whitespace-nowrap">
                      {u.lang ? <><span aria-hidden="true">🗣</span> {u.lang}</> : '—'}
                    </td>
                    <td className="px-3 py-3 text-[0.71875rem] text-stone-500 whitespace-nowrap">
                      {formatDate(u.createdAt, { dateStyle: 'medium' })}
                    </td>
                    <td className="px-3 py-3">{statusBadge(u.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-5 py-3 border-t border-stone-100 bg-creme">
              <Pagination />
            </div>
          </div>

          {/* Panneau détail (champs non-médicaux uniquement, §4). */}
          <aside className="space-y-4 lg:sticky lg:top-4">
            {selected ? (
              <>
                <CardPagne stitch="indigo" className="p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className={cn('w-12 h-12 card-pagne flex items-center justify-center font-display font-extrabold text-[0.9375rem] rotate-2 shrink-0', ROLE_BADGE[selected.role] ?? 'bg-stone-200 text-stone-600')}>
                      {initials(selected)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display font-extrabold text-[0.9375rem] text-stone-900 truncate">{fullName(selected)}</p>
                      <p className="text-[0.65625rem] text-stone-400">{t(`role.${selected.role}`)}</p>
                    </div>
                  </div>
                  <div className="space-y-1.5 text-[0.71875rem]">
                    <div className="flex justify-between gap-2"><span className="text-stone-400">{t('admin.phone')}</span><span className="font-bold text-stone-900 truncate">{selected.phone}</span></div>
                    {selected.email && <div className="flex justify-between gap-2"><span className="text-stone-400">{t('admin.email')}</span><span className="font-bold text-stone-900 truncate">{selected.email}</span></div>}
                    {selected.lang && <div className="flex justify-between gap-2"><span className="text-stone-400">{t('admin.col_lang')}</span><span className="font-bold text-stone-900">🗣 {selected.lang}</span></div>}
                    <div className="flex justify-between gap-2"><span className="text-stone-400">{t('admin.col_joined')}</span><span className="font-bold text-stone-900">{formatDate(selected.createdAt, { dateStyle: 'medium' })}</span></div>
                    <div className="flex justify-between gap-2 items-center"><span className="text-stone-400">{t('admin.col_status')}</span>{statusBadge(selected.status)}</div>
                  </div>
                </CardPagne>
                {selected.role !== 'ADMIN' && <CardPagne className="p-4">
                  <p className="font-display font-extrabold text-[0.8125rem] text-stone-900 mb-2.5">{t('admin.account_actions')}</p>
                  <Button
                    full
                    variant={selected.status === 'SUSPENDED' ? 'sante' : 'sos'}
                    className="text-[0.75rem] py-2.5"
                    onClick={() => toggle(selected)}
                  >
                    {selected.status === 'SUSPENDED' ? t('admin.activate') : t('admin.suspend')}
                  </Button>
                  <p className="text-[0.59375rem] text-stone-400 mt-2.5 leading-snug">
                    <span aria-hidden="true">⚠ </span>{t('admin.no_medical')}
                  </p>
                </CardPagne>}
              </>
            ) : (
              <CardPagne className="p-5">
                <p className="text-[0.8125rem] text-stone-400">{t('admin.detail_hint')}</p>
              </CardPagne>
            )}
          </aside>
        </div>
      </main>

      <ConfirmDialog
        open={!!pending}
        danger={pending?.status !== 'SUSPENDED'}
        busy={busy}
        title={pending && pending.status === 'SUSPENDED' ? t('admin.activate') : t('admin.suspend')}
        message={
          pending
            ? t(pending.status === 'SUSPENDED' ? 'admin.activate_confirm' : 'admin.suspend_confirm', { who: fullName(pending) })
            : ''
        }
        confirmLabel={pending && pending.status === 'SUSPENDED' ? t('admin.activate') : t('admin.suspend')}
        onConfirm={confirmPending}
        onCancel={() => setPending(null)}
      />
    </>
  );
}
