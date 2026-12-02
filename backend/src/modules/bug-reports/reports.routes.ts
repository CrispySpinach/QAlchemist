import { Router } from 'express'; import { authenticate } from '../../middleware/auth.js'; import { createReport,getReport,listReports,updateStatus,exportReport } from './reports.controller.js';
// Per-route auth (not router.use): this router is mounted at /api, and a router-level
// wall would also block later-mounted unauthenticated routes like the Midtrans webhook.
export const reportRouter=Router(); reportRouter.post('/projects/:projectId/bug-reports',authenticate,createReport); reportRouter.get('/projects/:projectId/bug-reports',authenticate,listReports); reportRouter.get('/bug-reports/:reportId',authenticate,getReport); reportRouter.get('/bug-reports/:reportId/export',authenticate,exportReport); reportRouter.patch('/bug-reports/:reportId/status',authenticate,updateStatus);
