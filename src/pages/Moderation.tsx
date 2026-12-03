import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Ban, Gavel, LoaderCircle, RefreshCw, ShieldAlert, ShieldCheck, VolumeX } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../lib/auth'
import {
  applyModerationAction,
  fetchModerationQueue,
  fetchModerationSanctions,
  revokeModerationSanction,
  type ModerationSanction,
  type SafetyReport,
  type SafetyReportStatus,
} from '../lib/api'

type QueueFilter = SafetyReportStatus | 'all'

const FILTERS: Array<{ value: QueueFilter; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Closed' },
  { value: 'all', label: 'All' },
]

const DURATIONS = [
  { value: 60, label: '1 hour' },
  { value: 1440, label: '24 hours' },
  { value: 10_080, label: '7 days' },
  { value: 0, label: 'Until revoked' },
]

function dateLabel(value: number | null) {
  return value ? new Date(value).toLocaleString() : 'No expiry'
}

export default function Moderation() {
  const { user, csrfToken, status } = useAuth()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<QueueFilter>('open')
  const [reports, setReports] = useState<SafetyReport[]>([])
  const [sanctions, setSanctions] = useState<ModerationSanction[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [durations, setDurations] = useState<Record<string, number>>({})
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(async () => {
    if (!user?.moderator) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [nextReports, nextSanctions] = await Promise.all([
        fetchModerationQueue(filter),
        fetchModerationSanctions(),
      ])
      setReports(nextReports)
      setSanctions(nextSanctions)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not load the moderation queue.')
    } finally {
      setLoading(false)
    }
  }, [filter, user?.moderator])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const runAction = async (report: SafetyReport, action: 'resolve' | 'dismiss' | 'reopen' | 'mute' | 'kick' | 'ban') => {
    const key = `${report.id}:${action}`
    setBusy(key)
    try {
      await applyModerationAction(report.id, action, notes[report.id] || '', durations[report.id] ?? 1440, csrfToken)
      setNotes(current => ({ ...current, [report.id]: '' }))
      toast.success(`${action[0].toUpperCase()}${action.slice(1)} recorded for ${report.targetName}.`)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The moderation action failed.')
    } finally {
      setBusy('')
    }
  }

  const revoke = async (sanction: ModerationSanction) => {
    setBusy(`sanction:${sanction.id}`)
    try {
      await revokeModerationSanction(sanction.id, 'Revoked from the moderation console.', csrfToken)
      toast.success(`Sanction lifted for ${sanction.targetName}.`)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not revoke that sanction.')
    } finally {
      setBusy('')
    }
  }

  if (status === 'loading') {
    return <div className="grid min-h-[360px] place-items-center"><LoaderCircle className="animate-spin text-muted-foreground" /></div>
  }

  if (!user?.moderator) {
    return (
      <section className="card-soft p-8" role="alert">
        <ShieldAlert size={26} className="text-[#975b4d]" />
        <h1 className="font-display mt-3 text-[30px] italic">Moderator access required.</h1>
        <p className="mt-2 max-w-[620px] text-[12px] leading-relaxed text-muted-foreground">
          This console only opens for accounts listed in the server&apos;s <code>MODERATOR_EMAILS</code> configuration.
        </p>
        <button type="button" className="btn-ghost mt-5" onClick={() => navigate('/settings')}>Back to settings</button>
      </section>
    )
  }

  return (
    <div className="space-y-8" data-testid="moderation-console">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker mb-3">Operator safety tools</p>
          <h1 className="font-display text-[38px] leading-[1.05] md:text-[46px]">Moderation queue.</h1>
          <p className="mt-3 max-w-[720px] text-[13.5px] text-muted-foreground">Review evidence, record decisions and apply time-bounded sanctions. Every action is audited.</p>
        </div>
        <button type="button" className="btn-ghost" onClick={() => void load()} disabled={loading}>
          {loading ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
        </button>
      </div>

      <section className="card-soft p-5" aria-labelledby="moderation-queue-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="kicker">Report evidence</p>
            <h2 id="moderation-queue-title" className="font-display mt-1 text-[25px] italic">{reports.length} report{reports.length === 1 ? '' : 's'}</h2>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Report status filter">
            {FILTERS.map(item => (
              <button
                key={item.value}
                type="button"
                className={`rounded-full border px-3 py-1.5 text-[10px] font-semibold transition ${filter === item.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground'}`}
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="mt-8 flex items-center gap-2 text-[12px] text-muted-foreground"><LoaderCircle size={15} className="animate-spin" /> Loading report evidence…</div>
        ) : reports.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-border bg-secondary/25 px-4 py-5 text-[12px] text-muted-foreground">No reports match this filter.</p>
        ) : (
          <div className="mt-5 space-y-3">
            {reports.map(report => (
              <article key={report.id} className="rounded-2xl border border-border bg-white/65 p-4" aria-labelledby={`report-${report.id}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 id={`report-${report.id}`} className="text-[14px] font-semibold">{report.targetName}</h3>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{report.reason}</p>
                    <p className="mt-1 text-[9.5px] uppercase tracking-[0.12em] text-muted-foreground/80">
                      {report.zoneId || 'unknown zone'} · reported by {report.reporterName} · {dateLabel(report.createdAt)}
                    </p>
                  </div>
                  <span className="rounded-full border border-border bg-secondary/70 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{report.status}</span>
                </div>

                {report.appeal && (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-relaxed text-amber-950">
                    <strong>Appeal {report.appeal.status}:</strong> {report.appeal.message}
                  </div>
                )}

                {report.actions.length > 0 && (
                  <ol className="mt-3 space-y-1.5 border-l border-border pl-3 text-[10px] text-muted-foreground">
                    {report.actions.map((action, index) => (
                      <li key={`${action.at}-${index}`}><strong className="text-foreground">{action.type}</strong> · {action.moderatorName || 'operator'} · {dateLabel(action.at)}{action.note ? ` · ${action.note}` : ''}</li>
                    ))}
                  </ol>
                )}

                <div className="mt-4 grid gap-2 md:grid-cols-[minmax(0,1fr)_170px]">
                  <label className="sr-only" htmlFor={`note-${report.id}`}>Moderator note</label>
                  <input
                    id={`note-${report.id}`}
                    className="h-10 rounded-xl border border-border bg-card px-3 text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    placeholder="Decision note or evidence summary"
                    value={notes[report.id] || ''}
                    maxLength={500}
                    onChange={event => setNotes(current => ({ ...current, [report.id]: event.target.value }))}
                  />
                  <label className="sr-only" htmlFor={`duration-${report.id}`}>Sanction duration</label>
                  <select
                    id={`duration-${report.id}`}
                    className="h-10 rounded-xl border border-border bg-card px-3 text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    value={durations[report.id] ?? 1440}
                    onChange={event => setDurations(current => ({ ...current, [report.id]: Number(event.target.value) }))}
                  >
                    {DURATIONS.map(duration => <option key={duration.value} value={duration.value}>{duration.label}</option>)}
                  </select>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <ActionButton label="Resolve" icon={<ShieldCheck size={13} />} busy={busy === `${report.id}:resolve`} onClick={() => void runAction(report, 'resolve')} />
                  <ActionButton label="Dismiss" icon={<ShieldAlert size={13} />} busy={busy === `${report.id}:dismiss`} onClick={() => void runAction(report, 'dismiss')} />
                  <ActionButton label="Mute" icon={<VolumeX size={13} />} busy={busy === `${report.id}:mute`} onClick={() => void runAction(report, 'mute')} />
                  <ActionButton label="Kick" icon={<Gavel size={13} />} busy={busy === `${report.id}:kick`} onClick={() => void runAction(report, 'kick')} />
                  <ActionButton label="Ban" icon={<Ban size={13} />} busy={busy === `${report.id}:ban`} onClick={() => void runAction(report, 'ban')} danger />
                  {report.status !== 'open' && <ActionButton label="Reopen" icon={<RefreshCw size={13} />} busy={busy === `${report.id}:reopen`} onClick={() => void runAction(report, 'reopen')} />}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card-soft p-5" aria-labelledby="sanctions-title">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f1e4e0] text-[#965b4d]"><Ban size={18} /></span>
          <div>
            <p className="kicker">Enforcement history</p>
            <h2 id="sanctions-title" className="font-display mt-0.5 text-[24px] italic">Mutes and bans.</h2>
          </div>
        </div>
        {sanctions.length === 0 ? (
          <p className="mt-4 text-[11.5px] text-muted-foreground">No sanctions have been recorded.</p>
        ) : (
          <ul className="mt-4 grid gap-2 md:grid-cols-2" aria-label="Moderation sanctions">
            {sanctions.map(sanction => {
              const active = !sanction.revokedAt && (!sanction.expiresAt || sanction.expiresAt > now)
              return (
                <li key={sanction.id} className="rounded-2xl border border-border bg-white/60 px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[12px] font-semibold">{sanction.targetName}</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">{sanction.type} · {active ? 'active' : 'inactive'} · {dateLabel(sanction.expiresAt)}</p>
                      <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">{sanction.reason}</p>
                    </div>
                    {active && (
                      <button type="button" className="btn-ghost h-8 shrink-0 px-2.5 text-[9px]" disabled={busy === `sanction:${sanction.id}`} onClick={() => void revoke(sanction)}>
                        {busy === `sanction:${sanction.id}` ? <LoaderCircle size={12} className="animate-spin" /> : 'Revoke'}
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

function ActionButton({ label, icon, busy, onClick, danger = false }: { label: string; icon: ReactNode; busy: boolean; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      className={`btn-ghost h-8 px-2.5 text-[9.5px] ${danger ? 'text-red-700' : ''}`}
      disabled={busy}
      onClick={onClick}
    >
      {busy ? <LoaderCircle size={12} className="animate-spin" /> : icon} {label}
    </button>
  )
}
