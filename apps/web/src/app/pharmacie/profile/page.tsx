'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button, ConfirmDialog, KenteBar, LangSwitcher, StatusBar } from '@/components/ui';
import { HeaderLogout } from '@/components/auth/HeaderLogout';
import { ProfileSettings } from '@/components/auth/ProfileSettings';
import { useAuth } from '@/auth/AuthProvider';
import { useLocale } from '@/i18n/LocaleProvider';
import { OfflineError } from '@/lib/api/client';
import { apiErrorMessage } from '@/lib/api/errors';
import { pharmacyApi, type PharmacyStatus } from '@/lib/api/pharmacy';
import { useApi } from '@/lib/api/useApi';

// Position de l'officine : sans elle, le tri « près de moi » des patients ne peut pas
// classer cette pharmacie. Relevée sur place, puis confirmée avant enregistrement.
function PharmacyLocation() {
  const { t } = useLocale();
  const status = useApi<PharmacyStatus>(() => pharmacyApi.me(), []);
  const [pending, setPending] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasLocation = saved || status.data?.hasLocation === true;

  function locate() {
    if (locating) return;
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError(t('pharmacie.location_unavailable'));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPending({ lat: p.coords.latitude, lng: p.coords.longitude });
        setLocating(false);
      },
      () => {
        setError(t('pharmacie.location_unavailable'));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function save() {
    if (!pending || saving) return;
    setSaving(true);
    setError(null);
    try {
      await pharmacyApi.setLocation(pending);
      setSaved(true);
      setPending(null);
    } catch (e) {
      setError(e instanceof OfflineError ? t('offline.needs_network') : apiErrorMessage(e, t('auth.error')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card-pagne bg-white border border-stone-200 px-4 py-3 space-y-2">
      <h2 className="font-display font-bold text-[0.875rem] text-stone-800">{t('pharmacie.location_title')}</h2>
      <p className="text-[0.8125rem] text-stone-600">{t('pharmacie.location_hint')}</p>
      {status.data && (
        <p role="status" className={hasLocation ? 'text-[0.8125rem] font-bold text-sante-700' : 'text-[0.8125rem] text-stone-600'}>
          {saved ? t('pharmacie.location_saved') : hasLocation ? t('pharmacie.location_set') : t('pharmacie.location_missing')}
        </p>
      )}
      {error && !pending && <p role="alert" className="text-[0.8125rem] text-sos-600">{error}</p>}
      <Button variant="ocre" className="text-[0.8125rem] px-3 py-2" onClick={locate} disabled={locating}>
        <span aria-hidden="true">📍</span> {locating ? t('common.loading') : t('pharmacie.location_use')}
      </Button>
      <ConfirmDialog
        open={pending !== null}
        title={t('pharmacie.location_confirm_title')}
        message={t('pharmacie.location_confirm')}
        confirmLabel={t('pharmacie.location_save')}
        busy={saving}
        onConfirm={save}
        onCancel={() => { setPending(null); setError(null); }}
      >
        {pending && <p className="text-[0.8125rem] text-stone-600">{pending.lat.toFixed(5)}, {pending.lng.toFixed(5)}</p>}
        {error && <p role="alert" className="text-[0.8125rem] text-sos-600">{error}</p>}
      </ConfirmDialog>
    </section>
  );
}

// Profil & paramètres — espace Pharmacie (coquille nuit + carte crème).
export default function PharmacieProfilePage() {
  const { t } = useLocale();
  const { user } = useAuth();
  return (
    <div className="flex-1 bg-nuit bogolan-dark text-white flex flex-col">
      {/* StatusBar mobile uniquement ; sur desktop, langue/déconnexion via la TopNav. */}
      <div className="lg:hidden">
        <StatusBar dark right={<div className="flex items-center gap-2"><LangSwitcher dark /><HeaderLogout /></div>} />
      </div>
      {/* Fond + kenté plein-cadre ; titre recentré sur la colonne du contenu (2xl). */}
      <div className="px-6 pt-2 pb-4 relative">
        <div className="lg:max-w-2xl lg:mx-auto lg:w-full">
          <h1 className="font-display font-extrabold text-2xl">{t('profile.title')}</h1>
          <p className="text-[0.75rem] text-white/80">{user?.phone}</p>
        </div>
        <KenteBar className="absolute -bottom-1 left-0 right-0" />
      </div>
      <div className="flex-1 bg-creme wax-ocre text-nuit px-6 py-6">
        <div className="lg:max-w-2xl lg:mx-auto space-y-4">
          {/* Dossier d'habilitation toujours accessible (badge vérifié requis pour scanner). */}
          <Link href="/pharmacie/kyc" className="pagne-focus block card-pagne bg-white border border-stone-200 px-4 py-3 font-display font-bold text-[0.8125rem] text-ocre-600">
            {t('pharmacie.kyc')} →
          </Link>
          <PharmacyLocation />
          <ProfileSettings accent="ocre" logoutVariant="outline" />
        </div>
      </div>
    </div>
  );
}
