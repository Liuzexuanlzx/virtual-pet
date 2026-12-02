export const SAFETY_HISTORY_KEY = 'virtual-pet-safety-history-v1'

export interface LocalSafetyReport {
  id: string
  serverReportId: string | null
  targetName: string
  zoneId: string
  reason: string
  status: 'local' | 'submitted' | 'failed'
  createdAt: number
  updatedAt: number
}

function readRaw(): LocalSafetyReport[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SAFETY_HISTORY_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter(item => (
      item && typeof item === 'object' && typeof item.id === 'string' && typeof item.targetName === 'string'
    )).slice(-100) as LocalSafetyReport[] : []
  } catch {
    return []
  }
}

function write(reports: LocalSafetyReport[]) {
  try {
    localStorage.setItem(SAFETY_HISTORY_KEY, JSON.stringify(reports.slice(-100)))
    window.dispatchEvent(new Event('virtual-pet:safety-history'))
  } catch {
    // Local history remains best-effort in hardened browser contexts.
  }
}

export function readSafetyHistory(): LocalSafetyReport[] {
  return readRaw().sort((left, right) => right.createdAt - left.createdAt)
}

export function addSafetyHistory(report: Omit<LocalSafetyReport, 'createdAt' | 'updatedAt'> & Partial<Pick<LocalSafetyReport, 'createdAt' | 'updatedAt'>>): LocalSafetyReport {
  const now = Date.now()
  const record: LocalSafetyReport = {
    ...report,
    createdAt: report.createdAt ?? now,
    updatedAt: report.updatedAt ?? now,
  }
  const next = readRaw().filter(item => item.id !== record.id)
  next.push(record)
  write(next)
  return record
}

export function updateSafetyHistory(id: string, patch: Partial<LocalSafetyReport>): LocalSafetyReport | null {
  const reports = readRaw()
  const index = reports.findIndex(item => item.id === id)
  if (index < 0) return null
  reports[index] = { ...reports[index], ...patch, updatedAt: Date.now() }
  write(reports)
  return reports[index]
}

export function subscribeSafetyHistory(listener: (reports: LocalSafetyReport[]) => void) {
  const sync = () => listener(readSafetyHistory())
  window.addEventListener('storage', sync)
  window.addEventListener('virtual-pet:safety-history', sync)
  return () => {
    window.removeEventListener('storage', sync)
    window.removeEventListener('virtual-pet:safety-history', sync)
  }
}
