import { useEffect, useRef, useState } from 'react'
import { useTranslation } from '../lib/i18n'
import { Ban, Check, Download, Gauge, Keyboard, Palette, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { UI_THEMES } from '../types/pet'
import { readBlockedPlayers, removeBlockedPlayer, subscribeBlockedPlayers } from '../world/blockedPlayers'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import AccountPanel from '@/components/AccountPanel'
import ReportHistory from '../components/ReportHistory'
import { useAuth } from '../lib/auth'
import { useCarePreferences, writeCarePreferences } from '../lib/care-preferences'
import { playSound } from '../lib/sound'
import { FOODS } from '../types/pet'
import { endTrial, startTrial, trialMode } from '../lib/profile-storage'
import AiSwitchCard from '@/components/AiSwitchCard'

export default function SettingsPage() {
  const tr = useTranslation()
  const { state, update, exportSave, validateSave, importSave, deleteSave } = usePet()
  const { user } = useAuth()
  const [confirm, setConfirm] = useState(false)
  const [pendingImport, setPendingImport] = useState<string | null>(null)
  const [blockedPlayers, setBlockedPlayers] = useState<string[]>(readBlockedPlayers)
  const care = useCarePreferences()
  const importInput = useRef<HTMLInputElement>(null)

  useEffect(() => subscribeBlockedPlayers(setBlockedPlayers), [])

  const unblockPlayer = (name: string) => {
    setBlockedPlayers(removeBlockedPlayer(name))
    toast(`${name} is visible in the shared meadow again.`)
  }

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
      const text = await file.text()
      validateSave(text)
      setPendingImport(text)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not import that save file.')
    } finally {
      if (importInput.current) importInput.current.value = ''
    }
  }

  return (
    <div className="space-y-5">
      <div className="px-1">
        <p className="kicker mb-2">{tr("At your own pace")}</p>
        <h1 className="font-display text-[22px] leading-tight md:text-[25px]">{tr("A little space for")} {tr("your preferences.")}</h1>
        <p className="mt-0.5 text-[12px] text-muted-foreground">{tr("Manage your account, interface skin, AI companion bridge and local save.")}</p>
      </div>

      {!trialMode && <AccountPanel />}
      <label className="card-soft flex items-center justify-between gap-3 p-5 text-sm">
        {tr('Language')}
        <select aria-label={tr('Language')} className="rounded border p-2" value={care.language} onChange={event => writeCarePreferences({ language: event.target.value === 'zh' ? 'zh' : 'en' })}>
          <option value="en">{tr('English')}</option>
          <option value="zh">{tr('Chinese')}</option>
        </select>
      </label>
      <section className="card-soft flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-display text-xl">{tr("Guest trial")}</h2>
          <p className="text-sm text-muted-foreground">Try care, customization and park activities in a separate tab session.</p>
        </div>
        <button className="btn-ghost" onClick={trialMode ? endTrial : startTrial}>{trialMode ? tr("End guest trial") : tr("Start guest trial")}</button>
      </section>

      <section className="card-soft space-y-4 p-6" aria-labelledby="care-preferences">
        <h2 id="care-preferences" className="font-display text-[24px] italic">{tr("Care reminders and food")}</h2>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Switch checked={care.interactionSounds} onCheckedChange={interactionSounds => writeCarePreferences({ interactionSounds })} aria-label={tr("Care interaction sounds")} />
          <span>{tr("Care interaction sounds")}</span>
          <button type="button" className="btn-ghost" data-testid="test-care-sound" onClick={() => {
            if (state.quiet) {
              toast.error('Quiet mode is on. Turn it off before testing sound.')
              return
            }
            if (!care.interactionSounds) writeCarePreferences({ interactionSounds: true })
            void playSound(true, false, 'pet').then(played => {
              if (played) toast.success('Test sound played. If you heard nothing, check the browser tab and system volume.')
              else toast.error('The browser blocked audio. Click again or use Safari or Chrome.')
            })
          }}>{tr("Play test sound")}</button>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Switch checked={care.reminders} onCheckedChange={reminders => writeCarePreferences({ reminders, reminderStartedAt: Date.now() })} aria-label={tr("Feeding reminders")} />
          <span>{tr("Feeding reminders")}</span>
          <label>After <input className="w-20 rounded border px-2 py-1" type="number" min={1} max={1440} value={care.reminderMinutes}
            onChange={event => {
              const reminderMinutes = event.target.valueAsNumber
              if (Number.isInteger(reminderMinutes) && reminderMinutes >= 1 && reminderMinutes <= 1440) writeCarePreferences({ reminderMinutes })
            }} /> {tr("minutes")}</label>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Switch checked={care.quietHours} onCheckedChange={quietHours => writeCarePreferences({ quietHours })} aria-label={tr("Quiet hours")} />
          <span>{tr("Quiet hours")}</span>
          <label>{tr("From")} <input className="rounded border px-2 py-1" type="time" value={care.quietStart} onChange={event => { if (event.target.value) writeCarePreferences({ quietStart: event.target.value }) }} /></label>
          <label>To <input className="rounded border px-2 py-1" type="time" value={care.quietEnd} onChange={event => { if (event.target.value) writeCarePreferences({ quietEnd: event.target.value }) }} /></label>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {FOODS.map(food => <label key={food.type} className="grid gap-1 text-xs">{food.name} nickname
            <input className="rounded border px-2 py-1" value={care.foodNames[food.type]} maxLength={32} placeholder={food.name}
              onChange={event => writeCarePreferences({ foodNames: { ...care.foodNames, [food.type]: event.target.value } })} />
          </label>)}
          <button className="btn-ghost" onClick={() => writeCarePreferences({ foodNames: { fish: '', apple: '', biscuit: '' } })}>Reset food names</button>
        </div>
      </section>

      <ReportHistory />

      {user?.moderator && (
        <a href="/moderation" className="card-soft flex items-center justify-between gap-4 p-5 transition hover:border-neutral-400">
          <span className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#e8efe5] text-[#31574b]"><ShieldCheck size={18} /></span>
            <span>
              <strong className="block text-[13px] text-foreground">Moderation console</strong>
              <span className="mt-0.5 block text-[10.5px] text-muted-foreground">Review reports, record decisions and manage sanctions.</span>
            </span>
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Open</span>
        </a>
      )}

      <section className="card-soft p-7" aria-labelledby="ui-skin-title" data-testid="ui-skin-settings">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="ui-gradient-cta grid h-11 w-11 shrink-0 place-items-center rounded-2xl">
              <Palette size={19} />
            </span>
            <div>
              <p className="kicker">Visual atmosphere</p>
              <h2 id="ui-skin-title" className="font-display mt-1 text-[22px]">Interface skin</h2>
              <p className="mt-1 max-w-[680px] text-[11.5px] leading-relaxed text-muted-foreground">
                Switch the entire companion app, cottage overlays, and Shared Meadow HUD anytime to match your mood.
              </p>
            </div>
          </div>
          <span className="neu-inset rounded-full px-3.5 py-1.5 text-[10px] font-semibold text-foreground">
            {(UI_THEMES.find(theme => theme.id === (state.uiTheme || 'mochi-clay')) ?? UI_THEMES[1]).label}
          </span>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3" role="group" aria-label="Interface skin presets">
          {UI_THEMES.map(theme => {
            const active = (state.uiTheme || 'mochi-clay') === theme.id
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={active}
                data-testid={`ui-theme-${theme.id}`}
                onClick={() => {
                  update(s => { s.uiTheme = theme.id; return s })
                  toast.success(`Switched UI skin to ${theme.label}.`)
                }}
                className={`rounded-2xl p-4 text-left transition-all ${
                  active
                    ? 'neu-inset ring-2 ring-primary/50'
                    : 'neu-card hover:-translate-y-0.5'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {theme.swatches.map(color => (
                      <span key={color} className="h-4 w-4 rounded-full border border-white shadow-sm" style={{ background: color }} />
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/75 px-2.5 py-0.5 text-[9.5px] font-semibold text-foreground/80">
                    {active && <Check size={11} className="ui-accent-text" />}
                    {theme.badge}
                  </span>
                </div>
                <strong className="mt-3 block text-[13.5px] font-semibold text-foreground">{theme.label}</strong>
                <span className="mt-1 block text-[11px] leading-snug text-muted-foreground">{theme.tagline}</span>
              </button>
            )
          })}
        </div>
      </section>

      <AiSwitchCard />

      <section className="card-soft p-7" aria-labelledby="blocked-players-title" data-testid="blocked-players-settings">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="ui-gradient-alt grid h-11 w-11 shrink-0 place-items-center rounded-2xl"><Ban size={19} /></span>
            <div>
              <p className="kicker">Safety and visibility</p>
              <h2 id="blocked-players-title" className="font-display mt-1 text-[22px]">People hidden in the meadow.</h2>
              <p className="mt-1 max-w-[680px] text-[11.5px] leading-relaxed text-muted-foreground">
                Blocked identities are hidden locally from the world, nearby lists and chat. Reports remain separate review evidence; unblocking does not withdraw a report.
              </p>
            </div>
          </div>
          <span className="neu-inset rounded-full px-3.5 py-1.5 text-[10px] font-semibold text-muted-foreground">{blockedPlayers.length} blocked</span>
        </div>
        {blockedPlayers.length === 0 ? (
          <p className="neu-inset mt-5 rounded-2xl px-4 py-4 text-[11.5px] text-muted-foreground">No one is blocked on this device.</p>
        ) : (
          <ul className="mt-5 grid gap-2.5 sm:grid-cols-2" aria-label="Blocked players">
            {blockedPlayers.map(name => (
              <li key={name} className="neu-card flex items-center justify-between gap-3 rounded-2xl px-4 py-3">
                <span className="min-w-0 truncate text-[12px] font-semibold text-foreground">{name}</span>
                <button type="button" className="btn-ghost h-9 shrink-0 px-3 text-[10px]" onClick={() => unblockPlayer(name)} aria-label={`Unblock ${name}`} data-testid={`unblock-${name}`}>Unblock</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-5 md:grid-cols-2 md:items-stretch">
        <section className="card-soft flex flex-col justify-between p-6 md:p-7">
          <h2 className="font-display text-[22px]">{tr("Comfort comes first.")}</h2>
          {([
            ['quiet', 'Quiet mode', 'Mute world ambience, footsteps and interaction sounds while softening idle motion.'],
            ['motion', 'Reduce motion', 'Turn off breathing, tail and activity animations. Your device preference is also respected.'],
            ['colorSafe', 'Color-safe cues', 'Adds shape, outline and label cues so status does not rely on color alone.'],
          ] as const).map(([key, title, sub]) => (
            <div key={key} className="mt-5 flex items-center justify-between gap-4 border-b border-white/75 pb-5 last:border-0">
              <span>
                <h3 className="text-[13.5px] font-semibold">{title}</h3>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{sub}</p>
              </span>
              <Switch checked={state[key]} onCheckedChange={v => { update(s => { s[key] = v; return s }); toast('Comfort preference saved.') }}
                aria-label={title} />
            </div>
          ))}
          <div className="mt-5 border-b border-white/75 pb-5">
            <h3 className="flex items-center gap-2 text-[13.5px] font-semibold"><Gauge size={15} className="ui-accent-text" /> {tr("World quality")}</h3>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{tr("Choose how the shared meadow balances sharpness, effects and frame rate.")}</p>
            <div className="mt-3 grid grid-cols-3 gap-2.5" role="group" aria-label={tr("World quality")}>
              {([
                ['auto', 'Auto', 'Adapts live'],
                ['detail', 'Detail', 'Sharper'],
                ['performance', 'Speed', 'Smoothest'],
              ] as const).map(([value, title, detail]) => (
                <button key={value} type="button" aria-pressed={state.renderQuality === value}
                  onClick={() => { update(s => { s.renderQuality = value; return s }); toast(`${title} quality selected for the shared meadow.`) }}
                  className={`rounded-2xl px-2 py-3 text-center transition ${state.renderQuality === value ? 'ui-gradient-cta' : 'neu-card text-foreground hover:-translate-y-0.5'}`}>
                  <span className="block text-[11.5px] font-semibold">{title}</span>
                  <span className={`mt-1 block text-[9px] ${state.renderQuality === value ? 'text-white/80' : 'text-muted-foreground'}`}>{detail}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-5 flex items-center justify-between gap-4">
            <span>
              <h3 className="text-[13.5px] font-semibold">{tr("Keyboard access")}</h3>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{tr("Tab to move, Enter or Space to choose, Escape to close a dialog.")}</p>
            </span>
            <Keyboard size={20} strokeWidth={1.6} className="ui-accent-text shrink-0" />
          </div>
        </section>

        <section className="card-soft flex flex-col justify-between p-6 md:p-7">
          <h2 className="font-display text-[22px]">{tr("Your little corner.")}</h2>
          <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground">
            Your companion remains available as a browser guest save. When you sign in, the same companion, room, memories and meadow progress are mirrored to a versioned cloud save and can be restored on another device.
            The WebSocket server is used when available, with a same-browser fallback for local demos.
          </p>
          <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">
            Virtual Pet · 3D edition — home care, customization and a shared browser-world prototype. Sign-in uses email or GitHub; no Virtual Pet password is stored. Payments are not implemented.
          </p>
          <div className="my-6 h-px bg-border/70" />
          <h3 className="text-[13.5px] font-semibold">{tr("Back up or move your save")}</h3>
          <p className="mb-4 mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            Export a versioned JSON save, import it in another browser, or permanently delete this browser&apos;s save.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button className="btn-ghost" onClick={downloadSave} data-testid="export-save"><Download size={14} /> {tr("Export save")}</button>
            <button className="btn-ghost" onClick={() => importInput.current?.click()} data-testid="import-save-button"><Upload size={14} /> {tr("Import save")}</button>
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

      <Dialog open={pendingImport !== null} onOpenChange={open => { if (!open) setPendingImport(null) }}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[420px]">
          <DialogHeader><DialogTitle>Replace the current save?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Importing replaces your saved companion, room and memories.</p>
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setPendingImport(null)}>{tr("Cancel")}</button>
            <button className="btn-ink" onClick={() => {
              if (pendingImport === null) return
              try {
                importSave(pendingImport)
                toast('Save imported. Your companion, room and memories are back.')
              } catch (error) {
                toast.error(error instanceof Error ? error.message : 'Could not import that save file.')
              }
              setPendingImport(null)
            }}>Replace save</button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] italic">{tr('Start a fresh little chapter?')}</DialogTitle>
            <DialogDescription className="text-[12.5px] leading-relaxed text-muted-foreground">{tr('This clears only Virtual Pet’s saved companion, care, friendship and diary data in this browser. It cannot be undone.')}</DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex justify-end gap-2.5">
            <button className="btn-ghost" onClick={() => setConfirm(false)}>{tr("Keep my progress")}</button>
            <button className="btn-ink" onClick={() => { deleteSave(); setConfirm(false); toast('Local save deleted. Momo is ready for a fresh start.') }}>Delete this save</button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
