import type { RequestHandler } from 'express';
import { query } from '../../database/db.js';
import { AppError } from '../../middleware/errors.js';
import { projectSchema } from '../../middleware/validation.js';
const owner = (req: Parameters<RequestHandler>[0]) => { if (!req.user) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required'); return req.user.id; };
export const listProjects: RequestHandler = async (req,res,next) => { try { res.json({ projects: (await query('SELECT id,name,description,github_repository,github_default_branch,created_at FROM projects WHERE owner_user_id=$1 ORDER BY created_at DESC',[owner(req)])).rows }); } catch(e){next(e);} };
export const createProject: RequestHandler = async (req,res,next) => { try { const data=projectSchema.parse(req.body); res.status(201).json({ project:(await query('INSERT INTO projects(owner_user_id,name,description) VALUES($1,$2,$3) RETURNING id,name,description,github_repository,github_default_branch,created_at',[owner(req),data.name,data.description ?? null])).rows[0] }); } catch(e){next(e);} };
export const getProject: RequestHandler = async (req,res,next) => { try { const r=await query('SELECT id,name,description,github_repository,github_default_branch,created_at FROM projects WHERE id=$1 AND owner_user_id=$2',[req.params.projectId,owner(req)]); if(!r.rows[0]) throw new AppError(404,'PROJECT_NOT_FOUND','Project not found'); res.json({project:r.rows[0]}); } catch(e){next(e);} };
