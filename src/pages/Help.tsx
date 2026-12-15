import { useNavigate } from 'react-router'
import { Boxes, ArrowUpRight, Keyboard } from 'lucide-react'

const JOURNEYS = [
  ['Cottage', 'Pet your companion, share a snack, or let them nap. Check the bottom-right bars for hunger and energy.'],
  ['Arrange Room', 'Click Arrange to drag furniture around. Drag open space to orbit the camera, or scroll to zoom.'],
  ['Dressing Room', 'Pick colors, layer headwear, and paste a DeepSeek or OpenAI key so your companion talks in its own voice.'],
  ['Sunny Meadow', 'Step outside with a nickname, stroll through the village, and wave to friends you meet.'],
  ['Album', 'Revisit walks and milestones together, and jot down short diary notes.'],
] as const

const DETAILS = [
  ['Snacks', 'Fresh fish restores 60, apple slices restore 20, and oat biscuits restore 15.'],
  ['Friendships', 'Every friend keeps their own record, and shared moments are saved even without a diary note.'],
  ['Saves', 'Guest saves stay in this browser. Export a backup before switching devices.'],
] as const

const CONTROL_GROUPS = [
  { title: 'Keyboard', items: [['Tab / Shift+Tab', 'Move focus'], ['Enter / Space', 'Confirm'], ['Esc', 'Close panel']] },
  { title: 'Meadow', items: [['WASD / Arrows', 'Walk'], ['Shift', 'Run'], ['Space', 'Jump'], ['V', 'Toggle camera'], ['E', 'Sit or stand'], ['P', 'Call companion'], ['M / C', 'Map or chat'], ['1–6', 'Emotes']] },
  { title: 'Touch', items: [['Joystick', 'Move'], ['Drag', 'Turn camera'], ['Jump', 'Hop'], ['More', 'Weather, sound & photo']] },
] as const

export default function Help() {
  const nav = useNavigate()
  return (
    <div className="space-y-5">
      <div className="px-1">
        <h1 className="font-display text-[22px] leading-tight md:text-[25px]">Guide</h1>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <List title="Daily Rhythms" items={JOURNEYS} />
        <section className="card-soft p-7">
          <h2 className="font-display text-[24px] italic">Little Tips</h2>
          <List items={DETAILS} bare />
          <button className="btn-ghost mt-7" onClick={() => nav('/')}>Back to Cottage</button>
        </section>
      </div>
      <section id="controls" className="card-soft p-7" aria-labelledby="controls-title" data-testid="shortcut-guide">
        <div className="flex items-start gap-4">
          <span className="ui-gradient-sec grid h-11 w-11 shrink-0 place-items-center rounded-2xl"><Keyboard size={20} /></span>
          <div>
            <h2 id="controls-title" className="font-display mt-1 text-[22px]">Controls</h2>
          </div>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {CONTROL_GROUPS.map(group => (
            <section key={group.title} className="neu-inset rounded-2xl p-4" aria-labelledby={`controls-${group.title.replace(/\s+/g, '-').toLowerCase()}`}>
              <h3 id={`controls-${group.title.replace(/\s+/g, '-').toLowerCase()}`} className="text-[12px] font-semibold">{group.title}</h3>
              <dl className="mt-3 space-y-3">
                {group.items.map(([keys, description]) => (
                  <div key={keys}>
                    <dt><kbd className="ui-accent-text rounded-md border border-white/85 bg-white/85 px-2 py-1 font-mono text-[9.5px] font-semibold shadow-sm">{keys}</kbd></dt>
                    <dd className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">{description}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </section>
      <section className="card-soft flex flex-col gap-4 p-7 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4">
          <span className="ui-gradient-alt grid h-11 w-11 shrink-0 place-items-center rounded-2xl"><Boxes size={20} /></span>
          <div>
            <h2 className="font-display text-xl">Labs</h2>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row md:flex-col">
          <button className="btn-ink" onClick={() => nav('/scene-lab')}>Scene Lab <ArrowUpRight size={14} /></button>
          <button className="btn-ghost" onClick={() => nav('/model-lab')}>Model Lab <ArrowUpRight size={14} /></button>
        </div>
      </section>
    </div>
  )
}

function List({ title, items, bare = false }: { title?: string; items: readonly (readonly [string, string])[]; bare?: boolean }) {
  return (
    <section className={bare ? '' : 'card-soft p-7'}>
      {title && <h2 className="font-display text-[24px] italic">{title}</h2>}
      <ol className={title ? 'mt-3' : ''}>
        {items.map(([t, d], i) => (
          <li key={t} className="relative border-b border-border/60 py-4 pl-10 last:border-0">
            <span className="absolute left-0 top-[18px] grid h-6 w-6 place-items-center rounded-full bg-secondary text-[11px] text-muted-foreground">{i + 1}</span>
            <strong className="text-[13.5px] font-semibold">{t}</strong>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{d}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
