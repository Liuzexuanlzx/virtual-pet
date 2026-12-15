import { ArrowUpRight, Armchair, Flower2, Footprints, MapPin, RotateCcw } from 'lucide-react'
import type { MeadowTrailState } from '../world/meadowTrail'

const TRAIL_STEPS = [
  { title: 'Visit Wildflower Slope', detail: 'Follow the flower path west of the plaza', icon: Flower2 },
  { title: 'Rest under the Great Oak', detail: 'Take a seat on a wooden bench', icon: Armchair },
  { title: 'Return to the Map Board', detail: 'Head back to Welcome Plaza', icon: MapPin },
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

  return (
    <aside
      className="ui-hud-panel pointer-events-auto absolute left-4 top-[134px] z-20 w-[min(288px,calc(100%-32px))] overflow-hidden p-3.5 md:left-6 md:top-[92px] md:w-[288px]"
      aria-label="Meadow Trail quest"
      data-testid="meadow-trail"
      data-step={trail.step}
      data-run={trail.run}
    >
      <details>
        <summary className="flex cursor-pointer items-center gap-2 text-xs font-medium">
          <Footprints size={14}/>{complete ? 'Meadow Trail · Complete' : current?.title}
        </summary>
      {complete ? (
        <div className="mt-3">
          <div className="neu-inset flex items-start gap-2.5 rounded-2xl p-2.5">
            <span className="ui-gradient-cta grid h-8 w-8 shrink-0 place-items-center rounded-full"><Footprints size={15} /></span>
            <p className="text-[9.5px] leading-relaxed text-muted-foreground">This walk has been saved to your album.</p>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button className="ui-gradient-cta flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[9.5px] font-semibold transition hover:brightness-105" onClick={onReadMemory} data-testid="meadow-trail-memory">
              Open Album <ArrowUpRight size={12} />
            </button>
            <button className="flex items-center justify-center gap-1.5 rounded-xl border border-white/85 bg-white/80 px-2.5 py-2 text-[9.5px] font-semibold text-foreground transition hover:bg-white" onClick={onRestart} data-testid="meadow-trail-restart">
              Walk Again <RotateCcw size={11} />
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
              Mark Next Stop <ArrowUpRight size={12} />
            </button>
          </div>
        </div>
      )}
      </details>
    </aside>
  )
}
