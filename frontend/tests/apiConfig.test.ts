import { describe, expect, it } from 'vitest'
import { LOCAL_API_URL, resolveApiBaseUrl } from '../src/services/apiConfig'

describe('resolveApiBaseUrl', () => {
  it('falls back to localhost in local development when VITE_API_URL is absent', () => {
    expect(resolveApiBaseUrl(undefined, false)).toBe(LOCAL_API_URL)
    expect(resolveApiBaseUrl('   ', false)).toBe(LOCAL_API_URL)
  })

  it('fails clearly when VITE_API_URL is missing in production', () => {
    expect(() => resolveApiBaseUrl(undefined, true)).toThrow(/VITE_API_URL is required/)
    expect(() => resolveApiBaseUrl('', true)).toThrow(/VITE_API_URL is required/)
  })

  it('accepts the production backend URL and normalizes trailing slashes', () => {
    expect(resolveApiBaseUrl('https://api.qalchemist.app', true)).toBe('https://api.qalchemist.app')
    expect(resolveApiBaseUrl('https://api.qalchemist.app///', true)).toBe('https://api.qalchemist.app')
    expect(resolveApiBaseUrl('http://localhost:3000/', false)).toBe('http://localhost:3000')
  })

  it('rejects invalid, insecure production, credentialed, or query URL values', () => {
    expect(() => resolveApiBaseUrl('not-a-url', false)).toThrow(/valid absolute URL/)
    expect(() => resolveApiBaseUrl('ftp://api.example.com', false)).toThrow(/http or https/)
    expect(() => resolveApiBaseUrl('http://api.example.com', true)).toThrow(/https in production/)
    expect(() => resolveApiBaseUrl('https://user:pass@api.example.com', true)).toThrow(/credentials/)
    expect(() => resolveApiBaseUrl('https://api.example.com?x=1', true)).toThrow(/query parameters|fragments/)
  })
})
