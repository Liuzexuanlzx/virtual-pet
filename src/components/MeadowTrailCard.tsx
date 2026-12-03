import { ArrowUpRight, Armchair, Check, Flower2, Footprints, MapPin, RotateCcw, Sparkles } from 'lucide-react'
import type { MeadowTrailState } from '../world/meadowTrail'

const TRAIL_STEPS = [
  { title: 'Visit Wildflower Rise', detail: 'Follow the flower path west of the plaza.', icon: Flower2 },
  { title: 'Rest beneath Great Oak', detail: 'Sit once among the ring of timber seats.', icon: Armchair },
  { title: 'Return to the map board', detail: 'Bring the trail memory back to Welcome Plaza.', icon: MapPin },
] as const

export default function MeadowTrailCard({
  trail,
  onMarkNextStop,
  onReadMemory,
  onRestart,
}: {
  trail: MeadowTrailState
  onMarkNextStop: () => void
  onReadMemory: () => void
  onRestart: () => void
}) {
  const complete = trail.step === 3
  const current = trail.step === 0 ? TRAIL_STEPS[0] : trail.step === 1 ? TRAIL_STEPS[1] : trail.step === 2 ? TRAIL_STEPS[2] : null
  const completedCount = Math.min(trail.step, TRAIL_STEPS.length)

  return (
    <aside
      className="ui-hud-panel pointer-events-auto absolute left-4 top-[134px] z-20 w-[min(288px,calc(100%-32px))] overflow-hidden p-3.5 md:left-6 md:top-[92px] md:w-[288px]"
      aria-label="Meadow Trail quest"
      data-testid="meadow-trail"
      data-step={trail.step}
      data-run={trail.run}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="ui-accent-text flex items-center gap-1.5 text-[8.5px] font-semibold uppercase tracking-[0.2em]"><Footprints size={11} /> Meadow Trail · run {trail.run}</p>
          <h2 className="font-display mt-1 text-[19px] leading-none text-foreground">{complete ? 'The meadow remembers' : current?.title}</h2>
        </div>
        <span className="ui-accent-pill rounded-full px-2.5 py-1 text-[8.5px] font-semibold uppercase tracking-[0.12em]">
          {complete ? 'Complete' : `Step ${trail.step + 1} / 3`}
        </span>
      </div>

      <div className="mt-3 flex gap-1.5" aria-hidden="true">
        {TRAIL_STEPS.map((step, index) => (
          <span key={step.title} className={`h-1.5 flex-1 rounded-full transition-colors ${index < completedCount ? 'ui-bar-1' : index === trail.step ? 'ui-bar-2' : 'ui-track'}`} />
        ))}
      </div>

      {complete ? (
        <div className="mt-3">
          <div className="neu-inset flex items-start gap-2.5 rounded-2xl p-2.5">
            <span className="ui-gradient-cta grid h-8 w-8 shrink-0 place-items-center rounded-full"><Sparkles size={15} /></span>
            <p className="text-[9.5px] leading-relaxed text-muted-foreground">A trail memory is saved in your journal: Wildflower Rise, a quiet seat beneath Great Oak, and the map board at sunset.</p>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button className="ui-gradient-cta flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[9.5px] font-semibold transition hover:brightness-105" onClick={onReadMemory} data-testid="meadow-trail-memory">
              Read memory <ArrowUpRight size={12} />
            </button>
            <button className="flex items-center justify-center gap-1.5 rounded-xl border border-white/85 bg-white/80 px-2.5 py-2 text-[9.5px] font-semibold text-foreground transition hover:bg-white" onClick={onRestart} data-testid="meadow-trail-restart">
              Walk it again <RotateCcw size={11} />
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3">
          <p className="flex items-start gap-2 text-[9.5px] leading-relaxed text-muted-foreground">
            <span className="ui-accent-pill mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full">{trail.step === 1 ? <Armchair size={11} /> : trail.step === 0 ? <Flower2 size={11} /> : <MapPin size={11} />}</span>
            {current?.detail}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <button className="ui-gradient-cta flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[9.5px] font-semibold transition hover:brightness-105" onClick={onMarkNextStop} data-testid="meadow-trail-waypoint">
              Mark next stop <ArrowUpRight size={12} />
            </button>
            <span className="flex items-center gap-1 text-[8px] text-muted-foreground">{completedCount > 0 ? <><Check size={10} /> {completedCount}/3</> : '3 short stops'}</span>
          </div>
        </div>
      )}
    </aside>
  )
}
