import { query, type Queryable } from '../../database/db.js';
import { DEFAULT_PLAN, getPlanDefinition, type PlanCode } from './plans.config.js';

export interface EffectiveEntitlement {
  plan: PlanCode;
  quotaLimit: number;
  subscriptionId: string | null;
  subscriptionExpiresAt: Date | null;
}

/**
 * Premium only when a subscription row is active AND expires_at is in the future.
 * Expired/canceled/pending subscriptions fall back to Freemium; old reports/results are untouched.
 */
export async function getEffectiveEntitlement(
  userId: string,
  now: Date = new Date(),
  client: Queryable = { query: query },
): Promise<EffectiveEntitlement> {
  const result = await client.query<{ plan_code: string; id: string; expires_at: Date | null }>(
    `SELECT s.plan_code, s.id, s.expires_at
     FROM subscriptions s
     WHERE s.user_id = $1 AND s.status = 'active'
       AND s.expires_at IS NOT NULL AND s.expires_at > $2
     ORDER BY s.expires_at DESC
     LIMIT 1`,
    [userId, now],
  );
  const active = result.rows[0];
  if (active && active.plan_code === 'PREMIUM') {
    const premium = getPlanDefinition('PREMIUM');
    return { plan: 'PREMIUM', quotaLimit: premium.quotaLimit, subscriptionId: active.id, subscriptionExpiresAt: active.expires_at };
  }
  const freemium = getPlanDefinition(DEFAULT_PLAN);
  return { plan: freemium.code, quotaLimit: freemium.quotaLimit, subscriptionId: null, subscriptionExpiresAt: null };
}
