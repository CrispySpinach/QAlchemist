import { Router } from 'express';
import { loadConfig } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { createEvidenceUpload } from './evidence.upload.js';
import { deleteEvidence, downloadEvidence, uploadEvidence } from './evidence.controller.js';

// Per-route auth (not router.use): avoids walling off later-mounted /api routes.
export const evidenceRouter = Router();

const upload = createEvidenceUpload({ allowLogs: true, maxFiles: loadConfig().EVIDENCE_MAX_FILES });

evidenceRouter.post('/bug-reports/:reportId/evidence', authenticate, upload.array('files'), uploadEvidence);
evidenceRouter.get('/bug-reports/:reportId/evidence/:evidenceId', authenticate, downloadEvidence);
evidenceRouter.delete('/bug-reports/:reportId/evidence/:evidenceId', authenticate, deleteEvidence);
