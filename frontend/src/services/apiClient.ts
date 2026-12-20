// Central API client. Cookies carry the session (httpOnly qalchemist_session);
// no tokens in localStorage. 401 responses redirect to /login.
// VITE_API_URL is required in production builds; local dev falls back to localhost.
import { LOCAL_API_URL, normalizeApiBaseUrl } from './apiConfig'

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim() ?? ''
export const API_BASE_URL = configuredApiUrl
  ? normalizeApiBaseUrl(configuredApiUrl, import.meta.env.PROD)
  : import.meta.env.DEV
    ? LOCAL_API_URL
    : normalizeApiBaseUrl('', true)
const BASE = API_BASE_URL

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: Record<string, unknown>

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json', ...init.headers } : init.headers,
    ...init,
  })
  if (res.status === 401 && !path.startsWith('/api/auth/')) {
    if (!window.location.pathname.startsWith('/login')) window.location.assign('/login')
    throw new ApiError(401, 'UNAUTHENTICATED', 'Session expired')
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null
    throw new ApiError(res.status, body?.error?.code ?? 'REQUEST_FAILED', body?.error?.message ?? `Request failed (${res.status})`, body?.error?.details)
  }
  return (res.status === 204 ? (undefined as T) : ((await res.json()) as T))
}

// Narrow the exact endpoints that exist in the backend today.
export interface User { id: string; email: string }
export interface Project { id: string; name: string; description: string | null; github_repository?: string | null; github_default_branch?: string | null; created_at: string }
export interface GitHubRepositoryInfo { fullName: string; description: string | null; defaultBranch: string; htmlUrl: string; private: boolean }
export interface GitHubBranch { name: string; protected: boolean; sha: string }
export interface GitHubCommit { sha: string; shortSha: string; message: string; authorName: string; authorLogin: string | null; date: string | null; url: string }
export interface ProjectGitHubData { repository: GitHubRepositoryInfo | null; branches: GitHubBranch[]; commits: GitHubCommit[]; selectedBranch: string | null }
export interface Report {
  id: string; project_id: string; source_type: 'dashboard' | 'widget'; title: string; description: string
  expected_behavior: string | null; actual_behavior: string | null
  status: 'Open' | 'In Progress' | 'Resolved'; created_at: string; updated_at: string
}
export interface EvidenceFile { id: string; file_name: string; mime_type: string; file_size: number; created_at: string }
export interface AnalysisResultData {
  summary: string; severity: 'Critical' | 'High' | 'Medium' | 'Low'; category: string
  observations: { description: string; source: string }[]
  probable_causes: { hypothesis: string; supporting_evidence: string[]; confidence: 'Low' | 'Medium' | 'High' }[]
  reproduction_steps: string[]; recommended_actions: string[]; missing_information: string[]; limitations: string[]
}
export interface Analysis {
  id: string; status: 'processing' | 'completed' | 'failed'; provider: string; model_key: string
  result: AnalysisResultData | null; error_message: string | null; started_at: string; completed_at: string | null
}
export interface Usage {
  plan: string; used: number; limit: number; remaining: number
  period_start: string; period_end: string
}
export interface PlanInfo {
  code: 'FREEMIUM' | 'PREMIUM'; display_name: string; quota_limit: number; quota_period: string; widget_enabled: boolean
  price_amount: number | null; currency: string | null; duration_days: number | null; price_configured: boolean
}
export interface WidgetIntegration { key_prefix: string; allowed_domains: string[]; enabled: boolean; created_at?: string; updated_at?: string }
export interface IdempotencyHeaders { 'Idempotency-Key': string }

export const apiClient = {
  register: (body: { email: string; password: string }) =>
    api<{ user: User }>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    api<{ user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => api<void>('/api/auth/logout', { method: 'POST' }),
  me: () => api<{ user: User }>('/api/auth/me'),

  listProjects: () => api<{ projects: Project[] }>('/api/projects'),
  createProject: (body: { name: string; description?: string }) =>
    api<{ project: Project; project_key?: string; key_prefix?: string; note?: string }>('/api/projects', { method: 'POST', body: JSON.stringify(body) }),
  getProject: (id: string) => api<{ project: Project }>(`/api/projects/${id}`),
  getProjectGitHub: (projectId: string, branch?: string) =>
    api<ProjectGitHubData>(`/api/projects/${projectId}/github${branch ? `?branch=${encodeURIComponent(branch)}` : ''}`),
  linkProjectGitHub: (projectId: string, repository: string) =>
    api<ProjectGitHubData>(`/api/projects/${projectId}/github`, { method: 'PUT', body: JSON.stringify({ repository }) }),
  unlinkProjectGitHub: (projectId: string) =>
    api<void>(`/api/projects/${projectId}/github`, { method: 'DELETE' }),

  listReports: (projectId: string) => api<{ reports: Report[] }>(`/api/projects/${projectId}/bug-reports`),
  createReport: (projectId: string, body: { title: string; description: string; expected_behavior?: string; actual_behavior?: string }) =>
    api<{ report: Report }>(`/api/projects/${projectId}/bug-reports`, { method: 'POST', body: JSON.stringify(body) }),
  getReport: (reportId: string) =>
    api<{ report: Report; evidence: EvidenceFile[]; analyses: Analysis[] }>(`/api/bug-reports/${reportId}`),
  updateStatus: (reportId: string, status: 'Open' | 'In Progress' | 'Resolved') =>
    api<{ report: Report }>(`/api/bug-reports/${reportId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  uploadEvidence: (reportId: string, files: File[]) => {
    const form = new FormData()
    for (const file of files) form.append('files', file)
    return api<{ evidence: EvidenceFile[] }>(`/api/bug-reports/${reportId}/evidence`, { method: 'POST', body: form })
  },
  analyze: (reportId: string, idempotencyKey: string) =>
    api<{ analysis: { id: string; status: string; result: AnalysisResultData | null } }>(`/api/bug-reports/${reportId}/analyze`, {
      method: 'POST', headers: { 'Idempotency-Key': idempotencyKey } satisfies IdempotencyHeaders, body: JSON.stringify({}),
    }),
  getAnalysis: (analysisId: string) =>
    api<{ analysis: Analysis }>(`/api/ai-analyses/${analysisId}`),
  exportUrl: (reportId: string) => `${BASE}/api/bug-reports/${reportId}/export`,

  usage: () => api<Usage>('/api/usage'),
  plans: () => api<{ plans: PlanInfo[] }>('/api/plans'),

  getWidget: (projectId: string) =>
    api<{ widget: WidgetIntegration | null; premium: boolean }>(`/api/projects/${projectId}/widget`),
  rotateWidgetKey: (projectId: string) =>
    api<{ project_key: string; key_prefix: string; note: string }>(`/api/projects/${projectId}/widget/rotate-key`, { method: 'POST' }),
  configureWidget: (projectId: string, body: { allowed_domains: string[]; enabled: boolean }) =>
    api<{ widget: WidgetIntegration }>(`/api/projects/${projectId}/widget`, { method: 'POST', body: JSON.stringify(body) }),

  billingCheckout: () =>
    api<{ token: string; redirect_url: string; client_key: string; order_id: string; amount: number; currency: string; midtrans_environment: 'sandbox' | 'production'; snap_js_url: string }>('/api/billing/checkout', { method: 'POST', body: JSON.stringify({}) }),
  billingStatus: () => api<{
    plan: string
    subscription_status: 'active' | 'expired' | 'none'
    expires_at: string | null
    pending_transaction: { order_id: string; amount: number; currency: string; created_at: string } | null
    price_configured: boolean
    price_amount: number | null
    currency: string | null
    midtrans_environment: 'sandbox' | 'production'
    snap_js_url: string
  }>('/api/billing/status'),
}
