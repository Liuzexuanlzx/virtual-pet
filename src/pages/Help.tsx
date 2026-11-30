import { useNavigate } from 'react-router'
import { Boxes, ArrowUpRight } from 'lucide-react'

const JOURNEYS = [
  ['Care for your companion', 'In My room, choose Feed, pick a food, and watch the fullness update. Feeding stops at 80% or more. Try a rest, or switch to Desktop view and open the room again.'],
  ['Make it yours', 'Choose a species, mix a color on the palette, add an accessory and set four personality levels. Preview freely, then Save companion. Cancel keeps your previous look; Undo restores the last saved profile.'],
  ['Enter as a guest', 'Open Shared meadow, choose a nickname and start playing. This course prototype does not ask for a password; the guest profile and care state stay in this browser.'],
  ['Visit Sunny Meadow', 'Use WASD or the on-screen pad to walk, Shift to run, Space or the Jump button to leap, drag to look around, and click a nearby player or pet to open interactions.'],
  ['Share the world', 'Open the meadow in a second browser tab to test another player. Nearby chat, world chat, weather changes and the fetch challenge synchronize between tabs.'],
] as const

const DETAILS = [
  ['Fullness is a 0–100 scale', 'A fish adds 60, an apple 20, and a biscuit 15. No more food is needed at 80 or above. Values are capped at 100.'],
  ['Friendship belongs to each friend', 'Each friend has a separate score. A treat adds 5, an activity adds up to 10. A completed activity stays saved even when you skip its diary note.'],
  ['Everything stays on this device', 'States are saved locally in your browser. Time does not reduce fullness. Pets and responses are simulated; personality preferences are saved and reflected in the profile.'],
  ['Accounts and passwords', 'There are no passwords to manage today. A public beta should use GitHub OAuth or passkeys, keep session cookies HTTP-only and secure, and issue short-lived WebSocket tickets. Custom passwords are deliberately not stored in browser storage or application logs.'],
] as const

export default function Help() {
  const nav = useNavigate()
  return (
    <div className="space-y-8">
      <div>
        <p className="kicker mb-3">A friendly way in</p>
        <h1 className="font-display text-[38px] leading-[1.05] md:text-[46px]">A few things<br />to know.</h1>
        <p className="mt-3 text-[13.5px] text-muted-foreground">Three little journeys, with room to explore.</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <List title="Your three little journeys" items={JOURNEYS} />
        <section className="card-soft p-7">
          <h2 className="font-display text-[24px] italic">Small details, explained.</h2>
          <List items={DETAILS} bare />
          <button className="btn-ghost mt-7" onClick={() => nav('/')}>Back to my room</button>
        </section>
      </div>
      <section className="card-soft flex flex-col gap-4 p-7 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#e8efe5] text-[#31574b]"><Boxes size={20} /></span>
          <div>
            <p className="kicker">Behind the scenes</p>
            <h2 className="font-display mt-1 text-[24px] italic">Visit the visual Scene Lab.</h2>
            <p className="mt-1 max-w-[580px] text-[11.5px] leading-relaxed text-muted-foreground">
              Compare the high-detail standalone room and seasonal world prototypes before they are promoted into the playable Home or meadow.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row md:flex-col">
          <button className="btn-ink" onClick={() => nav('/scene-lab')}>Open Scene Lab <ArrowUpRight size={14} /></button>
          <button className="btn-ghost" onClick={() => nav('/model-lab')}>Open Model Lab <ArrowUpRight size={14} /></button>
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
