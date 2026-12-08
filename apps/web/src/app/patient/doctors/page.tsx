'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { BookingModal, type BookingDoctor } from '@/components/patient/BookingModal';
import { PatientHeader } from '@/components/patient/PatientHeader';
import { Badge, Button, CardPagne } from '@/components/ui';
import { Empty, ErrorState, SkeletonCards } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { LANGUAGE_LIST } from '@digisante/shared';
import { get } from '@/lib/api/client';
import { professionalsApi, type DoctorListItem } from '@/lib/api/professionals';
import { useApi } from '@/lib/api/useApi';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/i18n/format';

// Liste des langues dérivée de l'enum canonique partagé (source de vérité, parité garantie).
const LANGS = LANGUAGE_LIST.map((l) => l.code);
// Même taille de page que `professionalsApi.list` (page 1).
const PAGE_SIZE = 20;

// D-05 — Recherche de médecin (annuaire vérifié) : recherche texte + filtre langue.
export default function DoctorsPage() {
  const { t, lang: myLang } = useLocale();
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [lang, setLang] = useState<string | null>(null);
  const [booking, setBooking] = useState<BookingDoctor | null>(null);

  // Debounce de la recherche : évite une requête par frappe (réseaux 2G/rural).
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(id);
  }, [q]);

  const { data, loading, error } = useApi(
    () => professionalsApi.list({ q: debouncedQ || undefined, lang: lang ?? undefined }),
    [debouncedQ, lang],
  );
  // Pages suivantes (« voir plus ») : ajoutées à la page 1, remises à zéro à chaque nouveau filtre.
  const [extra, setExtra] = useState<DoctorListItem[]>([]);
  const [page, setPage] = useState(1);
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const filterKey = `${debouncedQ}|${lang ?? ''}`;
  const filterRef = useRef(filterKey);
  filterRef.current = filterKey;
  useEffect(() => {
    setExtra([]);
    setPage(1);
    setMoreBusy(false);
    setMoreError(false);
  }, [filterKey]);

  async function loadMore() {
    if (moreBusy) return;
    const key = filterKey;
    setMoreBusy(true);
    setMoreError(false);
    try {
      const qs = new URLSearchParams({ pageSize: String(PAGE_SIZE), page: String(page + 1) });
      if (debouncedQ) qs.set('q', debouncedQ);
      if (lang) qs.set('lang', lang);
      const res = await get<{ data: DoctorListItem[] }>(`/professionals?${qs.toString()}`);
      // Le filtre a changé pendant la requête : cette page n'appartient plus à la liste affichée.
      if (filterRef.current !== key) return;
      setExtra((prev) => [...prev, ...res.data]);
      setPage((n) => n + 1);
    } catch {
      if (filterRef.current === key) setMoreError(true);
    } finally {
      if (filterRef.current === key) setMoreBusy(false);
    }
  }

  // Barrière linguistique : on remonte en tête les médecins qui parlent MA langue
  // (sans masquer les autres tant qu'aucun filtre explicite n'est posé).
  const speaksMine = (d: DoctorListItem) => Boolean(d.profile?.spokenLangs?.includes(myLang));
  // Un médecin inscrit entre deux pages décale la suivante : pas de doublon.
  const seen = new Set<string>();
  const loaded = [...(data?.data ?? []), ...(data ? extra : [])].filter((d) => !seen.has(d.id) && seen.add(d.id));
  const doctors: DoctorListItem[] = loaded.sort((a, b) => Number(speaksMine(b)) - Number(speaksMine(a)));
  const hasMore = !loading && !error && data != null && page * PAGE_SIZE < data.total;

  return (
    <>
      <PatientHeader title={t('doctors.title')} wide />
      <main className="px-6 -mt-10 relative z-20 space-y-4 pb-6">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('doctors.search')}
          aria-label={t('doctors.search')}
          className="w-full lg:max-w-md bg-white card-pagne border-2 border-stone-900 px-4 py-3 font-body text-base shadow-[4px_4px_0_rgba(33,28,22,.15)] pagne-focus focus:outline-none focus:border-sante-600 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sante-600"
        />

        {/* Filtre par langue parlée (barrière linguistique) */}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          <button
            type="button"
            onClick={() => setLang(null)}
            className={cn('shrink-0 card-pagne pagne-focus px-3 py-1.5 text-[0.75rem] font-display font-bold', lang === null ? 'bg-sante-600 text-white' : 'bg-creme-deep text-stone-600')}
          >
<span aria-hidden="true">🗣</span> {t('doctors.all_langs')}
          </button>
          {/* Raccourci « parle ma langue » (barrière linguistique) */}
          <button
            type="button"
            onClick={() => setLang(myLang === lang ? null : myLang)}
            className={cn('shrink-0 card-pagne pagne-focus px-3 py-1.5 text-[0.75rem] font-display font-bold', myLang === lang ? 'bg-sante-600 text-white' : 'bg-creme-deep text-stone-700')}
          >
            <span aria-hidden="true">🗣</span> {t('doctors.my_lang')}
          </button>
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l === lang ? null : l)}
              className={cn('shrink-0 card-pagne pagne-focus px-3 py-1.5 text-[0.75rem] font-display font-bold', l === lang ? 'bg-sante-600 text-white' : 'bg-creme-deep text-stone-600')}
            >
              {l}
            </button>
          ))}
        </div>

        {loading && <SkeletonCards label={t('common.loading')} />}
        {error && <ErrorState label={t('auth.error')} />}
        {!loading && !error && doctors.length === 0 && (
          <div className="space-y-2">
            <Empty label={t('common.empty')} />
            {lang && (
              // Aucun médecin ne parle la langue filtrée : on rappelle le phrasier du chat.
              <p className="text-[0.75rem] text-stone-600 bg-ocre-50 card-pagne px-3 py-2">
                <span aria-hidden="true">🗣</span> {t('doctors.none_lang_hint')}
              </p>
            )}
          </div>
        )}

        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
          {doctors.map((d) => (
            <CardPagne key={d.id} className="p-4">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 card-pagne bg-sante-900 bogolan-dark rotate-2 shrink-0" />
                <div className="flex-1">
                  <Link href={`/patient/doctors/${d.id}`} className="flex items-center gap-2">
                    <p className="font-display font-extrabold text-[0.875rem] text-stone-800">
                      Dr {d.profile?.firstName} {d.profile?.lastName}
                    </p>
                    {d.isVerified && <Badge variant="normal"><span aria-hidden="true">✓</span> {t('doctors.verified')}</Badge>}
                  </Link>
                  <p className="text-[0.8125rem] text-stone-500">{d.speciality}</p>
                  {speaksMine(d) && (
                    <p className="inline-block text-[0.6875rem] font-bold text-sante-700 bg-sante-50 card-pagne px-2 py-0.5 mt-1">
                      <span aria-hidden="true">🗣</span> {t('doctors.speaks_your_lang')}
                    </p>
                  )}
                  {d.profile?.spokenLangs?.length ? (
                    <p className="text-[0.75rem] text-stone-400 mt-0.5"><span aria-hidden="true">🗣</span> {d.profile.spokenLangs.join(' · ')}</p>
                  ) : null}
                  {d.rating.average != null && (
                    <p className="text-[0.75rem] text-ocre-600 font-bold mt-0.5"><span aria-hidden="true">★</span> {d.rating.average} ({d.rating.count})</p>
                  )}
                  <div className="flex items-center justify-between mt-2">
                    <span className="font-display font-bold text-sante-700 text-[0.8125rem]">
                      {formatNumber(d.consultFee)} {t('common.fcfa')}
                    </span>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/patient/chat?doctor=${d.id}`}
                        className="text-[0.8125rem] px-3 py-1.5 border border-sante-600 text-sante-700 card-pagne font-display font-bold"
                      >
                        {t('chat.message')}
                      </Link>
                      <Button
                        variant="sante"
                        className="text-[0.8125rem] px-3 py-1.5"
                        onClick={() =>
                          setBooking({ id: d.id, speciality: d.speciality, consultFee: d.consultFee, profile: d.profile, teleconsultation: d.teleconsultation })
                        }
                      >
                        {t('doctors.book')}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </CardPagne>
          ))}
        </div>

        {hasMore && (
          <div className="text-center">
            {moreError && <p className="mb-2 text-[0.75rem] text-sos-600 font-bold" role="alert">{t('auth.error')}</p>}
            <Button variant="outline" disabled={moreBusy} onClick={loadMore}>
              {moreBusy ? t('common.loading') : t('doctors.more')}
            </Button>
          </div>
        )}
      </main>

      {booking && <BookingModal doctor={booking} onClose={() => setBooking(null)} />}
    </>
  );
}
