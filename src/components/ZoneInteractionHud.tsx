import { DoorOpen, Sparkles, Sun, Sunset, Moon, MessageSquareHeart, ChevronRight, X, Compass } from 'lucide-react'
import type { WeatherMode } from '../world/worldData'
import {
  ZONE_INTERACTIONS,
  type InteractiveZoneId,
  type ZoneInteractionSpec,
  type ZoneStoryChoice,
  type ZoneStoryEffect,
} from '../world/zoneInteractions'

const QUICK_SCENES: Array<{ zoneId: InteractiveZoneId; shortLabel: string; poiId: string }> = [
  { zoneId: 'spring-art-studio', shortLabel: 'Spring Studio', poiId: 'spring-art-studio' },
  { zoneId: 'jacaranda-station', shortLabel: 'Jacaranda', poiId: 'jacaranda-station' },
  { zoneId: 'autumn-maple-island', shortLabel: 'Maple Island', poiId: 'autumn-maple-island' },
  { zoneId: 'winter-hot-spring', shortLabel: 'Hot Spring', poiId: 'winter-hot-spring' },
  { zoneId: 'sakura-waterside-room', shortLabel: 'Sakura Room', poiId: 'sakura-waterside-room' },
]

const TIME_ICON = {
  day: Sun,
  sunset: Sunset,
  night: Moon,
} as const

export default function ZoneInteractionHud({
  zoneId,
  petName,
  weather,
  propOpen,
  storyOpen,
  spotId,
  nodeId,
  hideQuickJump,
  onToggleProp,
  onBurst,
  onWeather,
  onToggleStory,
  onSelectSpot,
  onChoose,
  onAdvance,
  onJumpScene,
}: {
  zoneId: string
  petName: string
  weather: WeatherMode
  propOpen: boolean
  storyOpen: boolean
  spotId: string
  nodeId: string
  hideQuickJump: boolean
  onToggleProp: (zoneId: InteractiveZoneId) => void
  onBurst: (zoneId: InteractiveZoneId) => void
  onWeather: (weather: WeatherMode) => void
  onToggleStory: (open?: boolean) => void
  onSelectSpot: (spec: ZoneInteractionSpec, spotId: string) => void
  onChoose: (choice: ZoneStoryChoice) => void
  onAdvance: (nextId: string) => void
  onJumpScene: (poiId: string) => void
}) {
  const spec = zoneId in ZONE_INTERACTIONS ? ZONE_INTERACTIONS[zoneId as InteractiveZoneId] : null

  if (!spec) {
    if (hideQuickJump) return null
    return (
      <aside
        className="ui-hud-panel pointer-events-auto absolute bottom-6 right-6 z-20 hidden w-[288px] p-3.5 xl:block"
        aria-label="Places inside Sunny Meadow"
        data-testid="zone-quick-jump"
      >
        <p className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          <Compass size={12} className="ui-accent-text" /> Places in Sunny Meadow
        </p>
        <p className="mt-1 text-[9px] leading-snug text-muted-foreground">These are nearby places in the same shared world, not separate rooms.</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_SCENES.map(scene => (
            <button
              key={scene.zoneId}
              type="button"
              onClick={() => onJumpScene(scene.poiId)}
              className="rounded-full border border-white/85 bg-white/85 px-2.5 py-1 text-[10px] font-semibold text-foreground shadow-sm transition hover:text-primary"
            >
              {scene.shortLabel}
            </button>
          ))}
        </div>
      </aside>
    )
  }

  const activeSpot = spec.spots.find(spot => spot.id === spotId) ?? spec.spots[0]
  const node = spec.nodes[nodeId] ?? spec.nodes[activeSpot.entryNode]
  const formattedText = node ? node.text.replaceAll('{pet}', petName) : ''

  return (
    <>
      <aside
        className="ui-hud-panel pointer-events-auto absolute right-4 top-[190px] z-20 w-[min(288px,calc(100%-32px))] p-3.5 md:bottom-6 md:right-6 md:top-auto md:w-[288px]"
        aria-label={`${spec.title} interactions`}
        data-testid="zone-interaction-dock"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {spec.title}
          </span>
          <button
            type="button"
            onClick={() => onToggleStory()}
            aria-pressed={storyOpen}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
              storyOpen
                ? 'ui-gradient-cta'
                : 'border border-white/85 bg-white/85 text-foreground shadow-sm hover:text-primary'
            }`}
            data-testid="zone-story-toggle"
          >
            <MessageSquareHeart size={12} /> Story <kbd className="text-[8.5px] opacity-80">F</kbd>
          </button>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onToggleProp(spec.zoneId)}
            aria-pressed={propOpen}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[10.5px] font-semibold transition ${
              propOpen
                ? 'ui-gradient-sec'
                : 'border border-white/85 bg-white/85 text-foreground shadow-sm hover:text-primary'
            }`}
            data-testid="zone-prop-toggle"
          >
            <DoorOpen size={13} />
            <span className="truncate">{propOpen ? spec.propCloseLabel : spec.propOpenLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => onBurst(spec.zoneId)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/85 bg-white/85 px-2.5 py-2 text-[10.5px] font-semibold text-foreground shadow-sm transition hover:text-accent"
            data-testid="zone-burst-button"
          >
            <Sparkles size={13} className="ui-accent-2-text" />
            <span className="truncate">{spec.burstLabel}</span>
          </button>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1" role="group" aria-label="Scene time lighting">
          {spec.timePresets.map(preset => {
            const Icon = TIME_ICON[preset.weather]
            const active = weather === preset.weather
            return (
              <button
                key={preset.weather}
                type="button"
                aria-pressed={active}
                onClick={() => onWeather(preset.weather)}
                className={`flex items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-[9.5px] font-semibold transition ${
                  active
                    ? 'ui-gradient-alt'
                    : 'bg-white/60 text-muted-foreground hover:bg-white hover:text-foreground'
                }`}
              >
                <Icon size={11} />
                <span className="truncate">{preset.label}</span>
              </button>
            )
          })}
        </div>
      </aside>

      {storyOpen && node && (
        <section
          className="ui-hud-panel pointer-events-auto absolute bottom-[84px] left-1/2 z-30 w-[min(560px,calc(100%-24px))] -translate-x-1/2 p-4 shadow-[0_24px_70px_-20px_rgba(30,41,72,0.45)]"
          role="dialog"
          aria-label={`${spec.title} companion story`}
          data-testid="zone-story-hud"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {spec.spots.map(spot => (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => onSelectSpot(spec, spot.id)}
                  aria-pressed={spot.id === activeSpot.id}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                    spot.id === activeSpot.id
                      ? 'ui-gradient-cta'
                      : 'bg-white/65 text-muted-foreground hover:bg-white hover:text-foreground'
                  }`}
                >
                  {spot.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onToggleStory(false)}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-white"
              aria-label="Close scene story"
            >
              <X size={14} />
            </button>
          </div>

          <div className="mt-3 flex items-start gap-2.5">
            <span className="ui-gradient-sec shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
              {petName}
            </span>
            <p className="text-[12.5px] leading-relaxed text-foreground">{formattedText}</p>
          </div>

          <div className="mt-3 flex flex-wrap justify-end gap-2">
            {node.choices?.length ? (
              node.choices.map(choice => (
                <button
                  key={choice.label}
                  type="button"
                  onClick={() => onChoose(choice)}
                  className="ui-accent-text rounded-xl border border-primary/30 bg-white/90 px-3 py-1.5 text-[11px] font-semibold transition hover:border-primary"
                >
                  {choice.label}
                </button>
              ))
            ) : node.next ? (
              <button
                type="button"
                onClick={() => onAdvance(node.next!)}
                className="ui-gradient-cta inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-[11px] font-semibold transition hover:brightness-105"
              >
                Continue <ChevronRight size={13} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleStory(false)}
                className="rounded-xl border border-white/85 bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-foreground hover:bg-white"
              >
                Keep exploring
              </button>
            )}
          </div>
        </section>
      )}
    </>
  )
}

export type { ZoneStoryEffect }
