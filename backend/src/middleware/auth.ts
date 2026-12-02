import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from './errors.js';
import jwt from 'jsonwebtoken';
import { loadConfig } from '../config/env.js';
import { query } from '../database/db.js';

export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const token = req.cookies?.qalchemist_session as string | undefined;
    if (!token) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
    const payload = jwt.verify(token, loadConfig().SESSION_SECRET) as { userId: string };
    const result = await query<{ id: string; email: string }>('SELECT id, email FROM users WHERE id = $1', [payload.userId]);
    if (!result.rows[0]) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
    req.user = result.rows[0];
    next();
  } catch (error) { next(error instanceof AppError ? error : new AppError(401, 'UNAUTHENTICATED', 'Authentication required')); }
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) return res.status(error.statusCode).json({ error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) } });
  if (error instanceof jwt.JsonWebTokenError) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });
  console.error('Unhandled request error', error instanceof Error ? `${error.name}: ${error.message}` : error);
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
};
