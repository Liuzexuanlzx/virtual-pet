import { useState } from 'react'
import { useTranslation } from '../lib/i18n'
import { createPortal } from 'react-dom'
import { Monitor } from 'lucide-react'
import { usePet } from '../lib/store'

type PictureInPictureAPI = { requestWindow(options: { width: number; height: number }): Promise<Window> }

export default function FloatingCompanion() {
  const tr = useTranslation()
  const { state, feed, setDesktop } = usePet()
  const [panel, setPanel] = useState<Window | null>(null)
  const toggle = async () => {
    if (panel) { panel.close(); return }
    const api = (window as Window & { documentPictureInPicture?: PictureInPictureAPI }).documentPictureInPicture
    if (api) {
      try {
        const floating = await api.requestWindow({ width: 260, height: 320 })
        floating.document.title = 'Momo'
        floating.document.documentElement.lang = document.documentElement.lang
        floating.document.body.style.margin = '0'
        floating.addEventListener('pagehide', () => setPanel(null), { once: true })
        setPanel(floating)
        return
      } catch { /* Support the existing in-page window if the browser declines. */ }
    }
    setDesktop(!state.desktop)
  }
  return <>
    <button className="icon-btn" aria-pressed={!!panel || state.desktop} aria-label={panel || state.desktop ? 'Hide desktop companion' : 'Keep on desktop'}
      title="Keep on desktop" onClick={() => void toggle()}><Monitor size={16} strokeWidth={1.7} /></button>
    {panel && createPortal(
      <main style={{ background: '#f4f1ea', color: '#221e18', padding: 16, textAlign: 'center', fontFamily: 'system-ui' }}>
        <img alt="" width="108" height="108" style={{ borderRadius: 16, objectFit: 'cover' }}
          src={new URL(`${import.meta.env.BASE_URL}thumbs/${state.custom.species}.png`, window.location.origin + '/').href} />
        <h1 style={{ margin: '6px 0', fontSize: 22 }}>{state.custom.name}</h1>
        <p role="status" style={{ fontSize: 14 }}>{tr("Fullness")} {state.fullness}% · Energy {state.energy}%</p>
        <button disabled={state.fullness >= 100} onClick={() => feed(20)}>{tr("Feed apple")}</button>{' '}
        <button onClick={() => panel.close()}>{tr("Hide")}</button>
      </main>, panel.document.body)}
  </>
}
