export interface WidgetConfig {
  /** Public project key — identifies the project, NOT a secret. */
  projectKey: string
  /** QAlchemist backend base URL, configured by the host app (e.g. import.meta.env.VITE_QALCHEMIST_API_URL). */
  apiBaseUrl: string
  /** Button label. Default "Report Bug". */
  buttonLabel?: string
}

export interface WidgetHandle {
  /** Mount the widget if it is not mounted yet (idempotent; auto-called when possible). */
  mount: () => void
  destroy: () => void
}

export interface ClientMetadata {
  page_url: string
  timestamp: string
  browser: string
  viewport: string
}

const REQUEST_TIMEOUT_MS = 15_000

export function sanitizePageUrl(raw: string): string {
  if (!raw) return ''
  try {
    const url = new URL(raw)
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    return raw.split(/[?#]/)[0] ?? ''
  }
}

/** Collects ONLY the allowlisted metadata — nothing else is read or sent. */
export function collectMetadata(): ClientMetadata {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown'
  return {
    page_url: typeof location !== 'undefined' ? sanitizePageUrl(location.href) : '',
    timestamp: new Date().toISOString(),
    browser: ua,
    viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '0x0',
  }
}

export function validateSubmission(description: string, screenshot: File | null): string | null {
  if (!description.trim()) return 'Please describe the problem.'
  if (description.length > 50000) return 'Description is too long (max 50,000 characters).'
  if (screenshot && !['image/png', 'image/jpeg', 'image/webp'].includes(screenshot.type)) {
    return 'Screenshot must be a PNG, JPEG, or WebP image.'
  }
  if (screenshot && screenshot.size > 10 * 1024 * 1024) return 'Screenshot is too large (max 10 MB).'
  return null
}

export interface SubmitInput {
  title: string
  description: string
  screenshot: File | null
}

/** Builds the multipart request body exactly as the backend expects. */
export function buildPayload(input: SubmitInput, metadata: ClientMetadata): FormData {
  const form = new FormData()
  form.append('payload', JSON.stringify({
    title: input.title.slice(0, 200) || input.description.slice(0, 60),
    description: input.description,
    client_metadata: metadata,
  }))
  if (input.screenshot) form.append('screenshot', input.screenshot)
  return form
}

type SubmitError = Error & { code?: string; status?: number }

export async function submitReport(
  config: Required<Pick<WidgetConfig, 'projectKey'>> & WidgetConfig,
  input: SubmitInput,
  metadata: ClientMetadata = collectMetadata(),
): Promise<void> {
  const base = (config.apiBaseUrl ?? '').replace(/\/+$/, '')
  if (!base) throw new Error('QAlchemist SDK: apiBaseUrl is required')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${base}/api/public/widget/reports`, {
      method: 'POST',
      headers: { 'x-qalchemist-key': config.projectKey },
      body: buildPayload(input, metadata),
      signal: controller.signal,
    })
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') {
      const timeoutError = new Error('Request timed out. Please try again.') as SubmitError
      timeoutError.code = 'REQUEST_TIMEOUT'
      throw timeoutError
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null
    const code = body?.error?.code ?? 'REQUEST_FAILED'
    const error = new Error(body?.error?.message ?? `Submit failed (${res.status})`) as SubmitError
    error.code = code
    error.status = res.status
    throw error
  }
}
