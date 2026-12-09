import { ArrowRight, Check, Flower2, Footprints, Globe2, Heart, Sparkles, X } from 'lucide-react'
import { Link } from 'react-router'
import type { OnboardingState } from '../types/pet'

type JourneyKey = keyof Pick<OnboardingState, 'fed' | 'enteredWorld' | 'discovered' | 'social'>

const JOURNEY_STEPS = [
  {
    key: 'fed' as const,
    label: 'Feed',
    title: 'Get ready together',
    detail: 'A snack keeps energy up for the meadow.',
    icon: Sparkles,
  },
  {
    key: 'enteredWorld' as const,
    label: 'Explore',
    title: 'Enter the meadow',
    detail: 'Take the same companion outside.',
    icon: Globe2,
  },
  {
    key: 'discovered' as const,
    label: 'Discover',
    title: 'Find one field note',
    detail: 'Walk into any new zone.',
    icon: Flower2,
  },
  {
    key: 'social' as const,
    label: 'Connect',
    title: 'Share one moment',
    detail: 'Wave, play, or visit another companion.',
    icon: Heart,
  },
] as const

export default function JourneyGuide({
  petName,
  onboarding,
  feedDisabled = false,
  review = false,
  onFeed,
  onDismiss,
}: {
  petName: string
  onboarding: OnboardingState
  feedDisabled?: boolean
  review?: boolean
  onFeed: () => void
  onDismiss: () => void
}) {
  const completedCount = JOURNEY_STEPS.filter(step => onboarding[step.key as JourneyKey]).length
  const nextIndex = JOURNEY_STEPS.findIndex(step => !onboarding[step.key as JourneyKey])
  const nextStep = nextIndex >= 0 ? JOURNEY_STEPS[nextIndex] : null
  const progress = Math.round((completedCount / JOURNEY_STEPS.length) * 100)

  const actionClass = 'group flex h-full min-h-[92px] w-full items-start gap-3 rounded-[18px] border border-white/80 bg-white/55 p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/80'

  const stepAction = (step: (typeof JOURNEY_STEPS)[number], index: number) => {
    const done = onboarding[step.key as JourneyKey]
    const isNext = index === nextIndex
    const Icon = step.icon
    const content = (
      <>
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${done ? 'ui-gradient-sec' : isNext ? 'ui-gradient-cta' : 'neu-inset text-muted-foreground'}`}>
          {done ? <Check size={14} /> : <Icon size={14} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="ui-accent-text block text-[8.5px] font-semibold uppercase tracking-[0.18em]">{step.label}</span>
          <strong className="mt-1 block text-[12px] leading-tight text-foreground">{step.title}</strong>
          <span className="mt-1 block text-[10px] leading-snug text-muted-foreground">{step.detail}</span>
        </span>
        {!done && <ArrowRight size={13} className="mt-1 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />}
      </>
    )

    if (step.key === 'fed') {
      return (
        <button
          key={step.key}
          type="button"
          aria-label={`Feed ${petName}`}
          disabled={done || feedDisabled}
          onClick={onFeed}
          className={`${actionClass} ${done ? 'cursor-default opacity-75' : ''}`}
        >
          {content}
        </button>
      )
    }

    const to = step.key === 'enteredWorld' ? '/world' : step.key === 'discovered' ? '/world?map=1' : '/world'
    return (
      <Link key={step.key} to={to} className={`${actionClass} ${done ? 'opacity-75' : ''}`}>
        {content}
      </Link>
    )
  }

  return (
    <section
      id="first-session-guide"
      data-testid="first-session-guide"
      aria-labelledby="first-day-title"
      className="relative overflow-hidden rounded-[26px] border border-white/85 bg-[linear-gradient(120deg,rgba(255,255,255,0.88),rgba(233,242,225,0.86))] px-4 py-4 shadow-[8px_8px_18px_rgba(146,166,138,0.18),-7px_-7px_18px_rgba(255,255,255,0.9)] md:px-5"
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(126,164,111,0.24),transparent_68%)]" />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[720px]">
          <p className="ui-accent-text flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.2em]"><Footprints size={12} /> One pet · one day · one story</p>
          <h2 id="first-day-title" className="font-display mt-1 text-[24px] leading-tight md:text-[28px]">Today&apos;s path</h2>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            Care for {petName}, take them outside, find a field note, then bring one shared moment home.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="ui-accent-pill rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em]">{completedCount}/4 complete</span>
          {!review && (
            <button
              type="button"
              onClick={onDismiss}
              className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition hover:bg-white/80 hover:text-foreground"
              aria-label="Dismiss starter checklist"
              title="Hide today's path"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="relative mt-3 flex items-center gap-3">
        <div className="ui-track h-1.5 flex-1 overflow-hidden rounded-full">
          <div className="ui-bar-1 h-full rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
        </div>
        <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{progress}%</span>
      </div>

      <div className="relative mt-3 md:hidden">
        <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Next step</p>
        {nextStep ? stepAction(nextStep, nextIndex) : <p className="rounded-2xl bg-white/70 px-4 py-3 text-[11.5px] text-muted-foreground">This first loop is complete. Your story now lives in Memories.</p>}
        <details className="neu-inset mt-2 rounded-2xl px-3 py-2">
          <summary className="cursor-pointer list-none text-[10.5px] font-semibold text-muted-foreground">View all four steps</summary>
          <div className="mt-2 grid gap-2">{JOURNEY_STEPS.map(stepAction)}</div>
        </details>
      </div>

      <div className="relative mt-3 hidden grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-stretch gap-2 md:grid">
        {JOURNEY_STEPS.map((step, index) => (
          <div key={step.key} className="contents">
            {stepAction(step, index)}
            {index < JOURNEY_STEPS.length - 1 && <ArrowRight size={14} className="mt-[38px] shrink-0 text-muted-foreground/55" aria-hidden="true" />}
          </div>
        ))}
      </div>

      <p className="relative mt-3 text-[10px] leading-relaxed text-muted-foreground">
        Your care, look and field notes travel with {petName}. Every moment is kept in <strong className="text-foreground">Memories</strong>, and your look can be changed in <strong className="text-foreground">Customize</strong>.
      </p>
    </section>
  )
}
