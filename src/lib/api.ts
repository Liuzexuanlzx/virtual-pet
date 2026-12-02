const configuredBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''
const apiBase = configuredBase.replace(/\/$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly payload: unknown

  constructor(status: number, code: string, message: string, payload: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.payload = payload
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!headers.has('accept')) headers.set('accept', 'application/json')
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    credentials: 'include',
    headers,
  })
  const contentType = response.headers.get('content-type') || ''
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text()
  if (!response.ok) {
    const code = payload && typeof payload === 'object' && typeof (payload as Record<string, unknown>).code === 'string'
      ? String((payload as Record<string, unknown>).code)
      : `http-${response.status}`
    const message = payload && typeof payload === 'object' && typeof (payload as Record<string, unknown>).message === 'string'
      ? String((payload as Record<string, unknown>).message)
      : `Request failed with status ${response.status}.`
    throw new ApiError(response.status, code, message, payload)
  }
  return payload as T
}

export async function apiJson<T>(path: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown, csrfToken?: string): Promise<T> {
  const headers = new Headers({ 'content-type': 'application/json' })
  if (csrfToken) headers.set('x-csrf-token', csrfToken)
  return apiRequest<T>(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

export async function downloadAccountExport(): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch(`${apiBase}/api/account/export`, { credentials: 'include' })
  if (!response.ok) {
    let message = 'Account export failed.'
    try {
      const payload = await response.json() as { message?: string }
      message = payload.message || message
    } catch { /* use the safe fallback */ }
    throw new ApiError(response.status, 'account-export-failed', message)
  }
  return {
    blob: await response.blob(),
    filename: `virtual-pet-account-${new Date().toISOString().slice(0, 10)}.json`,
  }
}

export async function submitPlayerReport(
  report: { targetName: string; targetSessionId?: string; zoneId: string; reason: string },
  csrfToken: string,
): Promise<{ ok: boolean; reportId: string }> {
  return apiJson('/api/reports', 'POST', report, csrfToken)
}

export function apiBaseUrl() {
  return apiBase
}

export type SafetyReportStatus = 'open' | 'resolved' | 'dismissed'

export interface SafetyReport {
  id: string
  reporterName: string
  targetName: string
  zoneId: string
  reason: string
  status: SafetyReportStatus
  evidence: Record<string, unknown>
  actions: Array<{ type: string; note?: string; moderatorName?: string; at: number; expiresAt?: number | null }>
  appeal: { message: string; submittedAt: number; status: string } | null
  createdAt: number
  updatedAt: number
}

export interface ModerationSanction {
  id: string
  targetName: string
  targetKey: string
  type: 'mute' | 'ban'
  reason: string
  reportId: string | null
  createdAt: number
  expiresAt: number | null
  revokedAt: number | null
  revokeNote: string
}

export async function fetchMyReports(): Promise<SafetyReport[]> {
  const response = await apiRequest<{ ok: boolean; reports: SafetyReport[] }>('/api/reports/mine')
  return response.reports
}

export async function appealReport(reportId: string, message: string, csrfToken: string): Promise<SafetyReport> {
  const response = await apiJson<{ ok: boolean; report: SafetyReport }>(`/api/reports/${encodeURIComponent(reportId)}/appeal`, 'POST', { message }, csrfToken)
  return response.report
}

export async function fetchModerationQueue(status: SafetyReportStatus | 'all' = 'open'): Promise<SafetyReport[]> {
  const response = await apiRequest<{ ok: boolean; reports: SafetyReport[] }>(`/api/moderation/queue?status=${encodeURIComponent(status)}`)
  return response.reports
}

export async function fetchModerationSanctions(): Promise<ModerationSanction[]> {
  const response = await apiRequest<{ ok: boolean; sanctions: ModerationSanction[] }>('/api/moderation/sanctions')
  return response.sanctions
}

export async function applyModerationAction(
  reportId: string,
  action: 'resolve' | 'dismiss' | 'reopen' | 'mute' | 'kick' | 'ban',
  note: string,
  durationMinutes: number,
  csrfToken: string,
): Promise<{ report: SafetyReport; sanction: ModerationSanction | null }> {
  return apiJson(`/api/moderation/reports/${encodeURIComponent(reportId)}/actions`, 'POST', {
    action,
    note,
    durationMinutes,
  }, csrfToken)
}

export async function revokeModerationSanction(sanctionId: string, note: string, csrfToken: string): Promise<ModerationSanction> {
  const response = await apiJson<{ ok: boolean; sanction: ModerationSanction }>(
    `/api/moderation/sanctions/${encodeURIComponent(sanctionId)}/revoke`,
    'POST',
    { note },
    csrfToken,
  )
  return response.sanction
}
