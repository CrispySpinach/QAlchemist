import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { pool, query } from '../src/database/db.js';
import { createApp } from '../src/app.js';
import { GitHubClient, setGitHubClient } from '../src/integrations/github/github.client.js';

const app = createApp();
let cookieA: string;
let cookieB: string;
let projectId: string;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const githubFetch = vi.fn(async (url: string) => {
  if (url.includes('/repos/octocat/Hello-World')) {
    if (url.includes('/branches')) {
      return jsonResponse(200, [
        { name: 'main', protected: true, commit: { sha: 'aaaaaaaaaaaaaaa' } },
        { name: 'dev', protected: false, commit: { sha: 'bbbbbbbbbbbbbbb' } },
      ]);
    }
    if (url.includes('/commits')) {
      const branch = new URL(url).searchParams.get('sha');
      return jsonResponse(200, [
        {
          sha: `${branch === 'dev' ? 'ddddddd' : 'mmmmmmm'}abcdef`,
          html_url: 'https://github.com/octocat/Hello-World/commit/x',
          commit: { message: `Commit on ${branch}`, author: { name: 'Ada', date: '2026-12-18T00:00:00Z' } },
          author: { login: 'ada' },
        },
      ]);
    }
    return jsonResponse(200, {
      full_name: 'octocat/Hello-World',
      description: 'Demo repo',
      default_branch: 'main',
      html_url: 'https://github.com/octocat/Hello-World',
      private: false,
    });
  }
  return jsonResponse(404, { message: 'Not Found' });
});

async function register(prefix: string) {
  const email = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}@github-test.local`;
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  return res.headers['set-cookie'][0].split(';')[0];
}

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
  await query("DELETE FROM users WHERE email LIKE '%@github-test.local'");

  setGitHubClient(new GitHubClient({ fetchImpl: githubFetch as unknown as typeof fetch, cacheTtlMs: 0 }));
  cookieA = await register('github-a');
  cookieB = await register('github-b');
  const project = await request(app).post('/api/projects').set('Cookie', cookieA).send({ name: 'GitHub Project' });
  projectId = project.body.project.id;
});

afterAll(async () => {
  setGitHubClient(null);
  await pool.end();
});

describe('project GitHub repository integration', () => {
  it('returns an empty payload before a repository is linked', async () => {
    const res = await request(app).get(`/api/projects/${projectId}/github`).set('Cookie', cookieA);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ repository: null, branches: [], commits: [], selectedBranch: null });
  });

  it('links a repository, reads default branch and commit history, and supports branch switching', async () => {
    const link = await request(app)
      .put(`/api/projects/${projectId}/github`)
      .set('Cookie', cookieA)
      .send({ repository: 'https://github.com/octocat/Hello-World.git' });
    expect(link.status).toBe(200);
    expect(link.body.repository).toMatchObject({ fullName: 'octocat/Hello-World', defaultBranch: 'main' });
    expect(link.body.branches.map((b: { name: string }) => b.name)).toEqual(['main', 'dev']);
    expect(link.body.selectedBranch).toBe('main');
    expect(link.body.commits[0].message).toBe('Commit on main');

    const project = await request(app).get(`/api/projects/${projectId}`).set('Cookie', cookieA);
    expect(project.body.project.github_repository).toBe('octocat/Hello-World');
    expect(project.body.project.github_default_branch).toBe('main');

    const dev = await request(app).get(`/api/projects/${projectId}/github?branch=dev`).set('Cookie', cookieA);
    expect(dev.status).toBe(200);
    expect(dev.body.selectedBranch).toBe('dev');
    expect(dev.body.commits[0].message).toBe('Commit on dev');
  });

  it('rejects invalid repository input and non-existent repositories', async () => {
    const bad = await request(app).put(`/api/projects/${projectId}/github`).set('Cookie', cookieA).send({ repository: 'not a repo' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');

    const missing = await request(app).put(`/api/projects/${projectId}/github`).set('Cookie', cookieA).send({ repository: 'octocat/missing' });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('GITHUB_NOT_FOUND');
  });

  it('rejects another user from reading, changing, or unlinking the repository', async () => {
    for (const [method, path, body] of [
      ['get', `/api/projects/${projectId}/github`, undefined],
      ['put', `/api/projects/${projectId}/github`, { repository: 'octocat/Hello-World' }],
      ['delete', `/api/projects/${projectId}/github`, undefined],
    ] as const) {
      const req = request(app)[method](path).set('Cookie', cookieB);
      const res = body ? await req.send(body) : await req;
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('PROJECT_NOT_FOUND');
    }
  });

  it('unlinks the repository and clears stored metadata', async () => {
    const res = await request(app).delete(`/api/projects/${projectId}/github`).set('Cookie', cookieA);
    expect(res.status).toBe(204);
    const cleared = await request(app).get(`/api/projects/${projectId}/github`).set('Cookie', cookieA);
    expect(cleared.body).toEqual({ repository: null, branches: [], commits: [], selectedBranch: null });
    const project = await request(app).get(`/api/projects/${projectId}`).set('Cookie', cookieA);
    expect(project.body.project.github_repository).toBeNull();
  });
});
