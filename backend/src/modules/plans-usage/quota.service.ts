import { pool, withTransaction, type Queryable } from '../../database/db.js';
import { AppError } from '../../middleware/errors.js';
import { getEffectiveEntitlement, type EffectiveEntitlement } from './entitlement.service.js';
import { currentUtcPeriod } from './plans.config.js';

export interface UsageSummary {
  plan: string;
  used: number;
  limit: number;
  remaining: number;
  period_start: string;
  period_end: string;
}

const db: Queryable = pool;

/**
 * Units consumed in the UTC period: charged records PLUS in-flight `processing`
 * analyses (reservations) so concurrent requests cannot exceed the limit.
 */
async function usedUnits(userId: string, periodStart: Date, client: Queryable): Promise<number> {
  const result = await client.query<{ total: string }>(
    `SELECT COALESCE((
        SELECT SUM(charged_units) FROM ai_usage_records WHERE user_id = $1 AND period_start = $2
      ), 0) + COALESCE((
        SELECT COUNT(*) FROM ai_analyses a
        JOIN bug_reports br ON br.id = a.bug_report_id
        JOIN projects p ON p.id = br.project_id
        WHERE p.owner_user_id = $1 AND a.status = 'processing' AND a.started_at >= $2
      ), 0) AS total`,
    [userId, periodStart],
  );
  return Number(result.rows[0]?.total ?? 0);
}

/** GET /api/usage payload. Filtered strictly by user_id — never exposes other accounts. */
export async function getUsageSummary(userId: string, now: Date = new Date()): Promise<UsageSummary> {
  const entitlement = await getEffectiveEntitlement(userId, now);
  const { periodStart, periodEnd } = currentUtcPeriod(now);
  const used = await usedUnits(userId, periodStart, db);
  return {
    plan: entitlement.plan,
    used,
    limit: entitlement.quotaLimit,
    remaining: Math.max(entitlement.quotaLimit - used, 0),
    period_start: periodStart.toISOString(),
    period_end: periodEnd.toISOString(),
  };
}

export interface QuotaReservation {
  analysisId: string;
  entitlement: EffectiveEntitlement;
  periodStart: Date;
  periodEnd: Date;
}

/**
 * Atomically reserve one quota unit and create the `processing` analysis row.
 *
 * Concurrency strategy: a transaction-scoped advisory lock on the user serializes
 * concurrent analyze requests for the same account. Inside the lock, usage (charged
 * records + open reservations) is counted against the effective plan limit; if the
 * limit is reached, QUOTA_EXCEEDED is thrown and the AI provider is never called.
 * The reservation is released automatically when the analysis is marked completed
 * (converted into an ai_usage_records charge) or failed (no charge).
 *
 * Assumption: a `processing` analysis that never reaches a terminal state (process
 * crash) keeps holding its reservation until it is retried or the period resets.
 */
export async function reserveQuotaOrThrow(
  userId: string,
  aiAnalysisInsert: (client: Queryable, modelKey: string) => Promise<{ analysisId: string; modelKey: string }>,
  now: Date = new Date(),
): Promise<QuotaReservation> {
  return withTransaction(async (client) => {
    // Serialize per-account quota decisions; released automatically at COMMIT/ROLLBACK.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [userId]);
    const entitlement = await getEffectiveEntitlement(userId, now, client);
    const { periodStart, periodEnd } = currentUtcPeriod(now);
    const used = await usedUnits(userId, periodStart, client);
    if (used >= entitlement.quotaLimit) {
      throw new AppError(403, 'QUOTA_EXCEEDED', 'Analysis quota for the current period has been exhausted', {
        plan: entitlement.plan,
        limit: entitlement.quotaLimit,
        used,
        period_start: periodStart.toISOString(),
        period_end: periodEnd.toISOString(),
        reset_at: periodEnd.toISOString(),
      });
    }
    const { analysisId, modelKey } = await aiAnalysisInsert(client, entitlement.plan === 'PREMIUM' ? 'premium' : 'freemium');
    return { analysisId, entitlement, periodStart, periodEnd };
  });
}

/**
 * Charge one unit for a completed analysis. `ai_usage_records.ai_analysis_id` is UNIQUE,
 * so one analysis can never be charged twice; ON CONFLICT DO NOTHING keeps the insert
 * idempotent under any retry race. Must run in the same transaction that flips the
 * analysis to `completed`.
 */
export async function chargeQuota(
  userId: string,
  aiAnalysisId: string,
  periodStart: Date,
  modelKey: string,
  client: Queryable,
): Promise<void> {
  await client.query(
    `INSERT INTO ai_usage_records (ai_analysis_id, user_id, period_start, model_key, charged_units)
     VALUES ($1, $2, $3, $4, 1)
     ON CONFLICT (ai_analysis_id) DO NOTHING`,
    [aiAnalysisId, userId, periodStart, modelKey],
  );
}
