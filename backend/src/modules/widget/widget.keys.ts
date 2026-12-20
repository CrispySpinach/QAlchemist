import crypto from 'node:crypto';
import type { Queryable } from '../../database/db.js';

const KEY_PREFIX = 'qak_pub_';
const KEY_PREFIX_LEN = KEY_PREFIX.length + 8;

/**
 * Public project keys identify a project to the SDK. The full key is returned
 * once at creation; only its SHA-256 hash and display prefix are stored.
 */
export function generateProjectKey(): { key: string; hash: string; prefix: string } {
  const key = `${KEY_PREFIX}${crypto.randomBytes(24).toString('base64url')}`;
  return { key, hash: crypto.createHash('sha256').update(key).digest('hex'), prefix: key.slice(0, KEY_PREFIX_LEN) };
}

export async function createWidgetIntegrationForProject(
  client: Queryable,
  projectId: string,
): Promise<{ project_key: string; key_prefix: string }> {
  const { key, hash, prefix } = generateProjectKey();
  await client.query(
    'INSERT INTO widget_integrations (project_id, public_key_hash, key_prefix, allowed_domains, enabled) VALUES ($1, $2, $3, $4::jsonb, false)',
    [projectId, hash, prefix, '[]'],
  );
  return { project_key: key, key_prefix: prefix };
}
