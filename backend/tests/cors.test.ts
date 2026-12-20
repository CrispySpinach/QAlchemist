import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { normalizeOrigin, parseCorsOrigins } from '../src/config/cors.js';

const originalCors = process.env.CORS_ORIGIN;

beforeAll(() => {
  process.env.CORS_ORIGIN = 'https://qalchemist.app, https://www.qalchemist.app';
});

afterAll(() => {
  process.env.CORS_ORIGIN = originalCors;
});

describe('CORS origin parsing', () => {
  it('parses comma-separated origins and normalizes trailing slashes', () => {
    expect(parseCorsOrigins('https://qalchemist.app/, https://www.qalchemist.app')).toEqual([
      'https://qalchemist.app',
      'https://www.qalchemist.app',
    ]);
  });

  it('rejects wildcards and malformed origins', () => {
    expect(() => parseCorsOrigins('*')).toThrow(/Invalid CORS_ORIGIN/);
    expect(() => parseCorsOrigins('https://qalchemist.app/path')).toThrow(/Invalid CORS_ORIGIN/);
    expect(() => parseCorsOrigins('localhost:5173')).toThrow(/Invalid CORS_ORIGIN/);
    expect(normalizeOrigin('not-an-origin')).toBeNull();
  });
});

describe('CORS allowlist behavior', () => {
  it('allows the production frontend origin with credentials', async () => {
    const res = await request(createApp()).get('/health').set('Origin', 'https://qalchemist.app');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('https://qalchemist.app');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('allows the configured www origin with credentials', async () => {
    const res = await request(createApp())
      .options('/api/auth/me')
      .set('Origin', 'https://www.qalchemist.app')
      .set('Access-Control-Request-Method', 'GET');
    expect(res.headers['access-control-allow-origin']).toBe('https://www.qalchemist.app');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not grant CORS headers to unauthorized origins', async () => {
    const res = await request(createApp()).get('/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    const preflight = await request(createApp())
      .options('/api/auth/me')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(preflight.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('keeps localhost dev origin allowed by default', async () => {
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    try {
      const res = await request(createApp()).get('/health').set('Origin', 'http://localhost:5173');
      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    } finally {
      process.env.CORS_ORIGIN = 'https://qalchemist.app, https://www.qalchemist.app';
    }
  });

  it('keeps public widget CORS open at the middleware layer (route enforces project origins)', async () => {
    const res = await request(createApp())
      .options('/api/public/widget/reports')
      .set('Origin', 'https://customer.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).toBe('https://customer.example');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });
});
