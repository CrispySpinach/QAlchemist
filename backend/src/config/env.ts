import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  // Comma-separated explicit allowlist, e.g. https://qalchemist.app,https://www.qalchemist.app
  // Default is local Vite dev server; production must configure the real frontend origin(s).
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  SESSION_SECRET: z.string().min(32),
  STORAGE_PROVIDER: z.enum(['local', 'r2']).default('local'),
  UPLOAD_DIR: z.string().trim().min(1).default('./storage/uploads'),
  // Cloudflare R2 (S3-compatible). Required only when STORAGE_PROVIDER=r2.
  R2_ACCOUNT_ID: z.string().trim().default(''),
  R2_ACCESS_KEY_ID: z.string().default(''),
  R2_SECRET_ACCESS_KEY: z.string().default(''),
  R2_BUCKET_NAME: z.string().trim().default(''),
  R2_ENDPOINT: z.string().trim().default(''),
  R2_REGION: z.string().trim().default('auto'),
  IMAGE_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  LOG_MAX_BYTES: z.coerce.number().int().positive().default(2 * 1024 * 1024),
  EVIDENCE_MAX_FILES: z.coerce.number().int().positive().max(50).default(10),
  AI_PROVIDER: z.string().default('gemini'),
  // Empty = premium analyses reuse AI_PROVIDER.
  AI_PREMIUM_PROVIDER: z.string().default(''),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_FREEMIUM_MODEL: z.string().default('gemini-3.1-flash-lite'),
  GEMINI_PREMIUM_MODEL: z.string().default('gemini-3.5-flash'),
  // InferHub speaks OpenAI-compatible /v1/chat/completions (base URL already includes /v1).
  INFERHUB_API_KEY: z.string().default(''),
  INFERHUB_BASE_URL: z.string().url().default('https://api.inferhub.dev/v1'),
  INFERHUB_PREMIUM_MODEL: z.string().default('ali/deepseek-v4.1-flash'),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  // GitHub repository browsing. Token is optional: public repos work without it,
  // but unauthenticated requests are limited to 60/hour per IP.
  GITHUB_TOKEN: z.string().default(''),
  GITHUB_API_BASE_URL: z.string().url().default('https://api.github.com'),
  MIDTRANS_MODE: z.enum(['sandbox', 'production']).default('sandbox'),
  MIDTRANS_SERVER_KEY: z.string().default(''),
  MIDTRANS_CLIENT_KEY: z.string().default(''),
  // Midtrans accounts created/rotated after 28 Oct 2026 sign webhooks with a separate Signature Secret Key;
  // empty means legacy accounts where the Server Key is also the signature secret.
  MIDTRANS_SIGNATURE_SECRET_KEY: z.string().default(''),
  // z.coerce.boolean() treats the string "false" as true; parse the literal explicitly.
  MIDTRANS_IS_PRODUCTION: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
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
