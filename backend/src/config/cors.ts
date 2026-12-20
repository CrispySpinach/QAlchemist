/** Normalize a browser Origin to scheme://host[:port]; returns null for invalid values. */
export function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*') return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.pathname !== '/' && url.pathname !== '') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Parse CORS_ORIGIN (comma-separated origins) into an explicit allowlist.
 * Rejects wildcards and malformed entries instead of silently disabling CORS.
 */
export function parseCorsOrigins(raw: string): string[] {
  const entries = raw.split(',').map((entry) => entry.trim()).filter(Boolean);
  if (entries.length === 0) throw new Error('CORS_ORIGIN must configure at least one origin');
  const origins = entries.map((entry) => {
    const normalized = normalizeOrigin(entry);
    if (!normalized) throw new Error(`Invalid CORS_ORIGIN entry: ${entry}`);
    return normalized;
  });
  return [...new Set(origins)];
}
