import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react'

export default function NudgeControls({
  label,
  onMove,
  onReset,
}: {
  label: string
  onMove: (dx: number, dy: number) => void
  onReset: () => void
}) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={`Adjust ${label} position`} data-testid="nudge-controls">
      <button type="button" className="grid h-9 w-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-neutral-400 hover:text-foreground" onClick={() => onMove(-1, 0)} aria-label={`Move ${label} left`} title="Move left">
        <ArrowLeft size={14} />
      </button>
      <button type="button" className="grid h-9 w-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-neutral-400 hover:text-foreground" onClick={() => onMove(0, -1)} aria-label={`Move ${label} up`} title="Move up">
        <ArrowUp size={14} />
      </button>
      <button type="button" className="grid h-9 w-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-neutral-400 hover:text-foreground" onClick={() => onMove(0, 1)} aria-label={`Move ${label} down`} title="Move down">
        <ArrowDown size={14} />
      </button>
      <button type="button" className="grid h-9 w-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-neutral-400 hover:text-foreground" onClick={() => onMove(1, 0)} aria-label={`Move ${label} right`} title="Move right">
        <ArrowRight size={14} />
      </button>
      <button type="button" className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-card px-2.5 text-[9.5px] font-semibold text-muted-foreground transition hover:border-neutral-400 hover:text-foreground" onClick={onReset} aria-label={`Reset ${label} position`} title="Reset position">
        <RotateCcw size={12} /> Reset
      </button>
    </div>
  )
}
