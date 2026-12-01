import { randomUUID } from 'node:crypto'

export const REPORT_STATUSES = new Set(['open', 'resolved', 'dismissed'])
export const SANCTION_TYPES = new Set(['mute', 'ban'])

export function normalizePlayerName(value) {
  return String(value || '')
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('en-US')
    .replace(/\s+/g, ' ')
    .slice(0, 80)
}

export function createModerationReport(input) {
  const now = Date.now()
  const targetName = String(input.targetName || '').normalize('NFKC').trim().slice(0, 80)
  const reason = String(input.reason || '').trim().slice(0, 240)
  return {
    id: input.id || randomUUID(),
    reporterUserId: input.reporterUserId || null,
    reporterName: String(input.reporterName || 'Account').normalize('NFKC').trim().slice(0, 80) || 'Account',
    targetName,
    targetKey: normalizePlayerName(targetName),
    zoneId: String(input.zoneId || '').trim().slice(0, 64),
    reason,
    status: 'open',
    evidence: input.evidence && typeof input.evidence === 'object' ? input.evidence : {},
    actions: [],
    appeal: null,
    createdAt: now,
    updatedAt: now,
  }
}

export function createModerationSanction(input) {
  const now = Date.now()
  const targetName = String(input.targetName || '').normalize('NFKC').trim().slice(0, 80)
  return {
    id: input.id || randomUUID(),
    targetName,
    targetKey: normalizePlayerName(targetName),
    type: SANCTION_TYPES.has(input.type) ? input.type : 'mute',
    reason: String(input.reason || '').trim().slice(0, 240),
    reportId: input.reportId || null,
    createdBy: input.createdBy || null,
    createdAt: now,
    expiresAt: Number.isFinite(Number(input.expiresAt)) ? Number(input.expiresAt) : null,
    revokedAt: null,
    revokedBy: null,
    revokeNote: '',
  }
}

export function moderationReportIsOpen(report) {
  return report?.status === 'open'
}

export function sanctionIsActive(sanction, now = Date.now()) {
  if (!sanction || sanction.revokedAt) return false
  if (sanction.expiresAt && sanction.expiresAt <= now) return false
  return true
}

export function publicModerationReport(report) {
  if (!report) return null
  return {
    id: report.id,
    reporterName: report.reporterName,
    targetName: report.targetName,
    zoneId: report.zoneId,
    reason: report.reason,
    status: report.status,
    evidence: report.evidence,
    actions: report.actions,
    appeal: report.appeal,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  }
}
