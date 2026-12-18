import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildPayload, collectMetadata, sanitizePageUrl, validateSubmission, type ClientMetadata } from '../src/api.js'

const file = (type: string, size = 1000) => new File(['x'.repeat(size)], 'shot.png', { type })

describe('form validation', () => {
  it('rejects empty description', () => {
    expect(validateSubmission('   ', null)).toBe('Please describe the problem.')
  })
  it('rejects over-long description', () => {
    expect(validateSubmission('x'.repeat(50001), null)).toContain('too long')
  })
  it('rejects non-image screenshot types', () => {
    expect(validateSubmission('bug', file('application/pdf'))).toContain('PNG, JPEG, or WebP')
  })
  it('rejects screenshots over 10MB', () => {
    expect(validateSubmission('bug', file('image/png', 10 * 1024 * 1024 + 1))).toContain('too large')
  })
  it('accepts a valid submission', () => {
    expect(validateSubmission('Save button crashes', file('image/png'))).toBeNull()
    expect(validateSubmission('Save button crashes', null)).toBeNull()
  })
})

describe('metadata allowlist', () => {
  it('collects only page_url, timestamp, browser, viewport', () => {
    const meta = collectMetadata()
    expect(Object.keys(meta).sort()).toEqual(['browser', 'page_url', 'timestamp', 'viewport'])
    expect(meta.page_url).toContain('http')
    expect(meta.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(meta.viewport).toMatch(/^\d+x\d+$/)
  })

  it('strips query parameters and fragments from the page URL', () => {
    expect(sanitizePageUrl('https://app.test/reset?token=secret#frag')).toBe('https://app.test/reset')
    expect(sanitizePageUrl('https://app.test/a/b?x=1')).toBe('https://app.test/a/b')
    expect(sanitizePageUrl('not a url?x=1#y')).toBe('not a url')
    expect(sanitizePageUrl('')).toBe('')
  })
})

describe('request payload', () => {
  const meta: ClientMetadata = { page_url: 'https://app.test/p', timestamp: '2026-12-02T00:00:00Z', browser: 'vitest', viewport: '100x200' }
  it('builds multipart with JSON payload and screenshot', () => {
    const form = buildPayload({ title: '', description: 'Broken', screenshot: file('image/png') }, meta)
    const payload = JSON.parse(form.get('payload') as string)
    expect(payload.description).toBe('Broken')
    expect(payload.title).toBeTruthy()
    expect(Object.keys(payload.client_metadata).sort()).toEqual(['browser', 'page_url', 'timestamp', 'viewport'])
    expect(form.get('screenshot')).toBeInstanceOf(File)
  })
  it('omits screenshot when absent', () => {
    const form = buildPayload({ title: 'T', description: 'Broken', screenshot: null }, meta)
    expect(form.get('screenshot')).toBeNull()
  })
})

describe('submitReport error handling', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('attaches the backend error code and HTTP status', async () => {
    const { submitReport } = await import('../src/api.js')
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { code: 'PREMIUM_REQUIRED', message: 'Premium required' } }), { status: 403 }))
    const error = await submitReport({ projectKey: 'k', apiBaseUrl: 'https://api.test' }, { title: '', description: 'x', screenshot: null })
      .catch((e: Error & { code?: string; status?: number }) => e)
    expect(error).toMatchObject({ code: 'PREMIUM_REQUIRED', status: 403, message: 'Premium required' })
  })

  it('sends the caller-provided metadata snapshot', async () => {
    const { submitReport } = await import('../src/api.js')
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: 'r1', status: 'received' }), { status: 201 }))
    const meta: ClientMetadata = { page_url: 'https://app.test/seen', timestamp: '2026-12-02T00:00:00Z', browser: 'vitest', viewport: '100x200' }
    await submitReport({ projectKey: 'k', apiBaseUrl: 'https://api.test' }, { title: '', description: 'x', screenshot: null }, meta)
    const body = fetchMock.mock.calls[0][1].body as FormData
    expect(JSON.parse(body.get('payload') as string).client_metadata).toEqual(meta)
  })

  it('maps an aborted request to a timeout error', async () => {
    const { submitReport } = await import('../src/api.js')
    fetchMock.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }))
    await expect(submitReport({ projectKey: 'k', apiBaseUrl: 'https://api.test' }, { title: '', description: 'x', screenshot: null }))
      .rejects.toMatchObject({ code: 'REQUEST_TIMEOUT', message: 'Request timed out. Please try again.' })
  })
})
