import { Router } from 'express'; import { authenticate } from '../../middleware/auth.js'; import { createProject, getProject, listProjects } from './projects.controller.js';
// Per-route auth (not router.use): avoids walling off later-mounted /api routes.
export const projectRouter=Router(); projectRouter.get('/',authenticate,listProjects); projectRouter.post('/',authenticate,createProject); projectRouter.get('/:projectId',authenticate,getProject);
