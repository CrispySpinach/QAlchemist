import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pool, query } from '../src/database/db.js';
import { createApp } from '../src/app.js';
import { MidtransSnapProvider } from '../src/integrations/payment-provider/midtrans-snap.provider.js';
import type { SnapTransactionRequest, SnapTransactionResponse } from '../src/integrations/payment-provider/midtrans-snap.provider.js';

const SERVER_KEY = 'test-server-key';
process.env.MIDTRANS_SERVER_KEY = SERVER_KEY;
process.env.PREMIUM_PRICE_IDR = '50000';
process.env.PREMIUM_DURATION_DAYS = '30';
process.env.MIDTRANS_CLIENT_KEY = 'test-client-key';

// Controllable fake Snap provider: real signature math against SERVER_KEY,
// deterministic token/redirect, counted calls.
let providerCalls = 0;
vi.mock('../src/integrations/payment-provider/midtrans-snap.provider.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/integrations/payment-provider/midtrans-snap.provider.js')>();
  return {
    ...actual,
    createPaymentProvider: () => ({
      name: 'fake-snap',
      async createTransaction(req: SnapTransactionRequest): Promise<SnapTransactionResponse> {
        providerCalls++;
        return { token: `snap-token-${providerCalls}`, redirect_url: `https://app.sandbox.midtrans.com/snap/v2/vtweb/${providerCalls}` };
      },
      verifySignature(input: { order_id: string; status_code: string; gross_amount: string; signature_key: string }): boolean {
        const expected = crypto.createHash('sha512').update(`${input.order_id}${input.status_code}${input.gross_amount}${SERVER_KEY}`).digest('hex');
        return expected === input.signature_key;
      },
    }),
  };
});

const { createCheckout, processNotification } = await import('../src/modules/billing/billing.service.js');

/** Notification with a valid signature for the given fields. */
function notification(over: Partial<Record<string, string>> = {}) {
  const base = { order_id: 'unknown-order', status_code: '200', gross_amount: '50000.00', transaction_status: 'settlement', currency: 'IDR' };
  const merged = { ...base, ...over };
  const signature_key = crypto.createHash('sha512').update(`${merged.order_id}${merged.status_code}${merged.gross_amount}${SERVER_KEY}`).digest('hex');
  return { ...merged, signature_key, transaction_id: `mid-${merged.order_id}-${merged.transaction_status}` };
}

const app = createApp();
let cookie: string;
let userId: string;

beforeAll(async () => {
  // Cleanup order matters: payment/webhook/subscription/report rows reference users.
  await query('DELETE FROM payment_webhook_events');
  await query('DELETE FROM payment_transactions');
  await query('DELETE FROM subscriptions');
  await query('DELETE FROM ai_usage_records');
  await query('DELETE FROM ai_analyses');
  await query('DELETE FROM bug_reports');
  await query('DELETE FROM projects');
  await query("DELETE FROM users WHERE email LIKE '%@billing-test.local'");
  const email = `billing-${Date.now()}@billing-test.local`;
  const reg = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  cookie = reg.headers['set-cookie'][0].split(';')[0];
  userId = reg.body.user.id;
});

afterAll(async () => { await pool.end(); });

beforeEach(async () => {
  // Isolate tests: clear transactions/webhooks and reset price config.
  await query('DELETE FROM payment_webhook_events');
  await query('DELETE FROM payment_transactions');
  await query('DELETE FROM subscriptions');
  process.env.PREMIUM_PRICE_IDR = '50000';
});

async function checkout() {
  const res = await request(app).post('/api/billing/checkout').set('Cookie', cookie).send();
  expect(res.status).toBe(201);
  expect(res.body.token).toBeTruthy();
  expect(res.body.redirect_url).toBeTruthy();
  expect(res.body.amount).toBe(50000);
  expect(res.body.order_id.length).toBeLessThanOrEqual(50);
  const tx = await query('SELECT status, amount FROM payment_transactions WHERE provider_order_id = $1', [res.body.order_id]);
  expect(tx.rows[0].status).toBe('pending');
  expect(tx.rows[0].amount).toBe('50000');
  return res.body as { order_id: string };
}

const activeSubs = () => query<{ n: number }>("SELECT COUNT(*)::int AS n FROM subscriptions WHERE user_id = $1 AND status = 'active'", [userId]);

describe('billing checkout', () => {
  it('creates a pending transaction and returns snap token/url', async () => { await checkout(); });

  it('refuses checkout when price is not configured (no zero-amount transactions)', async () => {
    const prev = process.env.PREMIUM_PRICE_IDR;
    try {
      process.env.PREMIUM_PRICE_IDR = '';
      const res = await request(app).post('/api/billing/checkout').set('Cookie', cookie).send();
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('PRICE_NOT_CONFIGURED');
      const pending = await query<{ n: number }>('SELECT COUNT(*)::int AS n FROM payment_transactions WHERE user_id = $1 AND status = $2', [userId, 'pending']);
      expect(pending.rows[0].n).toBe(0);
    } finally {
      process.env.PREMIUM_PRICE_IDR = prev;
    }
  });

  it('requires authentication', async () => {
    expect((await request(app).post('/api/billing/checkout').send()).status).toBe(401);
  });

  it('refuses checkout when payment gateway credentials are not configured', async () => {
    const prev = process.env.MIDTRANS_SERVER_KEY;
    try {
      process.env.MIDTRANS_SERVER_KEY = '';
      const res = await request(app).post('/api/billing/checkout').set('Cookie', cookie).send();
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('PAYMENT_NOT_CONFIGURED');
    } finally {
      process.env.MIDTRANS_SERVER_KEY = prev;
    }
  });

  it('GET /api/plans exposes the configured Premium price publicly', async () => {
    const res = await request(app).get('/api/plans');
    expect(res.status).toBe(200);
    const premium = res.body.plans.find((p: { code: string }) => p.code === 'PREMIUM');
    const freemium = res.body.plans.find((p: { code: string }) => p.code === 'FREEMIUM');
    expect(premium).toMatchObject({ price_amount: 50000, currency: 'IDR', duration_days: 30, price_configured: true });
    expect(freemium).toMatchObject({ price_amount: null, currency: null, price_configured: false });
  });
});

describe('webhook verification', () => {
  it('valid signature + settlement activates Premium', async () => {
    const { order_id } = await checkout();
    const res = await request(app).post('/api/webhooks/payment').send(notification({ order_id }));
    expect(res.body.outcome).toBe('paid');
    const status = await request(app).get('/api/billing/status').set('Cookie', cookie);
    expect(status.body.subscription_status).toBe('active');
    expect(status.body.plan).toBe('PREMIUM');
  });

  it('pending/deny/expire/cancel notifications do NOT activate Premium', async () => {
    for (const transaction_status of ['pending', 'deny', 'expire', 'cancel']) {
      const { order_id } = await checkout();
      const res = await request(app).post('/api/webhooks/payment').send(notification({ order_id, transaction_status }));
      expect(res.body.outcome).toBe('ignored');
      const subs = await activeSubs();
      expect(subs.rows[0].n).toBe(0);
    }
  });

  it('invalid signature is rejected and grants nothing', async () => {
    const { order_id } = await checkout();
    const res = await request(app).post('/api/webhooks/payment').send({ ...notification({ order_id }), signature_key: '0'.repeat(128) });
    expect(res.body.outcome).toBe('rejected');
    expect((await activeSubs()).rows[0].n).toBe(0);
  });

  it('a short malformed signature is rejected, not a 500', async () => {
    const { order_id } = await checkout();
    const res = await request(app).post('/api/webhooks/payment').send({ ...notification({ order_id }), signature_key: 'short' });
    expect(res.status).toBe(200);
    expect(res.body.outcome).toBe('rejected');
  });

  it('capture followed by settlement for one order grants Premium only once', async () => {
    const { order_id } = await checkout();
    const capture = notification({ order_id, transaction_status: 'capture' });
    const settlement = notification({ order_id, transaction_status: 'settlement' });
    expect((await request(app).post('/api/webhooks/payment').send(capture)).body.outcome).toBe('paid');
    expect((await request(app).post('/api/webhooks/payment').send(settlement)).body.outcome).toBe('duplicate');
    const subs = await query<{ expires_at: Date }>("SELECT expires_at FROM subscriptions WHERE user_id = $1 AND status = 'active'", [userId]);
    expect(subs.rows).toHaveLength(1);
    const days = (new Date(subs.rows[0].expires_at).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeLessThan(31);
  });

  it('gross amount mismatch is rejected', async () => {
    const { order_id } = await checkout();
    const res = await request(app).post('/api/webhooks/payment').send(notification({ order_id, gross_amount: '999.00' }));
    expect(res.body.outcome).toBe('rejected');
    expect((await activeSubs()).rows[0].n).toBe(0);
  });

  it('unknown order id is ignored (no entitlement change)', async () => {
    const res = await request(app).post('/api/webhooks/payment').send(notification({ order_id: 'qalchemist-premium-nope' }));
    expect(res.body.outcome).toBe('ignored');
  });

  it('the same event processed twice grants Premium once (idempotent)', async () => {
    const { order_id } = await checkout();
    const body = notification({ order_id });
    expect((await request(app).post('/api/webhooks/payment').send(body)).body.outcome).toBe('paid');
    expect((await request(app).post('/api/webhooks/payment').send(body)).body.outcome).toBe('duplicate');
    expect((await activeSubs()).rows[0].n).toBe(1);
    const events = await query<{ n: number }>('SELECT COUNT(*)::int AS n FROM payment_webhook_events WHERE provider_order_id = $1', [order_id]);
    expect(events.rows[0].n).toBe(1);
  });

  it('a browser redirect without webhook does not activate Premium', async () => {
    const { order_id } = await checkout();
    const status = await request(app).get('/api/billing/status').set('Cookie', cookie);
    expect(status.body.subscription_status).not.toBe('active');
    const tx = await query<{ status: string }>('SELECT status FROM payment_transactions WHERE provider_order_id = $1', [order_id]);
    expect(tx.rows[0].status).toBe('pending');
  });
});

describe('subscription lifecycle', () => {
  it('expired subscription falls back to Freemium; reports survive', async () => {
    await query("UPDATE subscriptions SET status = 'expired', expires_at = now() - interval '1 day' WHERE user_id = $1", [userId]);
    const projectId = (await request(app).post('/api/projects').set('Cookie', cookie).send({ name: 'Survivor' })).body.project.id;
    await request(app).post(`/api/projects/${projectId}/bug-reports`).set('Cookie', cookie).send({ title: 'T', description: 'D' });
    const usage = await request(app).get('/api/usage').set('Cookie', cookie);
    expect(usage.body.plan).toBe('FREEMIUM');
    const reports = await request(app).get(`/api/projects/${projectId}/bug-reports`).set('Cookie', cookie);
    expect(reports.body.reports).toHaveLength(1);
  });
});

describe('MidtransSnapProvider unit', () => {
  it('computes the documented signature SHA512(order_id+status_code+gross_amount+secret)', () => {
    const provider = new MidtransSnapProvider({ serverKey: SERVER_KEY });
    const good = crypto.createHash('sha512').update(`o1${'200'}${'200000.00'}${SERVER_KEY}`).digest('hex');
    expect(provider.verifySignature({ order_id: 'o1', status_code: '200', gross_amount: '200000.00', signature_key: good })).toBe(true);
    expect(provider.verifySignature({ order_id: 'o1', status_code: '200', gross_amount: '200000.00', signature_key: 'x'.repeat(128) })).toBe(false);
  });

  it('uses the Signature Secret Key for webhook signatures when it differs from the Server Key', () => {
    const signatureSecret = 'separate-signature-secret';
    const provider = new MidtransSnapProvider({ serverKey: SERVER_KEY, signatureSecretKey: signatureSecret });
    const withSecret = crypto.createHash('sha512').update(`o1${'200'}${'200000.00'}${signatureSecret}`).digest('hex');
    const withServerKey = crypto.createHash('sha512').update(`o1${'200'}${'200000.00'}${SERVER_KEY}`).digest('hex');
    expect(provider.verifySignature({ order_id: 'o1', status_code: '200', gross_amount: '200000.00', signature_key: withSecret })).toBe(true);
    expect(provider.verifySignature({ order_id: 'o1', status_code: '200', gross_amount: '200000.00', signature_key: withServerKey })).toBe(false);
  });

  it('service functions are exported and usable', () => {
    expect(typeof createCheckout).toBe('function');
    expect(typeof processNotification).toBe('function');
  });
});
