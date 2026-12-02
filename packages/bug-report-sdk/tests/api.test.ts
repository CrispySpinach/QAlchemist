import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildPayload, collectMetadata, validateSubmission, type ClientMetadata } from '../src/api.js'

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
