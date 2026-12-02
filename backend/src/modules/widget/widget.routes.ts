import crypto from 'node:crypto';
import { Router } from 'express';
import { query, withTransaction } from '../../database/db.js';
import { authenticate } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errors.js';
import { z } from 'zod';
import multer from 'multer';
import { loadConfig } from '../../config/env.js';

const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: loadConfig().IMAGE_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (imageTypes.has(file.mimetype)) cb(null, true);
    else cb(new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Only PNG, JPEG, or WebP screenshots are allowed'));
  },
});

export const widgetRouter = Router();

// --- Public key helpers ------------------------------------------------------

const KEY_PREFIX_LEN = 12;

function generateKey(): { key: string; hash: string; prefix: string } {
  const key = `qa_wid_${crypto.randomBytes(24).toString('base64url')}`;
  return { key, hash: crypto.createHash('sha256').update(key).digest('hex'), prefix: key.slice(0, KEY_PREFIX_LEN) };
}

function normalizeDomain(host: string): string {
  return host.toLowerCase().replace(/^https?:\/\//, '').replace(/:\d+$/, '').replace(/^www\./, '');
}

// --- Dashboard management (session auth) ------------------------------------

const configSchema = z.object({
  allowed_domains: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  enabled: z.boolean().default(false),
});

/** Create (or rotate) the project's widget key. Full key shown once, in this response. */
widgetRouter.post('/projects/:projectId/widget/rotate-key', authenticate, async (req, res, next) => {
  try {
    const owned = await query('SELECT id FROM projects WHERE id = $1 AND owner_user_id = $2', [String(req.params.projectId), req.user!.id]);
    if (!owned.rows[0]) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');

    const { key, hash, prefix } = generateKey();
    const existing = await query('SELECT id FROM widget_integrations WHERE project_id = $1', [String(req.params.projectId)]);
    if (existing.rows[0]) {
      await query('UPDATE widget_integrations SET public_key_hash = $2, key_prefix = $3, updated_at = now() WHERE id = $1', [existing.rows[0].id, hash, prefix]);
    } else {
      await query('INSERT INTO widget_integrations (project_id, public_key_hash, key_prefix, allowed_domains, enabled) VALUES ($1, $2, $3, $4::jsonb, false)', [String(req.params.projectId), hash, prefix, '[]']);
    }
    res.status(201).json({ project_key: key, key_prefix: prefix, note: 'Store this key now — it is shown only once.' });
  } catch (e) { next(e); }
});

widgetRouter.get('/projects/:projectId/widget', authenticate, async (req, res, next) => {
  try {
    const owned = await query('SELECT id FROM projects WHERE id = $1 AND owner_user_id = $2', [String(req.params.projectId), req.user!.id]);
    if (!owned.rows[0]) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');
    const rows = await query('SELECT key_prefix, allowed_domains, enabled, created_at, updated_at FROM widget_integrations WHERE project_id = $1', [String(req.params.projectId)]);
    const entitlement = await query(
      `SELECT 1 FROM subscriptions WHERE user_id = $1 AND plan_code = 'PREMIUM' AND status = 'active' AND expires_at > now()`,
      [req.user!.id],
    );
    res.json({ widget: rows.rows[0] ?? null, premium: entitlement.rows.length > 0 });
  } catch (e) { next(e); }
});

widgetRouter.post('/projects/:projectId/widget', authenticate, async (req, res, next) => {
  try {
    const { allowed_domains, enabled } = configSchema.parse(req.body);
    const owned = await query('SELECT id FROM projects WHERE id = $1 AND owner_user_id = $2', [String(req.params.projectId), req.user!.id]);
    if (!owned.rows[0]) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');
    const entitlement = await query(
      `SELECT 1 FROM subscriptions WHERE user_id = $1 AND plan_code = 'PREMIUM' AND status = 'active' AND expires_at > now()`,
      [req.user!.id],
    );
    if (enabled && entitlement.rows.length === 0) throw new AppError(403, 'PREMIUM_REQUIRED', 'Widget requires an active Premium subscription');

    const updated = await query(
      `UPDATE widget_integrations SET allowed_domains = $2::jsonb, enabled = $3, updated_at = now()
       WHERE project_id = $1 RETURNING key_prefix, allowed_domains, enabled, updated_at`,
      [String(req.params.projectId), JSON.stringify(allowed_domains.map(normalizeDomain)), enabled],
    );
    if (!updated.rows[0]) throw new AppError(404, 'WIDGET_NOT_CONFIGURED', 'Rotate a key first');
    res.json({ widget: updated.rows[0] });
  } catch (e) { next(e); }
});

// --- Public submission endpoint (no session auth; authenticity = key + origin) ---

const submitSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(50000),
  client_metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),
});

const METADATA_KEYS = new Set(['page_url', 'timestamp', 'browser', 'viewport']);

/** Rate limit per key prefix: 20 submissions per hour per project. */
const submissionLog = new Map<string, number[]>();
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60 * 60 * 1000;

function rateLimited(prefix: string): boolean {
  const now = Date.now();
  const log = (submissionLog.get(prefix) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (log.length >= RATE_LIMIT) return true;
  log.push(now);
  submissionLog.set(prefix, log);
  return false;
}

/** Public submit endpoint: authenticates via hashed key + Origin allowlist + Premium. */
widgetRouter.post('/public/widget/reports', upload.single('screenshot'), async (req, res, next) => {
  try {
    const projectKey = String(req.headers['x-qalchemist-key'] ?? '');
    if (!projectKey) throw new AppError(401, 'KEY_REQUIRED', 'Project key header is required');

    const integration = await query<{ id: string; project_id: string; allowed_domains: string[]; enabled: boolean; key_prefix: string; owner_user_id: string }>(
      `SELECT wi.id, wi.project_id, wi.allowed_domains, wi.enabled, wi.key_prefix, p.owner_user_id
       FROM widget_integrations wi JOIN projects p ON p.id = wi.project_id
       WHERE wi.public_key_hash = $1`,
      [crypto.createHash('sha256').update(projectKey).digest('hex')],
    );
    const integ = integration.rows[0];
    if (!integ) throw new AppError(401, 'KEY_INVALID', 'Unknown project key');

    // Origin allowlist — Origin header is a hint, not auth (SDD); key hash is the credential.
    const origin = normalizeDomain(String(req.headers.origin ?? ''));
    const allowed: string[] = integ.allowed_domains ?? [];
    if (integ.enabled && allowed.length > 0 && !allowed.includes(origin)) {
      throw new AppError(403, 'DOMAIN_NOT_ALLOWED', 'This origin is not allowed for the widget');
    }

    const entitlement = await query(
      `SELECT 1 FROM subscriptions WHERE user_id = $1 AND plan_code = 'PREMIUM' AND status = 'active' AND expires_at > now()`,
      [integ.owner_user_id],
    );
    if (entitlement.rows.length === 0) throw new AppError(403, 'PREMIUM_REQUIRED', 'Widget requires an active Premium subscription');

    if (rateLimited(integ.key_prefix)) throw new AppError(429, 'RATE_LIMITED', 'Too many submissions; try again later');

    const parsed = submitSchema.safeParse(JSON.parse(String(req.body.payload ?? '{}')));
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', parsed.error.message);
    const data = parsed.data;

    const filteredMetadata: Record<string, unknown> = {};
    for (const k of METADATA_KEYS) if (k in data.client_metadata) filteredMetadata[k] = data.client_metadata[k];

    const report = await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO bug_reports (project_id, widget_integration_id, source_type, title, description, client_metadata)
         VALUES ($1, $2, 'widget', $3, $4, $5::jsonb) RETURNING id`,
        [integ.project_id, integ.id, data.title, data.description, JSON.stringify(filteredMetadata)],
      );
      const screenshot = req.file;
      if (screenshot) {
        const { mkdir, writeFile } = await import('node:fs/promises');
        const path = await import('node:path');
        const dir = path.resolve(loadConfig().UPLOAD_DIR, String(inserted.rows[0].id));
        await mkdir(dir, { recursive: true });
        const storagePath = path.join(dir, `${crypto.randomUUID()}${path.extname(screenshot.originalname || '.png').toLowerCase() || '.png'}`);
        await writeFile(storagePath, screenshot.buffer);
        await client.query(
          `INSERT INTO evidence_files (bug_report_id, file_name, mime_type, file_size, storage_path) VALUES ($1, $2, $3, $4, $5)`,
          [inserted.rows[0].id, 'screenshot' + (path.extname(screenshot.originalname || '.png').toLowerCase() || '.png'), screenshot.mimetype, screenshot.size, storagePath],
        );
      }
      return inserted.rows[0].id;
    });

    res.status(201).json({ id: report, status: 'received' });
  } catch (e) {
    if (e instanceof SyntaxError) next(new AppError(400, 'VALIDATION_ERROR', 'Invalid payload JSON'));
    else next(e);
  }
});
