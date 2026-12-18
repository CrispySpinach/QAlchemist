import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { pool, query } from '../src/database/db.js';
import { createApp } from '../src/app.js';

// Controllable fake provider: tests flip behavior via the hoisted `mode` handle.
const fakeMode = vi.hoisted(() => ({ value: 'ok' as 'ok' | 'fail' | 'invalid' }));
vi.mock('../src/integrations/llm-provider/fake.provider.js', () => ({
  FakeProvider: class {
    readonly name = 'fake';
    calls = 0;
    async analyze(): Promise<unknown> {
      this.calls++;
      (globalThis as { __fakeCalls?: number }).__fakeCalls = ((globalThis as { __fakeCalls?: number }).__fakeCalls ?? 0) + 1;
      if (fakeMode.value === 'fail') throw new Error('upstream must not leak');
      if (fakeMode.value === 'invalid') return { summary: 'x', severity: 'Urgent', category: 'Runtime' };
      return {
        summary: 'The save action crashes the page.',
        severity: 'High',
        category: 'Runtime',
        observations: [{ description: 'The report states the page crashes after save.', source: 'description' }],
        probable_causes: [{ hypothesis: 'An unhandled save error.', supporting_evidence: ['Crash occurs after save.'], confidence: 'Medium' }],
        reproduction_steps: ['Open the page.', 'Click save.'],
        recommended_actions: ['Capture the browser console error.'],
        missing_information: [],
        limitations: [],
      };
    }
  },
}));

const app = createApp();

let userId: string;
let cookie: string;
let projectId: string;
let reportId: string;
const calls = () => (globalThis as { __fakeCalls?: number }).__fakeCalls ?? 0;

beforeAll(async () => {
  await query('DELETE FROM ai_usage_records');
  await query('DELETE FROM ai_analyses');
  await query('DELETE FROM bug_reports');
  await query('DELETE FROM projects');
  await query('DELETE FROM payment_webhook_events');
  await query('DELETE FROM payment_transactions');
  await query('DELETE FROM subscriptions');
  await query("DELETE FROM users WHERE email LIKE '%@quota-test.local'");

  const email = `quota-${Date.now()}@quota-test.local`;
  const reg = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  cookie = reg.headers['set-cookie'][0].split(';')[0];
  userId = reg.body.user.id;

  const project = await request(app).post('/api/projects').set('Cookie', cookie).send({ name: 'Quota Project' });
  projectId = project.body.project.id;
  const report = await request(app).post(`/api/projects/${projectId}/bug-reports`).set('Cookie', cookie)
    .send({ title: 'Crash', description: 'Clicking save crashes the page.' });
  reportId = report.body.report.id;
});

afterAll(async () => { await pool.end(); });

describe('GET /api/usage', () => {
  it('returns plan, used, limit, remaining, and UTC period', async () => {
    const res = await request(app).get('/api/usage').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ plan: 'FREEMIUM', used: 0, limit: 10, remaining: 10 });
    expect(res.body.period_start).toMatch(/T00:00:00\.000Z$/);
    expect(res.body.period_end > res.body.period_start).toBe(true);
  });

  it('rejects unauthenticated access', async () => {
    expect((await request(app).get('/api/usage')).status).toBe(401);
  });
});

describe('analyze quota behavior', () => {
  it('charges one unit per successful analysis and honors the freemium limit of 10', async () => {
    fakeMode.value = 'ok';
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post(`/api/bug-reports/${reportId}/analyze`)
        .set('Cookie', cookie)
        .set('Idempotency-Key', `success-run-${i}`)
        .send();
      expect([200, 202]).toContain(res.status);
    }
    const usage = await request(app).get('/api/usage').set('Cookie', cookie);
    expect(usage.body.used).toBe(10);
    expect(usage.body.remaining).toBe(0);
  });

  it('returns QUOTA_EXCEEDED and never calls the provider when quota is exhausted', async () => {
    const before = calls();
    const res = await request(app)
      .post(`/api/bug-reports/${reportId}/analyze`)
      .set('Cookie', cookie)
      .set('Idempotency-Key', 'over-limit')
      .send();
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('QUOTA_EXCEEDED');
    expect(calls()).toBe(before);
    const analyses = await query("SELECT COUNT(*)::int AS n FROM ai_analyses WHERE idempotency_key = 'over-limit'");
    expect(analyses.rows[0].n).toBe(0);
  });

  it('failed analysis does not consume quota', async () => {
    await query('DELETE FROM ai_usage_records WHERE user_id = $1', [userId]);
    fakeMode.value = 'fail';
    const res = await request(app)
      .post(`/api/bug-reports/${reportId}/analyze`)
      .set('Cookie', cookie)
      .set('Idempotency-Key', 'failure-case')
      .send();
    expect(res.status).toBe(502);
    const analysis = await query("SELECT status, error_message FROM ai_analyses WHERE idempotency_key LIKE '%failure-case'");
    expect(analysis.rows[0].status).toBe('failed');
    const usage = await request(app).get('/api/usage').set('Cookie', cookie);
    expect(usage.body.used).toBe(0);
    fakeMode.value = 'ok';
  });

  it('invalid provider output does not consume quota', async () => {
    fakeMode.value = 'invalid';
    const res = await request(app)
      .post(`/api/bug-reports/${reportId}/analyze`)
      .set('Cookie', cookie)
      .set('Idempotency-Key', 'invalid-output')
      .send();
    expect(res.status).toBe(502);
    const usage = await request(app).get('/api/usage').set('Cookie', cookie);
    expect(usage.body.used).toBe(0);
    fakeMode.value = 'ok';
  });

  it('retry with the same idempotency key returns the original analysis without double charge', async () => {
    await query('DELETE FROM ai_usage_records WHERE user_id = $1', [userId]);
    const first = await request(app)
      .post(`/api/bug-reports/${reportId}/analyze`)
      .set('Cookie', cookie).set('Idempotency-Key', 'retry-same').send();
    expect([200, 202]).toContain(first.status);
    const second = await request(app)
      .post(`/api/bug-reports/${reportId}/analyze`)
      .set('Cookie', cookie).set('Idempotency-Key', 'retry-same').send();
    expect(second.status).toBe(200);
    expect(second.body.analysis.id).toBe(first.body.analysis.id);
    const charges = await query('SELECT COUNT(*)::int AS n FROM ai_usage_records WHERE user_id = $1', [userId]);
    expect(charges.rows[0].n).toBe(1);
  });

  it('concurrent parallel requests cannot exceed the remaining limit', async () => {
    await query('DELETE FROM ai_usage_records WHERE user_id = $1', [userId]);
    await query("DELETE FROM ai_analyses WHERE idempotency_key LIKE 'conc-%'");
    // Seed usage to 8/10 so only 2 slots remain, then fire 6 concurrent requests.
    const periodStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
    for (let i = 0; i < 8; i++) {
      const analysis = await query<{ id: string }>(
        `INSERT INTO ai_analyses (bug_report_id, status, provider, model_key, idempotency_key, result, completed_at)
         VALUES ($1, 'completed', 'fake', 'freemium', $2, '{}', now()) RETURNING id`,
        [reportId, `conc-seed-${i}`],
      );
      await query(
        'INSERT INTO ai_usage_records (ai_analysis_id, user_id, period_start, model_key, charged_units) VALUES ($1,$2,$3,$4,1)',
        [analysis.rows[0].id, userId, periodStart, 'freemium'],
      );
    }
    const responses = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        request(app)
          .post(`/api/bug-reports/${reportId}/analyze`)
          .set('Cookie', cookie)
          .set('Idempotency-Key', `conc-req-${i}`)
          .send(),
      ),
    );
    const succeeded = responses.filter((r) => [200, 202].includes(r.status));
    const exceeded = responses.filter((r) => r.body?.error?.code === 'QUOTA_EXCEEDED');
    expect(succeeded.length).toBeLessThanOrEqual(2);
    expect(exceeded.length).toBeGreaterThanOrEqual(4);
    const usage = await request(app).get('/api/usage').set('Cookie', cookie);
    expect(usage.body.used).toBeLessThanOrEqual(10);
  });
});

describe('plan entitlement', () => {
  it('treats expired premium subscription as freemium with the freemium limit', async () => {
    await query(
      `INSERT INTO subscriptions (user_id, plan_code, status, started_at, expires_at)
       VALUES ($1, 'PREMIUM', 'active', now() - interval '40 days', now() - interval '10 days')`,
      [userId],
    );
    const usage = await request(app).get('/api/usage').set('Cookie', cookie);
    expect(usage.body.plan).toBe('FREEMIUM');
    expect(usage.body.limit).toBe(10);
  });

  it('treats an active premium subscription as premium with the premium limit of 100', async () => {
    await query("UPDATE subscriptions SET status = 'expired' WHERE user_id = $1", [userId]);
    await query(
      `INSERT INTO subscriptions (user_id, plan_code, status, started_at, expires_at)
       VALUES ($1, 'PREMIUM', 'active', now(), now() + interval '30 days')`,
      [userId],
    );
    const usage = await request(app).get('/api/usage').set('Cookie', cookie);
    expect(usage.body.plan).toBe('PREMIUM');
    expect(usage.body.limit).toBe(100);
  });
});

describe('UTC period reset', () => {
  it('charges are scoped to the current UTC month period_start', async () => {
    const periodStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
    const rows = await query('SELECT DISTINCT period_start FROM ai_usage_records WHERE user_id = $1', [userId]);
    expect(rows.rows.length).toBeGreaterThan(0);
    for (const row of rows.rows) {
      expect(new Date(row.period_start).toISOString()).toBe(periodStart.toISOString());
    }
  });
});
