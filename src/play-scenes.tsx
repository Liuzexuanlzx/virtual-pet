import { createRoot } from 'react-dom/client'
import PlayBackdrop, { PLAY_PLACES } from './components/PlayBackdrop'
import './index.css'

createRoot(document.getElementById('root')!).render(<main className="mx-auto max-w-6xl px-6 py-10">
  <p className="kicker mb-3">Virtual Pet · A change of scenery</p>
  <div className="mb-8 flex items-end justify-between gap-4"><h1 className="font-display text-4xl">Five little places.<br/>A little closer together.</h1><a className="btn-ink" href="/world">Enter the shared meadow ↗</a></div>
  <div className="grid gap-5 sm:grid-cols-2">{PLAY_PLACES.map((p,i)=><article key={p.id} className="overflow-hidden rounded-3xl border border-border bg-card">
    <div className="relative aspect-[16/9]"><PlayBackdrop place={p.id}/></div>
    <div className="flex gap-4 p-5"><span className="text-xs text-muted-foreground">0{i+1}</span><div><h2 className="font-display text-2xl">{p.name}</h2><p className="mt-1 text-xs text-muted-foreground">{p.detail}</p></div></div>
  </article>)}</div>
</main>)
