import { useState } from 'react'
import { Keyboard, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'

export default function SettingsPage() {
  const { state, update, reset } = usePet()
  const [confirm, setConfirm] = useState(false)

  return (
    <div className="space-y-8">
      <div>
        <p className="kicker mb-3">At your own pace</p>
        <h1 className="font-display text-[38px] leading-[1.05] md:text-[46px]">A little space for<br />your preferences.</h1>
        <p className="mt-3 text-[13.5px] text-muted-foreground">Make your companion fit your day.</p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card-soft p-7">
          <h2 className="font-display text-[24px] italic">Comfort comes first.</h2>
          {([
            ['quiet', 'Quiet mode', 'Pause idle movement and keep the experience calm. This little world has no audio.'],
            ['motion', 'Reduce motion', 'Turn off breathing, tail and activity animations. Your device preference is also respected.'],
          ] as const).map(([key, title, sub]) => (
            <div key={key} className="mt-5 flex items-center justify-between gap-4 border-b border-border/60 pb-5 last:border-0">
              <span>
                <h3 className="text-[13.5px] font-semibold">{title}</h3>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{sub}</p>
              </span>
              <Switch checked={state[key]} onCheckedChange={v => { update(s => { s[key] = v; return s }); toast('Comfort preference saved.') }}
                className="data-[state=checked]:bg-neutral-800" aria-label={title} />
            </div>
          ))}
          <div className="mt-5 flex items-center justify-between gap-4">
            <span>
              <h3 className="text-[13.5px] font-semibold">Keyboard access</h3>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">Tab to move, Enter or Space to choose, Escape to close a dialog.</p>
            </span>
            <Keyboard size={20} strokeWidth={1.5} className="shrink-0 text-muted-foreground" />
          </div>
        </section>

        <section className="card-soft p-7">
          <h2 className="font-display text-[24px] italic">Your little corner.</h2>
          <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground">
            Your companion, fullness, friendships and memories are stored only in this browser.
            Open the Sunny Meadow in a second tab to share a live world. The WebSocket server is used when available, with a same-browser fallback.
          </p>
          <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">
            Virtual Pet · 3D edition — home care, customization and a shared browser-world prototype. No sign-in, payments or external network service.
          </p>
          <div className="my-6 h-px bg-border/70" />
          <h3 className="text-[13.5px] font-semibold">Start the demo again</h3>
          <p className="mb-4 mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            Reset fullness to 30%, friendship to the starting values, and clear this prototype’s local diary.
          </p>
          <button className="btn-ghost" onClick={() => setConfirm(true)}><RotateCcw size={14} /> Reset demo data</button>
        </section>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[420px]">
          <DialogHeader><DialogTitle className="font-display text-[22px] italic">Start a fresh little chapter?</DialogTitle></DialogHeader>
          <p className="text-[12.5px] text-muted-foreground">This clears only Virtual Pet’s saved companion, care, friendship and diary data in this browser. It cannot be undone.</p>
          <div className="mt-5 flex justify-end gap-2.5">
            <button className="btn-ghost" onClick={() => setConfirm(false)}>Keep my progress</button>
            <button className="btn-ink" onClick={() => { reset(); setConfirm(false); toast('Fresh start. Momo is ready for a little company.') }}>Reset this demo</button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
