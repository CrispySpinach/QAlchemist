import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { submitReport } from '@qalchemist/bug-report';
import { pool, query } from '../src/database/db.js';
import { createApp } from '../src/app.js';

// Real HTTP round-trip for the built SDK: packages/bug-report-sdk tests mock fetch,
// this suite points submitReport at a live server + real database.
const app = createApp();
let server: ReturnType<typeof app.listen> | undefined;
let baseUrl: string;
let cookie: string;
let userId: string;
let projectId: string;
let projectKey: string;

beforeAll(async () => {
  await query('DELETE FROM bug_reports');
  await query('DELETE FROM widget_integrations');
  await query('DELETE FROM projects');
  await query("DELETE FROM users WHERE email LIKE '%@sdk-e2e.local'");

  // Node fetch does not send a browser Origin header; add one so the widget origin
  // allowlist can be exercised by the real SDK call.
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (!headers.has('Origin')) headers.set('Origin', 'https://app.test');
    return realFetch(input, { ...init, headers });
  }) as typeof fetch;

  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const email = `sdk-e2e-${Date.now()}@sdk-e2e.local`;
  const reg = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  cookie = reg.headers['set-cookie'][0].split(';')[0];
  userId = reg.body.user.id;
  projectId = (await request(app).post('/api/projects').set('Cookie', cookie).send({ name: 'SDK E2E' })).body.project.id;
  projectKey = (await request(app).post(`/api/projects/${projectId}/widget/rotate-key`).set('Cookie', cookie).send()).body.project_key;
  await query(`UPDATE widget_integrations SET enabled = true, allowed_domains = '["app.test"]'::jsonb WHERE project_id = $1`, [projectId]);
});

afterAll(async () => {
  server?.close();
  await pool.end();
});

describe('SDK submitReport against the real backend', () => {
  it('rejects a disabled widget integration', async () => {
    await query(`UPDATE widget_integrations SET enabled = false WHERE project_id = $1`, [projectId]);
    await expect(
      submitReport({ projectKey, apiBaseUrl: baseUrl }, { title: '', description: 'Crash', screenshot: null }),
    ).rejects.toThrow('Widget integration is disabled');
    await query(`UPDATE widget_integrations SET enabled = true WHERE project_id = $1`, [projectId]);
  });

  it('surfaces the backend error when the project lacks Premium', async () => {
    await expect(
      submitReport({ projectKey, apiBaseUrl: baseUrl }, { title: '', description: 'Crash', screenshot: null }),
    ).rejects.toThrow('Premium subscription');
  });

  it('submits a report with screenshot through the real endpoint and stores it', async () => {
    await query(
      `INSERT INTO subscriptions (user_id, plan_code, status, started_at, expires_at)
       VALUES ($1, 'PREMIUM', 'active', now(), now() + interval '30 days')`,
      [userId],
    );

    const png = new File([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')], 'shot.png', { type: 'image/png' });
    await submitReport(
      { projectKey, apiBaseUrl: baseUrl },
      { title: '', description: 'SDK e2e report', screenshot: png },
    );

    const report = await query(
      `SELECT id, source_type, title, client_metadata FROM bug_reports WHERE project_id = $1 AND description = $2`,
      [projectId, 'SDK e2e report'],
    );
    expect(report.rows[0].source_type).toBe('widget');
    expect(report.rows[0].title).toBe('SDK e2e report');
    expect(Object.keys(report.rows[0].client_metadata).every((k) => ['page_url', 'timestamp', 'browser', 'viewport'].includes(k))).toBe(true);

    const evidence = await query('SELECT mime_type FROM evidence_files WHERE bug_report_id = $1', [report.rows[0].id]);
    expect(evidence.rows[0].mime_type).toBe('image/png');
  });

  it('rejects an unknown project key', async () => {
    await expect(
      submitReport({ projectKey: 'qa_wid_bogus', apiBaseUrl: baseUrl }, { title: '', description: 'x', screenshot: null }),
    ).rejects.toThrow('Unknown project key');
  });
});
