import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { RequestHandler } from 'express';
import { query } from '../../database/db.js';
import { loadConfig } from '../../config/env.js';
import { AppError } from '../../middleware/errors.js';
import { registerSchema } from '../../middleware/validation.js';
import { getEffectiveEntitlement } from '../plans-usage/entitlement.service.js';

const cookieOptions = () => ({ httpOnly: true, sameSite: 'lax' as const, secure: loadConfig().NODE_ENV === 'production', maxAge: 7 * 24 * 60 * 60 * 1000 });
export const register: RequestHandler = async (req, res, next) => { try {
  const { email, password } = registerSchema.parse(req.body); const normalized = email.toLowerCase();
  const hash = await bcrypt.hash(password, 12); const result = await query<{ id: string; email: string }>('INSERT INTO users(email,password_hash) VALUES($1,$2) RETURNING id,email', [normalized, hash]);
  const token = jwt.sign({ userId: result.rows[0].id }, loadConfig().SESSION_SECRET, { expiresIn: '7d' }); res.cookie('qalchemist_session', token, cookieOptions()); res.status(201).json({ user: result.rows[0] });
} catch (e) { next((e as { code?: string }).code === '23505' ? new AppError(409, 'EMAIL_EXISTS', 'Email is already registered') : e); } };
export const login: RequestHandler = async (req, res, next) => { try {
  const { email, password } = registerSchema.parse(req.body); const result = await query<{ id: string; email: string; password_hash: string }>('SELECT id,email,password_hash FROM users WHERE email=$1', [email.toLowerCase()]);
  const user = result.rows[0]; if (!user || !(await bcrypt.compare(password, user.password_hash))) throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  const token = jwt.sign({ userId: user.id }, loadConfig().SESSION_SECRET, { expiresIn: '7d' }); res.cookie('qalchemist_session', token, cookieOptions()).json({ user: { id: user.id, email: user.email } });
} catch (e) { next(e); } };
export const logout: RequestHandler = (_req, res) => { res.clearCookie('qalchemist_session', { httpOnly: true, sameSite: 'lax', secure: loadConfig().NODE_ENV === 'production' }).status(204).send(); };
export const me: RequestHandler = async (req, res, next) => { try {
  const entitlement = await getEffectiveEntitlement(req.user!.id);
  res.json({ user: req.user, plan: entitlement.plan, quota_limit: entitlement.quotaLimit });
} catch (e) { next(e); } };
