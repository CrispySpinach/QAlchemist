import crypto from 'node:crypto';
import { pool, query, withTransaction, type Queryable } from '../../database/db.js';
import { AppError } from '../../middleware/errors.js';
import { loadConfig } from '../../config/env.js';
import { createPaymentProvider, midtransEnvironment, snapJsUrl, type PaymentProvider } from '../../integrations/payment-provider/midtrans-snap.provider.js';
import { getPlanDefinition } from '../plans-usage/plans.config.js';

export interface BillingStatus {
  plan: string;
  subscription_status: 'active' | 'expired' | 'none';
  expires_at: string | null;
  pending_transaction: { order_id: string; amount: number; currency: string; created_at: string } | null;
  price_configured: boolean;
  price_amount: number | null;
  currency: string | null;
  midtrans_environment: 'sandbox' | 'production';
  snap_js_url: string;
}

const db: Queryable = pool;

/** Premium price is server configuration only; empty/unset means not yet decided. */
export function premiumPrice(): { amount: number; currency: string } | null {
  const config = loadConfig();
  const raw = config.PREMIUM_PRICE_IDR.trim();
  if (!raw) return null;
  const amount = Number(raw);
  if (!Number.isInteger(amount) || amount <= 0) return null;
  return { amount, currency: 'IDR' };
}

export async function getBillingStatus(userId: string): Promise<BillingStatus> {
  const subscription = await query<{ status: string; expires_at: Date | null }>(
    `SELECT status, expires_at FROM subscriptions
     WHERE user_id = $1 AND plan_code = 'PREMIUM'
     ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  const row = subscription.rows[0];
  const effective = row?.status === 'active' && row.expires_at && row.expires_at > new Date() ? 'active' : row && row.status !== 'active' ? (row.status as 'expired' | 'none') : 'none';
  const pending = await query<{ provider_order_id: string; amount: string; currency: string; created_at: Date }>(
    `SELECT provider_order_id, amount, currency, created_at FROM payment_transactions
     WHERE user_id = $1 AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  const price = premiumPrice();
  const environment = midtransEnvironment(loadConfig());
  return {
    plan: effective === 'active' ? 'PREMIUM' : 'FREEMIUM',
    subscription_status: effective === 'active' ? 'active' : row ? 'expired' : 'none',
    expires_at: row?.expires_at ? row.expires_at.toISOString() : null,
    pending_transaction: pending.rows[0]
      ? { order_id: pending.rows[0].provider_order_id, amount: Number(pending.rows[0].amount), currency: pending.rows[0].currency, created_at: pending.rows[0].created_at.toISOString() }
      : null,
    price_configured: price !== null,
    price_amount: price?.amount ?? null,
    currency: price?.currency ?? null,
    midtrans_environment: environment,
    snap_js_url: snapJsUrl(environment),
  };
}

/**
 * Create a pending internal transaction, then request a Snap token.
 * Order of operations matches SDD: pending row first, provider call second.
 * Nominal comes from server configuration; an unconfigured price refuses checkout
 * rather than creating a zero-amount transaction.
 */
export async function createCheckout(userId: string, userEmail: string, provider: PaymentProvider = createPaymentProvider()) {
  const price = premiumPrice();
  if (!price) throw new AppError(503, 'PRICE_NOT_CONFIGURED', 'Premium pricing has not been configured yet');

  const config = loadConfig();
  if (!config.MIDTRANS_SERVER_KEY) throw new AppError(503, 'PAYMENT_NOT_CONFIGURED', 'Payment gateway has not been configured');
  const environment = midtransEnvironment(config);
  // Midtrans caps order_id at 50 chars; "qalchemist-" + UUID = 47.
  const orderId = `qalchemist-${crypto.randomUUID()}`;
  const transaction = await query<{ id: string }>(
    `INSERT INTO payment_transactions (user_id, provider_order_id, amount, currency, status)
     VALUES ($1, $2, $3, $4, 'pending') RETURNING id`,
    [userId, orderId, price.amount, price.currency],
  );
  const transactionId = transaction.rows[0].id;

  let snap;
  try {
    snap = await provider.createTransaction({ order_id: orderId, gross_amount: price.amount, customer_email: userEmail });
  } catch {
    // Provider errors are normalized; the pending row is closed so it cannot be mistaken for a payable order.
    await query(`UPDATE payment_transactions SET status = 'failed' WHERE id = $1 AND status = 'pending'`, [transactionId]);
    throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'Payment provider request failed');
  }

  const checkoutUrl = `${snap.redirect_url}${snap.redirect_url.includes('?') ? '&' : '?'}order_id=${encodeURIComponent(orderId)}`;
  await query('UPDATE payment_transactions SET checkout_url = $2 WHERE id = $1', [transactionId, snap.redirect_url]);
  return {
    token: snap.token,
    redirect_url: snap.redirect_url,
    order_id: orderId,
    client_key: config.MIDTRANS_CLIENT_KEY,
    amount: price.amount,
    currency: price.currency,
    transaction_id: transactionId,
    checkout_url: checkoutUrl,
    midtrans_environment: environment,
    snap_js_url: snapJsUrl(environment),
  };
}

/** Midtrans transaction_status values that mean money moved and the payment is final. */
const PAID_STATUSES = new Set(['capture', 'settlement']);

const TERMINAL_NON_PAID = new Set(['deny', 'expire', 'cancel']);

/**
 * Process a verified webhook notification idempotently.
 * notification_fingerprint (UNIQUE) makes a replayed event a no-op; a subscription
 * already active for the same transaction is never extended twice.
 */
export async function processNotification(
  notification: {
    order_id: string; status_code: string; gross_amount: string; signature_key: string;
    transaction_status: string; transaction_id?: string; fraud_status?: string; currency?: string;
  },
  provider: PaymentProvider = createPaymentProvider(),
): Promise<{ outcome: 'paid' | 'ignored' | 'duplicate' | 'rejected' }> {
  if (!provider.verifySignature(notification)) return { outcome: 'rejected' };

  const fingerprint = crypto
    .createHash('sha256')
    .update(`${notification.order_id}|${notification.status_code}|${notification.gross_amount}|${notification.transaction_status}`)
    .digest('hex');

  return withTransaction(async (client) => {
    // Serialize per-order processing; duplicate events commit as no-ops.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [notification.order_id]);

    const transaction = await client.query<{ id: string; user_id: string; amount: string; currency: string; status: string }>(
      'SELECT id, user_id, amount, currency, status FROM payment_transactions WHERE provider_order_id = $1',
      [notification.order_id],
    );
    // Unknown order: nothing to attach the event to (payment_transaction_id is NOT
    // NULL), nothing to entitle — record nothing, report ignored.
    if (!transaction.rows[0]) return { outcome: 'ignored' as const };
    const tx = transaction.rows[0];

    const event = await client.query<{ id: string }>(
      `INSERT INTO payment_webhook_events
         (notification_fingerprint, payment_transaction_id, provider_order_id, provider_transaction_id,
          transaction_status, status_code, fraud_status, signature_verified, processing_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, 'received')
       ON CONFLICT (notification_fingerprint) DO NOTHING
       RETURNING id`,
      [fingerprint, tx.id, notification.order_id, notification.transaction_id ?? null, notification.transaction_status, notification.status_code, notification.fraud_status ?? null],
    );
    if (!event.rows[0]) return { outcome: 'duplicate' as const };

    // Gross amount must match the pending transaction exactly (string compare on normalized value).
    if (Number(notification.gross_amount) !== Number(tx.amount) || (notification.currency && notification.currency !== tx.currency)) {
      await client.query(`UPDATE payment_webhook_events SET processing_status = 'rejected' WHERE id = $1`, [event.rows[0].id]);
      return { outcome: 'rejected' as const };
    }

    if (PAID_STATUSES.has(notification.transaction_status) && (notification.fraud_status ?? 'accept') === 'accept') {
      // Only the event that flips the order pending -> paid grants Premium once; a later
      // capture/settlement notification for the same order must not extend it again.
      const paid = await client.query<{ id: string }>(
        `UPDATE payment_transactions SET status = 'paid', provider_transaction_id = $2, paid_at = now()
         WHERE id = $1 AND status = 'pending' RETURNING id`,
        [tx.id, notification.transaction_id ?? null],
      );
      if (!paid.rows[0]) {
        await client.query(`UPDATE payment_webhook_events SET processing_status = 'processed' WHERE id = $1`, [event.rows[0].id]);
        return { outcome: 'duplicate' as const };
      }

      // Idempotent subscription: extend only from an inactive/absent subscription.
      const existing = await client.query<{ id: string; expires_at: Date | null }>(
        `SELECT id, expires_at FROM subscriptions WHERE user_id = $1 AND plan_code = 'PREMIUM' AND status = 'active' ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        [tx.user_id],
      );
      const config = loadConfig();
      const durationMs = config.PREMIUM_DURATION_DAYS * 24 * 60 * 60 * 1000;
      let subscriptionId: string;
      if (existing.rows[0] && existing.rows[0].expires_at && existing.rows[0].expires_at > new Date()) {
        // A genuinely new paid order extends an active subscription from its expiry.
        subscriptionId = existing.rows[0].id;
        await client.query(`UPDATE subscriptions SET expires_at = $2 WHERE id = $1`, [subscriptionId, new Date(existing.rows[0].expires_at.getTime() + durationMs)]);
      } else if (existing.rows[0]) {
        subscriptionId = existing.rows[0].id;
        await client.query(`UPDATE subscriptions SET status = 'active', started_at = now(), expires_at = $2 WHERE id = $1`, [subscriptionId, new Date(Date.now() + durationMs)]);
      } else {
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO subscriptions (user_id, plan_code, status, started_at, expires_at) VALUES ($1, 'PREMIUM', 'active', now(), $2) RETURNING id`,
          [tx.user_id, new Date(Date.now() + durationMs)],
        );
        subscriptionId = inserted.rows[0].id;
      }
      await client.query(`UPDATE payment_transactions SET subscription_id = $2 WHERE id = $1`, [tx.id, subscriptionId]);
      await client.query(`UPDATE payment_webhook_events SET processing_status = 'processed' WHERE id = $1`, [event.rows[0].id]);
      return { outcome: 'paid' as const };
    }

    if (TERMINAL_NON_PAID.has(notification.transaction_status)) {
      await client.query(`UPDATE payment_transactions SET status = $2 WHERE id = $1 AND status = 'pending'`, [tx.id, notification.transaction_status]);
      await client.query(`UPDATE payment_webhook_events SET processing_status = 'processed' WHERE id = $1`, [event.rows[0].id]);
      return { outcome: 'ignored' as const };
    }

    // pending/other statuses: recorded, no entitlement change.
    await client.query(`UPDATE payment_webhook_events SET processing_status = 'processed' WHERE id = $1`, [event.rows[0].id]);
    return { outcome: 'ignored' as const };
  });
}
