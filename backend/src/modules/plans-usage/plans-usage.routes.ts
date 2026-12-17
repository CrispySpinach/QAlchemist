import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { getUsageSummary } from './quota.service.js';
import { PLAN_DEFINITIONS } from './plans.config.js';
import { premiumPrice } from '../billing/billing.service.js';
import { loadConfig } from '../../config/env.js';

export const plansUsageRouter = Router();

// Per-route auth: this router is mounted at /api, so router.use(authenticate)
// would wall off every later /api route including the Midtrans webhook.
plansUsageRouter.get('/usage', authenticate, async (req, res, next) => {
  try {
    const usage = await getUsageSummary(req.user!.id);
    res.json(usage);
  } catch (error) { next(error); }
});

plansUsageRouter.get('/plans', (_req, res) => {
  const price = premiumPrice();
  const durationDays = loadConfig().PREMIUM_DURATION_DAYS;
  res.json({
    plans: Object.values(PLAN_DEFINITIONS).map((p) => {
      const premium = p.code === 'PREMIUM';
      const priced = premium && price !== null;
      return {
        code: p.code,
        display_name: p.displayName,
        quota_limit: p.quotaLimit,
        quota_period: p.quotaPeriod,
        widget_enabled: p.widgetEnabled,
        // Price comes from backend config so the landing/dashboard never hardcode an amount.
        price_amount: priced ? price.amount : null,
        currency: priced ? price.currency : null,
        duration_days: premium ? durationDays : null,
        price_configured: priced,
      };
    }),
  });
});
