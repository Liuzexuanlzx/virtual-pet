import { useEffect, useState } from 'react'
import { Flag, LoaderCircle, MessageSquareWarning, RefreshCw, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../lib/auth'
import { ApiError, appealReport, fetchMyReports, type SafetyReport } from '../lib/api'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { readSafetyHistory, subscribeSafetyHistory, type LocalSafetyReport } from '../world/safetyHistory'

const STATUS_LABELS: Record<string, string> = {
  local: 'Saved on this device',
  failed: 'Submission failed',
  submitted: 'Submitted',
  open: 'Under review',
  resolved: 'Resolved',
  dismissed: 'Closed',
}

function when(value: number) {
  if (!value) return 'Unknown time'
  return new Date(value).toLocaleString()
}

export default function ReportHistory() {
  const { user, csrfToken } = useAuth()
  const [localReports, setLocalReports] = useState<LocalSafetyReport[]>(readSafetyHistory)
  const [serverReports, setServerReports] = useState<SafetyReport[]>([])
  const [loading, setLoading] = useState(false)
  const [appealTarget, setAppealTarget] = useState<SafetyReport | null>(null)
  const [appealText, setAppealText] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => subscribeSafetyHistory(setLocalReports), [])

  const loadServer = async () => {
    if (!user) {
      setServerReports([])
      return
    }
    setLoading(true)
    try {
      setServerReports(await fetchMyReports())
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        toast.error(error instanceof Error ? error.message : 'Could not load report status.')
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadServer()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  const submitAppeal = async () => {
    if (!appealTarget || appealText.trim().length < 10) return
    setSubmitting(true)
    try {
      const updated = await appealReport(appealTarget.id, appealText.trim(), csrfToken)
      setServerReports(current => current.map(report => report.id === updated.id ? updated : report))
      setAppealTarget(null)
      setAppealText('')
      toast.success('Appeal submitted for moderator review.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not submit the appeal.')
    } finally {
      setSubmitting(false)
    }
  }

  const items = [
    ...serverReports.map(report => ({
      id: report.id,
      targetName: report.targetName,
      reason: report.reason,
      status: report.status,
      createdAt: report.createdAt,
      server: report,
    })),
    ...localReports
      .filter(local => !local.serverReportId || !serverReports.some(report => report.id === local.serverReportId))
      .map(local => ({
        id: local.id,
        targetName: local.targetName,
        reason: local.reason,
        status: local.status,
        createdAt: local.createdAt,
        server: null,
      })),
  ].sort((left, right) => right.createdAt - left.createdAt)

  return (
    <section className="card-soft p-7" aria-labelledby="report-history-title" data-testid="report-history">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#f1e4e0] text-[#965b4d]"><Flag size={19} /></span>
          <div>
            <p className="kicker">Safety history</p>
            <h2 id="report-history-title" className="font-display mt-1 text-[24px] italic">Reports and their progress.</h2>
            <p className="mt-1 max-w-[680px] text-[11.5px] leading-relaxed text-muted-foreground">
              Guest reports stay on this device. Signed-in reports enter the moderation queue and can be reviewed by an operator.
            </p>
          </div>
        </div>
        {user && (
          <button type="button" className="btn-ghost h-9 px-3 text-[10px]" onClick={() => void loadServer()} disabled={loading}>
            {loading ? <LoaderCircle size={13} className="animate-spin" /> : <RefreshCw size={13} />} Refresh status
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-border bg-secondary/25 px-4 py-4 text-[11.5px] text-muted-foreground">No reports have been created on this account or device.</p>
      ) : (
        <ul className="mt-5 space-y-2" aria-label="Safety report history">
          {items.map(item => {
            const appeal = item.server?.appeal
            const canAppeal = item.server?.status === 'open' && !appeal
            return (
              <li key={item.id} className="rounded-2xl border border-border bg-white/60 px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-semibold text-foreground">{item.targetName}</p>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">{item.reason}</p>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.12em] ${
                    item.status === 'resolved' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' :
                    item.status === 'dismissed' ? 'border-neutral-200 bg-neutral-50 text-neutral-600' :
                    item.status === 'failed' ? 'border-red-200 bg-red-50 text-red-800' :
                    'border-amber-200 bg-amber-50 text-amber-900'
                  }`}>
                    {STATUS_LABELS[item.status] ?? item.status}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9.5px] text-muted-foreground">
                  <span>{when(item.createdAt)}</span>
                  {item.server && <span className="inline-flex items-center gap-1"><ShieldCheck size={11} /> Account-backed evidence</span>}
                  {appeal && <span className="inline-flex items-center gap-1"><MessageSquareWarning size={11} /> Appeal {appeal.status}</span>}
                  {canAppeal && (
                    <button type="button" className="font-semibold text-[#7c4b35] underline decoration-[#b58a72]/60 underline-offset-2" onClick={() => setAppealTarget(item.server)}>
                      Appeal this report
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={Boolean(appealTarget)} onOpenChange={open => { if (!open) setAppealTarget(null) }}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] italic">Appeal this report</DialogTitle>
            <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
              Explain what happened. The moderation queue keeps this alongside the original evidence.
            </DialogDescription>
          </DialogHeader>
          <label className="mt-4 block text-[11px] font-semibold" htmlFor="appeal-message">Appeal message</label>
          <textarea
            id="appeal-message"
            className="mt-2 min-h-28 w-full rounded-2xl border border-border bg-white/70 px-3 py-2.5 text-[12px] outline-none focus-visible:ring-2 focus-visible:ring-primary"
            value={appealText}
            maxLength={1000}
            onChange={event => setAppealText(event.target.value)}
            placeholder="At least 10 characters. Include any context a moderator should know."
          />
          <div className="mt-5 flex justify-end gap-2.5">
            <button type="button" className="btn-ghost" onClick={() => setAppealTarget(null)}>Cancel</button>
            <button type="button" className="btn-ink" disabled={submitting || appealText.trim().length < 10} onClick={() => void submitAppeal()}>
              {submitting ? <LoaderCircle size={14} className="animate-spin" /> : <MessageSquareWarning size={14} />} Submit appeal
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
