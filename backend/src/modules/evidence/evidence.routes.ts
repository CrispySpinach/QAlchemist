import { Router } from 'express'; import { authenticate } from '../../middleware/auth.js'; import { upload,uploadEvidence } from './evidence.controller.js';
// Per-route auth (not router.use): avoids walling off later-mounted /api routes.
export const evidenceRouter=Router(); evidenceRouter.post('/bug-reports/:reportId/evidence',authenticate,upload,uploadEvidence);
