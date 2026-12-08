'use client';

import { useEffect, useState } from 'react';

import { PatientHeader } from '@/components/patient/PatientHeader';
import { Button, CardPagne } from '@/components/ui';
import { Empty, ErrorState, SkeletonCards } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { get, post } from '@/lib/api/client';
import { useApi } from '@/lib/api/useApi';
import { formatDateTime } from '@/i18n/format';

interface Reminder {
  id: string;
  title: string;
  body: string;
  status: string;
  scheduledAt: string | null;
  readAt?: string | null;
}

// D-09 — Rappels de traitement (observance).
export default function RemindersPage() {
  const { t } = useLocale();
  const { data, loading, error } = useApi<Reminder[]>(() => get('/reminders'), []);
  const [taken, setTaken] = useState<Set<string>>(new Set());

  // « Pris » persiste côté serveur (notification lue) : le reprendre au chargement.
  useEffect(() => {
    if (!data) return;
    const read = data.filter((r) => r.status === 'READ' || r.readAt).map((r) => r.id);
    if (read.length > 0) setTaken((s) => new Set([...s, ...read]));
  }, [data]);

  // Plus récents d'abord (l'API trie par échéance croissante).
  const sorted = [...(data ?? [])].sort(
    (a, b) => new Date(b.scheduledAt ?? 0).getTime() - new Date(a.scheduledAt ?? 0).getTime(),
  );

  async function markTaken(id: string) {
    setTaken((s) => new Set(s).add(id));
    try {
      await post(`/notifications/${id}/read`);
    } catch {
      // Échec : l'état affiché est restauré (le rappel reste à marquer).
      setTaken((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
    }
  }

  return (
    <>
      <PatientHeader title={t('reminders.title')} wide />
      <main className="px-6 -mt-10 relative z-20 space-y-4 pb-6">
        {loading && <SkeletonCards label={t('common.loading')} />}
        {error && <ErrorState label={t('auth.error')} />}
        {!loading && !error && (data?.length ?? 0) === 0 && <Empty label={t('common.empty')} />}

        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((r) => (
          <CardPagne key={r.id} stitch={taken.has(r.id) ? false : true} className="p-4">
            <p className="font-display font-extrabold text-[0.875rem] text-stone-800">{r.title}</p>
            <p className="text-[0.8125rem] text-stone-500">{r.body}</p>
            {r.scheduledAt && (
              <p className="text-[0.75rem] text-ocre-600 mt-1">
                <span aria-hidden="true">⏰</span> {formatDateTime(r.scheduledAt, { dateStyle: 'short', timeStyle: 'short' })}
              </p>
            )}
            <div className="flex gap-2 mt-3">
              <Button variant="sante" className="text-[0.8125rem] px-3 py-2" onClick={() => markTaken(r.id)} disabled={taken.has(r.id)}>
                <span aria-hidden="true">✓</span> {t('reminders.taken')}
              </Button>
              {/* Bouton « Snooze / +30 min » retiré : aucun endpoint de report n'existe côté backend
                  (pas de bouton inerte). À réactiver si une API de report est ajoutée. */}
            </div>
          </CardPagne>
        ))}
        </div>
      </main>
    </>
  );
}
