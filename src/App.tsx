import { playSound } from './lib/sound'
import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { useCarePreferences } from './lib/care-preferences'
import { useTranslation } from './lib/i18n'
import { Navigate, NavLink, Route, Routes, useLocation, useSearchParams } from 'react-router'
import { BookOpen, CircleHelp, Home, LogOut, Palette, PawPrint, Settings, Trees, User, Volume2, VolumeX } from 'lucide-react'
import { Toaster } from 'sonner'
import { PetProvider, usePet } from './lib/store'
import { AuthProvider, useAuth } from './lib/auth'
import Care from './pages/Care'
import Customize from './pages/Customize'
import Memories from './pages/Memories'
import SettingsPage from './pages/Settings'
import Help from './pages/Help'
import FeedingReminder from './components/FeedingReminder'
import FloatingCompanion from './components/FloatingCompanion'
import { endTrial, trialMode } from './lib/profile-storage'
import { doodleScenes } from './lib/doodle-scenes'

const World = lazy(() => import('./pages/World'))
const SceneLab = lazy(() => import('./pages/SceneLab'))
const SceneViewer = lazy(() => import('./pages/SceneViewer'))
const ModelLab = lazy(() => import('./pages/ModelLab'))
const Moderation = lazy(() => import('./pages/Moderation'))
const ParkDate = lazy(() => import('./pages/ParkDate'))
const DesktopOverlay = lazy(() => import('./components/DesktopOverlay'))

function LegacyMeadowLink() {
  const [params] = useSearchParams()
  const scene = doodleScenes.find(item => item.world === params.get('scene'))
  return <Navigate replace to={scene ? `/world?landmark=${scene.id}` : '/world'} />
}

const NAV = [
  { to: '/', icon: Home, label: 'Room' },
  { to: '/customize', icon: Palette, label: 'Dress Up' },
  { to: '/world', icon: Trees, label: 'Meadow' },
  { to: '/memories', icon: BookOpen, label: 'Journal' },
]

const ROUTE_META: Array<[string, string]> = [
  ['/customize', 'Dress Up'],
  ['/world', 'Sunny Meadow'],
  ['/memories', 'Journal'],
  ['/settings', 'Settings'],
  ['/help', 'Guide'],
  ['/scene-lab', 'Scenes'],
  ['/model-lab', 'Models'],
  ['/moderation', 'Moderation'],
  ['/park', 'Sunny Meadow'],
  ['/park-date', 'Meadow'],
]

function routeMeta(pathname: string) {
  if (pathname.startsWith('/scene-lab/')) return { label: 'Scene', title: 'Scene · Porchlight' }
  const match = ROUTE_META.find(([path]) => pathname === path || pathname.startsWith(`${path}/`))
  if (!match) return { label: 'Room', title: 'Room · Porchlight' }
  return { label: match[1], title: `${match[1]} · Porchlight` }
}

function RouteAnnouncer() {
  const location = useLocation()
  const meta = routeMeta(location.pathname)

  useEffect(() => {
    document.title = meta.title
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [location.pathname, meta.title])

  return <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="route-announcer">{meta.label} opened</div>
}

function Shell({ desktopTrigger }: { desktopTrigger: ReactNode }) {
  const tr = useTranslation()
  const { language } = useCarePreferences()
  useEffect(() => { document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en' }, [language])
  const { state, update } = usePet()
  const { user } = useAuth()
  return (
    <div className="flex min-h-dvh" data-color-safe={state.colorSafe ? 'true' : undefined}>
      <a href="#main-content" className="ui-gradient-cta sr-only z-[100] rounded-full px-4 py-3 text-[12px] font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      {/* ——— floating icon-only Liquid Glass rail ——— */}
      <aside className="ui-shell-rail fixed bottom-2 left-2 right-2 z-20 flex h-16 flex-row items-center justify-around rounded-[24px] border border-white/85 px-2 md:sticky md:top-4 md:my-4 md:ml-4 md:h-[calc(100dvh-2rem)] md:w-[76px] md:flex-col md:justify-start md:rounded-[28px] md:px-2.5 md:py-5">
        <NavLink to="/" className="group mb-0 hidden items-center justify-center md:flex" aria-label="Porchlight Room" title="Porchlight">
          <span className="glass-btn-dark grid h-11 w-11 place-items-center rounded-full transition-transform duration-200 group-hover:scale-105">
            <PawPrint size={18} strokeWidth={1.6} />
          </span>
        </NavLink>
        <nav className="flex w-full flex-row items-center justify-around gap-2 md:mt-7 md:flex-col md:gap-3" aria-label={tr("Main navigation")}>
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to} end={to === '/'} aria-label={label} title={label}
              className={({ isActive }) =>
                `grid h-11 w-11 place-items-center rounded-full transition-all duration-200 ${
                  isActive
                    ? 'glass-btn-dark'
                    : 'glass-btn text-muted-foreground hover:text-foreground'
                }`
              }>
              <Icon size={18} strokeWidth={1.6} />
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden w-full flex-col items-center gap-2.5 md:flex">
          <NavLink to="/help" title="Guide" className={({ isActive }) => `icon-btn ${isActive ? 'ui-accent-text ring-2 ring-primary/40' : ''}`} aria-label={tr("Guide")}>
            <CircleHelp size={17} strokeWidth={1.6} />
          </NavLink>
          <NavLink to="/settings" title="Settings" className={({ isActive }) => `icon-btn ${isActive ? 'ui-accent-text ring-2 ring-primary/40' : ''}`} aria-label={tr("Preferences")}>
            <Settings size={17} strokeWidth={1.6} />
          </NavLink>
        </div>
      </aside>

      <div className="min-w-0 flex-1 pb-20 md:pb-0">
        <header className="ui-shell-header sticky top-0 z-30 h-16 border-b border-white/75">
          <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-3 px-4 md:px-7">
            <div className="flex min-w-0 items-center gap-2 px-1 py-1">
              <p className="min-w-0 truncate text-[12px] tracking-[0.12em] text-muted-foreground">
                {trialMode && <span className="mr-2 text-clay">Guest ·</span>}
                <span>Porchlight is on</span>
              </p>
            </div>
            <div className="glass-pill flex items-center gap-1.5 rounded-full p-1">
              {desktopTrigger}
              {trialMode && (
                <button className="glass-btn inline-grid h-8 w-8 place-items-center rounded-full" onClick={endTrial} aria-label="End guest trial" title="End guest trial">
                  <LogOut size={14} strokeWidth={1.7} />
                </button>
              )}
              <button className="glass-btn inline-grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:text-foreground" aria-pressed={state.quiet} aria-label={state.quiet ? 'Unmute sound' : 'Mute sound'} title={state.quiet ? 'Unmute' : 'Mute'}
                onClick={() => update(s => { s.quiet = !s.quiet; return s })}>
                {state.quiet ? <VolumeX size={14} strokeWidth={1.8} /> : <Volume2 size={14} strokeWidth={1.8} />}
              </button>
              <NavLink to="/help" aria-label="Guide" title="Guide" className="glass-btn inline-grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:text-foreground md:hidden">
                <CircleHelp size={14} strokeWidth={1.8} />
              </NavLink>
              <NavLink to="/settings" aria-label="Account and settings" title="Settings" className="glass-btn-dark grid h-8 w-8 place-items-center overflow-hidden rounded-full transition hover:scale-105">
                {user?.avatarUrl ? <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" /> : <User size={14} strokeWidth={1.7} />}
              </NavLink>
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1280px] px-4 pb-8 pt-4 outline-none md:px-7">
          <Routes>
            <Route path="/" element={<Care />} />
            <Route path="/doodle-park" element={<Navigate replace to="/world?map=1" />} />
            <Route path="/sunny-meadow" element={<LegacyMeadowLink />} />
            {doodleScenes.map(scene => <Route key={scene.id} path={`/doodle-park/${scene.id}`}
              element={<Navigate replace to={`/world?landmark=${scene.id}`} />} />)}
            <Route path="/park-date" element={<Suspense fallback={<p role="status">Loading park activities…</p>}><ParkDate /></Suspense>} />
            <Route path="/customize" element={<Customize />} />
            <Route path="/park" element={<Navigate to="/world" replace />} />
            <Route path="/memories" element={<Memories />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help" element={<Help />} />
            <Route path="/scene-lab" element={<Suspense fallback={<SceneLoading />}><SceneLab /></Suspense>} />
            <Route path="/model-lab" element={<Suspense fallback={<LabLoading />}><ModelLab /></Suspense>} />
            <Route path="/moderation" element={<Suspense fallback={<LabLoading />}><Moderation /></Suspense>} />
          </Routes>
          <FeedingReminder />
        </main>
      </div>
    </div>
  )
}

function ButtonSounds() {
  const { interactionSounds } = useCarePreferences()
  const { state: { quiet } } = usePet()
  useEffect(() => {
    if (!interactionSounds || quiet) return
    const tap = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('button:enabled, a[href], summary')) playSound(true, false, 'tap')
    }
    document.addEventListener('click', tap, true)
    return () => document.removeEventListener('click', tap, true)
  }, [interactionSounds, quiet])
  return null
}

export default function App() {
  return (
    <AuthProvider>
      <PetProvider>
        <ButtonSounds />
        <RouteAnnouncer />
        <FloatingCompanion>{desktopTrigger => (
          <Routes>
            <Route path="/desktop-pet" element={<Suspense fallback={null}><DesktopOverlay /></Suspense>} />
            <Route path="/world" element={<Suspense fallback={<WorldLoading />}><World /></Suspense>} />
            <Route path="/scene-lab/:sceneId" element={<Suspense fallback={<SceneLoading />}><SceneViewer /></Suspense>} />
            <Route path="*" element={<Shell desktopTrigger={desktopTrigger} />} />
          </Routes>
        )}</FloatingCompanion>
        <Toaster position="top-center" toastOptions={{ style: { background: 'var(--ui-dialog-bg)', color: 'hsl(var(--foreground))', border: '1px solid rgba(255,255,255,0.9)', borderRadius: '18px', boxShadow: '0 3px 12px #52381812' } }} />
      </PetProvider>
    </AuthProvider>
  )
}

function SceneLoading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-[#EEF2FA] text-foreground">
      <div className="neu-card px-8 py-6 text-center">
        <span className="mx-auto block h-2.5 w-2.5 animate-pulse rounded-full bg-[#5E8BFF]" />
        <p className="font-display mt-4 text-[22px]">Opening the scene prototype…</p>
      </div>
    </div>
  )
}

function WorldLoading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-[#EEF2FA] text-foreground">
      <div className="neu-card px-10 py-8 text-center">
        <span className="mx-auto grid h-14 w-14 animate-pulse place-items-center rounded-2xl bg-[linear-gradient(135deg,#5E8BFF_0%,#5EE6EB_100%)] text-white shadow-[0_8px_18px_-6px_rgba(94,139,255,0.65)]">
          <PawPrint size={24} strokeWidth={1.8} />
        </span>
        <p className="font-display mt-5 text-[24px]">Heading to Sunny Meadow…</p>
        <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Sunny Meadow</p>
      </div>
    </div>
  )
}

function LabLoading() {
  return (
    <div className="grid min-h-[420px] place-items-center rounded-[28px] border border-border/70 bg-card text-center" role="status">
      <div>
        <span className="mx-auto block h-2 w-2 animate-pulse rounded-full bg-[#b87849]" />
        <p className="font-display mt-3 text-[22px] italic">Preparing the model lab…</p>
      </div>
    </div>
  )
}
