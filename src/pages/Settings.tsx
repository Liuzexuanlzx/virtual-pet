import { useRef, useState } from 'react'
import { Download, Gauge, Keyboard, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import AccountPanel from '@/components/AccountPanel'

export default function SettingsPage() {
  const { state, update, exportSave, importSave, deleteSave } = usePet()
  const [confirm, setConfirm] = useState(false)
  const importInput = useRef<HTMLInputElement>(null)

  const downloadSave = () => {
    const blob = new Blob([exportSave()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `virtual-pet-save-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
    toast('Save exported. Keep the JSON file somewhere safe.')
  }

  const importFromFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > 1_000_000) {
      toast.error('That save file is too large to be a Virtual Pet save.')
      return
    }
    try {
      importSave(await file.text())
      toast('Save imported. Your companion, room and memories are back.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not import that save file.')
    } finally {
      if (importInput.current) importInput.current.value = ''
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="kicker mb-3">At your own pace</p>
        <h1 className="font-display text-[38px] leading-[1.05] md:text-[46px]">A little space for<br />your preferences.</h1>
        <p className="mt-3 text-[13.5px] text-muted-foreground">Make your companion fit your day.</p>
      </div>

      <AccountPanel />

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card-soft p-7">
          <h2 className="font-display text-[24px] italic">Comfort comes first.</h2>
          {([
            ['quiet', 'Quiet mode', 'Mute world ambience, footsteps and interaction sounds while softening idle motion.'],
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
          <div className="mt-5 border-b border-border/60 pb-5">
            <h3 className="flex items-center gap-2 text-[13.5px] font-semibold"><Gauge size={15} /> World quality</h3>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">Choose how the shared meadow balances sharpness, effects and frame rate.</p>
            <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="World quality">
              {([
                ['auto', 'Auto', 'Adapts live'],
                ['detail', 'Detail', 'Sharper'],
                ['performance', 'Speed', 'Smoothest'],
              ] as const).map(([value, title, detail]) => (
                <button key={value} type="button" aria-pressed={state.renderQuality === value}
                  onClick={() => { update(s => { s.renderQuality = value; return s }); toast(`${title} quality selected for the shared meadow.`) }}
                  className={`rounded-2xl border px-2 py-3 text-center transition ${state.renderQuality === value ? 'border-neutral-800 bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:border-neutral-400'}`}>
                  <span className="block text-[11.5px] font-semibold">{title}</span>
                  <span className={`mt-1 block text-[9px] ${state.renderQuality === value ? 'text-white/60' : 'text-muted-foreground'}`}>{detail}</span>
                </button>
              ))}
            </div>
          </div>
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
            Your companion remains available as a browser guest save. When you sign in, the same companion, room, memories and meadow progress are mirrored to a versioned cloud save and can be restored on another device.
            The WebSocket server is used when available, with a same-browser fallback for local demos.
          </p>
          <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">
            Virtual Pet · 3D edition — home care, customization and a shared browser-world prototype. Sign-in uses email or GitHub; no Virtual Pet password is stored. Payments are not implemented.
          </p>
          <div className="my-6 h-px bg-border/70" />
          <h3 className="text-[13.5px] font-semibold">Back up or move your save</h3>
          <p className="mb-4 mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            Export a versioned JSON save, import it in another browser, or permanently delete this browser&apos;s save.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button className="btn-ghost" onClick={downloadSave} data-testid="export-save"><Download size={14} /> Export save</button>
            <button className="btn-ghost" onClick={() => importInput.current?.click()} data-testid="import-save-button"><Upload size={14} /> Import save</button>
            <input
              ref={importInput}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Import Virtual Pet save"
              data-testid="import-save-input"
              onChange={event => void importFromFile(event.target.files?.[0])}
            />
          </div>
          <div className="my-6 h-px bg-border/70" />
          <h3 className="text-[13.5px] font-semibold">Delete local save</h3>
          <p className="mb-4 mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            Permanently clear this browser&apos;s guest copy. A signed-in account keeps its server cloud save unless you delete the account above. Export first if you may want it back.
          </p>
          <button className="btn-ghost text-red-700" onClick={() => setConfirm(true)} data-testid="delete-save"><Trash2 size={14} /> Delete local save</button>
        </section>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] italic">Start a fresh little chapter?</DialogTitle>
            <DialogDescription className="text-[12.5px] leading-relaxed text-muted-foreground">This clears only Virtual Pet’s saved companion, care, friendship and diary data in this browser. It cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex justify-end gap-2.5">
            <button className="btn-ghost" onClick={() => setConfirm(false)}>Keep my progress</button>
            <button className="btn-ink" onClick={() => { deleteSave(); setConfirm(false); toast('Local save deleted. Momo is ready for a fresh start.') }}>Delete this save</button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
