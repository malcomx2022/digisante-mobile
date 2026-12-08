'use client';

import Link from 'next/link';

import { useLocale } from '@/i18n/LocaleProvider';

// Page 404 dans le design system (même carte que SpaceError). Aucune clé i18n ne
// convient comme titre : « 404 » seul, puis le lien vers l'accueil.
export default function NotFound() {
  const { t } = useLocale();
  return (
    <div className="min-h-dvh-screen bg-creme flex items-center justify-center p-6">
      <div className="bg-white card-pagne stitch border border-stone-200 p-6 max-w-md w-full text-center">
        <h1 className="font-display font-extrabold text-4xl text-nuit">404</h1>
        <div className="mt-5 flex justify-center">
          <Link href="/" className="card-pagne pagne-focus px-4 py-2 text-[0.875rem] font-display font-bold bg-creme-deep text-stone-700">
            {t('nav.home')}
          </Link>
        </div>
      </div>
    </div>
  );
}
