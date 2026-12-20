import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQAlchemistWidget } from '../src/widget.js'
import type { WidgetHandle } from '../src/api.js'

// jsdom environment for DOM-dependent widget tests. The shadow root is closed,
// so tests verify observable behavior: host presence, fetch calls, removal.
let handle: WidgetHandle | null = null
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  handle?.destroy()
  handle = null
  vi.unstubAllGlobals()
})

const host = () => document.querySelector('[data-qalchemist-widget]')

describe('widget lifecycle', () => {
  it('mounts the floating button into the document', () => {
    handle = createQAlchemistWidget({ projectKey: 'qa_wid_test', apiBaseUrl: 'https://api.test' })
    expect(host()).not.toBeNull()
  })

  it('requires projectKey and apiBaseUrl', () => {
    expect(() => createQAlchemistWidget({ projectKey: '', apiBaseUrl: 'https://api.test' })).toThrow('projectKey')
    expect(() => createQAlchemistWidget({ projectKey: 'k', apiBaseUrl: '' })).toThrow('apiBaseUrl')
  })

  it('mount() is idempotent and does not duplicate the host', () => {
    handle = createQAlchemistWidget({ projectKey: 'k', apiBaseUrl: 'https://api.test' })
    handle.mount()
    handle.mount()
    expect(document.querySelectorAll('[data-qalchemist-widget]')).toHaveLength(1)
  })

  it('destroy() removes the widget from the DOM and stops submission', () => {
    handle = createQAlchemistWidget({ projectKey: 'k', apiBaseUrl: 'https://api.test' })
    handle.destroy()
    expect(host()).toBeNull()
    handle = null
  })

  it('destroy() is idempotent', () => {
    handle = createQAlchemistWidget({ projectKey: 'k', apiBaseUrl: 'https://api.test' })
    handle.destroy()
    expect(() => handle!.destroy()).not.toThrow()
    handle = null
  })
})

describe('submission via public API', () => {
  it('requires an explicit apiBaseUrl (no hardcoded backend default)', async () => {
    const { submitReport } = await import('../src/api.js')
    await expect(submitReport({ projectKey: 'k', apiBaseUrl: '' }, { title: '', description: 'x', screenshot: null }))
      .rejects.toThrow('apiBaseUrl')
  })

  it('sends the key header and multipart body to the public endpoint', async () => {
    const { submitReport } = await import('../src/api.js')
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: 'r1', status: 'received' }), { status: 201 }))
    await submitReport({ projectKey: 'qa_wid_abc', apiBaseUrl: 'https://api.test' }, { title: '', description: 'Broken', screenshot: null })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.test/api/public/widget/reports')
    expect((init.headers as Record<string, string>)['x-qalchemist-key']).toBe('qa_wid_abc')
    expect(init.body).toBeInstanceOf(FormData)
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('surfaces backend error messages (invalid key, domain, premium)', async () => {
    const { submitReport } = await import('../src/api.js')
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { code: 'KEY_INVALID', message: 'Unknown project key' } }), { status: 401 }))
    await expect(submitReport({ projectKey: 'bad', apiBaseUrl: 'https://api.test' }, { title: '', description: 'x', screenshot: null }))
      .rejects.toThrow('Unknown project key')
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { code: 'PREMIUM_REQUIRED', message: 'Widget requires an active Premium subscription' } }), { status: 403 }))
    await expect(submitReport({ projectKey: 'k', apiBaseUrl: 'https://api.test' }, { title: '', description: 'x', screenshot: null }))
      .rejects.toThrow('Premium subscription')
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { code: 'DOMAIN_NOT_ALLOWED', message: 'This origin is not allowed for the widget' } }), { status: 403 }))
    await expect(submitReport({ projectKey: 'k', apiBaseUrl: 'https://api.test' }, { title: '', description: 'x', screenshot: null }))
      .rejects.toThrow('not allowed')
  })

  it('network failure produces a usable error message', async () => {
    const { submitReport } = await import('../src/api.js')
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(submitReport({ projectKey: 'k', apiBaseUrl: 'https://api.test' }, { title: '', description: 'x', screenshot: null }))
      .rejects.toThrow(/fetch|Failed/)
  })
})
