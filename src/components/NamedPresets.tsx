import { useState } from 'react'
import { useTranslation } from '../lib/i18n'

type Preset<T> = { name: string; value: T }

export default function NamedPresets<T>({ title, presets = [], value, onSave, onLoad }: {
  title: string
  presets?: Preset<T>[]
  value: T
  onSave: (preset: Preset<T>) => void
  onLoad: (value: T) => void
}) {
  const tr = useTranslation()
  const [name, setName] = useState('')
  return <section className="space-y-3 rounded-2xl border p-4" aria-label={title}>
    <h3 className="text-sm font-semibold">{title}</h3>
    <form className="flex flex-wrap gap-2" onSubmit={event => {
      event.preventDefault()
      const trimmed = name.trim()
      if (!trimmed) return
      onSave({ name: trimmed, value })
      setName('')
    }}>
      <input className="min-w-0 rounded-lg border px-2 text-sm" aria-label={`${title} name`} maxLength={40} value={name} onChange={event => setName(event.target.value)} />
      <button className="btn-ghost" disabled={!name.trim()}>{tr("Save preset")}</button>
    </form>
    <div className="flex flex-wrap gap-2">{presets.map(preset =>
      <button key={preset.name} className="btn-ghost" onClick={() => onLoad(structuredClone(preset.value))}>{preset.name}</button>)}</div>
  </section>
}
