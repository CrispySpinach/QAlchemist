import crypto from 'node:crypto';
import { loadConfig } from '../src/config/env.js';
import { pool } from '../src/database/db.js';
import { processNotification } from '../src/modules/billing/billing.service.js';
import { createPaymentProvider, midtransEnvironment } from '../src/integrations/payment-provider/midtrans-snap.provider.js';

/**
 * Reconcile a paid Midtrans order when the server-to-server webhook was missed
 * (for example during local development without a public tunnel):
 *   npm run billing:sync --workspace @qalchemist/backend -- <order_id>
 * Fetches the authoritative Midtrans status, signs the notification with the
 * configured server-side secret and runs the same verified webhook path.
 */
const orderId = process.argv[2]?.trim();
if (!orderId) {
  console.error('Usage: npm run billing:sync --workspace @qalchemist/backend -- <order_id>');
  process.exit(1);
}

const config = loadConfig();
if (!config.MIDTRANS_SERVER_KEY) {
  console.error('MIDTRANS_SERVER_KEY is not configured');
  process.exit(1);
}

const environment = midtransEnvironment(config);
const baseUrl = environment === 'production' ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
const auth = Buffer.from(`${config.MIDTRANS_SERVER_KEY}:`).toString('base64');

try {
  const response = await fetch(`${baseUrl}/v2/${encodeURIComponent(orderId)}/status`, {
    headers: { Accept: 'application/json', Authorization: `Basic ${auth}` },
  });
  const status = (await response.json()) as Record<string, unknown>;
  if (!response.ok || typeof status.transaction_status !== 'string') {
    console.error(`Midtrans status lookup failed for ${orderId}: HTTP ${response.status}, status_code=${String(status.status_code ?? 'unknown')}`);
    process.exitCode = 1;
  } else {
    const notification = {
      order_id: orderId,
      status_code: String(status.status_code ?? ''),
      gross_amount: String(status.gross_amount ?? ''),
      transaction_status: status.transaction_status,
      fraud_status: status.fraud_status ? String(status.fraud_status) : undefined,
      transaction_id: status.transaction_id ? String(status.transaction_id) : undefined,
      currency: status.currency ? String(status.currency) : undefined,
    };
    const secret = config.MIDTRANS_SIGNATURE_SECRET_KEY || config.MIDTRANS_SERVER_KEY;
    const signatureKey = crypto
      .createHash('sha512')
      .update(`${notification.order_id}${notification.status_code}${notification.gross_amount}${secret}`)
      .digest('hex');
    const outcome = await processNotification({ ...notification, signature_key: signatureKey }, createPaymentProvider());
    console.log(JSON.stringify({ order_id: orderId, transaction_status: notification.transaction_status, outcome }));
  }
} finally {
  await pool.end();
}
