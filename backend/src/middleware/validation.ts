import { z } from 'zod';

export const registerSchema = z.object({ email: z.string().email().max(255), password: z.string().min(8).max(128) });
export const loginSchema = registerSchema;
export const projectSchema = z.object({ name: z.string().trim().min(1).max(150), description: z.string().max(5000).optional() });
export const reportSchema = z.object({
  title: z.string().trim().min(1).max(200), description: z.string().min(1).max(50000),
  expected_behavior: z.string().max(50000).optional(), actual_behavior: z.string().max(50000).optional(),
  environment_info: z.record(z.string(), z.unknown()).optional(), source_type: z.enum(['dashboard', 'widget']).default('dashboard'),
});
export const statusSchema = z.object({ status: z.enum(['Open', 'In Progress', 'Resolved']) });
