import crypto from 'node:crypto';
import { loadConfig } from '../../config/env.js';

export interface SnapTransactionRequest {
  order_id: string;
  gross_amount: number;
  customer_email: string;
}

export interface SnapTransactionResponse {
  token: string;
  redirect_url: string;
}

export interface PaymentProvider {
  readonly name: string;
  createTransaction(req: SnapTransactionRequest): Promise<SnapTransactionResponse>;
  verifySignature(input: { order_id: string; status_code: string; gross_amount: string; signature_key: string }): boolean;
}

/**
 * Midtrans Snap adapter. Sandbox by default; server key lives only in backend env.
 * Docs: https://docs.midtrans.com/docs/snap-snap-integration-guide (POST /snap/v1/transactions,
 * Basic auth = base64(SERVER_KEY + ':')); signature per https://docs.midtrans.com/docs/access-keys:
 * SHA512(order_id + status_code + gross_amount + secret) with gross_amount hashed EXACTLY as
 * received in the notification string ("10000.00").
 */
export class MidtransSnapProvider implements PaymentProvider {
  readonly name = 'midtrans-snap';

  private readonly baseUrl: string;
  private readonly secret: string;
  private readonly signatureSecret: string;
  private readonly fetchImpl: typeof fetch;

  constructor(
    private readonly options: {
      mode?: string;
      isProduction?: boolean;
      serverKey: string;
      signatureSecretKey?: string;
      fetchImpl?: typeof fetch;
    },
  ) {
    this.baseUrl =
      this.options.isProduction || this.options.mode === 'production'
        ? 'https://app.midtrans.com'
        : 'https://app.sandbox.midtrans.com';
    this.secret = this.options.serverKey;
    this.signatureSecret = this.options.signatureSecretKey || this.options.serverKey;
    this.fetchImpl = this.options.fetchImpl ?? fetch;
  }

  async createTransaction(req: SnapTransactionRequest): Promise<SnapTransactionResponse> {
    if (!this.secret) throw new Error('PAYMENT_NOT_CONFIGURED');
    const auth = Buffer.from(`${this.secret}:`).toString('base64');
    const res = await this.fetchImpl(`${this.baseUrl}/snap/v1/transactions`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
      body: JSON.stringify({
        transaction_details: { order_id: req.order_id, gross_amount: req.gross_amount },
        customer_details: { email: req.customer_email },
      }),
    });
    if (!res.ok) throw new Error(`PAYMENT_PROVIDER_ERROR_${res.status}`);
    const body = (await res.json()) as { token?: string; redirect_url?: string };
    if (!body.token || !body.redirect_url) throw new Error('PAYMENT_PROVIDER_ERROR_MALFORMED');
    return { token: body.token, redirect_url: body.redirect_url };
  }

  verifySignature(input: { order_id: string; status_code: string; gross_amount: string; signature_key: string }): boolean {
    if (!this.signatureSecret) return false;
    const expected = crypto
      .createHash('sha512')
      .update(`${input.order_id}${input.status_code}${input.gross_amount}${this.signatureSecret}`)
      .digest('hex');
    const expectedBuf = Buffer.from(expected);
    const receivedBuf = Buffer.from(input.signature_key);
    // Length check first: timingSafeEqual throws RangeError on different lengths.
    return expectedBuf.length === receivedBuf.length && crypto.timingSafeEqual(expectedBuf, receivedBuf);
  }
}

/** Single source for sandbox vs production, shared by Snap API base URL and the frontend script URL. */
export function midtransEnvironment(config: { MIDTRANS_MODE: string; MIDTRANS_IS_PRODUCTION: boolean }): 'sandbox' | 'production' {
  return config.MIDTRANS_IS_PRODUCTION || config.MIDTRANS_MODE === 'production' ? 'production' : 'sandbox';
}

export function snapJsUrl(environment: 'sandbox' | 'production'): string {
  return environment === 'production' ? 'https://app.midtrans.com/snap/snap.js' : 'https://app.sandbox.midtrans.com/snap/snap.js';
}

export function createPaymentProvider(): PaymentProvider {
  const config = loadConfig();
  return new MidtransSnapProvider({
    mode: config.MIDTRANS_MODE,
    isProduction: config.MIDTRANS_IS_PRODUCTION,
    serverKey: config.MIDTRANS_SERVER_KEY,
    signatureSecretKey: config.MIDTRANS_SIGNATURE_SECRET_KEY,
  });
}
