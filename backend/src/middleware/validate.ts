import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { AppError } from './errors.js';

export const validate = (schema: z.ZodType): RequestHandler => (req, _res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) return next(new AppError(400, 'VALIDATION_ERROR', result.error.message));
  req.body = result.data;
  next();
};
