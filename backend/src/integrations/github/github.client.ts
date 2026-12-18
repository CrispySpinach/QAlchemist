import { AppError } from '../../middleware/errors.js';
import { loadConfig } from '../../config/env.js';

export type GitHubErrorCode =
  | 'GITHUB_NOT_FOUND'
  | 'GITHUB_RATE_LIMITED'
  | 'GITHUB_UNAUTHORIZED'
  | 'GITHUB_UNAVAILABLE';

export class GitHubError extends Error {
  constructor(readonly code: GitHubErrorCode, message: string, readonly status = 502) {
    super(message);
    this.name = 'GitHubError';
  }
}

export interface GitHubRepository {
  fullName: string;
  description: string | null;
  defaultBranch: string;
  htmlUrl: string;
  private: boolean;
}

export interface GitHubBranch {
  name: string;
  protected: boolean;
  sha: string;
}

export interface GitHubCommit {
  sha: string;
  shortSha: string;
  message: string;
  authorName: string;
  authorLogin: string | null;
  date: string | null;
  url: string;
}

export interface GitHubClientOptions {
  baseUrl?: string;
  token?: string;
  timeoutMs?: number;
  cacheTtlMs?: number;
  fetchImpl?: typeof fetch;
}

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

const REPOSITORY_PATTERN = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;

/** Accepts "owner/repo", GitHub URLs, or clone URLs and returns "owner/repo". */
export function normalizeRepositoryInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new AppError(400, 'VALIDATION_ERROR', 'Repository is required');

  const fromUrl = trimmed
    .replace(/^git@github\.com:/i, '')
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');

  const parts = fromUrl.split('/').filter(Boolean);
  const candidate = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : fromUrl;
  if (!REPOSITORY_PATTERN.test(candidate)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Repository must be in the form owner/repo');
  }
  return candidate;
}

function parseRepository(fullName: string): { owner: string; repo: string } {
  const [owner, repo] = fullName.split('/');
  return { owner, repo };
}

function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

/**
 * Read-only GitHub REST client. Public repositories need no credentials; an
 * optional server-side token raises rate limits and enables private repositories.
 */
export class GitHubClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly cache = new Map<string, CacheEntry>();

  constructor(options: GitHubClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? 'https://api.github.com').replace(/\/+$/, '');
    this.token = (options.token ?? '').trim();
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.cacheTtlMs = options.cacheTtlMs ?? 60_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async request<T>(path: string): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const cached = this.cache.get(url);
    const now = Date.now();
    if (cached && cached.expiresAt > now) return cached.value as T;
    if (cached) this.cache.delete(url);

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'QAlchemist',
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;

    let response: Response;
    try {
      response = await this.fetchImpl(url, { headers, signal: AbortSignal.timeout(this.timeoutMs) });
    } catch {
      throw new GitHubError('GITHUB_UNAVAILABLE', 'GitHub is currently unreachable');
    }

    if (response.status === 404 || response.status === 422) {
      throw new GitHubError('GITHUB_NOT_FOUND', 'Repository or branch not found', 404);
    }
    if (response.status === 401) {
      throw new GitHubError('GITHUB_UNAUTHORIZED', 'GitHub rejected the configured credentials');
    }
    if (response.status === 403 || response.status === 429) {
      throw new GitHubError('GITHUB_RATE_LIMITED', 'GitHub rate limit exceeded; try again later', 429);
    }
    if (!response.ok) {
      throw new GitHubError('GITHUB_UNAVAILABLE', `GitHub request failed (${response.status})`);
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new GitHubError('GITHUB_UNAVAILABLE', 'GitHub returned an unreadable response');
    }
    // Cache only successful reads; 60s is enough to stop page refreshes burning the rate limit.
    this.cache.set(url, { expiresAt: Date.now() + this.cacheTtlMs, value: body });
    return body as T;
  }

  async getRepository(fullName: string): Promise<GitHubRepository> {
    const { owner, repo } = parseRepository(fullName);
    const data = await this.request<{
      full_name?: string;
      description?: string | null;
      default_branch?: string;
      html_url?: string;
      private?: boolean;
    }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
    return {
      fullName: data.full_name ?? fullName,
      description: data.description ?? null,
      defaultBranch: data.default_branch ?? 'main',
      htmlUrl: data.html_url ?? `https://github.com/${fullName}`,
      private: data.private === true,
    };
  }

  async listBranches(fullName: string, limit = 100): Promise<GitHubBranch[]> {
    const { owner, repo } = parseRepository(fullName);
    const data = await this.request<Array<{ name?: string; protected?: boolean; commit?: { sha?: string } }>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=${limit}`,
    );
    return (Array.isArray(data) ? data : [])
      .filter((branch) => typeof branch.name === 'string')
      .map((branch) => ({
        name: branch.name as string,
        protected: branch.protected === true,
        sha: branch.commit?.sha ?? '',
      }));
  }

  async listCommits(fullName: string, branch: string, limit = 30): Promise<GitHubCommit[]> {
    const { owner, repo } = parseRepository(fullName);
    const data = await this.request<Array<{
      sha?: string;
      html_url?: string;
      commit?: { message?: string; author?: { name?: string; date?: string } | null };
      author?: { login?: string } | null;
    }>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(branch)}&per_page=${limit}`,
    );
    return (Array.isArray(data) ? data : [])
      .filter((commit) => typeof commit.sha === 'string')
      .map((commit) => {
        const sha = commit.sha as string;
        const message = commit.commit?.message ?? '';
        return {
          sha,
          shortSha: shortSha(sha),
          message: message.split('\n')[0] ?? message,
          authorName: commit.commit?.author?.name ?? 'Unknown',
          authorLogin: commit.author?.login ?? null,
          date: commit.commit?.author?.date ?? null,
          url: commit.html_url ?? `https://github.com/${fullName}/commit/${sha}`,
        };
      });
  }
}

let defaultClient: GitHubClient | null = null;

export function getGitHubClient(): GitHubClient {
  if (!defaultClient) {
    const config = loadConfig();
    defaultClient = new GitHubClient({ baseUrl: config.GITHUB_API_BASE_URL, token: config.GITHUB_TOKEN });
  }
  return defaultClient;
}

export function setGitHubClient(client: GitHubClient | null): void {
  defaultClient = client;
}
