import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  SESSION_SECRET: z.string().min(32),
  UPLOAD_DIR: z.string().default('./storage/uploads'),
  IMAGE_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  LOG_MAX_BYTES: z.coerce.number().int().positive().default(2 * 1024 * 1024),
  AI_PROVIDER: z.string().default('gemini'),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_FREEMIUM_MODEL: z.string().default('gemini-3.1-flash-lite'),
  GEMINI_PREMIUM_MODEL: z.string().default('gemini-3.5-flash'),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  MIDTRANS_MODE: z.enum(['sandbox', 'production']).default('sandbox'),
  MIDTRANS_SERVER_KEY: z.string().default(''),
  MIDTRANS_CLIENT_KEY: z.string().default(''),
  MIDTRANS_IS_PRODUCTION: z.coerce.boolean().default(false),
  PREMIUM_PRICE_IDR: z.string().default(''),
  PREMIUM_DURATION_DAYS: z.coerce.number().int().positive().default(30),
});

export type AppConfig = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = schema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment configuration: ${result.error.message}`);
  }
  return result.data;
}
