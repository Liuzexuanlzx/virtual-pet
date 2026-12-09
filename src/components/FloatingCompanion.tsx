import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Monitor } from 'lucide-react'
import { useLocation } from 'react-router'
import { useTranslation } from '../lib/i18n'
import { usePet } from '../lib/store'
import { DEFAULT_UI_THEME } from '../types/pet'
import DesktopPet from './DesktopPet'

type PictureInPictureAPI = { requestWindow(options: { width: number; height: number }): Promise<Window> }

function styleWindow(target: Document, title: string, theme: string, language: string) {
  target.title = title
  target.documentElement.lang = language
  target.documentElement.dataset.uiTheme = theme
}

export default function FloatingCompanion({ children }: { children: (trigger: ReactNode) => ReactNode }) {
  const tr = useTranslation()
  const { state, setDesktop } = usePet()
  const { pathname } = useLocation()
  const [panel, setPanel] = useState<Window | null>(null)
  const current = useRef<Window | null>(null)
  const pending = useRef(false)
  const primaryViewport = pathname === '/' || pathname === '/customize' || pathname === '/world'
    || pathname.startsWith('/scene-lab') || pathname === '/model-lab'

  useEffect(() => () => current.current?.close(), [])
  useEffect(() => {
    if (panel) styleWindow(panel.document, state.custom.name, state.uiTheme || DEFAULT_UI_THEME, document.documentElement.lang)
  }, [panel, state.custom.name, state.uiTheme, tr])

  const toggle = async () => {
    if (current.current) { current.current.close(); return }
    if (state.desktop) { setDesktop(false); return }
    if (pending.current) return
    const api = (window as Window & { documentPictureInPicture?: PictureInPictureAPI }).documentPictureInPicture
    if (api) {
      pending.current = true
      try {
        const floating = await api.requestWindow({ width: 316, height: 465 })
        current.current = floating
        floating.addEventListener('pagehide', () => {
          if (current.current !== floating) return
          current.current = null
          setPanel(null)
        }, { once: true })
        for (const style of document.querySelectorAll('style, link[rel="stylesheet"]')) {
          floating.document.head.append(style.cloneNode(true))
        }
        floating.document.body.style.margin = '0'
        setPanel(floating)
        return
      } catch {
        current.current?.close()
      } finally {
        pending.current = false
      }
    }
    setDesktop(true)
  }
  const label = tr(panel || state.desktop ? 'Hide desktop companion' : 'Keep on desktop')
  const trigger = <button type="button" className="icon-btn" aria-pressed={!!panel || state.desktop} aria-label={label}
    title={label} onClick={() => void toggle()}><Monitor size={16} strokeWidth={1.7} /></button>

  return <>
    {children(trigger)}
    {panel
      ? createPortal(<DesktopPet floatingWindow={panel} />, panel.document.body)
      : state.desktop && <DesktopPet staticPreview={primaryViewport} />}
  </>
}
