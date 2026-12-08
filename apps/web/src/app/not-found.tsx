'use client';

import Link from 'next/link';

import { useLocale } from '@/i18n/LocaleProvider';

// Page 404 dans le design system (même carte que SpaceError).
export default function NotFound() {
  const { t } = useLocale();
  return (
    <div className="min-h-dvh-screen bg-creme flex items-center justify-center p-6">
      <div className="bg-white card-pagne stitch border border-stone-200 p-6 max-w-md w-full text-center">
        <p className="font-display font-extrabold text-4xl text-nuit" aria-hidden="true">404</p>
        <h1 className="mt-2 font-display font-extrabold text-[1.125rem] text-nuit">{t('notfound.title')}</h1>
        <p className="mt-1.5 text-[0.875rem] text-stone-600">{t('notfound.desc')}</p>
        <div className="mt-5 flex justify-center">
          <Link href="/" className="card-pagne pagne-focus px-4 py-2 text-[0.875rem] font-display font-bold bg-creme-deep text-stone-700">
            {t('nav.home')}
          </Link>
        </div>
      </div>
    </div>
  );
}
