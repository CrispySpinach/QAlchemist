import { pool, query, withTransaction, type Queryable } from '../../database/db.js';
import { AppError } from '../../middleware/errors.js';
import { loadConfig } from '../../config/env.js';
import { AnalysisService } from './analysis.service.js';
import { createAIAnalysisRuntime } from './runtime.js';
import { LLMProviderError } from '../../integrations/llm-provider/types.js';
import type { AnalysisInput, AnalysisResult, LLMProvider } from '../../integrations/llm-provider/types.js';
import { reserveQuotaOrThrow, chargeQuota } from '../plans-usage/quota.service.js';
import { getPlanDefinition } from '../plans-usage/plans.config.js';

export interface AnalyzeOutcome {
  analysisId: string;
  status: 'completed' | 'failed';
  result?: AnalysisResult;
  reused?: boolean;
}

interface ReportContext {
  reportId: string;
  title: string;
  description: string;
  expectedBehavior: string | null;
  actualBehavior: string | null;
  evidence: Array<{ kind: 'image' | 'log'; mimeType: string; data: string; fileName?: string }>;
}

async function loadReportContext(reportId: string, userId: string): Promise<ReportContext> {
  const report = await query<{ id: string; title: string; description: string; expected_behavior: string | null; actual_behavior: string | null }>(
    `SELECT br.id, br.title, br.description, br.expected_behavior, br.actual_behavior
     FROM bug_reports br JOIN projects p ON p.id = br.project_id
     WHERE br.id = $1 AND p.owner_user_id = $2`,
    [reportId, userId],
  );
  if (!report.rows[0]) throw new AppError(404, 'REPORT_NOT_FOUND', 'Bug report not found');
  const row = report.rows[0];
  const evidenceRows = await query<{ mime_type: string; file_name: string; storage_key: string; storage_provider: string; category: 'image' | 'log' }>(
    'SELECT mime_type, file_name, storage_key, storage_provider, category FROM evidence_files WHERE bug_report_id = $1 ORDER BY created_at',
    [reportId],
  );
  const { getStorageProvider } = await import('../evidence/storage/index.js');
  const evidence: ReportContext['evidence'] = [];
  for (const e of evidenceRows.rows) {
    try {
      const object = await getStorageProvider(e.storage_provider).getObject({ key: e.storage_key });
      if (!object) continue;
      const data = object.data.toString('base64');
      evidence.push({ kind: e.category === 'image' ? 'image' : 'log', mimeType: e.mime_type, data, fileName: e.file_name });
    } catch { /* missing/unreadable file is skipped; report text is still analyzable */ }
  }
  return {
    reportId, title: row.title, description: row.description,
    expectedBehavior: row.expected_behavior, actualBehavior: row.actual_behavior, evidence,
  };
}

function toAnalysisInput(ctx: ReportContext): AnalysisInput {
  return {
    title: ctx.title,
    description: ctx.description,
    expectedBehavior: ctx.expectedBehavior ?? undefined,
    actualBehavior: ctx.actualBehavior ?? undefined,
    evidence: ctx.evidence,
  };
}

/**
 * Analyze orchestration with quota guard and idempotency.
 *
 * Idempotency: `idempotencyKey` (from client header or derived from reportId) maps to
 * ai_analyses.idempotency_key (UNIQUE). A repeat request returns the original analysis
 * instead of charging again — double click or network retry never double charges.
 * Concurrency: quota reservation runs in a transaction with a per-user advisory lock;
 * the provider is called only after the reservation commits.
 */
export async function analyzeReport(userId: string, reportId: string, idempotencyKey: string, injectedProvider?: LLMProvider): Promise<AnalyzeOutcome> {
  const config = loadConfig();
  const { registry, modelRouter } = createAIAnalysisRuntime(config, injectedProvider);

  // Idempotency fast path: reuse the original analysis for the same key.
  const existing = await query<{ id: string; status: string; result: AnalysisResult | null }>(
    'SELECT id, status, result FROM ai_analyses WHERE idempotency_key = $1',
    [idempotencyKey],
  );
  if (existing.rows[0]) {
    const row = existing.rows[0];
    return { analysisId: row.id, status: row.status === 'completed' ? 'completed' : 'failed', result: row.result ?? undefined, reused: true };
  }

  const ctx = await loadReportContext(reportId, userId);

  const reservation = await reserveQuotaOrThrow(userId, async (client: Queryable, modelKey: string) => {
    const plan = modelKey === 'premium' ? 'PREMIUM' : 'FREEMIUM';
    const insertRoute = modelRouter.route(plan);
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO ai_analyses (bug_report_id, status, provider, model_key, idempotency_key)
       VALUES ($1, 'processing', $2, $3, $4) RETURNING id`,
      [reportId, insertRoute.provider, modelKey, idempotencyKey],
    );
    return { analysisId: inserted.rows[0].id, modelKey };
  });

  const { analysisId, periodStart } = reservation;
  const route = modelRouter.route(reservation.entitlement.plan);
  const analysisService = new AnalysisService(registry.get(route.provider), async () => undefined, route.model, config.AI_REQUEST_TIMEOUT_MS);
  const input = toAnalysisInput(ctx);

  try {
    const result = await analysisService.analyze(input);
    await withTransaction(async (client) => {
      await client.query(`UPDATE ai_analyses SET status = 'completed', result = $2, completed_at = now() WHERE id = $1`, [analysisId, result]);
      await chargeQuota(userId, analysisId, periodStart, route.model, client);
    });
    return { analysisId, status: 'completed', result };
  } catch (error) {
    const message = error instanceof LLMProviderError ? error.code : 'AI_PROVIDER_ERROR';
    await query(`UPDATE ai_analyses SET status = 'failed', error_message = $2, completed_at = now() WHERE id = $1`, [analysisId, message]);
    // No charge: failure paths (provider error, timeout, invalid output) never consume quota.
    throw error instanceof AppError ? error : new AppError(502, message, 'AI analysis failed; quota was not consumed');
  }
}

export function deriveIdempotencyKey(reportId: string, headerKey: string | undefined): string {
  // Client may send Idempotency-Key; otherwise one analysis per report is derived.
  const raw = headerKey?.trim() || reportId;
  const key = `analyze:${reportId}:${raw}`.slice(0, 100);
  return key;
}

export { getPlanDefinition };
export const plansDb = pool;
