import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errors.js';
import { analyzeReport, deriveIdempotencyKey } from './analysis.orchestrator.js';

export const analysisRouter = Router();

// Per-route auth (not router.use): avoids walling off later-mounted /api routes
// such as the unauthenticated Midtrans webhook.
analysisRouter.post('/bug-reports/:reportId/analyze', authenticate, async (req, res, next) => {
  try {
    const reportId = String(req.params.reportId);
    const idempotencyKey = deriveIdempotencyKey(reportId, req.headers['idempotency-key'] as string | undefined);
    const outcome = await analyzeReport(req.user!.id, reportId, idempotencyKey);
    res.status(outcome.reused ? 200 : 202).json({ analysis: { id: outcome.analysisId, status: outcome.status, result: outcome.result ?? null } });
  } catch (error) { next(error); }
});

analysisRouter.get('/ai-analyses/:analysisId', authenticate, async (req, res, next) => {
  try {
    const { query } = await import('../../database/db.js');
    const result = await query(
      `SELECT a.id, a.status, a.result, a.error_message, a.started_at, a.completed_at
       FROM ai_analyses a
       JOIN bug_reports br ON br.id = a.bug_report_id
       JOIN projects p ON p.id = br.project_id
       WHERE a.id = $1 AND p.owner_user_id = $2`,
      [String(req.params.analysisId), req.user!.id],
    );
    if (!result.rows[0]) throw new AppError(404, 'ANALYSIS_NOT_FOUND', 'Analysis not found');
    res.json({ analysis: result.rows[0] });
  } catch (error) { next(error); }
});
