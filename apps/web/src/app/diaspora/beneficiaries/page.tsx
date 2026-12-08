'use client';

import { LANGUAGE_LIST } from '@digisante/shared';
import { useEffect, useRef, useState } from 'react';

import { Button, CardPagne, ConfirmDialog, Nkyinkyim } from '@/components/ui';
import { SpaceHeader } from '@/components/ui/SpaceHeader';
import { Empty, ErrorState, SkeletonCards } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { ApiRequestError } from '@/lib/api/client';
import { beneficiariesApi, type Beneficiary } from '@/lib/api/beneficiaries';
import { apiErrorMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/useApi';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/i18n/format';

// Dérivé de l'enum Lang partagé (cohérence FR/EN/FON/YOR) — code + endonyme affiché.
const LANGS = LANGUAGE_LIST.map((l) => ({ code: l.code, label: l.nativeName }));
const EMPTY = { name: '', relationship: '', phone: '', languagesSpoken: [] as string[], notes: '' };

// D-20b — Diaspora : carnet des proches (ajout / édition / suppression).
export default function BeneficiariesPage() {
  const { t } = useLocale();
  const [tick, setTick] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  // Envoi d'argent (écart E3) : saisie du montant sur la fiche, puis confirmation.
  const [sendFor, setSendFor] = useState<Beneficiary | null>(null);
  const [sendAmount, setSendAmount] = useState('');
  const [pendingSend, setPendingSend] = useState<Beneficiary | null>(null);
  const [sending, setSending] = useState(false);
  // Clé d'idempotence de l'envoi en cours (proche + montant), conservée entre deux essais.
  const sendAttempt = useRef<{ key: string; requestId: string } | null>(null);
  const [sentMsg, setSentMsg] = useState<string | null>(null);
  // Montant tronqué UNE fois : la confirmation, l'envoi et le message de succès affichent la même valeur.
  const sendValue = Math.trunc(Number(sendAmount)) || 0;
  // « Modifier » ouvre le formulaire en haut de page : l'amener à l'écran et y placer le focus.
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!editing) return;
    nameRef.current?.scrollIntoView({ block: 'center' });
    nameRef.current?.focus();
  }, [editing]);

  const { data, loading, error } = useApi<Beneficiary[]>(() => beneficiariesApi.list(), [tick]);

  function startAdd() {
    setEditing('new');
    setForm({ ...EMPTY });
  }
  function startEdit(b: Beneficiary) {
    setEditing(b.id);
    setForm({ name: b.name, relationship: b.relationship ?? '', phone: b.phone ?? '', languagesSpoken: b.languagesSpoken, notes: b.notes ?? '' });
  }
  function toggleLang(l: string) {
    setForm((f) => ({ ...f, languagesSpoken: f.languagesSpoken.includes(l) ? f.languagesSpoken.filter((x) => x !== l) : [...f.languagesSpoken, l] }));
  }

  async function save() {
    if (!form.name.trim()) return;
    setBusy(true);
    setActionError(null);
    const payload = {
      name: form.name.trim(),
      relationship: form.relationship.trim() || undefined,
      phone: form.phone.trim() || undefined,
      languagesSpoken: form.languagesSpoken,
      notes: form.notes.trim() || undefined,
    };
    try {
      if (editing === 'new') await beneficiariesApi.add(payload);
      else if (editing) await beneficiariesApi.update(editing, payload);
      setEditing(null);
      setTick((n) => n + 1);
    } catch (e) {
      setActionError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setBusy(false);
    }
  }

  // Suppression d'un proche → confirmation explicite via dialogue stylé.
  async function confirmSend() {
    const target = pendingSend;
    const amount = sendValue;
    if (!target || !Number.isFinite(amount) || amount <= 0) return;
    setSending(true);
    setActionError(null);
    // Même proche et même montant ⇒ même clé : un nouvel essai après un échec réseau ou une
    // réponse perdue est reconnu par le serveur au lieu de débiter une seconde fois.
    const key = `${target.id}:${Math.trunc(amount)}`;
    if (sendAttempt.current?.key !== key) sendAttempt.current = { key, requestId: crypto.randomUUID() };
    try {
      const res = await beneficiariesApi.send(target.id, Math.trunc(amount), sendAttempt.current.requestId);
      sendAttempt.current = null;
      setSentMsg(t('beneficiaries.sent', { name: target.name, amount: formatNumber(amount) }));
      setSendFor(null);
      setSendAmount('');
      setTick((x) => x + 1);
      return res;
    } catch (e) {
      // Solde insuffisant / proche sans compte : le serveur explique, on relaie.
      // Refus définitif (4xx) : l'envoi n'a pas eu lieu, un nouvel essai est un nouvel envoi.
      if (e instanceof ApiRequestError && e.status >= 400 && e.status < 500) sendAttempt.current = null;
      setActionError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setSending(false);
      setPendingSend(null);
    }
  }

  function remove(id: string) {
    setActionError(null);
    setPendingRemove(id);
  }

  async function confirmRemove() {
    if (!pendingRemove) return;
    setRemoving(true);
    setActionError(null);
    try {
      await beneficiariesApi.remove(pendingRemove);
      setPendingRemove(null);
      setTick((n) => n + 1);
    } catch (e) {
      setActionError(apiErrorMessage(e, t('auth.error')));
      setPendingRemove(null);
    } finally {
      setRemoving(false);
    }
  }

  const inputCls = 'w-full bg-white card-pagne border border-stone-300 px-3 py-2 text-base pagne-focus focus:outline-none focus:border-ocre-500';

  return (
    <>
      <SpaceHeader title={t('beneficiaries.title')} subtitle={t('beneficiaries.sub')} headerClass="bg-ocre-900" profileHref="/diaspora/profile" />
      <main className="px-6 -mt-10 relative z-20 space-y-4 pb-6 lg:max-w-2xl lg:mx-auto">
        {editing ? (
          <CardPagne stitch className="p-4 space-y-2">
            <p className="font-display font-extrabold text-[0.875rem] text-stone-800">
              {editing === 'new' ? t('beneficiaries.add') : t('beneficiaries.edit')}
            </p>
            <Nkyinkyim className="my-2" />
            <input ref={nameRef} className={inputCls} placeholder={t('beneficiaries.name')} aria-label={t('beneficiaries.name')} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            <input className={inputCls} placeholder={t('beneficiaries.relationship')} aria-label={t('beneficiaries.relationship')} value={form.relationship} onChange={(e) => setForm((f) => ({ ...f, relationship: e.target.value }))} />
            <input className={inputCls} placeholder={t('beneficiaries.phone')} aria-label={t('beneficiaries.phone')} value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
            <div>
              <p className="text-[0.75rem] text-stone-500 mb-1"><span aria-hidden="true">🗣 </span>{t('common.spoken')}</p>
              <div className="flex flex-wrap gap-1.5">
                {LANGS.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => toggleLang(l.code)}
                    aria-pressed={form.languagesSpoken.includes(l.code)}
                    className={cn('card-pagne pagne-focus px-2.5 py-1 text-[0.6875rem] font-display font-bold border', form.languagesSpoken.includes(l.code) ? 'bg-ocre-400 text-stone-900 border-stone-900' : 'bg-white text-stone-500 border-stone-300')}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea className={inputCls} rows={2} placeholder={t('beneficiaries.notes')} aria-label={t('beneficiaries.notes')} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            <div className="flex gap-2 pt-1">
              <Button variant="ocre" className="flex-1" onClick={save} disabled={busy || !form.name.trim()}>{t('beneficiaries.save')}</Button>
              <Button variant="outline" className="flex-1" onClick={() => setEditing(null)}>{t('common.close')}</Button>
            </div>
            {actionError && <p className="text-[0.75rem] text-sos-600 font-bold">{actionError}</p>}
          </CardPagne>
        ) : (
          <Button variant="ocre" full onClick={startAdd}>+ {t('beneficiaries.add')}</Button>
        )}

        {actionError && !editing && <p className="text-[0.75rem] text-sos-600 font-bold">{actionError}</p>}
        {sentMsg && <p className="text-[0.75rem] text-sante-700 font-bold">✓ {sentMsg}</p>}
        {loading && <SkeletonCards label={t('common.loading')} />}
        {error && <ErrorState label={t('auth.error')} />}
        {!loading && !error && (data?.length ?? 0) === 0 && !editing && <Empty label={t('beneficiaries.empty')} />}

        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
          {(data ?? []).map((b, i) => (
            <CardPagne key={b.id} className={cn('p-4', i % 2 ? '-rotate-1' : 'rotate-1')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display font-bold text-[0.875rem]">{b.name}</p>
                  {b.relationship && <p className="text-[0.75rem] text-stone-500">{b.relationship}</p>}
                  {b.languagesSpoken.length > 0 && <p className="text-[0.75rem] text-stone-400 mt-0.5">🗣 {b.languagesSpoken.join(' · ')}</p>}
                  {b.phone && <p className="text-[0.75rem] text-stone-400">{b.phone}</p>}
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <button type="button" onClick={() => startEdit(b)} className="text-[0.75rem] text-ocre-700 font-display font-bold">{t('beneficiaries.edit')}</button>
                  <button type="button" onClick={() => remove(b.id)} className="text-[0.75rem] text-terre-600 font-display font-bold">{t('common.delete')}</button>
                </div>
              </div>
              {b.canReceive ? (
                sendFor?.id === b.id ? (
                  <div className="mt-3 flex gap-2">
                    <input
                      className={inputCls}
                      type="number"
                      min="1"
                      inputMode="numeric"
                      placeholder={t('beneficiaries.amount_xof')}
                      aria-label={t('beneficiaries.amount_xof')}
                      value={sendAmount}
                      onChange={(e) => setSendAmount(e.target.value)}
                    />
                    <Button variant="ocre" onClick={() => setPendingSend(b)} disabled={sending || sendValue <= 0}>
                      {t('beneficiaries.send_money')}
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setSendFor(b); setSendAmount(''); setSentMsg(null); }}
                    className="mt-3 inline-block bg-ocre-400 text-stone-900 font-display font-bold card-pagne pagne-focus px-3 py-1.5 text-[0.75rem]"
                  >
                    {t('beneficiaries.send_money')}
                  </button>
                )
              ) : (
                // Sans compte DigiSanté, il n'y a pas de portefeuille à créditer :
                // on le dit plutôt que d'afficher un bouton qui échouera.
                <p className="mt-3 text-[0.75rem] text-stone-400">{t('beneficiaries.no_account')}</p>
              )}
            </CardPagne>
          ))}
        </div>
      </main>

      <ConfirmDialog
        open={!!pendingSend}
        busy={sending}
        title={t('beneficiaries.send_money')}
        message={pendingSend ? t('beneficiaries.send_confirm', { name: pendingSend.name, amount: formatNumber(sendValue) }) : ''}
        confirmLabel={t('beneficiaries.send_money')}
        onConfirm={confirmSend}
        onCancel={() => setPendingSend(null)}
      />

      <ConfirmDialog
        open={!!pendingRemove}
        danger
        busy={removing}
        title={t('common.delete')}
        message={t('beneficiaries.remove_confirm')}
        confirmLabel={t('common.delete')}
        onConfirm={confirmRemove}
        onCancel={() => setPendingRemove(null)}
      />
    </>
  );
}
