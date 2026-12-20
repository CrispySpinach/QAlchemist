/** Local development default; used only when VITE_API_URL is not configured. */
export const LOCAL_API_URL = 'http://localhost:3000'

/**
 * Validate and normalize a configured API base URL. Production builds require
 * an explicit HTTPS URL; local development may use HTTP localhost.
 */
export function normalizeApiBaseUrl(configured: string | undefined, isProduction: boolean): string {
  const raw = configured?.trim() ?? ''
  if (!raw) {
    throw new Error(isProduction
      ? 'VITE_API_URL is required for production builds (set it to the deployed backend URL, e.g. https://api.qalchemist.app)'
      : 'VITE_API_URL must not be blank')
  }
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new Error('VITE_API_URL must be a valid absolute URL')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('VITE_API_URL must use http or https')
  }
  if (isProduction && parsed.protocol !== 'https:') {
    throw new Error('VITE_API_URL must use https in production')
  }
  if (parsed.username || parsed.password) {
    throw new Error('VITE_API_URL must not contain credentials')
  }
  if (parsed.search || parsed.hash) {
    throw new Error('VITE_API_URL must not include query parameters or fragments')
  }
  return raw.replace(/\/+$/, '')
}

/**
 * Resolve the frontend API base URL. Production builds must configure
 * VITE_API_URL explicitly; local development falls back to localhost.
 */
export function resolveApiBaseUrl(configured: string | undefined, isProduction: boolean): string {
  const raw = configured?.trim() ?? ''
  if (!raw) {
    if (isProduction) {
      throw new Error('VITE_API_URL is required for production builds (set it to the deployed backend URL, e.g. https://api.qalchemist.app)')
    }
    return LOCAL_API_URL
  }
  return normalizeApiBaseUrl(raw, isProduction)
}
