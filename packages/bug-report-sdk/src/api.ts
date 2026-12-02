export interface WidgetConfig {
  /** Public project key — identifies the project, NOT a secret. */
  projectKey: string
  /** QAlchemist backend base URL, e.g. https://api.qalchemist.app */
  apiBaseUrl?: string
  /** Button label. Default "Report Bug". */
  buttonLabel?: string
}

export interface WidgetHandle {
  destroy: () => void
}

export interface ClientMetadata {
  page_url: string
  timestamp: string
  browser: string
  viewport: string
}

const DEFAULT_BASE = 'https://api.qalchemist.app'

/** Collects ONLY the allowlisted metadata — nothing else is read or sent. */
export function collectMetadata(): ClientMetadata {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown'
  return {
    page_url: typeof location !== 'undefined' ? location.href : '',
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

export async function submitReport(config: Required<Pick<WidgetConfig, 'projectKey'>> & WidgetConfig, input: SubmitInput): Promise<void> {
  const base = (config.apiBaseUrl || DEFAULT_BASE).replace(/\/$/, '')
  const res = await fetch(`${base}/api/public/widget/reports`, {
    method: 'POST',
    headers: { 'x-qalchemist-key': config.projectKey },
    body: buildPayload(input, collectMetadata()),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null
    const code = body?.error?.code ?? 'REQUEST_FAILED'
    throw new Error(body?.error?.message ?? `Submit failed (${res.status})`)
  }
}
