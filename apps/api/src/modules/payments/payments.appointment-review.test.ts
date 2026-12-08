// §5 revu : statut RDV, remboursement atomique et courses ; fournisseurs uniquement simulés.
import { randomUUID } from 'node:crypto';
import type { Role } from '@digisante/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as audit from '@/lib/audit.js';
import { setIntegration } from '@/lib/integrations.js';
import * as wallet from '@/modules/wallet/wallet.service.js';
import { buildWebhookSignatureHeader } from '@/services/fedapay.js';
import { fedapayWebhookBody } from '@/test/fedapay-fixture.js';
import * as payments from './payments.service.js';

const HAS_INFRA = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
const PHONES = ['+2290195493001', '+2290195493002', '+2290195493003'];
const WHSEC = 'whsec_appointment_review_synthetic';
const gate = () => {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => { open = resolve; });
  return { promise, open };
};

describe.skipIf(!HAS_INFRA)('Revue §5 — paiements et annulation du RDV', () => {
  let app: FastifyInstance;
  let doctorUser: string; let doctorId: string; let patientUser: string; let patientId: string; let adminUser: string;
  const auth = (sub = patientUser, role: Role = 'PATIENT') => ({ authorization: `Bearer ${app.jwt.sign({ sub, role }, { expiresIn: '15m' })}` });
  const appointment = (status: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' = 'CONFIRMED') => app.prisma.appointment.create({ data: { patientId, doctorId, type: 'PHYSICAL', status, scheduledAt: new Date() } });
  const pay = (id: string, method: 'WALLET' | 'MTN_MOMO' = 'WALLET') => app.inject({ method: 'POST', url: '/api/v1/payments', headers: auth(), payload: { type: 'CONSULTATION', method, appointmentId: id } });
  const cancel = (id: string, sub = doctorUser, role: Role = 'MEDECIN') => app.inject({ method: 'POST', url: `/api/v1/appointments/${id}/cancel`, headers: auth(sub, role), payload: { reason: 'Indisponibilité de recette' } });
  const balance = async () => Number((await app.prisma.wallet.findUniqueOrThrow({ where: { userId: patientUser } })).balance);
  const approve = async (fedapayId: string) => {
    const body = fedapayWebhookBody(fedapayId, 'approved');
    const response = await app.inject({ method: 'POST', url: '/api/v1/payments/webhook', payload: body,
      headers: { 'content-type': 'application/json', 'x-fedapay-signature': buildWebhookSignatureHeader(body, WHSEC) } });
    expect(response.statusCode, response.body).toBe(200);
  };
  beforeAll(async () => { const { buildServer } = await import('@/server.js'); app = await buildServer(); await app.ready(); });
  beforeEach(async () => {
    await app.prisma.user.deleteMany({ where: { phone: { in: PHONES } } });
    const doctor = await app.prisma.user.create({ data: { phone: PHONES[0]!, role: 'MEDECIN', status: 'ACTIVE',
      doctor: { create: { speciality: 'G', licenseNumber: randomUUID(), verifiedAt: new Date(), consultFee: 3000 } } }, include: { doctor: true } });
    doctorUser = doctor.id; doctorId = doctor.doctor!.id;
    const patient = await app.prisma.user.create({ data: { phone: PHONES[1]!, role: 'PATIENT', status: 'ACTIVE', patient: { create: {} }, wallet: { create: { balance: 10000 } } }, include: { patient: true } });
    patientUser = patient.id; patientId = patient.patient!.id;
    adminUser = (await app.prisma.user.create({ data: { phone: PHONES[2]!, role: 'ADMIN', status: 'ACTIVE', adminProfile: { create: { scopes: ['finance:write', 'finance:read'] } } } })).id;
    await setIntegration(app, 'FEDAPAY', { secrets: { secretKey: 'sk_sandbox_appointment_review', publicKey: 'pk_sandbox_appointment_review', webhookSecret: WHSEC } });
    const upstreamId = `review-${randomUUID()}`;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => String(url).endsWith('/token')
      ? new Response(JSON.stringify({ url: 'https://sandbox-process.fedapay.com/review-synthetic-token' }))
      : new Response(JSON.stringify({ 'v1/transaction': { id: upstreamId } })));
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    if (app) {
      await app.prisma.user.deleteMany({ where: { phone: { in: PHONES } } });
      await app.prisma.integrationConfig.deleteMany({ where: { provider: 'FEDAPAY' } });
      await app.redis.del('integration:FEDAPAY');
      await app.close();
    }
  });

  it.each([
    ['CANCELLED', 'WALLET'], ['COMPLETED', 'WALLET'],
    ['CANCELLED', 'MTN_MOMO'], ['COMPLETED', 'MTN_MOMO'],
  ] as const)('refuse %s par %s avant débit, fournisseur, paiement ou audit', async (status, method) => {
    const appt = await appointment(status);
    const response = await pay(appt.id, method);
    expect(response.statusCode, response.body).toBe(400);
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(await balance()).toBe(10000);
    expect(await app.prisma.payment.count({ where: { appointmentId: appt.id } })).toBe(0);
    expect(await app.prisma.walletTransaction.count({ where: { wallet: { userId: patientUser } } })).toBe(0);
    expect(await app.prisma.financeEntry.count({ where: { doctorId } })).toBe(0);
    expect(await app.prisma.auditLog.count({ where: { actorId: patientUser, action: 'PAYMENT_CONFIRMED' } })).toBe(0);
  });

  it('retour FedaPay propre au type (recette L10 C5) : consultation → RDV patient, recharge → portefeuille diaspora', async () => {
    let seq = 0; // un identifiant fournisseur distinct par transaction (fedapayId unique)
    vi.mocked(globalThis.fetch).mockImplementation(async (url) => String(url).endsWith('/token')
      ? new Response(JSON.stringify({ url: 'https://sandbox-process.fedapay.com/review-synthetic-token' }))
      : new Response(JSON.stringify({ 'v1/transaction': { id: `return-${randomUUID()}-${seq++}` } })));
    const appt = await appointment();
    expect((await pay(appt.id, 'MTN_MOMO')).statusCode).toBe(201);
    const topup = await app.inject({ method: 'POST', url: '/api/v1/wallet/topup', headers: auth(), payload: { amountEur: 5, method: 'VISA_MC' } });
    expect(topup.statusCode, topup.body).toBeLessThan(300);
    const created = vi.mocked(globalThis.fetch).mock.calls
      .filter(([url]) => !String(url).endsWith('/token'))
      .map(([, init]) => JSON.parse(String(init!.body)) as { callback_url?: string });
    expect(created.map((b) => b.callback_url)).toEqual([
      expect.stringMatching(/\/patient\/appointments$/),
      expect.stringMatching(/\/diaspora\/wallet$/),
    ]);
  });

  // ── Abandon d'un paiement en attente par le payeur (revue des écrans 08/12/2026, §5) ──
  const upstream = (status: string | null, id = `abandon-${randomUUID()}`) => vi.mocked(globalThis.fetch).mockImplementation(async (url, init) => {
    if (String(url).endsWith('/token')) return new Response(JSON.stringify({ url: 'https://sandbox-process.fedapay.com/review-synthetic-token' }));
    if (init?.method === 'POST') return new Response(JSON.stringify({ 'v1/transaction': { id } }));
    return status === null ? new Response('{}', { status: 503 }) : new Response(JSON.stringify({ 'v1/transaction': { id, status } }));
  });
  const abandon = (id: string, sub = patientUser, role: Role = 'PATIENT') => app.inject({ method: 'POST', url: `/api/v1/payments/${id}/abandon`, headers: auth(sub, role) });
  const statusOf = async (id: string) => (await app.prisma.payment.findUniqueOrThrow({ where: { id } })).status;
  const audits = (action: string, targetId: string) => app.prisma.auditLog.count({ where: { action, targetId } });

  it('abandon : paiement en attente chez FedaPay → CANCELLED, audité une fois, RDV de nouveau payable', async () => {
    upstream('pending');
    const appt = await appointment();
    const first = await pay(appt.id, 'MTN_MOMO'); expect(first.statusCode, first.body).toBe(201);
    const paymentId = first.json().payment.id as string;
    expect((await pay(appt.id)).statusCode).toBe(400); // bloqué tant que le paiement est en attente
    const res = await abandon(paymentId);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ status: 'CANCELLED', abandoned: true });
    expect((await abandon(paymentId)).json()).toEqual({ status: 'CANCELLED', abandoned: false }); // rejeu
    expect(await audits('PAYMENT_ABANDONED', paymentId)).toBe(1);
    const second = await pay(appt.id); expect(second.statusCode, second.body).toBe(201);
    expect(await balance()).toBe(7000);
    expect((await app.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).appointmentId).toBeNull();
  });

  it('abandon : paiement PROCESSING (webhook pending reçu) abandonnable ; approbation tardive signalée sans effet (D-10)', async () => {
    const fedapayId = `abandon-${randomUUID()}`; upstream('pending', fedapayId);
    const appt = await appointment();
    const paymentId = (await pay(appt.id, 'MTN_MOMO')).json().payment.id as string;
    await app.prisma.payment.update({ where: { id: paymentId }, data: { status: 'PROCESSING' } });
    expect((await abandon(paymentId)).json()).toEqual({ status: 'CANCELLED', abandoned: true });
    await approve(fedapayId);
    expect(await statusOf(paymentId)).toBe('CANCELLED');
    expect(await app.prisma.financeEntry.count({ where: { paymentId } })).toBe(0);
    expect(await audits('PAYMENT_CONFIRMED', paymentId)).toBe(0);
    expect(await audits('PAYMENT_LATE_APPROVAL', paymentId)).toBe(1);
  });

  it('abandon : déjà approuvé chez FedaPay → paiement CONFIRMÉ, jamais abandonné', async () => {
    upstream('approved');
    const appt = await appointment();
    const paymentId = (await pay(appt.id, 'MTN_MOMO')).json().payment.id as string;
    const res = await abandon(paymentId);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ status: 'COMPLETED', abandoned: false });
    expect(await statusOf(paymentId)).toBe('COMPLETED');
    expect(await app.prisma.financeEntry.count({ where: { paymentId } })).toBe(1);
    expect(await audits('PAYMENT_CONFIRMED', paymentId)).toBe(1);
    expect(await audits('PAYMENT_ABANDONED', paymentId)).toBe(0);
    expect((await abandon(paymentId)).statusCode).toBe(409);
  });

  it('abandon : refusé chez FedaPay → FAILED appliqué ; état illisible → 502 et rien ne change', async () => {
    upstream('declined');
    const declined = await appointment();
    const declinedId = (await pay(declined.id, 'MTN_MOMO')).json().payment.id as string;
    expect((await abandon(declinedId)).json()).toEqual({ status: 'FAILED', abandoned: false });
    upstream(null);
    const appt = await appointment();
    const paymentId = (await pay(appt.id, 'MTN_MOMO')).json().payment.id as string;
    expect((await abandon(paymentId)).statusCode).toBe(502);
    expect(await statusOf(paymentId)).toBe('PENDING');
    expect(await audits('PAYMENT_ABANDONED', paymentId)).toBe(0);
  });

  it('abandon : autrui → 404 ; recharge ou paiement réglé → refus ; abandons simultanés → une seule transition', async () => {
    upstream('pending');
    const appt = await appointment();
    const paymentId = (await pay(appt.id, 'MTN_MOMO')).json().payment.id as string;
    expect((await abandon(paymentId, doctorUser, 'MEDECIN')).statusCode).toBe(404);
    expect((await abandon(paymentId, adminUser, 'ADMIN')).statusCode).toBe(404);
    const topup = await app.prisma.payment.create({ data: { userId: patientUser, type: 'WALLET_TOPUP', method: 'MTN_MOMO', amount: 1000, status: 'PENDING', fedapayId: `topup-${randomUUID()}` } });
    expect((await abandon(topup.id)).statusCode).toBe(400);
    const paid = await appointment();
    const paidId = (await pay(paid.id)).json().payment.id as string;
    expect((await abandon(paidId)).statusCode).toBe(409);
    expect(await balance()).toBe(7000);
    const all = await Promise.all(Array.from({ length: 5 }, () => abandon(paymentId)));
    expect(all.every((r) => r.statusCode === 200 && r.json().status === 'CANCELLED')).toBe(true);
    expect(all.filter((r) => r.json().abandoned === true)).toHaveLength(1);
    expect(await audits('PAYMENT_ABANDONED', paymentId)).toBe(1);
  });

  it('abandon et approbation simultanés : une seule issue, jamais capture ET abandon', async () => {
    const fedapayId = `abandon-${randomUUID()}`; upstream('pending', fedapayId);
    const appt = await appointment();
    const paymentId = (await pay(appt.id, 'MTN_MOMO')).json().payment.id as string;
    await Promise.all([abandon(paymentId), approve(fedapayId)]);
    const status = await statusOf(paymentId);
    const captures = await app.prisma.financeEntry.count({ where: { paymentId } });
    if (status === 'COMPLETED') {
      expect(captures).toBe(1);
      expect(await audits('PAYMENT_ABANDONED', paymentId)).toBe(0);
    } else {
      expect(status).toBe('CANCELLED');
      expect(captures).toBe(0);
      expect(await audits('PAYMENT_ABANDONED', paymentId)).toBe(1);
      expect(await audits('PAYMENT_LATE_APPROVAL', paymentId)).toBe(1);
    }
  });

  it('tarif figé au RDV : la hausse du médecin après réservation ne change pas le prix (revue 06/12)', async () => {
    const appt = await app.prisma.appointment.create({ data: { patientId, doctorId, type: 'PHYSICAL', status: 'CONFIRMED', scheduledAt: new Date(), fee: 3000 } });
    await app.prisma.doctor.update({ where: { id: doctorId }, data: { consultFee: 9000 } });
    const bought = await pay(appt.id); expect(bought.statusCode, bought.body).toBe(201);
    expect(Number(bought.json().payment.amount)).toBe(3000);
    expect(await balance()).toBe(7000);
  });

  it('référence marchande propre à chaque tentative sur un même RDV (revue 06/12)', async () => {
    let seq = 0;
    vi.mocked(globalThis.fetch).mockImplementation(async (url) => String(url).endsWith('/token')
      ? new Response(JSON.stringify({ url: 'https://sandbox-process.fedapay.com/review-synthetic-token' }))
      : new Response(JSON.stringify({ 'v1/transaction': { id: `attempt-${randomUUID()}-${seq++}` } })));
    const appt = await appointment();
    const first = await pay(appt.id, 'MTN_MOMO'); expect(first.statusCode, first.body).toBe(201);
    await app.prisma.payment.update({ where: { id: first.json().payment.id }, data: { status: 'FAILED' } });
    expect((await pay(appt.id, 'MTN_MOMO')).statusCode).toBe(201);
    const refs = vi.mocked(globalThis.fetch).mock.calls
      .filter(([url]) => !String(url).endsWith('/token'))
      .map(([, init]) => (JSON.parse(String(init!.body)) as { merchant_reference?: string }).merchant_reference);
    expect(refs).toHaveLength(2);
    expect(refs[0]).toMatch(new RegExp(`^${appt.id}-[0-9a-f]{8}$`));
    expect(refs[1]).toMatch(new RegExp(`^${appt.id}-[0-9a-f]{8}$`));
    expect(refs[0]).not.toBe(refs[1]);
  });

  it('annuler une recharge déjà dépensée exige le choix explicite du solde négatif (revue 06/12)', async () => {
    const topup = await app.prisma.payment.create({ data: { userId: patientUser, type: 'WALLET_TOPUP', method: 'MTN_MOMO', amount: 15000, status: 'COMPLETED', fedapayId: `topup-${randomUUID()}` } });
    const refundCall = (payload: Record<string, unknown>) => app.inject({ method: 'POST', url: `/api/v1/admin/finance/payments/${topup.id}/refund`, headers: auth(adminUser, 'ADMIN'), payload });
    const refused = await refundCall({ reason: 'texte libre ignoré' });
    expect(refused.statusCode, refused.body).toBe(400);
    expect(refused.json().details).toMatchObject({ code: 'REFUND_NEGATIVE_BALANCE' });
    expect((await app.prisma.payment.findUniqueOrThrow({ where: { id: topup.id } })).status).toBe('COMPLETED');
    expect(await balance()).toBe(10000);
    const forced = await refundCall({ allowNegativeBalance: true });
    expect(forced.statusCode, forced.body).toBe(200);
    expect(await balance()).toBe(-5000);
    const log = await app.prisma.auditLog.findFirstOrThrow({ where: { targetId: topup.id, action: 'PAYMENT_REFUND' } });
    expect(JSON.stringify(log.meta)).not.toMatch(/texte libre|reason/);
    expect(log.meta).toMatchObject({ negativeBalanceAllowed: true });
    const move = await app.prisma.walletTransaction.findFirstOrThrow({ where: { reference: topup.id, type: 'REFUND' } });
    expect(move.description).toBe('Remboursement');
  });

  it('échec du crédit : ni RDV annulé, ni remboursement partiel ; nouvelle tentative possible', async () => {
    const appt = await appointment();
    const bought = await pay(appt.id); expect(bought.statusCode, bought.body).toBe(201);
    const paymentId = bought.json().payment.id as string;
    const failed = vi.spyOn(wallet, 'creditWithin').mockRejectedValueOnce(new Error('review synthetic credit failure'));
    expect((await cancel(appt.id)).statusCode).toBe(500);
    failed.mockRestore();
    expect((await app.prisma.appointment.findUniqueOrThrow({ where: { id: appt.id } })).status).toBe('CONFIRMED');
    expect((await app.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('COMPLETED');
    expect(await balance()).toBe(7000);
    expect(await app.prisma.walletTransaction.count({ where: { reference: paymentId, type: 'REFUND_IN' } })).toBe(0);
    expect(await app.prisma.financeEntry.count({ where: { paymentId, kind: 'REFUND' } })).toBe(0);
    expect(await app.prisma.auditLog.count({ where: { targetId: paymentId, action: 'PAYMENT_REFUND' } })).toBe(0);
    expect((await cancel(appt.id)).statusCode).toBe(200);
    expect(await balance()).toBe(10000);
    expect((await cancel(appt.id)).statusCode).toBe(400);
    expect(await app.prisma.walletTransaction.count({ where: { reference: paymentId, type: 'REFUND_IN' } })).toBe(1);
  });

  it('échec de l’audit opérateur : annulation, REFUND et demande externe sont annulés ensemble', async () => {
    const appt = await appointment();
    const bought = await pay(appt.id, 'MTN_MOMO'); expect(bought.statusCode, bought.body).toBe(201);
    const paymentId = bought.json().payment.id as string;
    await approve(bought.json().payment.fedapayId);
    const failed = vi.spyOn(audit, 'writeAuditWithin').mockRejectedValueOnce(new Error('review synthetic audit failure'));
    expect((await cancel(appt.id)).statusCode).toBe(500);
    failed.mockRestore();
    expect((await app.prisma.appointment.findUniqueOrThrow({ where: { id: appt.id } })).status).toBe('CONFIRMED');
    expect((await app.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('COMPLETED');
    expect(await app.prisma.financeEntry.count({ where: { paymentId, kind: 'REFUND' } })).toBe(0);
    expect(await app.prisma.financeOperation.count({ where: { requestId: `refund:${paymentId}` } })).toBe(0);
    expect((await cancel(appt.id)).statusCode).toBe(200);
    expect(await app.prisma.financeEntry.count({ where: { paymentId, kind: 'REFUND' } })).toBe(1);
    expect(await app.prisma.financeOperation.count({ where: { requestId: `refund:${paymentId}` } })).toBe(1);
    expect(await balance()).toBe(10000);
  });

  it('annulation après précontrôle WALLET : relecture avant le débit et la création', async () => {
    const appt = await appointment();
    const entered = gate(); const release = gate();
    const original = app.prisma.$transaction.bind(app.prisma);
    let first = true;
    vi.spyOn(app.prisma, '$transaction').mockImplementation((async (...args: Parameters<typeof original>) => {
      if (first) { first = false; entered.open(); await release.promise; }
      return Reflect.apply(original, app.prisma, args);
    }) as typeof app.prisma.$transaction);
    const paying = pay(appt.id);
    try {
      await entered.promise;
      expect((await cancel(appt.id)).statusCode).toBe(200);
    } finally { release.open(); }
    const response = await paying;
    expect(response.statusCode, response.body).toBe(400);
    expect(await balance()).toBe(10000);
    expect(await app.prisma.payment.count({ where: { appointmentId: appt.id } })).toBe(0);
  });

  it('annulation pendant FedaPay : aucun verrou réseau, paiement local ni checkout livré', async () => {
    const appt = await appointment();
    const entered = gate(); const release = gate();
    vi.mocked(globalThis.fetch).mockImplementation(async (url) => {
      if (String(url).endsWith('/token')) {
        entered.open(); await release.promise;
        return new Response(JSON.stringify({ url: 'https://sandbox-process.fedapay.com/review-synthetic-token' }));
      }
      return new Response(JSON.stringify({ 'v1/transaction': { id: `review-${randomUUID()}` } }));
    });
    const paying = pay(appt.id, 'MTN_MOMO');
    try {
      await entered.promise;
      expect((await cancel(appt.id)).statusCode).toBe(200);
    } finally { release.open(); }
    const response = await paying;
    expect(response.statusCode, response.body).toBe(400);
    expect(response.body).not.toMatch(/review-synthetic-token|paymentUrl/);
    expect(await app.prisma.payment.count({ where: { appointmentId: appt.id } })).toBe(0);
    expect(await balance()).toBe(10000);
  });

  it('compte suspendu après précontrôle : aucun débit après attente de transaction', async () => {
    const appt = await appointment();
    const entered = gate(); const release = gate();
    const original = app.prisma.$transaction.bind(app.prisma);
    vi.spyOn(app.prisma, '$transaction').mockImplementation((async (...args: Parameters<typeof original>) => {
      entered.open(); await release.promise;
      return Reflect.apply(original, app.prisma, args);
    }) as typeof app.prisma.$transaction);
    const paying = pay(appt.id);
    try {
      await entered.promise;
      await app.prisma.user.update({ where: { id: patientUser }, data: { status: 'SUSPENDED' } });
    } finally { release.open(); }
    expect((await paying).statusCode).toBe(403);
    expect(await balance()).toBe(10000);
    expect(await app.prisma.payment.count({ where: { appointmentId: appt.id } })).toBe(0);
  });

  it.each(['initiation', 'annulation'] as const)('%s attend un verrou User de plus de 5 s sans erreur P2028', async (operation) => {
    const appt = await appointment();
    const owner = operation === 'initiation' ? patientUser : doctorUser;
    const entered = gate(); const release = gate();
    // Une commande PRO tient ce même verrou User pendant ses appels fournisseur.
    const holder = app.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${owner} FOR UPDATE`;
      entered.open();
      await release.promise;
    }, { timeout: 12_000 });
    await entered.promise;
    const action = operation === 'initiation' ? pay(appt.id) : cancel(appt.id);
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 5200));
    } finally { release.open(); }
    await holder;
    const response = await action;
    expect(response.statusCode, response.body).toBe(operation === 'initiation' ? 201 : 200);
    expect(await balance()).toBe(operation === 'initiation' ? 7000 : 10000);
  });

  it('paiement wallet et annulation concurrents : aucun montant retenu après annulation médecin', async () => {
    for (let index = 0; index < 4; index++) {
      const appt = await appointment();
      const [paid, cancelled] = await Promise.all([pay(appt.id), cancel(appt.id)]);
      expect(cancelled.statusCode, cancelled.body).toBe(200);
      expect([201, 400]).toContain(paid.statusCode);
      const payment = await app.prisma.payment.findUnique({ where: { appointmentId: appt.id } });
      if (paid.statusCode === 201) {
        expect(payment?.status).toBe('REFUNDED');
        expect(await app.prisma.walletTransaction.count({ where: { reference: payment!.id, type: 'REFUND_IN' } })).toBe(1);
      } else expect(payment).toBeNull();
      expect(await balance()).toBe(10000);
    }
  });

  it('refund public concurrent à l’annulation : une seule restitution, contre-écriture et audit', async () => {
    const appt = await appointment();
    const bought = await pay(appt.id); expect(bought.statusCode, bought.body).toBe(201);
    const paymentId = bought.json().payment.id as string;
    const [refunded, cancelled] = await Promise.all([
      payments.refund(app, paymentId, { actorId: adminUser }), cancel(appt.id),
    ]);
    expect(refunded.status).toBe('REFUNDED');
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    expect(await balance()).toBe(10000);
    expect(await app.prisma.walletTransaction.count({ where: { reference: paymentId, type: 'REFUND_IN' } })).toBe(1);
    expect(await app.prisma.financeEntry.count({ where: { paymentId, kind: 'REFUND' } })).toBe(1);
    expect(await app.prisma.auditLog.count({ where: { targetId: paymentId, action: 'PAYMENT_REFUND' } })).toBe(1);
  });
});
