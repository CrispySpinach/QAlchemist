import { describe, expect, it, vi } from 'vitest';
import { GitHubClient, GitHubError, normalizeRepositoryInput } from '../src/integrations/github/github.client.js';

describe('normalizeRepositoryInput', () => {
  it('accepts owner/repo and GitHub URLs / clone URLs', () => {
    expect(normalizeRepositoryInput('octocat/Hello-World')).toBe('octocat/Hello-World');
    expect(normalizeRepositoryInput('https://github.com/octocat/Hello-World')).toBe('octocat/Hello-World');
    expect(normalizeRepositoryInput('https://github.com/octocat/Hello-World.git')).toBe('octocat/Hello-World');
    expect(normalizeRepositoryInput('https://github.com/octocat/Hello-World/tree/main')).toBe('octocat/Hello-World');
    expect(normalizeRepositoryInput('git@github.com:octocat/Hello-World.git')).toBe('octocat/Hello-World');
    expect(normalizeRepositoryInput('  octocat/Hello-World/  ')).toBe('octocat/Hello-World');
  });

  it('rejects invalid repository input', () => {
    expect(() => normalizeRepositoryInput('')).toThrowError(/required/i);
    expect(() => normalizeRepositoryInput('not a repo')).toThrowError(/owner\/repo/);
    expect(() => normalizeRepositoryInput('https://gitlab.com/a/b')).toThrowError(/owner\/repo/);
    expect(() => normalizeRepositoryInput('owner/repo?x=1')).toThrowError(/owner\/repo/);
  });
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('GitHubClient', () => {
  it('reads repository metadata, branches and commits with optional auth header', async () => {
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer token-123');
      if (url.endsWith('/repos/octocat/Hello-World')) {
        return jsonResponse(200, { full_name: 'octocat/Hello-World', description: 'demo', default_branch: 'main', html_url: 'https://github.com/octocat/Hello-World', private: false });
      }
      if (url.includes('/branches')) {
        return jsonResponse(200, [
          { name: 'main', protected: true, commit: { sha: 'aaaaaaaaaaaaaaa' } },
          { name: 'dev', protected: false, commit: { sha: 'bbbbbbbbbbbbbbb' } },
        ]);
      }
      if (url.includes('/commits')) {
        return jsonResponse(200, [
          { sha: '1111111abcdef', html_url: 'https://github.com/octocat/Hello-World/commit/1111111abcdef', commit: { message: 'Fix login\n\nbody', author: { name: 'Ada', date: '2026-12-18T00:00:00Z' } }, author: { login: 'ada' } },
          { sha: '2222222abcdef', commit: { message: 'Initial' } },
        ]);
      }
      return jsonResponse(404, { message: 'Not Found' });
    });
    const client = new GitHubClient({ fetchImpl: fetchImpl as unknown as typeof fetch, token: 'token-123', cacheTtlMs: 0 });

    const repo = await client.getRepository('octocat/Hello-World');
    expect(repo).toMatchObject({ fullName: 'octocat/Hello-World', defaultBranch: 'main', private: false });

    const branches = await client.listBranches('octocat/Hello-World');
    expect(branches).toEqual([
      { name: 'main', protected: true, sha: 'aaaaaaaaaaaaaaa' },
      { name: 'dev', protected: false, sha: 'bbbbbbbbbbbbbbb' },
    ]);

    const commits = await client.listCommits('octocat/Hello-World', 'dev');
    expect(commits[0]).toMatchObject({ shortSha: '1111111', message: 'Fix login', authorName: 'Ada', authorLogin: 'ada' });
    expect(commits[1]).toMatchObject({ shortSha: '2222222', message: 'Initial', authorName: 'Unknown', authorLogin: null, date: null });
  });

  it('caches successful reads for the configured TTL', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { full_name: 'octocat/Hello-World', default_branch: 'main' }));
    const client = new GitHubClient({ fetchImpl: fetchImpl as unknown as typeof fetch, cacheTtlMs: 60_000 });
    await client.getRepository('octocat/Hello-World');
    await client.getRepository('octocat/Hello-World');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('maps GitHub HTTP failures to domain errors', async () => {
    const cases: Array<[number, string]> = [
      [404, 'GITHUB_NOT_FOUND'],
      [401, 'GITHUB_UNAUTHORIZED'],
      [403, 'GITHUB_RATE_LIMITED'],
      [500, 'GITHUB_UNAVAILABLE'],
    ];
    for (const [status, code] of cases) {
      const client = new GitHubClient({ fetchImpl: (async () => jsonResponse(status, {})) as unknown as typeof fetch, cacheTtlMs: 0 });
      const error = await client.getRepository('octocat/missing').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(GitHubError);
      expect((error as GitHubError).code).toBe(code);
    }
    const offline = new GitHubClient({ fetchImpl: (async () => { throw new Error('offline'); }) as unknown as typeof fetch });
    await expect(offline.getRepository('octocat/missing')).rejects.toMatchObject({ code: 'GITHUB_UNAVAILABLE' });
  });
});
