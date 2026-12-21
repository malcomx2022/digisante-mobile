'use client';

import { useState } from 'react';

import { Badge, Button, CardPagne, ConfirmDialog } from '@/components/ui';
import { SpaceHeader } from '@/components/ui/SpaceHeader';
import { Empty, ErrorState, SkeletonCards } from '@/components/ui/States';
import { useLocale } from '@/i18n/LocaleProvider';
import { apiErrorMessage } from '@/lib/api/errors';
import { COVERAGE_TYPES, insurersApi, type CoverageType, type Insurer } from '@/lib/api/insurers';
import { useApi } from '@/lib/api/useApi';

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,19}$/;
const inputCls = 'w-full bg-white card-pagne border border-stone-300 px-3 py-2 text-base pagne-focus focus:outline-none focus:border-indigo-600';

// Catalogue des assureurs proposés aux patients (scope admin:manage). On ajoute,
// on désactive, on réactive — jamais de suppression : les couvertures déjà
// déclarées restent rattachées. §4 : aucune donnée patient, seulement un compteur.
export default function AdminInsurers() {
  const { t } = useLocale();
  const [tick, setTick] = useState(0);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [types, setTypes] = useState<CoverageType[]>(['CONSULTATION']);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [target, setTarget] = useState<Insurer | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const list = useApi<Insurer[]>(() => insurersApi.list(), [tick]);

  const codeValue = code.trim().toUpperCase();
  const valid = name.trim().length >= 2 && CODE_PATTERN.test(codeValue) && types.length > 0;

  function toggleType(ct: CoverageType) {
    setTypes((cur) => (cur.includes(ct) ? cur.filter((x) => x !== ct) : [...cur, ct]));
  }

  async function create() {
    if (busy || !valid) return;
    setBusy(true);
    setFormError(null);
    try {
      await insurersApi.create({ name: name.trim(), code: codeValue, coverageTypes: types });
      setName('');
      setCode('');
      setTypes(['CONSULTATION']);
      setTick((n) => n + 1);
    } catch (e) {
      setFormError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    if (!target || busy) return;
    setBusy(true);
    setToggleError(null);
    try {
      await insurersApi.setEnabled(target.id, target.disabledAt !== null);
      setTarget(null);
      setTick((n) => n + 1);
    } catch (e) {
      setToggleError(apiErrorMessage(e, t('auth.error')));
    } finally {
      setBusy(false);
    }
  }

  const items = list.data ?? [];
  const disabling = target !== null && target.disabledAt === null;

  return (
    <>
      <SpaceHeader title={t('insurers.title')} subtitle={t('insurers.subtitle')} headerClass="bg-indigo-950" wide />
      <main className="px-6 -mt-10 relative z-20 pb-6 lg:max-w-5xl lg:mx-auto lg:w-full">
        <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-3 lg:gap-5 lg:items-start">
          <div className="lg:col-span-1 lg:sticky lg:top-4">
            <CardPagne stitch="indigo" className="p-4 space-y-2">
              <p className="font-display font-extrabold text-[0.8125rem] text-stone-900">{t('insurers.add')}</p>
              <input className={inputCls} maxLength={120} placeholder={t('insurers.name')} aria-label={t('insurers.name')} value={name} onChange={(e) => setName(e.target.value)} />
              <input className={`${inputCls} font-mono uppercase`} maxLength={20} placeholder={t('insurers.code')} aria-label={t('insurers.code')} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
              <p className="text-[0.6875rem] text-stone-500">{t('insurers.code_hint')}</p>
              <fieldset className="space-y-1">
                <legend className="text-[0.75rem] font-bold text-stone-700">{t('insurers.coverage')}</legend>
                {COVERAGE_TYPES.map((ct) => (
                  <label key={ct} className="flex items-center gap-2 text-[0.8125rem] text-stone-700 py-1">
                    <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={types.includes(ct)} onChange={() => toggleType(ct)} />
                    {t(`insurance.cov.${ct}`)}
                  </label>
                ))}
              </fieldset>
              <Button variant="indigo" full disabled={busy || !valid} onClick={() => void create()}>
                {t('insurers.add')}
              </Button>
              {formError && <p className="text-[0.75rem] text-sos-600 font-bold" role="alert">{formError}</p>}
            </CardPagne>
          </div>

          <div className="lg:col-span-2 space-y-2">
            {list.loading && !list.data && <SkeletonCards label={t('common.loading')} count={4} columns={false} />}
            {list.error && <ErrorState label={t('auth.error')} />}
            {!list.loading && !list.error && items.length === 0 && <Empty label={t('common.empty')} />}
            {items.map((ins) => (
              <CardPagne key={ins.id} className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-display font-bold text-[0.875rem] text-stone-800 break-words">{ins.name}</p>
                    <p className="text-[0.6875rem] text-stone-500 font-mono">{ins.code}</p>
                  </div>
                  <Badge variant={ins.disabledAt ? 'eleve' : 'normal'}>{t(ins.disabledAt ? 'insurers.disabled' : 'insurers.enabled')}</Badge>
                </div>
                <p className="text-[0.75rem] text-stone-500 mt-1">{ins.coverageTypes.map((ct) => t(`insurance.cov.${ct}`)).join(' · ')}</p>
                <div className="flex items-center justify-between gap-2 mt-2">
                  <span className="text-[0.6875rem] text-stone-500">{t('insurers.coverage_count', { count: ins.coverageCount })}</span>
                  <Button variant="outline" className="text-[0.6875rem] px-2.5 py-1" onClick={() => { setToggleError(null); setTarget(ins); }}>
                    {t(ins.disabledAt ? 'insurers.enable' : 'insurers.disable')}
                  </Button>
                </div>
              </CardPagne>
            ))}
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={target !== null}
        busy={busy}
        title={t(disabling ? 'insurers.disable' : 'insurers.enable')}
        message={t(disabling ? 'insurers.disable_confirm' : 'insurers.enable_confirm')}
        confirmLabel={t(disabling ? 'insurers.disable' : 'insurers.enable')}
        onConfirm={() => void toggle()}
        onCancel={() => { setTarget(null); setToggleError(null); }}
      >
        {target && <p className="text-[0.875rem] text-stone-700 font-bold">{target.name}</p>}
        {toggleError && <p className="mt-2 text-[0.75rem] text-sos-600 font-bold" role="alert">{toggleError}</p>}
      </ConfirmDialog>
    </>
  );
}
