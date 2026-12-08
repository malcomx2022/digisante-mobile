'use client';

import { useRouter } from 'next/navigation';

import { LANGUAGE_LIST, type Lang } from '@digisante/shared';

import { Button, KenteBar, LangSwitcher, StatusBar } from '@/components/ui';
import { useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/cn';

// D-01 — Onboarding : choix de la langue.
export default function OnboardingPage() {
  const { lang, setLang, t } = useLocale();
  const router = useRouter();

  return (
    <div className="min-h-dvh-screen wax-light flex flex-col lg:items-center lg:justify-center">
      <div className="mx-auto w-full max-w-[420px] flex-1 lg:flex-none bg-creme flex flex-col shadow-xl lg:my-8">
        <header className="bg-sante-900 bogolan-dark relative pb-14 text-white">
          <StatusBar dark right={<LangSwitcher dark />} />
          <div className="px-6 pt-4">
            <h1 className="font-display font-extrabold text-2xl">{t('onboarding.welcome')}</h1>
            <p className="text-[0.8125rem] text-white/80 mt-1"><span aria-hidden="true">🇧🇯 </span>{t('onboarding.choose_language')}</p>
          </div>
          <KenteBar className="absolute bottom-0 left-0 right-0" />
        </header>

        <main className="px-6 -mt-8 relative z-20 flex-1 space-y-3 pb-6">
          {LANGUAGE_LIST.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code as Lang)}
              aria-pressed={l.code === lang}
              className={cn(
                'w-full bg-white card-pagne pagne-focus border p-4 flex items-center justify-between text-left',
                l.code === lang ? 'border-sante-600 ring-2 ring-inset ring-sante-600/30' : 'border-stone-200',
              )}
            >
              <span>
                <span className="font-display font-extrabold text-[0.9375rem] mr-2">{l.code}</span>
                <span className="text-stone-600">{l.nativeName}</span>
              </span>
              {l.hasAudio && <span role="img" aria-label={t('lang.audio_available')} title={t('lang.audio_available')}>🔊</span>}
            </button>
          ))}

          <Button variant="sante" full className="mt-4" onClick={() => router.push('/login')}>
            {t('common.continue')}
          </Button>
        </main>
      </div>
    </div>
  );
}
