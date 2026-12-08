'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { Button, ConfirmDialog } from '@/components/ui';
import { useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/cn';
import { failedCount, pendingCount } from '@/lib/offline/queue';

type Variant = 'terre' | 'indigo' | 'sante' | 'ocre' | 'outline' | 'sos';

/**
 * Bouton de déconnexion universel. Appelle logout() (révocation serveur +
 * purge locale) puis redirige vers /login. Réutilisable dans chaque espace ;
 * le `variant` permet de respecter le thème de l'espace.
 */
export function LogoutButton({
  variant = 'outline',
  className,
  full = true,
}: {
  variant?: Variant;
  className?: string;
  full?: boolean;
}) {
  const { logout } = useAuth();
  const { t } = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  // La déconnexion efface aussi les actions hors ligne non synchronisées : confirmation
  // seulement s'il en reste (en attente ou en échec), sinon un appui suffit comme avant.
  async function handle(confirmed = false) {
    if (busy) return;
    if (!confirmed) {
      const waiting = await Promise.all([pendingCount(), failedCount()]).then(([p, f]) => p + f).catch(() => 0);
      if (waiting > 0) {
        setConfirm(true);
        return;
      }
    }
    setBusy(true);
    try {
      await logout();
    } catch {
      // AuthProvider verrouille la session et signale l'échec de purge dans la bannière.
    } finally {
      router.replace('/login');
    }
  }

  return (
    <>
      <Button variant={variant} full={full} className={cn(className)} onClick={() => void handle()} disabled={busy}>
        {t('profile.logout')}
      </Button>
      <ConfirmDialog
        open={confirm}
        danger
        busy={busy}
        title={t('profile.logout')}
        message={t('profile.logout_pending_warning')}
        confirmLabel={t('profile.logout')}
        onConfirm={() => void handle(true)}
        onCancel={() => setConfirm(false)}
      />
    </>
  );
}
