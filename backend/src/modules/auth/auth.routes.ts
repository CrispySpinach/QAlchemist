import { Router } from 'express';
import type { RequestHandler } from 'express';
import { login, logout, me, register } from './auth.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errors.js';

// shortcut: in-memory per-process counter, resets on restart; move to a shared store if run multi-instance.
const loginAttempts = new Map<string, number[]>();
const loginLimiter: RequestHandler = (req, _res, next) => {
  const now = Date.now();
  const key = `${req.ip}:${String((req.body as { email?: unknown })?.email ?? '').toLowerCase()}`;
  const recent = (loginAttempts.get(key) ?? []).filter((t) => now - t < 15 * 60 * 1000);
  if (recent.length >= 20) return next(new AppError(429, 'RATE_LIMITED', 'Too many login attempts; try again later'));
  recent.push(now);
  loginAttempts.set(key, recent);
  next();
};

export const authRouter = Router();
authRouter.post('/register', register); authRouter.post('/login', loginLimiter, login); authRouter.post('/logout', logout); authRouter.get('/me', authenticate, me);
