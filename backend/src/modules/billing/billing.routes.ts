import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { createCheckout, getBillingStatus, processNotification } from './billing.service.js';

export const billingRouter = Router();

billingRouter.post('/billing/checkout', authenticate, async (req, res, next) => {
  try {
    const checkout = await createCheckout(req.user!.id, req.user!.email);
    res.status(201).json(checkout);
  } catch (error) { next(error); }
});

billingRouter.get('/billing/status', authenticate, async (req, res, next) => {
  try {
    res.json(await getBillingStatus(req.user!.id));
  } catch (error) { next(error); }
});

// Midtrans notification endpoint: server-to-server, deliberately NO session auth —
// Midtrans has no cookie. Authenticity comes from signature verification instead.
billingRouter.post('/webhooks/payment', async (req, res, next) => {
  try {
    const body = req.body as Record<string, unknown>;
    const result = await processNotification({
      order_id: String(body.order_id ?? ''),
      status_code: String(body.status_code ?? ''),
      gross_amount: String(body.gross_amount ?? ''),
      signature_key: String(body.signature_key ?? ''),
      transaction_status: String(body.transaction_status ?? ''),
      transaction_id: body.transaction_id ? String(body.transaction_id) : undefined,
      fraud_status: body.fraud_status ? String(body.fraud_status) : undefined,
      currency: body.currency ? String(body.currency) : undefined,
    });
    // Always 200 so Midtrans does not retry on legitimately handled/ignored events;
    // the outcome (paid/ignored/duplicate/rejected) is reported in the body.
    res.status(200).json({ outcome: result.outcome });
  } catch (error) { next(error); }
});
