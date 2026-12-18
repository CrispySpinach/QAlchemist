import { access, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool, query } from '../src/database/db.js';
import { createApp } from '../src/app.js';

const app = createApp();
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

let cookieA: string;
let cookieB: string;
let projectIdA: string;
let projectIdB: string;
let reportIdA: string;
let reportIdB: string;

async function register(prefix: string) {
  const email = `${prefix}-${Date.now()}@evidence-test.local`;
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  const cookie = res.headers['set-cookie'][0].split(';')[0];
  const project = await request(app).post('/api/projects').set('Cookie', cookie).send({ name: `${prefix} project` });
  return { cookie, projectId: project.body.project.id as string };
}

async function createReport(cookie: string, projectId: string) {
  const res = await request(app)
    .post(`/api/projects/${projectId}/bug-reports`)
    .set('Cookie', cookie)
    .send({ title: 'Evidence report', description: 'Something went wrong' });
  expect(res.status).toBe(201);
  return res.body.report.id as string;
}

function upload(cookie: string, reportId: string, filename: string, buffer: Buffer, contentType: string) {
  return request(app)
    .post(`/api/bug-reports/${reportId}/evidence`)
    .set('Cookie', cookie)
    .attach('files', buffer, { filename, contentType });
}

beforeAll(async () => {
  await query('DELETE FROM ai_usage_records');
  await query('DELETE FROM ai_analyses');
  await query('DELETE FROM payment_webhook_events');
  await query('DELETE FROM payment_transactions');
  await query('DELETE FROM subscriptions');
  await query('DELETE FROM evidence_files');
  await query('DELETE FROM bug_reports');
  await query('DELETE FROM projects');
  await query("DELETE FROM users WHERE email LIKE '%@evidence-test.local'");

  const a = await register('evidence-a');
  const b = await register('evidence-b');
  cookieA = a.cookie;
  projectIdA = a.projectId;
  cookieB = b.cookie;
  projectIdB = b.projectId;
  reportIdA = await createReport(cookieA, projectIdA);
  reportIdB = await createReport(cookieB, projectIdB);
});

afterAll(async () => { await pool.end(); });

describe('evidence upload lifecycle over HTTP', () => {
  it('accepts a report with no attachment and no evidence upload request', async () => {
    const res = await request(app).get(`/api/bug-reports/${reportIdA}`).set('Cookie', cookieA);
    expect(res.status).toBe(200);
    expect(res.body.evidence).toEqual([]);
  });

  it('uploads valid image and log evidence and persists provider-independent metadata', async () => {
    const res = await request(app)
      .post(`/api/bug-reports/${reportIdA}/evidence`)
      .set('Cookie', cookieA)
      .attach('files', PNG, { filename: 'screen.png', contentType: 'image/png' })
      .attach('files', Buffer.from('error stack\nline 2'), { filename: 'app.log', contentType: 'text/plain' });
    expect(res.status).toBe(201);
    expect(res.body.evidence).toHaveLength(2);
    expect(res.body.evidence[0]).toMatchObject({ file_name: 'screen.png', mime_type: 'image/png', category: 'image', bug_report_id: reportIdA });
    expect(res.body.evidence[1]).toMatchObject({ file_name: 'app.log', mime_type: 'text/plain', category: 'log' });
    expect(res.body.evidence[0]).not.toHaveProperty('storage_key');
    expect(res.body.evidence[0]).not.toHaveProperty('storage_provider');

    const rows = await query<{ id: string; storage_key: string; storage_provider: string; category: string; file_name: string }>(
      'SELECT id, storage_key, storage_provider, category, file_name FROM evidence_files WHERE bug_report_id = $1 ORDER BY created_at',
      [reportIdA],
    );
    expect(rows.rows).toHaveLength(2);
    for (const row of rows.rows) {
      expect(row.storage_provider).toBe('local');
      expect(row.storage_key).toMatch(new RegExp(`^${reportIdA}/${row.id}\\.(png|log)$`));
      expect(row.storage_key).not.toContain('screen.png');
      expect(path.isAbsolute(row.storage_key)).toBe(false);
      expect(row.storage_key).not.toContain(process.env.UPLOAD_DIR!);
      await expect(access(path.resolve(process.env.UPLOAD_DIR!, row.storage_key))).resolves.toBeUndefined();
    }
    expect(rows.rows.map((r) => r.category).sort()).toEqual(['image', 'log']);
  });

  it('rejects a report upload from another user and does not store anything', async () => {
    const before = await query('SELECT count(*)::int AS count FROM evidence_files WHERE bug_report_id = $1', [reportIdA]);
    const res = await upload(cookieB, reportIdA, 'hack.png', PNG, 'image/png');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('REPORT_NOT_FOUND');
    const after = await query('SELECT count(*)::int AS count FROM evidence_files WHERE bug_report_id = $1', [reportIdA]);
    expect(after.rows[0].count).toBe(before.rows[0].count);
  });

  it('accepts an evidence request with zero files', async () => {
    const res = await request(app).post(`/api/bug-reports/${reportIdA}/evidence`).set('Cookie', cookieA);
    expect(res.status).toBe(201);
    expect(res.body.evidence).toEqual([]);
  });

  it('sanitizes path traversal filenames and keeps duplicate names distinct', async () => {
    const res = await request(app)
      .post(`/api/bug-reports/${reportIdA}/evidence`)
      .set('Cookie', cookieA)
      .attach('files', PNG, { filename: '../../evil.png', contentType: 'image/png' })
      .attach('files', PNG, { filename: 'same.png', contentType: 'image/png' })
      .attach('files', PNG, { filename: 'same.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    expect(res.body.evidence).toHaveLength(3);
    expect(res.body.evidence[0].file_name).toBe('evil.png');
    expect(res.body.evidence[1].file_name).toBe('same.png');
    expect(res.body.evidence[2].file_name).toBe('same.png');
    expect(res.body.evidence[1].id).not.toBe(res.body.evidence[2].id);
    const rows = await query<{ id: string; storage_key: string }>(
      'SELECT id, storage_key FROM evidence_files WHERE id = ANY($1::uuid[])',
      [res.body.evidence.map((e: { id: string }) => e.id)],
    );
    expect(new Set(rows.rows.map((r) => r.storage_key)).size).toBe(3);
    expect(rows.rows.every((r) => !r.storage_key.includes('evil') && !r.storage_key.includes('same.png') && !r.storage_key.includes('..'))).toBe(true);
  });
});

describe('evidence validation over HTTP', () => {
  it('rejects unsupported MIME types', async () => {
    const res = await upload(cookieA, reportIdA, 'page.html', Buffer.from('<html></html>'), 'text/html');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it('rejects extension and MIME mismatches', async () => {
    const res = await upload(cookieA, reportIdA, 'shot.txt', PNG, 'image/png');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it('rejects empty and malformed files', async () => {
    const empty = await upload(cookieA, reportIdA, 'empty.png', Buffer.alloc(0), 'image/png');
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('INVALID_FILE_CONTENT');

    const malformed = await upload(cookieA, reportIdA, 'fake.png', Buffer.from('not an image'), 'image/png');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_FILE_CONTENT');
  });

  it('rejects a log over 2 MB while the upload is streaming', async () => {
    const res = await upload(cookieA, reportIdA, 'big.log', Buffer.alloc(2 * 1024 * 1024 + 1, 0x61), 'text/plain');
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
  });
});

describe('evidence retrieval over HTTP', () => {
  it('serves evidence to its owner with safe headers', async () => {
    const uploadRes = await upload(cookieA, reportIdA, 'retrieve.png', PNG, 'image/png');
    const id = uploadRes.body.evidence[0].id as string;
    const res = await request(app).get(`/api/bug-reports/${reportIdA}/evidence/${id}`).set('Cookie', cookieA);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['content-disposition']).toContain('inline');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(res.body).equals(PNG)).toBe(true);
  });

  it('rejects unauthorized and missing evidence retrieval', async () => {
    const uploadRes = await upload(cookieA, reportIdA, 'private.png', PNG, 'image/png');
    const id = uploadRes.body.evidence[0].id as string;
    const otherUser = await request(app).get(`/api/bug-reports/${reportIdA}/evidence/${id}`).set('Cookie', cookieB);
    expect(otherUser.status).toBe(404);
    expect(otherUser.body.error.code).toBe('REPORT_NOT_FOUND');

    const missing = await request(app).get(`/api/bug-reports/${reportIdA}/evidence/00000000-0000-0000-0000-000000000000`).set('Cookie', cookieA);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('EVIDENCE_NOT_FOUND');
  });

  it('returns not found when metadata exists but the underlying file is missing', async () => {
    const uploadRes = await upload(cookieA, reportIdA, 'lost.png', PNG, 'image/png');
    const id = uploadRes.body.evidence[0].id as string;
    const row = await query<{ storage_key: string }>('SELECT storage_key FROM evidence_files WHERE id = $1', [id]);
    await unlink(path.resolve(process.env.UPLOAD_DIR!, row.rows[0].storage_key));
    const res = await request(app).get(`/api/bug-reports/${reportIdA}/evidence/${id}`).set('Cookie', cookieA);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('EVIDENCE_NOT_FOUND');
  });
});

describe('evidence deletion over HTTP', () => {
  it('deletes evidence for the owner and removes the stored object', async () => {
    const uploadRes = await upload(cookieA, reportIdA, 'delete-me.png', PNG, 'image/png');
    const id = uploadRes.body.evidence[0].id as string;
    const row = await query<{ storage_key: string }>('SELECT storage_key FROM evidence_files WHERE id = $1', [id]);
    const filePath = path.resolve(process.env.UPLOAD_DIR!, row.rows[0].storage_key);

    const res = await request(app).delete(`/api/bug-reports/${reportIdA}/evidence/${id}`).set('Cookie', cookieA);
    expect(res.status).toBe(204);
    await expect(access(filePath)).rejects.toBeDefined();
    const remaining = await query('SELECT id FROM evidence_files WHERE id = $1', [id]);
    expect(remaining.rows).toHaveLength(0);
  });

  it('rejects unauthorized deletion and leaves the file and metadata intact', async () => {
    const uploadRes = await upload(cookieA, reportIdA, 'keep.png', PNG, 'image/png');
    const id = uploadRes.body.evidence[0].id as string;
    const row = await query<{ storage_key: string }>('SELECT storage_key FROM evidence_files WHERE id = $1', [id]);
    const filePath = path.resolve(process.env.UPLOAD_DIR!, row.rows[0].storage_key);

    const res = await request(app).delete(`/api/bug-reports/${reportIdA}/evidence/${id}`).set('Cookie', cookieB);
    expect(res.status).toBe(404);
    await expect(access(filePath)).resolves.toBeUndefined();
    const remaining = await query('SELECT id FROM evidence_files WHERE id = $1', [id]);
    expect(remaining.rows).toHaveLength(1);
  });

  it('deletes metadata safely when the stored file is already missing', async () => {
    const uploadRes = await upload(cookieA, reportIdA, 'already-gone.png', PNG, 'image/png');
    const id = uploadRes.body.evidence[0].id as string;
    const row = await query<{ storage_key: string }>('SELECT storage_key FROM evidence_files WHERE id = $1', [id]);
    await unlink(path.resolve(process.env.UPLOAD_DIR!, row.rows[0].storage_key));

    const res = await request(app).delete(`/api/bug-reports/${reportIdA}/evidence/${id}`).set('Cookie', cookieA);
    expect(res.status).toBe(204);
    const remaining = await query('SELECT id FROM evidence_files WHERE id = $1', [id]);
    expect(remaining.rows).toHaveLength(0);
  });

  it('rejects cross-report evidence ids under another report', async () => {
    const uploadRes = await upload(cookieA, reportIdA, 'cross.png', PNG, 'image/png');
    const id = uploadRes.body.evidence[0].id as string;
    const res = await request(app).delete(`/api/bug-reports/${reportIdB}/evidence/${id}`).set('Cookie', cookieB);
    expect(res.status).toBe(404);
    const remaining = await query('SELECT id FROM evidence_files WHERE id = $1', [id]);
    expect(remaining.rows).toHaveLength(1);
  });
});

void readFile;
