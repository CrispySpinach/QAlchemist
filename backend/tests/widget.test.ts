import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool, query } from '../src/database/db.js';
import { createApp } from '../src/app.js';

const app = createApp();
let cookie: string;
let userId: string;
let projectId: string;
let projectKey: string;

beforeAll(async () => {
  await query('DELETE FROM payment_webhook_events');
  await query('DELETE FROM payment_transactions');
  await query('DELETE FROM subscriptions');
  await query('DELETE FROM ai_usage_records');
  await query('DELETE FROM ai_analyses');
  await query('DELETE FROM evidence_files');
  await query('DELETE FROM bug_reports');
  await query('DELETE FROM widget_integrations');
  await query('DELETE FROM projects');
  await query("DELETE FROM users WHERE email LIKE '%@widget-test.local'");

  const email = `widget-${Date.now()}@widget-test.local`;
  const reg = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  cookie = reg.headers['set-cookie'][0].split(';')[0];
  userId = reg.body.user.id;
  projectId = (await request(app).post('/api/projects').set('Cookie', cookie).send({ name: 'Widget Project' })).body.project.id;
});

afterAll(async () => { await pool.end(); });

const submit = (key: string, payload: object, extra: Record<string, string> = {}) =>
  request(app).post('/api/public/widget/reports')
    .set('x-qalchemist-key', key)
    .set('Content-Type', 'multipart/form-data')
    .set({ Origin: 'https://app.test', ...extra })
    .field('payload', JSON.stringify(payload));

describe('widget key management', () => {
  it('generates a project key automatically when the project is created', async () => {
    const created = await request(app).post('/api/projects').set('Cookie', cookie).send({ name: 'Auto Key Project' });
    expect(created.status).toBe(201);
    expect(created.body.project_key).toMatch(/^qak_pub_/);
    expect(created.body.key_prefix).toBe(created.body.project_key.slice(0, created.body.key_prefix.length));
    const widget = await query(
      'SELECT key_prefix, enabled, allowed_domains FROM widget_integrations WHERE project_id = $1',
      [created.body.project.id],
    );
    expect(widget.rows[0]).toMatchObject({ key_prefix: created.body.key_prefix, enabled: false, allowed_domains: [] });
  });

  it('rotates a key (shown once) and defaults the integration to disabled', async () => {
    const res = await request(app).post(`/api/projects/${projectId}/widget/rotate-key`).set('Cookie', cookie).send();
    expect(res.status).toBe(201);
    expect(res.body.project_key).toMatch(/^qak_pub_/);
    projectKey = res.body.project_key;
    const status = await request(app).get(`/api/projects/${projectId}/widget`).set('Cookie', cookie);
    expect(status.body.widget.enabled).toBe(false);
    expect(status.body.premium).toBe(false);
    expect(JSON.stringify(status.body)).not.toContain(projectKey);
  });
});

describe('public widget submission', () => {
  it('rejects an unknown project key', async () => {
    const res = await submit('qak_pub_bogus', { title: 'T', description: 'D' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('KEY_INVALID');
  });

  it('rejects submission while the integration is disabled', async () => {
    const res = await submit(projectKey, { title: 'T', description: 'D' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('WIDGET_DISABLED');
  });

  it('rejects an enabled integration with an empty origin allowlist', async () => {
    await query(`UPDATE widget_integrations SET enabled = true, allowed_domains = '[]'::jsonb WHERE project_id = $1`, [projectId]);
    const res = await submit(projectKey, { title: 'T', description: 'D' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('DOMAIN_NOT_ALLOWED');
  });

  it('rejects submission when Premium is not active', async () => {
    await query(`UPDATE widget_integrations SET allowed_domains = '["app.test"]'::jsonb WHERE project_id = $1`, [projectId]);
    const res = await submit(projectKey, { title: 'T', description: 'D' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PREMIUM_REQUIRED');
  });

  it('accepts a valid widget submission with source widget after Premium activation', async () => {
    await query(
      `INSERT INTO subscriptions (user_id, plan_code, status, started_at, expires_at)
       VALUES ($1, 'PREMIUM', 'active', now(), now() + interval '30 days')`,
      [userId],
    );
    const res = await submit(projectKey, { title: 'Widget crash', description: 'Crash after save', client_metadata: { page_url: 'https://app.test/p', timestamp: '2026-12-02T00:00:00Z', browser: 'test', viewport: '100x200', cookie_steal: 'nope' } });
    expect(res.status).toBe(201);
    const row = await query(`SELECT source_type, title, client_metadata FROM bug_reports WHERE id = $1`, [res.body.id]);
    expect(row.rows[0].source_type).toBe('widget');
    expect(row.rows[0].client_metadata.cookie_steal).toBeUndefined();
    expect(row.rows[0].client_metadata.page_url).toBe('https://app.test/p');
  });

  it('stores a screenshot as evidence', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const res = await request(app).post('/api/public/widget/reports')
      .set('x-qalchemist-key', projectKey)
      .set('Origin', 'https://app.test')
      .field('payload', JSON.stringify({ title: 'With shot', description: 'See attachment' }))
      .attach('screenshot', png, 'shot.png');
    expect(res.status).toBe(201);
    const evidence = await query('SELECT file_name, mime_type FROM evidence_files WHERE bug_report_id = $1', [res.body.id]);
    expect(evidence.rows[0].mime_type).toBe('image/png');
  });

  it('rejects invalid payload', async () => {
    const res = await submit(projectKey, { title: '', description: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects non-allowlisted origin when domains are configured', async () => {
    await request(app).post(`/api/projects/${projectId}/widget`).set('Cookie', cookie).send({ allowed_domains: ['app.test'], enabled: true });
    const res = await submit(projectKey, { title: 'T', description: 'D' }).set('Origin', 'https://evil.test');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('DOMAIN_NOT_ALLOWED');
    const ok = await submit(projectKey, { title: 'T', description: 'D' }).set('Origin', 'https://app.test');
    expect(ok.status).toBe(201);
  });

  it('never returns project-private data', async () => {
    const res = await submit(projectKey, { title: 'T', description: 'D' }).set('Origin', 'https://app.test');
    expect(res.status).toBe(201);
    expect(Object.keys(res.body).sort()).toEqual(['id', 'status']);
  });
});
